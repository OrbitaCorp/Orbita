// ─── Las notificaciones del teléfono, del lado de la web ────────────────────
//
// La app (apps/mobile) es del equipo de Órbita, y su teléfono recibe los
// avisos de la plataforma: una consulta de soporte, un negocio nuevo, un cobro
// para revisar (apps/api/src/notificaciones-app/avisos-del-equipo.ts). La app
// consigue el permiso del sistema y el token de Expo; la web lo ata a la sesión
// del superadmin, porque la sesión es de la web (una cookie httpOnly que la app
// no lee). Así queda repartido:
//
//   - La app le avisa a la página cómo están las notificaciones del teléfono
//     (EstadoDelTelefono, en lib/app/puente.ts): con permiso o sin, y su token.
//   - Cada vez que se abre el superadmin (y cuando la app vuelve del fondo), la
//     web registra el token con su sesión: /api/app/dispositivo → API
//     /app/dispositivos. El teléfono recibe los avisos que le tocan a esa
//     persona hasta que la sesión se cierre o venza. La sesión de un negocio no
//     registra nada: la API la rechaza.
//   - Al cerrar sesión, AuthContext manda el token para darlo de baja.
//
// Fuera de la app nada de esto hace nada.

import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { avisarALaApp, type EstadoDelTelefono } from './puente'
import { datosDeApp } from './enApp'

export const EVENTO_DEL_TELEFONO = 'orbitaapp:notificaciones'
const EVENTO_REANUDAR = 'orbitaapp:reanudar'

/** La misma forma que valida la API (TOKEN_DE_EXPO en apps/api/src/notificaciones-app/avisos.ts). */
export const TOKEN_DE_EXPO = /^Expo(nent)?PushToken\[[^\]\s]{6,200}\]$/

/** Lo último que contó la app, o null fuera de la app (o con una app que no tiene notificaciones). */
export function estadoDelTelefono(): EstadoDelTelefono | null {
  if (typeof window === 'undefined') return null
  return normalizar(window.__orbitaApp?.notificaciones)
}

/** El token de este teléfono, si tiene: para darlo de baja al cerrar sesión. */
export function tokenDelTelefono(): string | null {
  return estadoDelTelefono()?.token ?? null
}

/** Lo que llega de la app se revisa: es una página hablando con otra, no se confía a ciegas. */
export function normalizar(crudo: unknown): EstadoDelTelefono | null {
  if (!crudo || typeof crudo !== 'object') return null
  const e = crudo as Record<string, unknown>
  const permiso = e.permiso === 'concedido' || e.permiso === 'denegado' ? e.permiso : 'sin-preguntar'
  const token = typeof e.token === 'string' && TOKEN_DE_EXPO.test(e.token) ? e.token : null
  return { disponible: e.disponible === true, permiso, puedePreguntar: e.puedePreguntar === true, token: permiso === 'concedido' ? token : null }
}

/** Pedirle algo a la app sobre las notificaciones (ver AvisoALaApp en puente.ts). */
export function pedirALaApp(accion: 'estado' | 'pedir' | 'ajustes'): void {
  avisarALaApp({ tipo: 'notificaciones', accion })
}

/**
 * Cómo están las notificaciones de este teléfono, al día: lo que contó la app y
 * cada cambio (si la persona da el permiso, o lo saca desde los ajustes y vuelve).
 * null fuera de la app.
 */
export function useTelefono(): EstadoDelTelefono | null {
  const [estado, setEstado] = useState<EstadoDelTelefono | null>(null)
  useEffect(() => {
    if (!datosDeApp()) return
    const leer = () => setEstado(estadoDelTelefono())
    const alReanudar = () => pedirALaApp('estado')
    window.addEventListener(EVENTO_DEL_TELEFONO, leer)
    window.addEventListener(EVENTO_REANUDAR, alReanudar)
    leer()
    pedirALaApp('estado')
    return () => {
      window.removeEventListener(EVENTO_DEL_TELEFONO, leer)
      window.removeEventListener(EVENTO_REANUDAR, alReanudar)
    }
  }, [])
  return estado
}

// ── Registro ────────────────────────────────────────────────────────────────

/** Cada cuánto se vuelve a registrar el mismo token mientras el superadmin sigue abierto. */
const CADA_CUANTO_MS = 10 * 60_000
/** Si la sesión acaba de renovarse, la cookie nueva tarda un instante: se reintenta una vez. */
const REINTENTO_MS = 4000

let ultimoRegistro = { token: '', cuando: 0 }

export type ResultadoDelRegistro = 'ok' | 'sin-sesion' | 'fallo'

/**
 * Ata este teléfono a la sesión del superadmin. Con el mismo token, a lo sumo una
 * vez cada 10 minutos, salvo `forzar` (la API dijo que no lo tiene, por ejemplo).
 */
export async function registrarTelefono(
  estado: EstadoDelTelefono,
  { forzar = false, ahora = Date.now() }: { forzar?: boolean; ahora?: number } = {},
): Promise<ResultadoDelRegistro> {
  const app = datosDeApp()
  if (!estado.token || !app?.plataforma) return 'fallo'
  if (!forzar && ultimoRegistro.token === estado.token && ahora - ultimoRegistro.cuando < CADA_CUANTO_MS) return 'ok'
  try {
    const res = await fetch('/api/app/dispositivo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ token: estado.token, plataforma: app.plataforma, version: app.version }),
    })
    if (res.ok) {
      ultimoRegistro = { token: estado.token, cuando: ahora }
      return 'ok'
    }
    return res.status === 401 ? 'sin-sesion' : 'fallo'
  } catch {
    return 'fallo'
  }
}

/** "Probar en este teléfono": un aviso de prueba solo para este teléfono. */
export async function probarTelefono(token: string): Promise<{ enviado: boolean; motivo?: string }> {
  try {
    const res = await fetch('/api/app/prueba', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ token }),
    })
    const cuerpo = (await res.json().catch(() => null)) as { enviado?: boolean; motivo?: string } | null
    return { enviado: res.ok && cuerpo?.enviado === true, motivo: cuerpo?.motivo }
  } catch {
    return { enviado: false, motivo: 'red' }
  }
}

/**
 * Lo mismo, y si la API no tenía este teléfono (el permiso es de recién, o se dio de baja en otro lado) lo registra y
 * prueba otra vez. true si salió.
 */
export async function probarEsteTelefono(estado: EstadoDelTelefono): Promise<boolean> {
  if (!estado.token) return false
  let r = await probarTelefono(estado.token)
  if (!r.enviado && r.motivo === 'sin-registrar' && (await registrarTelefono(estado, { forzar: true })) === 'ok') r = await probarTelefono(estado.token)
  return r.enviado
}

/** Las pantallas del equipo: el superadmin (la misma RUTA_DEL_EQUIPO de la app). El panel de un negocio no. */
export const esRutaDelEquipo = (ruta: string): boolean => /^\/superadmin(\/|$)/.test(ruta)

/**
 * Registra el teléfono con la sesión del superadmin cada vez que se abre una de
 * sus pantallas adentro de la app. Va en _app.tsx: vale para todas.
 */
export function useRegistroDelTelefono(): void {
  const router = useRouter()
  const enElSuperadmin = esRutaDelEquipo(router.pathname)
  const estado = useTelefono()
  const token = enElSuperadmin && estado?.permiso === 'concedido' ? estado.token : null

  useEffect(() => {
    if (!token || !estado) return
    let cancelado = false
    let reintento: ReturnType<typeof setTimeout> | undefined
    void registrarTelefono(estado).then(r => {
      if (r !== 'sin-sesion' || cancelado) return
      reintento = setTimeout(() => { if (!cancelado) void registrarTelefono(estado) }, REINTENTO_MS)
    })
    const alReanudar = () => { void registrarTelefono(estado) }
    window.addEventListener(EVENTO_REANUDAR, alReanudar)
    return () => {
      cancelado = true
      clearTimeout(reintento)
      window.removeEventListener(EVENTO_REANUDAR, alReanudar)
    }
    // `estado` cambia de identidad con cada aviso de la app; lo que importa es el token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])
}

/** Para _app.tsx: no dibuja nada. */
export function TelefonoDeLaApp(): null {
  useRegistroDelTelefono()
  return null
}

/** Solo para los tests. */
export function _olvidarUltimoRegistro(): void {
  ultimoRegistro = { token: '', cuando: 0 }
}
