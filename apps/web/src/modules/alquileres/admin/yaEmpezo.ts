import type { ISO } from '@/lib/reservas/fechas'
import { AHORA, HOY, type NegocioAlquiler, type Reserva } from '../datos'

/** Si ya llegó la hora de una reserva: antes no se puede marcar como realizada ni como ausente (la API lo rechaza). */
export function yaEmpezo(n: Pick<NegocioAlquiler, 'propiedades'>, r: Pick<Reserva, 'unidadId' | 'entrada' | 'fecha' | 'inicio'>, hoy: ISO = HOY, ahora: number = AHORA): boolean {
  const dia = r.entrada ?? r.fecha
  if (!dia) return true
  const desde = r.entrada ? n.propiedades.find(p => p.id === r.unidadId)?.checkIn ?? 0 : r.inicio ?? 0
  return dia < hoy || (dia === hoy && desde <= ahora)
}
