// El origen de la API de reservas: lo que el panel de un negocio real lee del
// backend compartido (apps/api/src/reservas, módulo ALQUILERES), con la sesión
// del panel. Las traducciones a los tipos del panel están en mapear.ts y las
// del panel a la API, en escribir.ts.
//
// Qué trae (detalle en docs/superpowers/specs/2026-11-18-alquileres-sobre-el-backend-design.md, § 5):
// - El negocio: nombre y subdominio de /business; el modo sale del primer
//   subrubro de Alquileres (industry "alquileres", subrubros ["cabana"]).
// - Lo que se alquila: los recursos del modo (CANCHA, SALON o ALOJAMIENTO),
//   y en salones los servicios limitados a cada uno como paquetes.
// - Las reservas de medio año para atrás (Ingresos compara tres meses contra
//   los tres anteriores) y medio año para adelante (el calendario de la
//   estadía), en tramos de 90 días: la API acepta hasta 93 por pedido.
// - Los bloqueos de ese mismo rango y los clientes, que salen de las reservas.
//
// Escribe lo de la estadía por noche (escriturasDe): propiedades con su
// tarifa (temporadas, fin de semana, limpieza), reglas y seña, el alias y el
// WhatsApp para coordinarla, reservas a mano, pagos, cambios de estado, bloqueos
// y los calendarios de Airbnb (conectar, desconectar y sincronizar). Cada escritura
// le pide a la API y vuelve a cargar, así el panel muestra siempre lo que
// quedó guardado.
//
// Y lo de un negocio por hora (plan 2026-11-28-alquileres-canchas-c1): las
// canchas con el precio de su turno, los extras, el horario y la dirección,
// las reglas (cómo se arma un turno, hasta cuándo se cancela), la seña, turnos
// a mano y días bloqueados. El turno y los extras son del negocio: viven en
// la config y se copian a cada cancha. Los salones todavía no escriben.
import { useCallback, useEffect, useEffectEvent, useState } from 'react'
// panelGetBusiness y no getBusiness: getBusiness manda el token del alta (onboarding), no el de la sesión del panel.
import { panelGetBusiness } from '@/lib/api'
import { panel } from '@/lib/reservasApi/cliente'
import type { Recurso, Reserva as ReservaApi } from '@/lib/reservasApi/tipos'
import { sumarDias, type ISO } from '@/lib/reservas/fechas'
import { NEGOCIOS_DEMO, cuenta, type Bloqueo, type TipoAlquiler } from '../index'
import { conContratos } from '../contratos'
import { leerModulos } from '../modulos'
import { calendarioDeApi, clienteIdDe, clientesDeReservas, fechaArgentina, ingresoDeApi, negocioDeApi, reservaDeApi, soloPorNoche, tipoDeRecurso, tipoDeRubro } from './mapear'
import { HechoConAviso, motivoDe } from './aviso'
import { alquileresPanel, type IngresosApi, type ResumenDeGanancias, type VisitaApi } from './alquileresApi'
import type { Registro } from '../registros'
import { bloqueoDeDia, bloqueoParaApi, calendarioParaApi, cambiosDeCanchas, cambiosDePropiedades, configDeCambio, idDeBloqueo, pasosDeCambio, pedidoDeReserva, recursoDeCancha, recursoDePropiedad, type Turno } from './escribir'
import type { EscriturasDeModulos, DatosPanelAlquiler, Escrituras, Ganancias, OrigenAlquileres } from './index'

/** Cuántos días para atrás de hoy trae el panel. */
export const DIAS_ATRAS = 186
/** Y para adelante: todo lo que el sitio puede vender (la API no deja reservar a más de 365 días). Con menos, el dueño no veía esas reservas. */
export const DIAS_ADELANTE = 365
/** Cuántos días entran en un pedido del listado: la API acepta hasta 93 (MAX_DIAS_LISTADO en reservas.service.ts). */
export const DIAS_POR_PEDIDO = 90
/** Cuántas reservas por pedido: el máximo que acepta la API. Con 100, un complejo con historial eran diez pedidos por carga. */
const POR_PAGINA = 500

/** Los tramos de hasta `porTramo` días (desde y hasta incluidos) que cubren el rango. Igual que en Turnos. */
export function tramosDeFechas(desde: ISO, hasta: ISO, porTramo = DIAS_POR_PEDIDO): [ISO, ISO][] {
  const tramos: [ISO, ISO][] = []
  for (let d = desde; d <= hasta; d = sumarDias(d, porTramo)) {
    const fin = sumarDias(d, porTramo - 1)
    tramos.push([d, fin < hasta ? fin : hasta])
  }
  return tramos
}

/** Cuántos tramos se piden a la vez: uno por uno, abrir el panel tardaba nueve segundos. */
const TRAMOS_A_LA_VEZ = 4

/**
 * Las reservas de Alquileres entre dos fechas (incluidas), todas las páginas
 * de cada tramo. Los tramos van de a cuatro; las páginas de un tramo, una
 * después de la otra (hay que ver cuántas trajo). Son los mismos pedidos que
 * uno por uno: el tope de la API es por minuto, no por cuántos van juntos.
 */
export async function reservasEntre(desde: ISO, hasta: ISO): Promise<ReservaApi[]> {
  const tramos = tramosDeFechas(desde, hasta)
  const porTramo: ReservaApi[][] = tramos.map(() => [])
  let sigue = 0
  const traerTramos = async () => {
    while (sigue < tramos.length) {
      const i = sigue++
      const [d, h] = tramos[i]
      for (let page = 1; ; page++) {
        const p = await panel.agenda({ modulo: 'ALQUILERES', desde: d, hasta: h, page, limit: POR_PAGINA })
        porTramo[i].push(...p.data)
        if (p.data.length < POR_PAGINA || porTramo[i].length >= p.total) break
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(TRAMOS_A_LA_VEZ, tramos.length) }, traerTramos))
  return porTramo.flat()
}

/** Si la API todavía no tiene la ruta (un 404: el front se despliega unos minutos antes), `otro`. Cualquier otra falla se ve. */
const siExiste = <T, O>(pedido: Promise<T>, otro: O): Promise<T | O> => pedido.catch((e: unknown) => { if ((e as { status?: number } | null)?.status === 404) return otro; throw e })

/** Lo que trae una carga: lo que el panel dibuja y, para escribir, las reservas tal como las tiene la API. */
export type CargaApi = Pick<DatosPanelAlquiler, 'tipo' | 'negocio' | 'reservas' | 'clientes' | 'registros' | 'historial'> & {
  reservasApi: ReservaApi[]
  /** Lo que se alquila hoy (los recursos activos del modo), tal como los tiene la API: de ahí se sabe si una cancha quedó con el turno de antes. */
  recursosApi: Recurso[]
  /** El campo libre de la config, tal como está guardado: al escribir se conserva lo que el panel no toca. */
  datosConfig: Record<string, unknown> | null
  /** Lo importado de Airbnb, en resumen. null si el negocio no es de estadía o la API todavía no tiene esa ruta. */
  resumenDeGanancias: ResumenDeGanancias | null
}

/** Lo que trae la API, sin traducir: con esto el panel se arma, y se vuelve a armar sin pedir nada cuando cambia una reserva. */
export interface Crudo {
  hoy: ISO
  tipo: TipoAlquiler
  rubro: string
  negocio: Awaited<ReturnType<typeof panelGetBusiness>>
  config: NonNullable<Awaited<ReturnType<typeof panel.config>>>
  recursosTodos: Recurso[]
  servicios: Awaited<ReturnType<typeof panel.servicios>>
  bloqueos: Awaited<ReturnType<typeof panel.bloqueos>>
  reservasApi: ReservaApi[]
  calendarios: Awaited<ReturnType<typeof panel.calendarios>>
  ganancias: IngresosApi | null
  /** null: la API todavía no tiene los módulos. */
  registros?: Registro[] | null
  visitas?: VisitaApi[]
}

/**
 * Todo lo que el panel necesita del negocio con sesión, como lo da la API. Sin config de Alquileres, el
 * negocio todavía no lo usa.
 *
 * `reservasYaTraidas`: las reservas que el panel ya tiene, para no volver a pedirlas cuando lo que se acaba
 * de guardar no las toca (la config, lo que se alquila, un bloqueo). Cada carga completa son varios pedidos y
 * la API corta a los 60 por minuto: guardando tres o cuatro cosas seguidas el panel se quedaba sin poder recargar.
 */
export async function traerCrudo(hoy: ISO, reservasYaTraidas?: ReservaApi[]): Promise<Crudo> {
  const desde = sumarDias(hoy, -DIAS_ATRAS)
  const hasta = sumarDias(hoy, DIAS_ADELANTE)
  // Todo sale junto. Lo que depende de otra cosa espera solo eso: las ganancias, saber que es de estadía; las visitas, los módulos prendidos.
  const pedidoNegocio = panelGetBusiness(), pedidoConfig = panel.config('ALQUILERES'), pedidoRegistros = siExiste(alquileresPanel.registros(), null)
  const [negocio, config, registros, recursosTodos, servicios, bloqueos, reservasApi, calendarios, ganancias, visitas] = await Promise.all([
    pedidoNegocio,
    pedidoConfig,
    pedidoRegistros,
    // Con los desactivados: sus reservas (las pasadas y las que siguen en pie) no desaparecen del panel.
    panel.recursos('ALQUILERES', true),
    panel.servicios('ALQUILERES'),
    panel.bloqueos('ALQUILERES', desde, hasta),
    reservasYaTraidas ? Promise.resolve(reservasYaTraidas) : reservasEntre(desde, hasta),
    siExiste(panel.calendarios('ALQUILERES'), []),
    // Las ganancias de Airbnb son solo de la estadía.
    pedidoNegocio.then((n): Promise<IngresosApi | null> | null => (tipoDeRubro(n.subrubros).tipo === 'estadia' ? siExiste(alquileresPanel.ingresos(desde, hasta), null) : null)),
    // Las visitas de dos años, solo si se usan. Sin la ruta, se cuenta con las reservas que hay.
    Promise.all([pedidoConfig, pedidoRegistros]).then(([c, r]) => {
      const prendidos = leerModulos((c?.datos?.alquileres as { modulos?: unknown } | undefined)?.modulos)
      return r && (prendidos.fidelidad || prendidos.faltas) ? siExiste(alquileresPanel.visitas(), []) : []
    }),
  ])
  if (!config) throw new Error('Este negocio todavía no tiene Alquileres configurado.')
  const { tipo, rubro } = tipoDeRubro(negocio.subrubros)
  return { hoy, tipo, rubro, negocio, config, recursosTodos, servicios, bloqueos, reservasApi, calendarios, ganancias, registros, visitas }
}

/** Lo que el panel dibuja, armado con lo que trajo la API. Puro: no pide nada. */
export function armarCarga(c: Crudo): CargaApi {
  const { tipo, rubro, negocio, config, recursosTodos, servicios, bloqueos, calendarios, ganancias, hoy } = c
  // Lo que se alquila hoy: solo los activos del modo.
  const recursos = recursosTodos.filter(r => r.activo && r.tipo === tipoDeRecurso(tipo))
  const porId = new Map(recursosTodos.map(r => [r.id, r]))
  // Las reservas del modo, también las de un recurso desactivado o borrado (que ya no viene en la lista).
  const delModo = c.reservasApi.filter(r => { const rec = porId.get(r.recursoId); return !rec || rec.tipo === tipoDeRecurso(tipo) })
  const armado = negocioDeApi({
    tipo, rubro, config, recursos, servicios, bloqueos,
    negocio: { nombre: negocio.name, slug: negocio.subdomain, descripcion: negocio.description },
  })
  return {
    tipo,
    negocio: conContratos({
      ...armado, propiedades: armado.propiedades.map(soloPorNoche), calendariosExternos: calendarios.map(x => calendarioDeApi(x, hoy)),
      ...(tipo === 'estadia' ? { ingresosExternos: (ganancias?.filas ?? []).map(ingresoDeApi) } : {}),
    }, c.registros ?? null, hoy),
    reservas: delModo.map(r => reservaDeApi(r, tipo)).filter(r => r !== null),
    clientes: clientesDeReservas(delModo),
    registros: c.registros ?? null,
    historial: (c.visitas ?? []).map(v => ({ id: v.id, clienteId: clienteIdDe(v), nombre: v.clienteNombre, telefono: v.clienteTelefono ?? '', fecha: v.fecha, noches: v.noches, que: v.falto ? 'falto' as const : 'vino' as const })),
    reservasApi: delModo,
    recursosApi: recursos,
    datosConfig: config.datos ?? null,
    resumenDeGanancias: ganancias?.resumen ?? null,
  }
}

/** Todo lo que el panel necesita del negocio con sesión: lo trae y lo arma. */
export const cargarApi = async (hoy: ISO, reservasYaTraidas?: ReservaApi[]): Promise<CargaApi> => armarCarga(await traerCrudo(hoy, reservasYaTraidas))

/** Las reservas que ya había, con las que cambiaron reemplazadas por su id y las nuevas al final. */
export function conReservas(antes: ReservaApi[], cambiadas: ReservaApi[]): ReservaApi[] {
  if (cambiadas.length === 0) return antes
  const porId = new Map(cambiadas.map(r => [r.id, r]))
  const vistas = new Set<string>()
  const lista = antes.map(r => { const nueva = porId.get(r.id); if (nueva) vistas.add(r.id); return nueva ?? r })
  return [...lista, ...cambiadas.filter(r => !vistas.has(r.id))]
}

/** Cada cuánto, como mucho, el panel deja pasar sin volver a pedir las reservas: así entra lo que se reservó por otro lado (el sitio). */
const RESERVAS_FRESCAS_MS = 2 * 60 * 1000

/**
 * Qué se vuelve a pedir después de una escritura:
 * - `completa`: todo. Cuando no se sabe qué cambió, o la última carga completa ya es vieja.
 * - `sin-reservas`: todo menos las reservas (la config, lo que se alquila, un bloqueo no las tocan).
 * - `local`: nada. Cambió una reserva de un negocio por hora y la API ya la devolvió: se cambia en el lugar.
 *   En un alojamiento se pide lo demás igual, porque los cruces con Airbnb dependen de las reservas.
 */
export function modoDeRecarga(o: Parameters<Traer>[0], tipo: TipoAlquiler | null, msDesdeLaCompleta: number): 'completa' | 'sin-reservas' | 'local' {
  if (o?.registros && tipo !== null) return 'local'
  if (!o || (!o.sinReservas && !o.reservas) || tipo === null || msDesdeLaCompleta > RESERVAS_FRESCAS_MS) return 'completa'
  return o.reservas && tipo !== 'estadia' ? 'local' : 'sin-reservas'
}

const SOLO_ESTADIA = 'Los calendarios de Airbnb son de los alojamientos por noche.'
const SIN_SALONES = 'Por ahora el panel no guarda salones.'
const NO_SE_GUARDA = 'Esto todavía no se guarda en el panel.'
/** Un pago del que no se dijo el medio. */
const METODO = 'OTRO' as const

/**
 * Volver a traer el panel después de una escritura que YA se hizo. Si eso falla (se cortó la conexión justo
 * ahí), lo escrito sigue guardado: no es "No se pudo guardar", y reintentar podría hacerlo dos veces. Se dice
 * lo que pasó, con `titulo` y `detalle` si la escritura tiene algo propio que contar.
 */
async function traerDeNuevo(recargar: () => Promise<void>, titulo = 'Se guardó, pero no pudimos actualizar la pantalla', detalle = 'Recargá la página para ver cómo quedó.'): Promise<void> {
  try {
    await recargar()
  } catch {
    throw new HechoConAviso(titulo, detalle)
  }
}

/** Si una cancha, como está guardada, tiene ese turno y esos extras. */
function alDia(r: Recurso, turno: Turno, extras: unknown, reglasPrecio: unknown): boolean {
  const datos = r.datos && typeof r.datos === 'object' ? (r.datos as Record<string, unknown>) : {}
  return r.duracionMinutos === turno.duracionMin && r.pasoMinutos === turno.pasoMin && r.maximoSeguidos === turno.maxFranjas
    && JSON.stringify(datos.extras ?? []) === JSON.stringify(extras) && JSON.stringify(datos.reglasPrecio ?? []) === JSON.stringify(reglasPrecio)
}

/**
 * Las canchas que no tienen el turno o los extras del negocio. El turno y los extras son del negocio y se
 * copian a cada cancha (el motor los quiere ahí): si un guardado falla por la mitad, algunas quedan con los
 * de antes, y en esas el servidor rechaza un turno del largo nuevo o no cobra un extra nuevo. Cualquier
 * guardado las termina de reescribir (configurarCanchas), y el panel lo avisa mientras haya alguna.
 */
export function canchasDesfasadas(d: Pick<CargaApi, 'tipo' | 'negocio' | 'recursosApi'>): string[] {
  if (d.tipo !== 'cancha') return []
  const n = d.negocio
  return d.recursosApi.filter(r => !alDia(r, { duracionMin: n.duracionMin, pasoMin: n.pasoMin, maxFranjas: n.maxFranjas }, n.extras, n.reglasPrecio)).map(r => r.id)
}

/**
 * Si al volver a la pestaña del panel conviene traer todo de nuevo: con la pestaña a la vista, el panel ya
 * cargado y la última carga completa más vieja que la vara de `modoDeRecarga`. Así una reserva que entró por
 * el sitio aparece en la agenda sin que el dueño tenga que recargar la página.
 */
export const hayQueRefrescar = (visible: boolean, msDesdeLaCompleta: number, cargado: boolean): boolean =>
  visible && cargado && msDesdeLaCompleta > RESERVAS_FRESCAS_MS

/**
 * Volver a traer el panel después de escribir. Sin opciones, todo.
 * - `sinReservas`: lo guardado no toca las reservas, así que no se vuelven a pedir.
 * - `reservas`: las reservas que esta escritura cambió, como las devolvió la API: se cambian en el lugar.
 * - `registros`: cómo queda lo anotado en los módulos: se cambia en el lugar y no se pide nada.
 * - `sinRemontar`: no se guardó nada (el refresco al volver a la pestaña): los formularios no se vuelven a
 *   montar, así lo que el dueño está escribiendo no se pierde.
 */
export type Traer = (o?: { sinReservas?: boolean; reservas?: ReservaApi[]; sinRemontar?: boolean; registros?: (antes: Registro[]) => Registro[] }) => Promise<void>

/**
 * Lo que decide qué se vuelve a pedir después de cada escritura y qué se aplica cuando llega. Vive afuera del
 * hook para poder probarlo. Cuida dos cosas:
 * - Una recarga vieja que llega tarde no pisa lo que se aplicó después (cada una tiene su turno; vale la última).
 * - Los formularios se vuelven a montar (`remontar`) solo si hubo una escritura: con una cancha recién creada
 *   hace falta, para que tome el id que le puso la API; con el refresco silencioso no, para no borrar lo tipeado.
 *   Si una recarga que lo pedía queda tapada por otra, la que se aplica lo hace igual.
 */
export function crearRecargador(d: { traer: (reservasYaTraidas?: ReservaApi[]) => Promise<Crudo>; ahora: () => number; aplicar: (c: Crudo, o: { remontar: boolean }) => void }) {
  let crudo: Crudo | null = null
  let ultimaCompleta = 0
  let turno = 0
  let enCurso = 0
  let faltaRemontar = false
  const recargar: Traer = async o => {
    const mio = ++turno
    if (!o?.sinRemontar) faltaRemontar = true
    enCurso++
    try {
      const antes = crudo
      const modo = modoDeRecarga(o, antes?.tipo ?? null, d.ahora() - ultimaCompleta)
      let nuevo: Crudo
      if (modo === 'completa' || !antes) {
        nuevo = await d.traer()
        if (mio !== turno) return
        ultimaCompleta = d.ahora()
      } else {
        const reservas = conReservas(antes.reservasApi, o?.reservas ?? [])
        nuevo = modo === 'local' ? { ...antes, reservasApi: reservas, ...(o?.registros ? { registros: o.registros(antes.registros ?? []) } : {}) } : await d.traer(reservas)
        if (mio !== turno) return
      }
      crudo = nuevo
      const remontar = faltaRemontar
      faltaRemontar = false
      d.aplicar(nuevo, { remontar })
    } finally {
      enCurso--
    }
  }
  return {
    /** Llegó la primera carga. */
    empezar(c: Crudo) { crudo = c; ultimaCompleta = d.ahora() },
    recargar,
    estado: () => ({ cargado: crudo !== null, msDesdeLaCompleta: d.ahora() - ultimaCompleta, ocupado: enCurso > 0 }),
  }
}

/**
 * Varias escrituras seguidas que forman un solo "guardar". Si falla la primera,
 * es un rechazo común (no se guardó nada). Si falla una después de que otra ya
 * salió bien, se vuelve a traer el panel (así el formulario se monta de nuevo
 * con lo que quedó guardado: una cancha recién creada ya tiene su id de la API,
 * y volver a guardar no la duplica) y se avisa que se guardó una parte.
 */
function enOrden(traer: Traer) {
  let hechas = 0
  return {
    get hizoAlgo() { return hechas > 0 },
    async correr<T>(escritura: () => Promise<T>): Promise<T> {
      try {
        const r = await escritura()
        hechas++
        return r
      } catch (e) {
        if (hechas === 0) throw e
        const motivo = motivoDe(e, 'Algo no se pudo guardar.')
        // Lo guardado sigue guardado aunque no se pueda volver a traer. Pero sin volver a traer, el formulario
        // sigue con lo nuevo sin su id de la API: ahí lo que hay que hacer es recargar, no volver a guardar.
        const trajo = await traer().then(() => true, () => false)
        throw new HechoConAviso('Se guardó una parte', trajo
          ? `${motivo} Revisá cómo quedó y volvé a guardar lo que falte.`
          : `${motivo} No pudimos actualizar la pantalla: recargá la página antes de volver a guardar, así no se duplica lo que ya entró.`)
      }
    },
  }
}

/**
 * Las escrituras del panel sobre la API, para lo ya cargado en `d`: un
 * alojamiento por noche o lo que se alquila por hora (los salones todavía no).
 * Cada una termina recargando. Si la API rechaza algo, la promesa falla con su
 * mensaje (en castellano, listo para mostrar) y no se recarga. Si se guardó y
 * lo que falla es volver a traer, o se guardó solo una parte, falla con un
 * HechoConAviso (ver traerDeNuevo y enOrden).
 */
export function escriturasDe(d: CargaApi, traer: Traer): Escrituras & Required<Pick<DatosPanelAlquiler, 'agregarBloqueos' | 'quitarBloqueos'>> {
  // Después de tocar una reserva se trae todo de nuevo; después de lo demás, todo menos las reservas.
  const recargar = () => traerDeNuevo(() => traer())
  const recargarSinReservas = () => traerDeNuevo(() => traer({ sinReservas: true }))
  // Después de tocar una reserva: con la que devolvió la API alcanza. Si no devolvió ninguna, se trae todo.
  const recargarCon = (reservas: (ReservaApi | null | undefined)[]) => {
    const cambiadas = reservas.filter((r): r is ReservaApi => !!r)
    return cambiadas.length ? traerDeNuevo(() => traer({ reservas: cambiadas })) : recargar()
  }
  const sinSalones = () => { if (d.tipo === 'bloque') throw new Error(SIN_SALONES) }
  const soloEstadia = () => { if (d.tipo !== 'estadia') throw new Error(SOLO_ESTADIA) }
  /** Un bloqueo como lo quiere la API: en la estadía, de la hora de entrada a la de salida; por hora, el día entero. */
  const bloqueo = (b: Bloqueo) => (d.tipo === 'estadia' ? bloqueoParaApi(b, d.negocio.propiedades.find(p => p.id === b.unidadId)) : bloqueoDeDia(b))

  /** Guardar en un negocio por hora: primero la config (donde viven el turno y los extras), después las canchas. */
  const configurarCanchas = async (cambio: Parameters<Escrituras['configurar']>[1], w: ReturnType<typeof enOrden>): Promise<boolean> => {
    const n = d.negocio
    const config = configDeCambio(cambio, { negocio: n, datos: d.datosConfig })
    if (config) await w.correr(() => panel.guardarConfig(config))
    const turno: Turno = { duracionMin: cambio.duracionMin ?? n.duracionMin, pasoMin: cambio.pasoMin ?? n.pasoMin, maxFranjas: cambio.maxFranjas ?? n.maxFranjas }
    const extras = cambio.extras ?? n.extras
    const reglasPrecio = cambio.reglasPrecio ?? n.reglasPrecio
    // Se reescriben las que cambiaron en el formulario y las que, como están guardadas, no tienen el turno y
    // los extras que valen: todas si eso es lo que cambió (el precio del turno depende de su largo, y el motor
    // saca de cada cancha el precio de un extra), y las que quedaron atrás si un guardado anterior falló por la
    // mitad. Así volver a guardar siempre termina lo que faltaba.
    const lista = cambio.unidades ?? n.unidades
    const c = cambiosDeCanchas(n.unidades, lista)
    const orden = (id: string) => lista.findIndex(u => u.id === id)
    const guardada = new Map(d.recursosApi.map(r => [r.id, r]))
    const cambiaron = new Set(c.editar.map(u => u.id))
    const nuevas = new Set(c.crear.map(u => u.id))
    const aEditar = lista.filter(u => { const r = guardada.get(u.id); return !nuevas.has(u.id) && (cambiaron.has(u.id) || (!!r && !alDia(r, turno, extras, reglasPrecio))) })
    for (const u of c.crear) await w.correr(() => panel.crearRecurso(recursoDeCancha(u, orden(u.id), turno, extras, reglasPrecio)))
    for (const u of aEditar) await w.correr(() => panel.editarRecurso(u.id, recursoDeCancha(u, orden(u.id), turno, extras, reglasPrecio)))
    for (const id of c.borrar) await w.correr(() => panel.borrarRecurso(id))
    return !!config || !!cambio.unidades || aEditar.length > 0
  }

  const configurarEstadia = async (cambio: Parameters<Escrituras['configurar']>[1], w: ReturnType<typeof enOrden>): Promise<boolean> => {
    let hizoAlgo = false
    const nuevas = cambio.propiedades
    if (nuevas) {
      const c = cambiosDePropiedades(d.negocio.propiedades, nuevas)
      const orden = (id: string) => nuevas.findIndex(p => p.id === id)
      for (const p of c.crear) await w.correr(() => panel.crearRecurso(recursoDePropiedad(p, orden(p.id))))
      for (const p of c.editar) await w.correr(() => panel.editarRecurso(p.id, recursoDePropiedad(p, orden(p.id))))
      for (const id of c.borrar) await w.correr(() => panel.borrarRecurso(id))
      hizoAlgo = true
    }
    const config = configDeCambio(cambio, { negocio: d.negocio, datos: d.datosConfig })
    if (config) { await w.correr(() => panel.guardarConfig(config)); hizoAlgo = true }
    return hizoAlgo
  }

  return {
    configurar: async (_tipo, cambio) => {
      sinSalones()
      const w = enOrden(traer)
      const hizoAlgo = d.tipo === 'cancha' ? await configurarCanchas(cambio, w) : await configurarEstadia(cambio, w)
      if (!hizoAlgo) throw new Error(NO_SE_GUARDA)
      await recargarSinReservas()
    },
    reservar: async (_tipo, r, cliente) => {
      sinSalones()
      if (!cliente) throw new Error('Elegí a quién es la reserva.')
      const w = enOrden(traer)
      const creada = await w.correr(() => panel.crear(pedidoDeReserva(r, cliente, d.tipo)))
      // "Ya pagó la seña": la seña la calcula el servidor; se anota esa.
      const pagada = r.senaPagada && creada.sena > 0 ? await w.correr(() => panel.pago(creada.id, { monto: creada.sena, metodo: r.pagoMetodo ?? METODO })) : null
      await recargarCon([pagada ?? creada])
    },
    cambiarReserva: async (id, cambio) => {
      const actual = d.reservasApi.find(x => x.id === id)
      if (!actual) throw new Error('Esa reserva ya no está. Recargá la página.')
      // Si el pago entra y el paso siguiente falla, se recarga: reintentar con lo viejo anotaría el pago dos veces.
      const w = enOrden(traer)
      // La reserva como va quedando: cada paso la devuelve entera.
      let quedo: ReservaApi | null = null
      let promovida: ReservaApi | null = null
      for (const paso of pasosDeCambio(actual, cambio)) {
        if (paso.tipo === 'pago') quedo = (await w.correr(() => panel.pago(id, { monto: paso.monto, metodo: paso.metodo ?? METODO }))) ?? quedo
        else if (paso.tipo === 'mover') quedo = (await w.correr(() => panel.reprogramar(id, { ...paso.cambio, version: actual.version }))) ?? quedo
        else if (paso.tipo === 'confirmar') quedo = (await w.correr(() => panel.confirmar(id))) ?? quedo
        else if (paso.tipo === 'ausente') quedo = (await w.correr(() => panel.ausente(id))) ?? quedo
        else if (paso.tipo === 'completar') quedo = (await w.correr(() => panel.completar(id))) ?? quedo
        else {
          // Al cancelar, la API devuelve en `sena` qué pasó con la seña (devuelta, perdida), no cuánto era:
          // se conserva el monto que ya se tenía. Y si alguien de la lista de espera tomó el lugar, viene aparte.
          const cancelada = await w.correr(() => panel.cancelar(id, paso.mantenerSena !== undefined ? { mantenerSena: paso.mantenerSena } : {}))
          if (cancelada) {
            const { sena: _queSePasoConLaSena, promovida: paso2, ...resto } = cancelada
            void _queSePasoConLaSena
            quedo = { ...actual, ...resto }
            promovida = paso2 ?? null
          }
        }
      }
      await recargarCon([quedo, promovida])
    },
    agregarBloqueo: async (_tipo, b) => {
      sinSalones()
      await panel.crearBloqueo(bloqueo(b))
      await recargarSinReservas()
    },
    // Varios de una (un día en todas las canchas): un pedido por cada uno y una sola recarga.
    agregarBloqueos: async (_tipo, bs) => {
      sinSalones()
      const w = enOrden(traer)
      for (const b of bs) await w.correr(() => panel.crearBloqueo(bloqueo(b)))
      await recargarSinReservas()
    },
    quitarBloqueo: async (_tipo, id) => {
      await panel.borrarBloqueo(idDeBloqueo(id))
      await recargarSinReservas()
    },
    // Varios de una. Un bloqueo de todo el negocio se muestra una vez por unidad ("<id>:<unidad>"): se borra una sola vez.
    quitarBloqueos: async (_tipo, ids) => {
      const w = enOrden(traer)
      for (const id of [...new Set(ids.map(idDeBloqueo))]) await w.correr(() => panel.borrarBloqueo(id))
      await recargarSinReservas()
    },
    // Los bloqueos no viajan: los arma el servidor al bajar el calendario.
    agregarCalendario: async (_tipo, c) => {
      soloEstadia()
      const conectado = await panel.conectarCalendario(calendarioParaApi(c))
      await recargar()
      // Conectarlo y poder bajarlo son dos cosas: si Airbnb no lo dejó bajar, no bloquea nada todavía.
      // No se festeja: el calendario queda a la vista con su error, y se dice.
      if (conectado.ultimoError) throw new HechoConAviso('Quedó conectado, pero todavía no se pudo bajar', `${conectado.ultimoError} Probá con “Sincronizar ahora” en un rato.`)
    },
    quitarCalendario: async (_tipo, id) => {
      await panel.desconectarCalendario(id)
      await recargar()
    },
    sincronizarCalendario: async (_tipo, id) => {
      const quedo = await panel.sincronizarCalendario(id)
      await recargar()
      // Pedir que lo baje y que lo haya bajado son dos cosas: si falló, no se dice "sincronizado".
      if (quedo?.ultimoError) throw new HechoConAviso('No se pudo bajar el calendario', `${quedo.ultimoError} Lo que ya estaba bloqueado sigue bloqueado.`)
    },
  }
}

/**
 * Importar las ganancias de Airbnb, para lo ya cargado en `d`. Solo en un
 * alojamiento y con una API que ya tenga esas rutas; si no, undefined y la
 * pantalla no lo ofrece. Importar y borrar terminan recargando.
 */
export function gananciasDe(d: CargaApi, recargar: () => Promise<void>): Ganancias | undefined {
  if (d.tipo !== 'estadia' || !d.resumenDeGanancias) return undefined
  return {
    resumen: d.resumenDeGanancias,
    vistaPrevia: texto => alquileresPanel.vistaPreviaDeAirbnb(texto),
    importar: async (texto, avisos) => {
      const r = await alquileresPanel.importarDeAirbnb(texto, avisos)
      await traerDeNuevo(recargar, 'Ganancias importadas', `${cuenta(r.creadas, 'estadía nueva', 'estadías nuevas')}, ${cuenta(r.actualizadas, 'actualizada', 'actualizadas')}. No pudimos actualizar la pantalla: recargá la página para verlas.`)
      return r
    },
    borrar: async () => {
      await alquileresPanel.borrarLoDeAirbnb()
      await traerDeNuevo(recargar, 'Se borró lo importado de Airbnb', 'No pudimos actualizar la pantalla: recargá la página.')
    },
    borrarAviso: async nombre => {
      await alquileresPanel.borrarAvisoDeAirbnb(nombre)
      await traerDeNuevo(recargar, 'Se borró lo importado de ese aviso', 'No pudimos actualizar la pantalla: recargá la página.')
    },
  }
}

/** Lo que escriben los módulos. Un registro que cambió se reemplaza en el lugar; una serie toca reservas y trae todo. */
export function modulosDe(traer: Traer): EscriturasDeModulos {
  const poner = (r: Registro) => traerDeNuevo(() => traer({ sinRemontar: true, registros: l => (l.some(x => x.id === r.id) ? l.map(x => (x.id === r.id ? r : x)) : [...l, r]) }))
  return {
    crear: async r => poner(await alquileresPanel.crearRegistro(r)),
    cambiar: async (r, c) => poner(await alquileresPanel.cambiarRegistro(r.id, { ...c, version: r.version })),
    borrar: async r => {
      await alquileresPanel.borrarRegistro(r.id)
      await traerDeNuevo(() => traer({ sinRemontar: true, registros: l => l.filter(x => x.id !== r.id) }))
    },
    crearSerie: async s => { await alquileresPanel.crearSerie(s); await traerDeNuevo(() => traer({ sinRemontar: true })) },
    terminarSerie: async r => { await alquileresPanel.terminarSerie(r.id); await traerDeNuevo(() => traer({ sinRemontar: true })) },
  }
}

/** Mientras llega lo de verdad, el panel muestra su silueta: lo de abajo no se ve, solo le da forma. */
const VACIO: CargaApi = { tipo: 'cancha', negocio: { ...NEGOCIOS_DEMO.cancha, nombre: '', unidades: [], salones: [], propiedades: [], bloqueos: [], equipo: [] }, reservas: [], clientes: [], registros: null, reservasApi: [], recursosApi: [], datosConfig: null, resumenDeGanancias: null }

const hoyReal = () => fechaArgentina(new Date().toISOString())
const mensajeDe = (e: unknown) => (e instanceof Error && e.message ? e.message : 'No pudimos traer los datos del panel.')

export const origenApi: OrigenAlquileres = {
  tipo: 'api',
  useDatos() {
    const [estado, setEstado] = useState<{ datos: CargaApi | null; error: string | null }>({ datos: null, error: null })
    const [intento, setIntento] = useState(0)
    const cargar = useEffectEvent(() => traerCrudo(hoyReal()))
    // Después de escribir se trae de nuevo sin pasar por la silueta (lo que hay sigue a la vista), y solo lo
    // que hace falta. `version` sube cuando los formularios tienen que volver a montarse con lo guardado.
    const [version, setVersion] = useState(0)
    const [recargador] = useState(() => crearRecargador({
      traer: reservas => traerCrudo(hoyReal(), reservas),
      ahora: () => Date.now(),
      aplicar: (c, o) => { setEstado({ datos: armarCarga(c), error: null }); if (o.remontar) setVersion(v => v + 1) },
    }))
    useEffect(() => {
      let vivo = true
      cargar().then(
        c => { if (vivo) { recargador.empezar(c); setEstado({ datos: armarCarga(c), error: null }) } },
        (e: unknown) => { if (vivo) setEstado({ datos: null, error: mensajeDe(e) }) },
      )
      return () => { vivo = false }
    }, [intento, recargador])
    const reintentar = useCallback(() => { setEstado({ datos: null, error: null }); setIntento(n => n + 1) }, [])
    const recargar = recargador.recargar
    // Al volver a la pestaña después de un rato: se trae todo de nuevo, sin silueta y sin volver a montar los
    // formularios (lo que el dueño esté escribiendo queda). Si ya hay una recarga en curso, no hace falta. Si
    // falla, queda lo que había.
    const alVolver = useEffectEvent(() => {
      const e = recargador.estado()
      if (!e.ocupado && hayQueRefrescar(document.visibilityState === 'visible', e.msDesdeLaCompleta, e.cargado)) void recargar({ sinRemontar: true }).catch(() => undefined)
    })
    useEffect(() => {
      const escuchar = () => alVolver()
      document.addEventListener('visibilitychange', escuchar)
      return () => document.removeEventListener('visibilitychange', escuchar)
    }, [])
    const datos = estado.datos ?? VACIO
    return {
      tipo: datos.tipo, negocio: datos.negocio, reservas: datos.reservas, clientes: datos.clientes, registros: datos.registros, historial: datos.historial, modulos: modulosDe(recargar),
      listo: estado.datos !== null, error: estado.error, reintentar, soloLectura: false, version,
      ...escriturasDe(datos, recargar),
      ganancias: gananciasDe(datos, recargar),
      canchasPendientes: canchasDesfasadas(datos).length,
    }
  },
}
