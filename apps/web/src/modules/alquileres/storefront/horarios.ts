// Los horarios de una cancha (o una sala, un box) en el sitio de un negocio
// real: los da el servidor, por cancha y por día, y el sitio los pide recién
// cuando hacen falta. No se calculan en el navegador como en la demo, porque
// el sitio no conoce las reservas de otros. Acá está lo puro: la forma de lo
// que SitioReal le pasa a las pantallas, y lo que se decide sin pantalla.
import type { Franja } from '@/lib/reservas/disponibilidad'
import type { ISO } from '@/lib/reservas/fechas'
import type { TipoAlquiler } from '../datos'

/** Cómo va el pedido de los horarios de una cancha en un día. */
export type EstadoHorarios = { estado: 'cargando' } | { estado: 'error'; mensaje: string } | { estado: 'listo'; franjas: Franja[] }

/** Lo que el sitio real le da a las pantallas para mostrar horarios de verdad. */
export interface HorariosDelSitio {
  /** Lo que se sabe de esa cancha ese día; null si todavía no se pidió. */
  de(unidadId: string, fecha: ISO): EstadoHorarios | null
  /** Pedirlos. No repite un pedido en curso ni uno que ya llegó; uno que falló se vuelve a intentar. */
  pedir(unidadId: string, fecha: ISO): void
}

export const claveDeHorarios = (unidadId: string, fecha: ISO) => `${unidadId}|${fecha}`

/** De hoy, sin los turnos que ya empezaron (por si el servidor los manda igual); de otro día, todos. */
export const soloLoQueViene = (franjas: Franja[], fecha: ISO, hoy: ISO, ahora: number): Franja[] =>
  (fecha === hoy ? franjas.filter(f => f.inicio > ahora) : franjas)

/** Los primeros horarios libres, en orden. */
export const proximosLibres = (franjas: Franja[], cuantos: number): Franja[] => franjas.filter(f => f.libre).slice(0, cuantos)

/**
 * Si una reserva es de un turno (día y horario) y no de una estadía (entrada y
 * salida). Lo dice su recurso; si la API no lo mandó, el modo del negocio.
 */
export const esTurno = (recurso: { tipo: string } | null, negocio: { tipo: TipoAlquiler } | null): boolean =>
  (recurso ? recurso.tipo === 'CANCHA' : negocio?.tipo === 'cancha')

/**
 * Cuántos horarios libres quedan hoy entre todas las canchas, según el
 * servidor. null mientras falte la respuesta de alguna (o haya fallado): la
 * portada no dice ningún número antes de saberlo.
 */
export function libresHoy(estados: (EstadoHorarios | null)[], ahora: number): number | null {
  if (estados.length === 0) return null
  let total = 0
  for (const e of estados) {
    if (e?.estado !== 'listo') return null
    total += e.franjas.filter(f => f.libre && f.inicio > ahora).length
  }
  return total
}
