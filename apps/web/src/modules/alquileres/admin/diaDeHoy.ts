// Qué pasa hoy en un alojamiento: quién llega, quién se va, quién está y qué
// hay que resolver. Puro, para probarlo sin pantalla.
import { sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pagadoDe, type NegocioAlquiler, type Reserva } from '../datos'

export interface DiaDelAlojamiento {
  llegan: Reserva[]
  seVan: Reserva[]
  /** Durmieron anoche y duermen esta noche. */
  estan: Reserva[]
  /** Propiedades de las que se va alguien y entra otro el mismo día: hay que limpiar en el medio. */
  recambios: Set<string>
  /** Señas que faltan de lo que viene; primero las que se liberan antes. */
  senas: Reserva[]
  /** Ya se fueron y quedó plata sin registrar. */
  deudas: Reserva[]
  /** Llegadas y salidas de los seis días que siguen, por fecha. */
  proximos: { fecha: ISO; llega: boolean; r: Reserva }[]
}

export function diaDe(reservas: Reserva[], hoy: ISO): DiaDelAlojamiento {
  const vivas = reservas.filter(r => r.estado !== 'cancelada' && r.entrada && r.salida)
  const llegan = vivas.filter(r => r.entrada === hoy)
  const seVan = vivas.filter(r => r.salida === hoy)
  const entran = new Set(llegan.map(r => r.unidadId))
  const fin = sumarDias(hoy, 6)
  const enSemana = (f: ISO) => f > hoy && f <= fin
  return {
    llegan,
    seVan,
    estan: vivas.filter(r => r.entrada! < hoy && r.salida! > hoy),
    recambios: new Set(seVan.map(r => r.unidadId).filter(id => entran.has(id))),
    senas: vivas.filter(r => r.estado === 'pendiente' && r.entrada! >= hoy)
      .sort((a, b) => (a.seLibera ?? '9').localeCompare(b.seLibera ?? '9') || a.entrada!.localeCompare(b.entrada!)),
    deudas: vivas.filter(r => (r.estado === 'confirmada' || r.estado === 'completada') && r.salida! < hoy && pagadoDe(r) < r.total)
      .sort((a, b) => b.salida!.localeCompare(a.salida!)),
    proximos: vivas.flatMap(r => [...(enSemana(r.entrada!) ? [{ fecha: r.entrada!, llega: true, r }] : []), ...(enSemana(r.salida!) ? [{ fecha: r.salida!, llega: false, r }] : [])])
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || Number(a.llega) - Number(b.llega)),
  }
}

/** Cuántas propiedades duermen ocupadas esta noche, contando lo que vino de Airbnb. */
export function ocupadasEstaNoche(n: Pick<NegocioAlquiler, 'propiedades' | 'bloqueos'>, reservas: Reserva[], hoy: ISO): number {
  return n.propiedades.filter(p =>
    reservas.some(r => r.estado !== 'cancelada' && r.unidadId === p.id && r.entrada && r.salida && r.entrada <= hoy && r.salida > hoy)
    || n.bloqueos.some(b => (!!b.inquilino || (b.origen === 'ical' && b.externoTipo !== 'CERRADO')) && b.unidadId === p.id && b.desde <= hoy && b.hasta > hoy)).length
}
