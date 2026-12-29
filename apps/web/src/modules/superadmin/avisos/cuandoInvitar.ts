// ─── Cuándo invitar a activar las notificaciones ────────────────────────────
//
// Pedido de Ale (28/12/2026): quien abre la app sin las notificaciones activadas
// lo tiene que ver ahí mismo. La app trae su propia invitación (apps/mobile,
// InvitacionANotificaciones.tsx), pero sale una vez por semana, tres como mucho,
// y nunca a quien ya le dijo que no al permiso del iPhone. Esta sale una vez por
// día hasta que se activen; después de un «Ahora no», el resto del día queda una
// franja arriba de la pantalla. El dibujo está en Invitacion.tsx.
//
// Es para el equipo. La cuenta de demostración sigue viendo la de la app, que es
// la que Apple ya aprobó.

import type { EstadoDelTelefono } from '@/lib/app/puente'

/**
 * Qué le falta a este teléfono para recibirlas: aceptar el permiso, o prenderlas
 * en los ajustes si el teléfono ya no lo vuelve a pedir. null: nada, o esta app
 * no las tiene (o no es la app).
 */
export function loQueFalta(telefono: EstadoDelTelefono | null): 'activar' | 'ajustes' | null {
  if (!telefono?.disponible || telefono.permiso === 'concedido') return null
  return telefono.puedePreguntar ? 'activar' : 'ajustes'
}

const CLAVE = 'orbita:invitacion-a-notificaciones'
// Por si el teléfono no deja guardar: vale mientras la app siga abierta.
let enMemoria: string | null = null

/** Dijo «Ahora no» y queda anotado en este teléfono, con el día. */
export function anotarAhoraNo(ahora = new Date()): void {
  enMemoria = ahora.toDateString()
  try { window.localStorage.setItem(CLAVE, enMemoria) } catch { /* queda en memoria */ }
}

export function dijoAhoraNoHoy(ahora = new Date()): boolean {
  let dia = enMemoria
  try { dia = window.localStorage.getItem(CLAVE) ?? dia } catch { /* vale lo que está en memoria */ }
  return dia === ahora.toDateString()
}
