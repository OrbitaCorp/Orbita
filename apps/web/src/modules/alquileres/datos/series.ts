// Los turnos fijos de la demo: qué reserva se crea en cada fecha de una serie y
// cuál no se puede. En un negocio real lo hace la API (el lugar se cuida con el
// candado del motor); esta es la misma regla, para verla sin servidor.
import { seSolapan } from '@/lib/reservas/solapamiento'
import { diaSemana, type ISO } from '@/lib/reservas/fechas'
import { precioTurnosSeguidos } from '@/lib/reservas/precio'
import { aperturaDe, ocupadoDelDia, type NegocioAlquiler, type Reserva } from './index'
import { fechasDeSerie, type DatosDe, type NuevaSerie } from './registros'

/** De esas fechas, en cuáles está libre ese horario y en cuáles no (tomado, bloqueado o cerrado). */
export function libreEnFechas(n: NegocioAlquiler, reservas: Reserva[], unidadId: string, fechas: ISO[], inicio: number, fin: number): { libres: ISO[]; tomadas: ISO[] } {
  const libre = (f: ISO) => aperturaDe(n, f).some(([a, b]) => a <= inicio && fin <= b) && !ocupadoDelDia(n, reservas, unidadId, f).some(t => seSolapan(t, [inicio, fin]))
  return { libres: fechas.filter(libre), tomadas: fechas.filter(f => !libre(f)) }
}

/** Las reservas de una serie nueva y sus turnos, con el motivo de cada fecha que no se pudo. */
export function armarSerie(n: NegocioAlquiler, reservas: Reserva[], s: NuevaSerie, clienteId: string, hoy: ISO, id: string): { reservas: Reserva[]; turnos: DatosDe['serie']['turnos'] } {
  const nuevas: Reserva[] = []
  const unidad = n.unidades.find(u => u.id === s.recursoId)
  const turnos = fechasDeSerie(s, hoy).map(fecha => {
    if (!aperturaDe(n, fecha).some(([a, b]) => a <= s.inicio && s.fin <= b)) return { fecha, motivo: 'Ese día está cerrado a esa hora.' }
    if (ocupadoDelDia(n, reservas, s.recursoId, fecha).some(t => seSolapan(t, [s.inicio, s.fin]))) return { fecha, motivo: 'Ese horario ya está tomado.' }
    const total = s.precio ?? precioTurnosSeguidos(unidad?.tarifaHora ?? 0, n.duracionMin, (s.fin - s.inicio) / n.duracionMin, diaSemana(fecha), s.inicio, n.reglasPrecio).final
    const r: Reserva = { id: `${id}-${fecha}`, unidadId: s.recursoId, clienteId, estado: 'confirmada', creada: hoy, fecha, inicio: s.inicio, fin: s.fin, extras: [], total, sena: 0, senaPagada: false, saldoPagado: false, pagado: 0, nota: 'Turno fijo' }
    nuevas.push(r)
    return { fecha, reservaId: r.id }
  })
  return { reservas: nuevas, turnos }
}
