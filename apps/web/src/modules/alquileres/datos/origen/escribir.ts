// Lo que el panel de Alquileres escribe, traducido a pedidos de la API de
// reservas. Puro: acá se decide QUÉ se le pide a la API; quién lo manda es
// api.ts. Es la vuelta de mapear.ts (la API → el panel).
//
// Estadía por noche (plan docs/superpowers/plans/2026-11-23-alquileres-en-produccion.md)
// y lo que se alquila por hora (plan 2026-11-28-alquileres-canchas-c1.md). Los
// salones todavía no. El precio de una reserva no viaja nunca: lo calcula el
// servidor (precio por noche × noches, o precio del turno × turnos).
import type { ConectarCalendario, CrearBloqueo, CrearDesdePanel, GuardarConfig, GuardarRecurso, HorarioSemanal, Reprogramar, Reserva as ReservaApi, Reservar } from '@/lib/reservasApi/tipos'
import type { Extra, ReglaFranja } from '@/lib/reservas/precio'
import { sumarDias } from '@/lib/reservas/fechas'
import { precioDelTurno, type Apertura, type Bloqueo, type CalendarioExterno, type CambioReserva, type Cliente, type MetodoDePago, type NegocioAlquiler, type Propiedad, type Reserva, type TipoAlquiler, type Unidad } from '../index'

/** Una propiedad como recurso ALOJAMIENTO: lo que el servidor usa para reservar va en sus campos; lo descriptivo, en `datos`. */
export function recursoDePropiedad(p: Propiedad, orden: number): GuardarRecurso {
  return {
    modulo: 'ALQUILERES',
    tipo: 'ALOJAMIENTO',
    nombre: p.nombre.trim(),
    // Vacía viaja como null: la API ignora un texto vacío y volvía la de antes.
    descripcion: p.descripcion.trim() || null,
    cupo: 1,
    precio: p.tarifa.precioNoche,
    orden,
    activo: true,
    datos: {
      checkIn: p.checkIn,
      checkOut: p.checkOut,
      nochesMinimas: p.tarifa.minNoches,
      ...(p.tarifa.maxNoches !== undefined ? { nochesMaximas: p.tarifa.maxNoches } : {}),
      tipo: p.tipo,
      huespedes: p.huespedes,
      ambientes: p.ambientes,
      camas: p.camas,
      banos: p.banos,
      comodidades: p.comodidades,
      fotos: p.fotos,
      direccion: p.direccion,
      ciudad: p.ciudad,
      latLng: p.latLng,
      modalidad: p.modalidad,
      // Temporadas, fin de semana y limpieza: se guardan para cuando el servidor las calcule (etapa 3).
      tarifa: { temporadas: p.tarifa.temporadas, finDeSemanaPct: p.tarifa.finDeSemanaPct, limpieza: p.tarifa.limpieza },
    },
  }
}

/** Qué hay que crear, editar y borrar para pasar de una lista a otra, mirando el id. */
function cambiosDeLista<T extends { id: string }>(antes: T[], despues: T[]): { crear: T[]; editar: T[]; borrar: string[] } {
  const previas = new Map(antes.map(p => [p.id, p]))
  const quedan = new Set(despues.map(p => p.id))
  return {
    crear: despues.filter(p => !previas.has(p.id)),
    editar: despues.filter(p => previas.has(p.id) && JSON.stringify(previas.get(p.id)) !== JSON.stringify(p)),
    borrar: antes.filter(p => !quedan.has(p.id)).map(p => p.id),
  }
}

/** Qué hay que crear, editar y borrar para pasar de una lista de propiedades a otra. */
export const cambiosDePropiedades = (antes: Propiedad[], despues: Propiedad[]) => cambiosDeLista(antes, despues)

// ─── Canchas (lo que se alquila por hora) ────────────────────────────────────

/**
 * Cómo se arma un turno. Es del negocio (una sola regla para todas las
 * canchas), pero el motor lo guarda en cada recurso: se copia a todas.
 */
export interface Turno {
  /** Lo que dura un turno. */
  duracionMin: number
  /** Cada cuánto arranca uno. */
  pasoMin: number
  /** Cuántos seguidos puede tomar la misma persona. */
  maxFranjas: number
}

/**
 * Una cancha como recurso CANCHA. El turno y los extras son los del negocio.
 * El `precio` es lo que vale un turno (precioDelTurno): la tarifa por hora no
 * se guarda aparte, se deriva de ese precio al leer (unidadDeApi).
 */
export function recursoDeCancha(u: Unidad, orden: number, turno: Turno, extras: Extra[], reglasPrecio: ReglaFranja[] = []): GuardarRecurso {
  return {
    modulo: 'ALQUILERES',
    tipo: 'CANCHA',
    nombre: u.nombre.trim(),
    descripcion: u.detalle.trim() || null,
    cupo: 1,
    duracionMinutos: turno.duracionMin,
    pasoMinutos: turno.pasoMin,
    maximoSeguidos: turno.maxFranjas,
    precio: precioDelTurno(u.tarifaHora, turno.duracionMin),
    orden,
    activo: true,
    // Los precios por horario del negocio: el servidor cobra con los de cada cancha. Sin reglas, sin la clave.
    datos: { foto: u.foto, extras, ...(reglasPrecio.length ? { reglasPrecio } : {}) },
  }
}

/** Qué hay que crear, editar y borrar para pasar de una lista de canchas a otra. */
export const cambiosDeCanchas = (antes: Unidad[], despues: Unidad[]) => cambiosDeLista(antes, despues)

/**
 * La apertura del panel (0 = lunes, un solo tramo, igual todos los días
 * abiertos) como el horario semanal de la API (0 = domingo, tramos por día).
 * Es la vuelta de aperturaDeHorario (mapear.ts).
 */
export function horarioDeApertura(a: Apertura): HorarioSemanal {
  const horario: Record<string, [number, number][]> = {}
  for (const lunesEnCero of a.dias) horario[String((lunesEnCero + 1) % 7)] = [[a.desde, a.hasta]]
  return horario as HorarioSemanal
}

/** Lo que hay guardado, para saber qué cambió y no pisar lo demás de `datos`. Lo de un negocio por hora es opcional: la estadía no lo usa. */
export interface ActualDeConfig {
  negocio: Pick<NegocioAlquiler, 'telefono' | 'pagos'> & Partial<Pick<NegocioAlquiler, 'apariencia' | 'direccion' | 'pasoMin' | 'duracionMin' | 'maxFranjas' | 'extras' | 'reglasPrecio'>>
  datos: Record<string, unknown> | null
}

const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

/**
 * Lo que un cambio del negocio le toca a la config de reservas, o null si no
 * le toca nada. `actual` es lo que hay guardado. En el campo libre de la
 * config (`datos`) viven:
 *  - `publico`: el alias, el titular, el WhatsApp y la dirección (lo que el
 *    sitio deja ver);
 *  - `alquileres`: cómo se arma un turno y los extras de un negocio por hora
 *    (son del negocio; a cada cancha se copian aparte).
 * `datos` se guarda entero, así que lo demás que tenga adentro se conserva; y
 * sin `actual` no se toca, porque no se sabe qué se pisaría.
 */
export function configDeCambio(cambio: Partial<NegocioAlquiler>, actual?: ActualDeConfig): GuardarConfig | null {
  const c: GuardarConfig = { modulo: 'ALQUILERES' }
  if (cambio.cancelaHastaHoras !== undefined) { c.cancelacionHastaHoras = cambio.cancelaHastaHoras; c.reprogramacionHastaHoras = cambio.cancelaHastaHoras }
  if (cambio.senaPct !== undefined) c.senaPorcentaje = cambio.senaPct
  if (cambio.pagos) c.senaReembolsable = cambio.pagos.cancelaATiempo === 'devolver'
  if (cambio.apertura) c.horario = horarioDeApertura(cambio.apertura)
  if (actual) {
    let datos: Record<string, unknown> | null = null
    const base = () => datos ?? { ...actual.datos }

    // Lo que el sitio deja ver.
    const antes = { alias: actual.negocio.pagos.alias, titular: actual.negocio.pagos.titular, telefono: actual.negocio.telefono }
    const ahora = { alias: (cambio.pagos?.alias ?? antes.alias).trim(), titular: (cambio.pagos?.titular ?? antes.titular).trim(), telefono: (cambio.telefono ?? antes.telefono).trim() }
    const cambioContacto = (cambio.pagos || cambio.telefono !== undefined) && (ahora.alias !== antes.alias || ahora.titular !== antes.titular || ahora.telefono !== antes.telefono)
    const direccion = cambio.direccion?.trim()
    const cambioDireccion = direccion !== undefined && direccion !== (actual.negocio.direccion ?? '')
    // La plantilla del sitio y su portada: van enteras.
    const apariencia = cambio.apariencia && JSON.stringify(cambio.apariencia) !== JSON.stringify(actual.negocio.apariencia) ? cambio.apariencia : null
    if (cambioContacto || cambioDireccion || apariencia) {
      const d = base()
      datos = { ...d, publico: { ...objeto(d.publico), ...(cambioContacto ? ahora : {}), ...(cambioDireccion ? { direccion } : {}), ...(apariencia ? { apariencia } : {}) } }
    }

    // Cómo se arma un turno: va entero, con lo que no cambió.
    const turno = { duracionMin: cambio.duracionMin ?? actual.negocio.duracionMin, pasoMin: cambio.pasoMin ?? actual.negocio.pasoMin, maxFranjas: cambio.maxFranjas ?? actual.negocio.maxFranjas }
    const tocaElTurno = cambio.duracionMin !== undefined || cambio.pasoMin !== undefined || cambio.maxFranjas !== undefined
    const turnoCompleto = turno.duracionMin !== undefined && turno.pasoMin !== undefined && turno.maxFranjas !== undefined
    const cambioElTurno = turno.duracionMin !== actual.negocio.duracionMin || turno.pasoMin !== actual.negocio.pasoMin || turno.maxFranjas !== actual.negocio.maxFranjas
    if (tocaElTurno && turnoCompleto && cambioElTurno) {
      const d = base()
      datos = { ...d, alquileres: { ...objeto(d.alquileres), turno } }
    }

    // Los precios por horario del negocio.
    if (cambio.reglasPrecio !== undefined && JSON.stringify(cambio.reglasPrecio) !== JSON.stringify(actual.negocio.reglasPrecio ?? [])) {
      const d = base()
      datos = { ...d, alquileres: { ...objeto(d.alquileres), reglasPrecio: cambio.reglasPrecio } }
    }

    // Los extras del negocio.
    if (cambio.extras !== undefined && JSON.stringify(cambio.extras) !== JSON.stringify(actual.negocio.extras)) {
      const d = base()
      datos = { ...d, alquileres: { ...objeto(d.alquileres), extras: cambio.extras } }
    }

    // Los módulos prendidos o apagados del subrubro.
    if (cambio.modulos !== undefined) {
      const d = base()
      datos = { ...d, alquileres: { ...objeto(d.alquileres), modulos: cambio.modulos } }
    }

    // Las reglas de Fidelidad y de Faltas: van enteras (la de faltas también la lee el servidor al reservar).
    if (cambio.fidelidad || cambio.faltas) {
      const d = base()
      datos = { ...d, alquileres: { ...objeto(d.alquileres), ...(cambio.fidelidad ? { fidelidad: cambio.fidelidad } : {}), ...(cambio.faltas ? { faltas: cambio.faltas } : {}) } }
    }

    if (datos) c.datos = datos
  }
  return Object.keys(c).length > 1 ? c : null
}

/**
 * Una reserva cargada a mano en el panel, como pedido a la API. `tipo` es el
 * modo del negocio: una estadía va con entrada y salida; un turno de cancha,
 * con el día, la hora y cuánto dura en total (turnos × largo del turno). Los
 * salones todavía no se guardan.
 */
export function pedidoDeReserva(r: Reserva, cliente: Cliente, tipo: TipoAlquiler = 'estadia'): CrearDesdePanel {
  if (tipo === 'bloque') throw new Error('Por ahora el panel no guarda reservas de salones.')
  const nota = r.nota?.trim()
  const comun = {
    modulo: 'ALQUILERES' as const,
    recursoId: r.unidadId,
    cliente: { nombre: cliente.nombre, ...(cliente.telefono ? { telefono: cliente.telefono } : {}), ...(cliente.email ? { email: cliente.email } : {}) },
    ...(nota ? { notaInterna: nota } : {}),
    estado: r.estado === 'confirmada' ? 'CONFIRMADA' as const : 'PENDIENTE' as const,
    ...(r.precioAcordado ? { precio: r.total } : {}),
  }
  if (tipo === 'cancha') {
    if (!r.fecha || r.inicio === undefined || r.fin === undefined || r.fin <= r.inicio) throw new Error('Elegí el día y el horario.')
    return { ...comun, fecha: r.fecha, inicioMinutos: r.inicio, duracionMinutos: r.fin - r.inicio, ...(r.extras.length ? { extras: r.extras } : {}) }
  }
  if (!r.entrada || !r.salida) throw new Error('Por ahora el panel guarda solo estadías por noche.')
  return {
    ...comun,
    fecha: r.entrada,
    fechaHasta: r.salida,
    // Cuántos vienen va en el campo libre de la reserva, no mezclado con la nota.
    ...(r.huespedes ? { datos: { huespedes: r.huespedes } } : {}),
  }
}

export type Paso = { tipo: 'mover'; cambio: Reprogramar } | { tipo: 'pago'; monto: number; metodo?: MetodoDePago } | { tipo: 'confirmar' } | { tipo: 'completar' } | { tipo: 'ausente' } | { tipo: 'cancelar'; mantenerSena?: boolean }

/**
 * Los pasos que pide un cambio hecho en la ficha de una reserva, en orden.
 * `actual` es la reserva como la tiene la API: de ahí sale cuánto falta pagar,
 * así nunca se anota dos veces lo mismo.
 */
export function pasosDeCambio(actual: Pick<ReservaApi, 'estado' | 'precio' | 'sena' | 'pagado'> & Partial<Pick<ReservaApi, 'fecha' | 'inicioMinutos'>>, cambio: CambioReserva): Paso[] {
  if (cambio.noVino) return [{ tipo: 'ausente' }]
  if (cambio.estado === 'cancelada') return [{ tipo: 'cancelar', ...(cambio.mantenerSena !== undefined ? { mantenerSena: cambio.mantenerSena } : {}) }]
  const pasos: Paso[] = []
  // Las fechas, la propiedad o el precio: la ventana de cambiar la reserva manda las tres cosas juntas.
  if (cambio.entrada && cambio.salida && cambio.unidadId) {
    pasos.push({ tipo: 'mover', cambio: { fecha: cambio.entrada, fechaHasta: cambio.salida, recursoId: cambio.unidadId, ...(cambio.precioAcordado && cambio.total !== undefined ? { precio: cambio.total } : {}) } })
    if (cambio.estado === 'confirmada' && actual.estado === 'PENDIENTE') pasos.push({ tipo: 'confirmar' })
    return pasos
  }
  // Solo el precio de un turno por hora (un premio de fidelidad): el mismo día y hora, con otro precio.
  if (cambio.precioAcordado && cambio.total !== undefined && actual.fecha !== undefined && actual.inicioMinutos !== undefined) {
    pasos.push({ tipo: 'mover', cambio: { fecha: actual.fecha, inicioMinutos: actual.inicioMinutos, precio: cambio.total, fueraDeHorario: true } })
    if (cambio.estado === 'confirmada' && actual.estado === 'PENDIENTE') pasos.push({ tipo: 'confirmar' })
    return pasos
  }
  // Un pago con su monto: se anota ese y, si alcanzó para la seña, se confirma.
  if (cambio.pago) {
    pasos.push({ tipo: 'pago', monto: cambio.pago.monto, metodo: cambio.pago.metodo })
    if (cambio.estado === 'confirmada' && (actual.estado === 'PENDIENTE' || actual.estado === 'RETENIDA')) pasos.push({ tipo: 'confirmar' })
    return pasos
  }
  let pagado = actual.pagado
  const metodo = cambio.pagoMetodo ? { metodo: cambio.pagoMetodo } : {}
  if (cambio.senaPagada && pagado < actual.sena) { pasos.push({ tipo: 'pago', monto: actual.sena - pagado, ...metodo }); pagado = actual.sena }
  if (cambio.estado === 'confirmada' && (actual.estado === 'PENDIENTE' || actual.estado === 'RETENIDA')) pasos.push({ tipo: 'confirmar' })
  // Primero se cierra y después se anota el saldo: si la API no deja cerrarla, no queda un cobro anotado que no se puede deshacer.
  if (cambio.estado === 'completada') pasos.push({ tipo: 'completar' })
  if (cambio.saldoPagado && pagado < actual.precio) pasos.push({ tipo: 'pago', monto: actual.precio - pagado, ...metodo })
  return pasos
}

/**
 * Un bloqueo de fechas de una propiedad. Ocupa lo mismo que una estadía: desde
 * la hora de entrada del primer día hasta la hora de salida del último. Así
 * quien sale ese primer día a la mañana no choca con el bloqueo, y el día
 * `hasta` queda libre para que entre otro.
 */
export function bloqueoParaApi(b: Bloqueo, propiedad: Pick<Propiedad, 'checkIn' | 'checkOut'> | undefined): CrearBloqueo {
  return {
    modulo: 'ALQUILERES',
    recursoId: b.unidadId,
    fechaDesde: b.desde,
    minutoDesde: propiedad?.checkIn ?? 14 * 60,
    fechaHasta: b.hasta,
    minutoHasta: propiedad?.checkOut ?? 10 * 60,
    motivo: b.motivo,
  }
}

/**
 * Bloquear una cancha (o una sala, un box) por día entero: el panel lo guarda
 * como [desde, hasta), con `hasta` ya libre. Sin minutos, el servidor toma de
 * las 00:00 del primer día a las 24:00 del último.
 */
export function bloqueoDeDia(b: Bloqueo): CrearBloqueo {
  const ultimo = sumarDias(b.hasta, -1)
  return { modulo: 'ALQUILERES', recursoId: b.unidadId, fechaDesde: b.desde, ...(ultimo > b.desde ? { fechaHasta: ultimo } : {}), motivo: b.motivo }
}

/** El id de la API de un bloqueo del panel (uno de todo el negocio se muestra como "<id>:<unidad>", ver mapear.ts). */
export const idDeBloqueo = (id: string) => id.split(':')[0]

/** Conectar el calendario de un aviso a una propiedad. Sin nombre, el servidor lo llama "Airbnb". */
export function calendarioParaApi(c: CalendarioExterno): ConectarCalendario {
  const nombre = c.nombre.trim()
  return { modulo: 'ALQUILERES', recursoId: c.unidadId, ...(nombre ? { nombre } : {}), url: c.url.trim() }
}

// ─── El sitio público ────────────────────────────────────────────────────────

/** Lo que un visitante completa para reservar una estadía. */
export interface PedidoSitio {
  propiedadId: string
  entrada: string
  salida: string
  nombre: string
  telefono: string
  email: string
  notas: string
  huespedes: number
  /** Un uuid por intento: si el pedido se repite (doble toque, reintento), el servidor devuelve la misma reserva. */
  clave: string
}

/** Lo que un visitante completa para reservar un turno (uno o varios seguidos) de una cancha, una sala o un box. */
export interface PedidoDeTurno {
  unidadId: string
  fecha: string
  /** La hora de inicio, en minutos desde las 00:00. */
  inicio: number
  /** Cuánto dura en total: turnos × largo del turno. */
  duracionMin: number
  extras: string[]
  nombre: string
  telefono: string
  email: string
  notas: string
  /** Un uuid por intento: si el pedido se repite (doble toque, reintento), el servidor devuelve la misma reserva. */
  clave: string
}

/** El pedido de un turno como lo recibe POST /storefront/:slug/reservas/reservar. Sin precio: lo calcula el servidor. */
export function pedidoDeTurnoDelSitio(p: PedidoDeTurno): Reservar {
  const notas = p.notas.trim()
  const email = p.email.trim()
  return {
    modulo: 'ALQUILERES',
    recursoId: p.unidadId,
    fecha: p.fecha,
    inicioMinutos: p.inicio,
    duracionMinutos: p.duracionMin,
    ...(p.extras.length ? { extras: p.extras } : {}),
    clave: p.clave,
    cliente: { nombre: p.nombre.trim(), telefono: p.telefono.trim(), ...(email ? { email } : {}) },
    ...(notas ? { notas } : {}),
    datos: { canal: 'sitio' },
  }
}

/**
 * El pedido de un visitante como lo recibe POST /storefront/:slug/reservas/reservar.
 * Sin precio: lo calcula el servidor. Cuántos vienen y por dónde llegó la
 * reserva van en su campo libre (`datos`).
 */
export function pedidoDelSitio(p: PedidoSitio): Reservar {
  const notas = p.notas.trim()
  const email = p.email.trim()
  return {
    modulo: 'ALQUILERES',
    recursoId: p.propiedadId,
    fecha: p.entrada,
    fechaHasta: p.salida,
    clave: p.clave,
    cliente: { nombre: p.nombre.trim(), telefono: p.telefono.trim(), ...(email ? { email } : {}) },
    ...(notas ? { notas } : {}),
    datos: { huespedes: p.huespedes, canal: 'sitio' },
  }
}
