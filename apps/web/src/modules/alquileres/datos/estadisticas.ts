// Las cuentas de las Estadísticas de la estadía: ocupación, ingresos por canal,
// precio por noche e ingreso por noche disponible, con lo que se reservó en
// Órbita más lo que el dueño cobró por Airbnb (las ganancias importadas).
// Función pura, sin pantalla: la usan la demo y el panel real.
//
// Reglas (diseño: docs/superpowers/specs/2026-11-26-alquileres-estadisticas-y-csv-airbnb-design.md):
//
// - Todo se mide POR NOCHES, sobre el mismo tramo: del inicio del período
//   hasta hoy. La plata de una estadía se reparte entre sus noches, así una que
//   cruza el borde del período aporta solo la parte que le toca. Si la plata
//   contara entera por la fecha de entrada y las noches hasta hoy, el tercer
//   día del mes el ingreso por noche disponible saldría inflado.
// - Las noches ocupadas de una propiedad son un CONJUNTO: una noche que está
//   por dos lados (el bloqueo de Airbnb y su estadía importada) cuenta una vez.
// - Cuentan las reservas confirmadas y realizadas, y las estadías importadas
//   con neto mayor que cero (cero o menos es una devolución).
// - Nunca se suman monedas distintas: los pesos suman solo ARS; lo demás va
//   aparte, con su moneda, y no entra en los promedios.
// - El panel no trae las propiedades pausadas o borradas, pero sí sus reservas
//   y lo importado de ellas. Si tienen noches en el tramo entran igual, plata y
//   noches juntas, como una fila aparte; sus noches disponibles son las que
//   vendieron (no se sabe desde cuándo dejaron de ofrecerse). Si solo entrara
//   la plata, el ingreso por noche disponible saldría inflado.
// - Sin redondear acá: la pantalla redondea al mostrar.
import { diasEntre, moverMes, sumarDias, type ISO } from '@/lib/reservas/fechas'
import type { Bloqueo, IngresoExterno, NegocioAlquiler, Reserva } from './index'
import { precioDelMes } from './registros'

export type Canal = 'directo' | 'sitio' | 'airbnb'

export interface NumerosDePropiedad {
  unidadId: string
  nombre: string
  nochesDisponibles: number
  nochesOcupadas: number
  /** 0 a 1. */
  ocupacion: number
  /** En pesos. */
  ingresos: number
  precioPorNoche: number | null
}

export interface EstadisticasEstadia {
  nochesDisponibles: number
  nochesOcupadas: number
  /** 0 a 1. */
  ocupacion: number
  /** En pesos: reservas propias más Airbnb en ARS (neto de comisión), de las noches del tramo. */
  ingresos: number
  porCanal: Record<Canal, { estadias: number; ingresos: number }>
  /** Lo cobrado en otra moneda, por moneda: no se suma a los pesos. */
  otrasMonedas: { moneda: string; neto: number; estadias: number }[]
  /** Las noches del tramo de las estadías que suman a `ingresos`. */
  nochesVendidas: number
  precioPorNoche: number | null
  ingresoPorNocheDisponible: number | null
  /** Noches, de las estadías con alguna noche en el tramo. */
  estadiaPromedio: number | null
  /** Días entre que se reservó y la entrada; solo reservas propias. */
  anticipacionPromedio: number | null
  /** Lo ya reservado de mañana al fin del período (pesos y noches); ceros si el período ya terminó. */
  porVenir: { ingresos: number; noches: number }
  porPropiedad: NumerosDePropiedad[]
  /** Lo de los alquileres por mes, ya sumado arriba: su precio del mes repartido entre las noches. No cuenta como estadía. */
  porMes: { ingresos: number; noches: number }
  /**
   * Noches del tramo que Airbnb tiene reservadas (están en el calendario) y que no tienen una estadía
   * importada encima: cuentan como ocupadas, pero su plata todavía no está.
   */
  nochesDeAirbnbSinImportar: number
  /** Estadías importadas que pisan noches de una reserva propia de la misma propiedad. */
  cruces: { codigo: string; unidadId: string; entrada: ISO; salida: ISO; reservaId: string }[]
}

/** Una estadía, propia o de Airbnb, con lo que hace falta para contarla. */
interface Estadia { unidadId: string; entrada: ISO; salida: ISO; monto: number; moneda: string; canal: Canal; creada?: ISO; reservaId?: string; codigo?: string }

/** Cómo se nombra, en "Por propiedad", una que el panel ya no trae (pausada o borrada) y tiene estadías en el período. */
const YA_NO_ESTA = 'Una propiedad que ya no está'

const mayor = (a: ISO, b: ISO) => (a > b ? a : b)
const menor = (a: ISO, b: ISO) => (a < b ? a : b)
/** Cuántas noches de [entrada, salida) caen en [desde, tope). */
const nochesEn = (entrada: ISO, salida: ISO, desde: ISO, tope: ISO) => Math.max(0, diasEntre(mayor(entrada, desde), menor(salida, tope)))
/** Esas noches, una por una. */
function cadaNoche(entrada: ISO, salida: ISO, desde: ISO, tope: ISO, hacer: (noche: ISO) => void) {
  for (let n = mayor(entrada, desde); n < menor(salida, tope); n = sumarDias(n, 1)) hacer(n)
}

const cuenta = (r: Reserva) => (r.estado === 'confirmada' || r.estado === 'completada') && !!r.entrada && !!r.salida && r.salida > r.entrada
/** Un bloqueo de Airbnb que allá es una reserva. Sin el dato (un bloqueo de antes de que el panel lo supiera), se toma como reserva. */
const esEstadiaDeAirbnb = (b: Bloqueo) => b.origen === 'ical' && b.externoTipo !== 'CERRADO'

export function estadisticasDeEstadia(
  n: Pick<NegocioAlquiler, 'propiedades' | 'bloqueos' | 'ingresosExternos'>,
  reservas: Reserva[],
  desde: ISO,
  hasta: ISO,
  hoy: ISO,
): EstadisticasEstadia {
  // El tramo: las noches de `desde` a min(hasta, hoy), las dos incluidas. Lo que viene: de ahí al fin del período.
  const finDelPeriodo = sumarDias(hasta, 1)
  const tope = mayor(desde, menor(finDelPeriodo, sumarDias(hoy, 1)))
  const nochesDelTramo = diasEntre(desde, tope)

  const propias: Estadia[] = reservas.filter(cuenta).map(r => ({ unidadId: r.unidadId, entrada: r.entrada!, salida: r.salida!, monto: r.total, moneda: 'ARS', canal: r.canal === 'sitio' ? 'sitio' : 'directo', creada: r.creada, reservaId: r.id }))
  const importadas: Estadia[] = (n.ingresosExternos ?? []).filter(e => e.neto > 0 && e.salida > e.entrada).map(e => ({ unidadId: e.unidadId, entrada: e.entrada, salida: e.salida, monto: e.neto, moneda: e.moneda, canal: 'airbnb', codigo: e.codigo }))
  const estadias = [...propias, ...importadas]

  const porCanal: EstadisticasEstadia['porCanal'] = { directo: { estadias: 0, ingresos: 0 }, sitio: { estadias: 0, ingresos: 0 }, airbnb: { estadias: 0, ingresos: 0 } }
  const otras = new Map<string, { neto: number; estadias: number }>()
  const porVenir = { ingresos: 0, noches: 0 }
  let ingresos = 0
  let nochesVendidas = 0
  const largos: number[] = []
  const anticipaciones: number[] = []
  const pesosDe = new Map<string, { ingresos: number; noches: number }>()

  for (const e of estadias) {
    const total = diasEntre(e.entrada, e.salida)
    const enTramo = nochesEn(e.entrada, e.salida, desde, tope)
    const despues = nochesEn(e.entrada, e.salida, tope, finDelPeriodo)
    const enPesos = e.moneda === 'ARS'
    if (enPesos && despues > 0) {
      porVenir.ingresos += (e.monto * despues) / total
      porVenir.noches += despues
    }
    if (enTramo === 0) continue
    const parte = (e.monto * enTramo) / total
    porCanal[e.canal].estadias++
    largos.push(total)
    if (e.creada) anticipaciones.push(Math.max(0, diasEntre(e.creada, e.entrada)))
    if (!enPesos) {
      const o = otras.get(e.moneda) ?? { neto: 0, estadias: 0 }
      otras.set(e.moneda, { neto: o.neto + parte, estadias: o.estadias + 1 })
      continue
    }
    ingresos += parte
    nochesVendidas += enTramo
    porCanal[e.canal].ingresos += parte
    const p = pesosDe.get(e.unidadId) ?? { ingresos: 0, noches: 0 }
    pesosDe.set(e.unidadId, { ingresos: p.ingresos + parte, noches: p.noches + enTramo })
  }

  // Lo alquilado por mes: cada mes, su precio repartido entre los días de ese mes.
  const alquiladas = n.bloqueos.filter(b => b.inquilino)
  const porMes = { ingresos: 0, noches: 0 }
  for (const b of alquiladas) {
    for (let mes = moverMes(mayor(b.desde, desde), 0); mes < menor(b.hasta, finDelPeriodo); mes = moverMes(mes, 1)) {
      const sigue = moverMes(mes, 1)
      const porNoche = precioDelMes({ precios: b.porMes ?? [] }, mes.slice(0, 7)) / diasEntre(mes, sigue)
      const en = (a: ISO, z: ISO) => (a < z ? nochesEn(mayor(b.desde, mes), menor(b.hasta, sigue), a, z) : 0)
      const enTramo = en(desde, tope), despues = en(tope, finDelPeriodo)
      porVenir.ingresos += despues * porNoche; porVenir.noches += despues
      if (!enTramo) continue
      const parte = enTramo * porNoche
      porMes.ingresos += parte; porMes.noches += enTramo; ingresos += parte; nochesVendidas += enTramo
      const p = pesosDe.get(b.unidadId) ?? { ingresos: 0, noches: 0 }
      pesosDe.set(b.unidadId, { ingresos: p.ingresos + parte, noches: p.noches + enTramo })
    }
  }

  // Las propiedades del panel y, aparte, las que ya no están (pausadas o borradas) pero tienen estadías en el tramo.
  const queYaNoEstan = [...new Set(estadias.filter(e => !n.propiedades.some(p => p.id === e.unidadId) && nochesEn(e.entrada, e.salida, desde, tope) > 0).map(e => e.unidadId))]
  let nochesDeAirbnbSinImportar = 0
  const porPropiedad: NumerosDePropiedad[] = [...n.propiedades.map(p => ({ id: p.id, nombre: p.nombre, vigente: true })), ...queYaNoEstan.map(id => ({ id, nombre: YA_NO_ESTA, vigente: false }))].map(p => {
    const ocupadas = new Set<ISO>()
    const anotar = (entrada: ISO, salida: ISO) => cadaNoche(entrada, salida, desde, tope, noche => ocupadas.add(noche))
    for (const e of estadias) if (e.unidadId === p.id) anotar(e.entrada, e.salida)
    const bloqueos = n.bloqueos.filter(b => b.unidadId === p.id)
    // Lo importado de esta propiedad, cuente o no (una devuelta también está importada): para saber qué noches de Airbnb no tienen su plata.
    const conGanancias = new Set<ISO>()
    for (const e of n.ingresosExternos ?? []) if (e.unidadId === p.id) cadaNoche(e.entrada, e.salida, desde, tope, noche => conGanancias.add(noche))
    for (const b of bloqueos) {
      if (b.inquilino) anotar(b.desde, b.hasta)
      if (!esEstadiaDeAirbnb(b)) continue
      anotar(b.desde, b.hasta)
      cadaNoche(b.desde, b.hasta, desde, tope, noche => { if (!conGanancias.has(noche)) nochesDeAirbnbSinImportar++ })
    }
    // No disponibles: lo que bloqueó el dueño o cerró a mano en Airbnb, salvo que igual esté ocupado.
    const cerradas = new Set<ISO>()
    for (const b of bloqueos) if (!b.inquilino && !esEstadiaDeAirbnb(b)) cadaNoche(b.desde, b.hasta, desde, tope, noche => { if (!ocupadas.has(noche)) cerradas.add(noche) })
    const disponibles = p.vigente ? nochesDelTramo - cerradas.size : ocupadas.size
    const plata = pesosDe.get(p.id) ?? { ingresos: 0, noches: 0 }
    return {
      unidadId: p.id, nombre: p.nombre, nochesDisponibles: disponibles, nochesOcupadas: ocupadas.size,
      ocupacion: disponibles > 0 ? ocupadas.size / disponibles : 0,
      ingresos: plata.ingresos, precioPorNoche: plata.noches > 0 ? plata.ingresos / plata.noches : null,
    }
  })
  const nochesDisponibles = porPropiedad.reduce((s, p) => s + p.nochesDisponibles, 0)
  const nochesOcupadas = porPropiedad.reduce((s, p) => s + p.nochesOcupadas, 0)

  // Cruces: una estadía importada sobre noches de una reserva propia de la misma propiedad, si alguna toca el período.
  const tocaElPeriodo = (e: Estadia) => e.entrada < finDelPeriodo && e.salida > desde
  const cruces = importadas.flatMap(i => propias
    .filter(r => r.unidadId === i.unidadId && i.entrada < r.salida && r.entrada < i.salida && (tocaElPeriodo(i) || tocaElPeriodo(r)))
    .map(r => ({ codigo: i.codigo!, unidadId: i.unidadId, entrada: i.entrada, salida: i.salida, reservaId: r.reservaId! })))

  const promedio = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)
  return {
    nochesDisponibles, nochesOcupadas, ocupacion: nochesDisponibles > 0 ? nochesOcupadas / nochesDisponibles : 0,
    ingresos, porCanal,
    otrasMonedas: [...otras].sort(([a], [b]) => a.localeCompare(b)).map(([moneda, o]) => ({ moneda, ...o })),
    nochesVendidas,
    precioPorNoche: nochesVendidas > 0 ? ingresos / nochesVendidas : null,
    ingresoPorNocheDisponible: nochesDisponibles > 0 ? ingresos / nochesDisponibles : null,
    estadiaPromedio: promedio(largos), anticipacionPromedio: promedio(anticipaciones),
    porVenir, porPropiedad, porMes, nochesDeAirbnbSinImportar, cruces,
  }
}

/** Cada noche del período y qué propiedades tienen gente (también las que vienen, con lo reservado hasta hoy): la fachada de Estadísticas. */
export function nochesConGente(n: Pick<NegocioAlquiler, 'propiedades' | 'bloqueos' | 'ingresosExternos'>, reservas: Reserva[], desde: ISO, hasta: ISO): { fecha: ISO; ocupadas: string[] }[] {
  const tramos = [
    ...reservas.filter(cuenta).map(r => ({ u: r.unidadId, a: r.entrada!, z: r.salida! })),
    ...n.bloqueos.filter(b => b.inquilino || esEstadiaDeAirbnb(b)).map(b => ({ u: b.unidadId, a: b.desde, z: b.hasta })),
    ...(n.ingresosExternos ?? []).filter(e => e.neto > 0).map(e => ({ u: e.unidadId, a: e.entrada, z: e.salida })),
  ]
  return Array.from({ length: diasEntre(desde, hasta) + 1 }, (_, i) => sumarDias(desde, i)).map(fecha => ({ fecha, ocupadas: n.propiedades.filter(p => tramos.some(t => t.u === p.id && t.a <= fecha && fecha < t.z)).map(p => p.id) }))
}

/** La estadía importada que corresponde a un bloqueo de Airbnb: misma propiedad y mismas fechas. Una devuelta (neto en cero) no cuenta. */
export function estadiaDelBloqueo(b: Bloqueo, externos: IngresoExterno[] | undefined): IngresoExterno | undefined {
  if (b.origen !== 'ical') return undefined
  return externos?.find(e => e.unidadId === b.unidadId && e.entrada === b.desde && e.salida === b.hasta && e.neto > 0)
}
