// El origen de la API de reservas: lo que el panel de un negocio real lee del
// backend compartido (apps/api/src/reservas, módulo TURNOS), con la sesión del
// panel. Las traducciones a los tipos del panel están en mapear.ts.
//
// Qué trae y qué todavía no (detalle en la entrada "mapa-de-turnos-sobre-el-
// backend" de Auditoría):
// - Catálogo: las agendas son los recursos PROFESIONAL (rubros por
//   profesional) o ESPACIO (por sala o cabina), y los servicios, con los
//   pausados (inactivos) incluidos. Los servicios también se guardan acá
//   (crear, editar, pausar y borrar, 19/11).
// - Agenda: el horario del negocio sale de la config de Turnos y los turnos de
//   las reservas de dos meses para atrás y dos para adelante, lo mismo que mira
//   el panel (Ganancias del mes pasado, historial de cada cliente).
//   Los feriados, las vacaciones y los bloqueos salen de /reservas/bloqueos y
//   se descuentan del horario de cada agenda.
// - Resumen: los indicadores de hoy y de la semana salen de /reservas/resumen.
// - Ganancias: lo atendido y lo cobrado de cada período, también de /reservas/resumen.
// - Clientes: de /reservas/clientes, una persona por ficha, teléfono o email,
//   con todo su historial (visitas, última visita, lo gastado); la ficha trae
//   sus turnos de /reservas/clientes/historial. Una API anterior no los tiene:
//   entonces salen de las reservas de la ventana. La obra social no está.
// - Equipo: cada profesional es una persona con el rol de fábrica
//   "Profesional". La API no guarda roles propios de Turnos, ni cómo cobra cada
//   uno, ni quién es el dueño: hasta que se decida dónde viven, el equipo de la
//   API es solo quien atiende. Lo que el panel guarda del equipo (y los pagos
//   registrados en Ganancias) va en `datos` de la config.
import { claveDeIntento, panel } from '@/lib/reservasApi/cliente'
import { panelTurnos } from '@/lib/reservasApi/turnos'
import { CORTESIA_VENTANA_PAGO_DIAS } from '@/lib/cortesia'
import { avanzadoIncluido, avanzadoPorPlan, preciosDelAvanzado, PRECIOS_TURNOS_POR_DEFECTO } from '@/modules/turnos/datos/planes'
import { crearPlantillaRecordatorio, crearPlantillaVolver, getPlantillaRecordatorio, getPlantillaVolver, panelGetResultadosDelAvanzado, panelGetSubscription, panelUploadStorefrontImage } from '@/lib/api'
import { avanzadoDeDatos } from '@/modules/turnos/datos/avanzado'
import { entraEnDatos, leerCatalogo } from '@/modules/turnos/datos/catalogo'
import type { Bloqueo, ClienteReservas, Reserva } from '@/lib/reservasApi/tipos'
import { sumarDias, type ISO } from '@/lib/reservas/fechas'
import type { Cliente, Recurso, RubroTurnos } from '@/modules/turnos/datos'
import type { Semana } from '@/modules/turnos/horario'
import type { ServicioBase, TurnoAgenda } from '@/modules/turnos/datos/agenda'
import { rolesDe, sumarPago, type Persona, type Rol } from '@/modules/turnos/datos/equipo'
import { cobrosDeApi, indicadoresDeApi } from '@/modules/turnos/datos/resumen'
import {
  ahoraArgentina, bloqueoDeVacaciones, bloqueosDeDia, cerradosPorDia, claveDeDia, claveDeVacaciones, clientesDeApi, clientesDeReservas, type Unidos, configDeReglas, diasCerradosDeBloqueos, horarioDeSemana,
  bloqueosDeCierre, cierresDeBloqueos, cobrosDeHistorial, enEsperaDeApi, historialDeApi, pasosDeHistorial, porDia, recortarHorario, recursoDeApi, turnoDeApi, recursoParaApi, reglasDeConfig, rolIdDeApi, semanaDeHorario, servicioDeApi, servicioParaApi, tipoDeAgenda,
} from './mapear'
import type { DatosPanel, FuenteAgenda, OrigenTurnos } from './index'
import { aparienciaApi, negocioApi } from './negocioApi'
import { cuentasApi } from './cuentasApi'
import { conCambios, extrasDeDatos, leerDatos } from './datosConfig'

/** Cuántos días para cada lado de hoy trae la agenda: los mismos que arma el panel. */
export const VENTANA_DIAS = 62
/** El máximo que acepta la API. De a 100 y una tras otra, una barbería con 900 turnos tardaba 12 segundos en abrir (31/12). */
const POR_PAGINA = 500

/** El horario del negocio, de la config de Turnos. Sin config, el negocio todavía no usa Turnos. */
export async function semanaApi(): Promise<Semana> {
  return semanaDeHorario((await configApi()).horario)
}

/** La config de Turnos; sin config, el negocio todavía no usa Turnos. */
export async function configApi() {
  const config = await panel.config('TURNOS')
  if (!config) throw new Error('Este negocio todavía no tiene Turnos configurado.')
  return config
}

/** Catálogo: las agendas del modo del rubro (con su horario propio) y todos los servicios. La semana puede estar viniendo: no frena estos pedidos. */
export async function catalogoApi(rubro: RubroTurnos, semanaPedida: Semana | Promise<Semana>): Promise<{ recursos: Recurso[]; servicios: ServicioBase[]; rolIds: Record<string, string> }> {
  const [recursos, servicios, semana] = await Promise.all([panel.recursos('TURNOS'), panel.servicios('TURNOS', true), semanaPedida])
  const tipo = tipoDeAgenda(rubro)
  const propios = recursos.filter(r => r.tipo === tipo).sort((a, b) => a.orden - b.orden)
  const rolIds: Record<string, string> = {}
  for (const r of propios) {
    const rolId = rolIdDeApi(r)
    if (rolId) rolIds[r.id] = rolId
  }
  return {
    recursos: propios.map((r, i) => recursoDeApi(r, rubro, semana, i)),
    servicios: servicios.sort((a, b) => a.orden - b.orden).map(servicioDeApi),
    rolIds,
  }
}

/**
 * Cuántos días entran en un pedido del listado: la API acepta hasta 93 por vez (MAX_DIAS_LISTADO
 * en reservas.service.ts) y la ventana del panel son 125, así que va en tramos.
 */
export const DIAS_POR_PEDIDO = 90

/** Los tramos de hasta `porTramo` días (desde y hasta incluidos) que cubren el rango. */
export function tramosDeFechas(desde: ISO, hasta: ISO, porTramo = DIAS_POR_PEDIDO): [ISO, ISO][] {
  const tramos: [ISO, ISO][] = []
  for (let d = desde; d <= hasta; d = sumarDias(d, porTramo)) {
    const fin = sumarDias(d, porTramo - 1)
    tramos.push([d, fin < hasta ? fin : hasta])
  }
  return tramos
}

/**
 * Las reservas de Turnos entre dos fechas (incluidas), todas las páginas de cada tramo. La primera
 * dice cuántas hay, y las que falten se piden juntas.
 */
export async function reservasEntre(desde: ISO, hasta: ISO): Promise<Reserva[]> {
  const porTramo = await Promise.all(tramosDeFechas(desde, hasta).map(async ([d, h]) => {
    const pagina = (page: number) => panel.agenda({ modulo: 'TURNOS', desde: d, hasta: h, page, limit: POR_PAGINA })
    const primera = await pagina(1)
    // Lo que trajo la primera, y no lo que se pidió: si la API da menos por vez, igual se traen todas.
    const paginas = primera.data.length ? Math.ceil(primera.total / primera.data.length) : 1
    const resto = await Promise.all(Array.from({ length: paginas - 1 }, (_, i) => pagina(i + 2)))
    return [primera, ...resto].flatMap(p => p.data)
  }))
  // Si justo entró un turno entre una página y la otra, el que quedó en el borde viene dos veces.
  return [...new Map(porTramo.flat().map(r => [r.id, r])).values()]
}

/** Agenda: las reservas ya traídas, por día. La semana es la de la config (no depende del rubro). */
export function agendaApi(reservas: Reserva[], semana: Semana, hoy: ISO, minutos: number, bloqueos: Bloqueo[] = []): FuenteAgenda {
  const dias = porDia(reservas, hoy, minutos)
  return { semana: () => semana, delDia: dia => dias.get(dia) ?? [], cerrado: cerradosPorDia(bloqueos, hoy) }
}

/**
 * Clientes: los de la API, con todo su historial. Sin ellos (la web sale unos minutos antes que la
 * API, o no contestó), los que reservaron en la ventana de la agenda.
 */
export function clientesApi(reservas: Reserva[], deApi: ClienteReservas[] | null, hoy: ISO, unidos: Unidos = {}): Cliente[] {
  const deVentana = clientesDeReservas(reservas, unidos)
  return deApi ? clientesDeApi(deApi, deVentana, hoy, unidos) : deVentana
}

/** La lista de clientes como queda con esas uniones. */
async function conUnidos(unidos: Unidos): Promise<{ clientes: Cliente[]; unidos: Unidos }> {
  return { clientes: clientesDeApi(await panel.clientes('TURNOS'), [], ahoraArgentina().hoy, unidos), unidos }
}

/**
 * Equipo: el que el panel guardó en `datos` de la config (personas, roles y cómo cobra cada
 * uno), con sus agendas al día: quien apunta a una agenda que ya no está la pierde, y una
 * agenda sin persona (creada antes, o desde otro lado) suma a quien atiende ahí, con el rol
 * guardado en la agenda (si es uno de los de fábrica del rubro) o "Profesional".
 */
export function equipoApi(rubro: RubroTurnos, recursos: Recurso[], rolIds: Record<string, string> = {}, guardado?: { personas: Persona[]; roles: Rol[] }): { personas: Persona[]; roles: Rol[] } {
  const roles = guardado?.roles.length ? guardado.roles : rolesDe(rubro)
  const ids = new Set(recursos.map(r => r.id))
  const conocidas = (guardado?.personas ?? []).map(p => (p.recursoId && !ids.has(p.recursoId) ? { ...p, recursoId: undefined } : p))
  const conAgenda = new Set(conocidas.map(p => p.recursoId).filter(Boolean))
  const nuevas: Persona[] = rubro.modo !== 'profesional' ? [] : recursos.filter(r => !conAgenda.has(r.id)).map(r => ({
    id: `p-${r.id}`, nombre: r.nombre, rolId: roles.some(x => x.id === rolIds[r.id]) ? rolIds[r.id] : 'profesional', email: '', telefono: '', color: r.color, recursoId: r.id,
    // Sin ficha guardada no se sabe cómo cobra: null, que el panel muestra como "sin definir"
    // (salvo al dueño) hasta que se cargue desde Equipo o Ganancias.
    pago: null,
  }))
  return { personas: [...conocidas, ...nuevas], roles }
}

/** Una reserva como turno del panel, con el "ahora" real. Una vencida no debería volver de una acción. */
function aTurno(r: Reserva): TurnoAgenda {
  const { hoy, minutos } = ahoraArgentina()
  const t = turnoDeApi(r, hoy, minutos)
  if (!t) throw new Error('El turno venció antes de que se guardara. Volvé a darlo.')
  return t
}

export const origenApi: OrigenTurnos = {
  tipo: 'api',
  negocio: negocioApi,
  apariencia: aparienciaApi,
  async cargar(rubro): Promise<DatosPanel> {
    const { hoy, minutos } = ahoraArgentina()
    const desde = sumarDias(hoy, -VENTANA_DIAS)
    const hasta = sumarDias(hoy, VENTANA_DIAS)
    // Todo a la vez: nada espera a la config para salir.
    const pedida = configApi()
    const [config, catalogo, reservas, bloqueos, clientes] = await Promise.all([
      pedida,
      catalogoApi(rubro, pedida.then(c => semanaDeHorario(c.horario))),
      reservasEntre(desde, hasta),
      panel.bloqueos('TURNOS', desde, hasta),
      panel.clientes('TURNOS').catch(() => null),
    ])
    const semana = semanaDeHorario(config.horario)
    return {
      recursos: catalogo.recursos,
      servicios: catalogo.servicios,
      clientes: clientesApi(reservas, clientes, hoy, leerDatos(config.datos).turnos.unidos),
      ...equipoApi(rubro, catalogo.recursos, catalogo.rolIds, leerDatos(config.datos).turnos.equipo),
      agenda: agendaApi(reservas, semana, hoy, minutos, bloqueos),
      reloj: { hoy, minutos },
      senaPct: config.senaPorcentaje,
      senaFija: config.senaMonto ?? 0,
      mensajes: leerDatos(config.datos).turnos.mensajes,
      avisos: leerDatos(config.datos).turnos.avisos,
      // Una API anterior no lo manda: sin recordatorio, que es lo que hace.
      recordatorio: { canal: config.recordatorioCanal ?? 'NINGUNO', horas: config.recordatorioHoras ?? 24 },
      pagosEquipo: leerDatos(config.datos).turnos.pagosEquipo,
      unidos: leerDatos(config.datos).turnos.unidos ?? {},
    }
  },
  async resumen(desde, hasta) {
    const { hoy } = ahoraArgentina()
    return indicadoresDeApi(await panel.resumen('TURNOS', sumarDias(hoy, desde), sumarDias(hoy, hasta)))
  },
  async historialCliente(claves) {
    const { hoy, minutos } = ahoraArgentina()
    const listas = await Promise.all(claves.map(clave => panel.historialCliente('TURNOS', clave)))
    return historialDeApi(listas.flat(), hoy, minutos)
  },
  clientes: {
    crear: async c => clientesDeApi([await panel.crearCliente(c)], [], ahoraArgentina().hoy)[0],
    async editar(clave, c) {
      const { clave: nueva } = await panel.editarCliente({ clave, ...c })
      return { clave: nueva, ...(await conUnidos(leerDatos((await configApi()).datos).turnos.unidos ?? {})) }
    },
    unir: async (clave, a, { nombre, telefono }) => conUnidos((await panel.unirClientes({ clave, a, nombre, ...(telefono ? { telefono } : {}) })).unidos),
    separar: async clave => conUnidos((await panel.unirClientes({ clave })).unidos),
  },
  // /reservas/movimientos: la API devuelve solo lo que esa cuenta puede ver.
  movimientos: {
    async listar(desde, hasta) {
      const { hoy } = ahoraArgentina()
      return panel.movimientos('TURNOS', sumarDias(hoy, desde), sumarDias(hoy, hasta))
    },
    crear: ({ personaId, ...m }) => panel.crearMovimiento({ modulo: 'TURNOS', ...m, ...(personaId ? { personaId } : {}) }),
    borrar: async id => { await panel.borrarMovimiento('TURNOS', id) },
  },
  async cobros(desde, hasta) {
    const { hoy } = ahoraArgentina()
    return cobrosDeApi(await panel.resumen('TURNOS', sumarDias(hoy, desde), sumarDias(hoy, hasta)))
  },
  // /reservas/servicios (exige el permiso reservas.config). Borrar es una baja: las reservas ya
  // dadas conservan la foto del servicio. La API rechaza un nombre repetido con su mensaje.
  servicios: {
    crear: async (s, orden) => servicioDeApi(await panel.crearServicio({ ...servicioParaApi(s), orden })),
    editar: async s => servicioDeApi(await panel.editarServicio(s.id, servicioParaApi(s))),
    borrar: async id => { await panel.borrarServicio(id) },
  },
  // /reservas/recursos: PROFESIONAL o ESPACIO según el rubro. Editar no manda `orden` ni
  // `memberId`, así quedan como estaban. Borrar es una baja que la API rechaza si hay reservas por delante.
  agendas: {
    async crear(r, { rubro, semana, rolId, orden }) {
      // Una agenda nueva arranca con la grilla del negocio (Reglas de reserva).
      const grilla = leerDatos((await configApi()).datos).turnos.grilla
      return recursoDeApi(await panel.crearRecurso({ ...recursoParaApi(r, rubro, semana, rolId), orden, ...(grilla ? { pasoMinutos: grilla } : {}) }), rubro, semana, orden)
    },
    editar: async (r, { rubro, semana, rolId }) =>
      recursoDeApi(await panel.editarRecurso(r.id, recursoParaApi(r, rubro, semana, rolId)), rubro, semana, 0),
    borrar: async id => { await panel.borrarRecurso(id) },
  },
  horarios: {
    async guardarSemana(semana, rubro) {
      // Solo la config: la API cruza el horario propio de cada agenda con este al dar
      // disponibilidad, así que nadie se reescribe. Se avisa quién se queda sin días.
      const negocio = horarioDeSemana(semana)
      await panel.guardarConfig({ modulo: 'TURNOS', horario: negocio })
      const tipo = tipoDeAgenda(rubro)
      const propias = (await panel.recursos('TURNOS')).filter(r => r.tipo === tipo)
      const sinDias = propias.filter(r => r.horario && !Object.keys(recortarHorario(r.horario, negocio)).length).map(r => r.nombre)
      const { recursos } = await catalogoApi(rubro, semana)
      return { semana, recursos, sinDias }
    },
    diasCerrados: async () => diasCerradosDeBloqueos(await panel.bloqueos('TURNOS', ahoraArgentina().hoy)),
    async guardarDiasCerrados(antes, despues) {
      const nuevas = new Set(despues.especiales.map(claveDeDia))
      const viejas = new Set(antes.especiales.map(claveDeDia))
      const cambiaVac = claveDeVacaciones(antes) !== claveDeVacaciones(despues)
      const aCrear = [
        ...despues.especiales.filter(e => !viejas.has(claveDeDia(e))).flatMap(bloqueosDeDia),
        ...(cambiaVac && despues.vacaciones ? [bloqueoDeVacaciones(despues)] : []),
      ]
      const aBorrar = [
        ...antes.especiales.filter(e => !nuevas.has(claveDeDia(e))).flatMap(e => e.bloqueos ?? []),
        ...(cambiaVac && antes.vacBloqueo ? [antes.vacBloqueo] : []),
      ]
      // Primero lo nuevo: si algo falla en el medio, sobra un cierre en lugar de quedar abierto un feriado.
      let hayTurnos = false
      for (const b of aCrear) {
        if ((await panel.crearBloqueo(b)).afectadas > 0) hayTurnos = true
      }
      for (const id of aBorrar) await panel.borrarBloqueo(id)
      return { hayTurnos }
    },
  },
  reglas: {
    async leer(rubro) {
      const config = await configApi()
      return { reglas: reglasDeConfig(config, rubro.sena), extras: extrasDeDatos(config.datos) }
    },
    async guardar(reglas, extras, rubro) {
      // `datos` se reemplaza entero: se arma desde lo último guardado, cambiando solo lo de Reglas.
      const config = await configApi()
      const { grilla, ...publico } = extras
      await panel.guardarConfig({ ...configDeReglas(reglas), datos: conCambios(config.datos, { publico, turnos: { grilla } }) })
      // La grilla la aplica el motor como el paso de cada agenda.
      if (leerDatos(config.datos).turnos.grilla !== grilla) {
        const tipo = tipoDeAgenda(rubro)
        const agendas = (await panel.recursos('TURNOS')).filter(r => r.tipo === tipo && r.pasoMinutos !== grilla)
        await Promise.all(agendas.map(r => panel.editarRecurso(r.id, { modulo: 'TURNOS', tipo: r.tipo, nombre: r.nombre, pasoMinutos: grilla })))
      }
    },
  },
  turnos: {
    async crear(t, cliente, servicioId) {
      const { hoy } = ahoraArgentina()
      // Alguien que ya tiene ficha va por su id; el resto, con sus datos (la API arma o encuentra la ficha).
      const conFicha = cliente.id && !/^(tel|mail|reserva|oculta):/.test(cliente.id)
      const r = await panel.crear({
        modulo: 'TURNOS', recursoId: t.recursoId, servicioId, fecha: sumarDias(hoy, t.dia ?? 0), inicioMinutos: t.inicio,
        estado: t.estado === 'pendiente' ? 'PENDIENTE' : 'CONFIRMADA', clave: claveDeIntento(),
        ...(conFicha ? { clienteId: cliente.id } : { cliente: { nombre: cliente.nombre, ...(cliente.telefono ? { telefono: cliente.telefono } : {}), ...(cliente.email ? { email: cliente.email } : {}) } }),
        ...(t.nota ? { notaInterna: t.nota } : {}),
      })
      return aTurno(r)
    },
    async estado(id, estado, { quedaSena } = {}) {
      if (estado === 'cancelado') {
        // Cancelar devuelve qué pasó con la seña y a quién se le dio el lugar, no la reserva: se vuelve a leer.
        const { promovida } = await panel.cancelar(id, quedaSena ? { mantenerSena: true } : {})
        return { turno: aTurno(await panel.detalle(id)), ...(promovida ? { promovido: aTurno(promovida) } : {}) }
      }
      const r = estado === 'confirmado' ? await panel.confirmar(id)
        : estado === 'completado' ? await panel.completar(id)
          : estado === 'ausente' ? await panel.ausente(id)
            : null
      if (!r) throw new Error('Ese cambio no se hace a mano.')
      return { turno: aTurno(r) }
    },
    async mover(id, dia, inicio, recursoId) {
      const { hoy } = ahoraArgentina()
      return aTurno(await panel.reprogramar(id, { fecha: sumarDias(hoy, dia), inicioMinutos: inicio, ...(recursoId ? { recursoId } : {}) }))
    },
    async servicio(id, servicioId) {
      const r = await panel.cambiarServicio(id, servicioId)
      return { turno: aTurno(r), deMas: Math.max(0, r.pagado - r.precio) }
    },
    async sena(id) {
      const r = await panel.detalle(id)
      const falta = Math.max(0, r.sena - r.pagado)
      return aTurno(falta > 0 ? await panel.pago(id, { monto: falta, metodo: 'OTRO', referencia: 'Seña registrada desde el panel' }) : r)
    },
    cobrar: async (id, monto, metodo) => aTurno(await panel.pago(id, { monto, metodo })),
    cobros: async id => cobrosDeHistorial((await panel.detalle(id)).historial),
    anularCobro: async (id, cobroId) => aTurno(await panel.anularPago(id, cobroId)),
    precio: async (id, precio) => aTurno(await panel.precio(id, precio)),
    reabrir: async id => aTurno(await panel.reabrir(id)),
    nota: async (id, nota) => aTurno(await panel.nota(id, nota.trim() || null)),
    enlace: async id => `${window.location.origin}${(await panel.enlace(id)).ruta}`,
    historial: async id => pasosDeHistorial((await panel.detalle(id)).historial),
    async espera() {
      const { hoy } = ahoraArgentina()
      return (await panel.espera('TURNOS')).filter(e => e.estado === 'ESPERANDO').map(e => enEsperaDeApi(e, hoy))
    },
    darLugar: async id => aTurno(await panel.darLugar(id)),
    quitarDeEspera: async id => { await panel.quitarDeEspera(id) },
  },
  cierres: {
    async listar() {
      const { hoy, minutos } = ahoraArgentina()
      return cierresDeBloqueos(await panel.bloqueos('TURNOS', hoy), hoy, minutos)
    },
    async crear(c) {
      const { hoy } = ahoraArgentina()
      let afectados = 0
      for (const b of bloqueosDeCierre(c, hoy)) afectados += (await panel.crearBloqueo(b)).afectadas
      return { afectados }
    },
    borrar: async id => { await panel.borrarBloqueo(id) },
  },
  // Solo la ven el dueño y los administradores: a alguien del equipo la API le dice que no, y el panel no avisa nada.
  async plan() {
    const sub = await panelGetSubscription()
    const t = sub.turnos
    if (!t) return null
    const vigente = t.vigente ?? t.plan
    const falta = new Date(sub.currentPeriodEnd ?? 0).getTime() - Date.now()
    // Los mismos días en que la API ya deja pagar. Lo que hizo el Avanzado se cuenta recién ahí.
    const terminando = sub.origin === 'COMP' && falta > 0 && falta <= CORTESIA_VENTANA_PAGO_DIAS * 86_400_000
    const finDePrueba = terminando && sub.currentPeriodEnd
      ? { vence: sub.currentPeriodEnd, resultados: await panelGetResultadosDelAvanzado().catch(() => null) } : null
    return {
      vigente, elegido: t.plan, precios: t.precios, finDePrueba,
      avanzado: { vigente: t.avanzadoVigente ?? avanzadoIncluido(vigente), elegido: t.avanzado ?? false, precio: (avanzadoPorPlan(t) ?? preciosDelAvanzado(PRECIOS_TURNOS_POR_DEFECTO))[t.plan] },
    }
  },
  avanzado: {
    leer: async () => avanzadoDeDatos((await configApi()).datos),
    // Como los mensajes: `datos` se arma desde lo último guardado y cambia solo la parte del Avanzado.
    async guardar(avanzado) {
      const config = await configApi()
      await panel.guardarConfig({ modulo: 'TURNOS', datos: conCambios(config.datos, { turnos: { avanzado } }) })
    },
    tarjetas: () => panel.tarjetas(),
    paraVolver: () => panel.paraVolver(),
    plantillaVolver: async () => (await getPlantillaVolver()).plantilla,
    crearPlantillaVolver: async () => (await crearPlantillaVolver()).plantilla,
    puntos: clave => panel.puntos(clave),
    canjear: (clave, premio, intento) => panel.canjearPuntos({ clave, premioId: premio.id, puntos: premio.puntos, intento }),
    ajustarPuntos: (clave, puntos, motivo, intento) => panel.ajustarPuntos({ clave, puntos, motivo, intento }),
    ...panelTurnos,
  },
  // El catálogo online va en `datos.publico`: la API lo manda tal cual en la config pública y el sitio lo lee de ahí.
  catalogo: {
    leer: async () => leerCatalogo((await configApi()).datos),
    async guardar(catalogo) {
      const config = await configApi()
      const datos = conCambios(config.datos, { publico: { catalogo } })
      // Mejor decirlo acá con palabras que el "hasta 20000 caracteres" de la API.
      if (!entraEnDatos(datos)) throw new Error('El catálogo no entra: acortá las descripciones o sacá algunos productos.')
      await panel.guardarConfig({ modulo: 'TURNOS', datos })
    },
    subirFoto: async (archivo, nombre) => (await panelUploadStorefrontImage(archivo, nombre)).url,
  },
  mensajes: {
    // Como el equipo: `datos` se arma desde lo último guardado y cambia solo la parte de los mensajes.
    async guardar(plantillas) {
      const config = await configApi()
      await panel.guardarConfig({ modulo: 'TURNOS', datos: conCambios(config.datos, { turnos: { mensajes: plantillas } }) })
    },
    async avisos(avisos) {
      const config = await configApi()
      await panel.guardarConfig({ modulo: 'TURNOS', datos: conCambios(config.datos, { turnos: { avisos } }) })
    },
    async recordatorio({ canal, horas }) {
      // La plantilla primero: si Meta no la deja crear, no queda elegido un canal que no puede salir.
      if (canal === 'WHATSAPP') await crearPlantillaRecordatorio('TURNOS')
      await panel.guardarConfig({ modulo: 'TURNOS', recordatorioCanal: canal, recordatorioHoras: horas })
    },
    plantillaWhatsapp: async () => (await getPlantillaRecordatorio('TURNOS')).plantilla,
  },
  equipo: {
    cuentas: cuentasApi,
    async guardar(personas, roles) {
      const config = await configApi()
      await panel.guardarConfig({ modulo: 'TURNOS', datos: conCambios(config.datos, { turnos: { equipo: { personas, roles } } }) })
    },
    // Se suma a los que ya estaban (de lo último guardado) y quedan los últimos: alcanzan para saber hasta cuándo está al día cada uno.
    async pago(p) {
      const config = await configApi()
      const antes = leerDatos(config.datos).turnos.pagosEquipo ?? []
      await panel.guardarConfig({ modulo: 'TURNOS', datos: conCambios(config.datos, { turnos: { pagosEquipo: sumarPago(antes, p) } }) })
    },
    async quitarPago(id) {
      const config = await configApi()
      const antes = leerDatos(config.datos).turnos.pagosEquipo ?? []
      await panel.guardarConfig({ modulo: 'TURNOS', datos: conCambios(config.datos, { turnos: { pagosEquipo: antes.filter(p => p.id !== id) } }) })
    },
  },
}
