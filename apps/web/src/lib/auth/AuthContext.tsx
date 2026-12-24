import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { marcarCierreDeSesion } from './volverAlPanel'
import type { ReactNode } from 'react'
import { useRouter } from 'next/router'
import { currentSlug, authChannel } from '@/lib/tenant'
import { AuthError, bffFetch, tokenStore, tryRefresh } from './authClient'
import { esTiendaDemo, esVisitanteDemo, marcarVisitanteDemo } from '@/lib/demo/modo'
import { useOrbiStore } from '@/components/orbi/useOrbiStore'
import { cambiaDeIdentidad } from './identidad'
import type { ElegirEspacio } from './espacios'
import { tokenDelTelefono } from '@/lib/app/telefono'
import { esCuentaDeDemostracion, establecerModoDemo } from '@/lib/platform/demo/modo'

// ─── Tipos del usuario autenticado ──────────────────────────────────────────
// El shape lo define el backend (login / GET /auth/me). Ver CONTRATO_API.md.

export interface Business {
  id: string
  name: string
  subdomain: string
  mode: string
  // El rubro del onboarding ("Indumentaria", "Electrónica", …). Solo viene en
  // GET /auth/me (lo que rearma la sesión en cada carga); en la respuesta del
  // login puede faltar, por eso es opcional. Se usa para adaptar la UI al
  // rubro (ej: motivos de devolución según qué se vende).
  industry?: string
  // Los subrubros del alta (Tienda: indumentaria…; Turnos: el rubro, barberia…).
  // Igual que `industry`, solo en GET /auth/me. Con él /panel sabe a qué panel ir.
  subrubros?: string[]
}

export type AuthUser =
  | {
      type: 'member'
      // hasTempPassword: entró con la temporal que le generó el dueño desde
      // Equipo. Mientras sea true, RequireAuth manda a Mi perfil a elegir una
      // propia (hallazgo contrasena-temporal-reseteo, auditoría interna
      // 09/09). Opcional porque viene del backend: una API vieja no lo manda.
      member: { id: string; name: string; email: string; status?: string; hasTempPassword?: boolean }
      role: string
      permissions: string[]
      business: Business
    }
  | {
      type: 'customer'
      customer: { id: string; firstName: string; lastName: string | null; email: string | null; avatarUrl: string | null }
      business: Business
    }
  | {
      // Super admin de plataforma: identidad cross-tenant, sin `business`.
      type: 'platform_admin'
      // hasTempPassword: entró con la contraseña temporal que le generó un superadmin desde Admins; el panel le
      // obliga a elegir una propia antes de usarlo. Opcional: una API vieja no lo manda.
      // permisos: lo que un superadmin le habilitó a esta persona sin cambiarle el rol (modules/superadmin/permisos.ts).
      admin: { id: string; name: string; email: string; role: string; hasTempPassword?: boolean; permisos?: string[] }
    }

// Segundo factor del login de platform admin (RBT-647): la contraseña (o
// Google) ya se validó, pero todavía no hay sesión — falta el código que
// llegó por mail. `login()`/`loginWithGoogleExchange` pueden devolver esto
// en vez de un AuthUser.
export interface PlatformAdminMfaChallenge {
  type: 'platform_admin_mfa_required'
  email: string
}

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

export interface RegisterPayload {
  firstName: string
  lastName?: string
  email: string
  phone?: string
  password: string
  /** Solo si el email ya está en la tienda: el código de pedirCodigoDeRegistro(). */
  code?: string
}

interface AuthContextValue {
  status: AuthStatus
  user: AuthUser | null
  // Sin negocio en la dirección (orbita.site/login) puede devolver los espacios para elegir: todavía sin sesión.
  login: (email: string, password: string) => Promise<AuthUser | PlatformAdminMfaChallenge | ElegirEspacio>
  verifyPlatformAdminCode: (email: string, code: string) => Promise<AuthUser>
  register: (payload: RegisterPayload) => Promise<AuthUser>
  logout: () => Promise<void>
  // Actualiza el avatar del cliente en memoria sin pegarle a /auth/me — lo usa
  // Perfil.tsx justo después de subir una foto nueva, para que el header (que
  // lee el avatar de acá, no de /me) la refleje al toque, sin recargar.
  updateAvatar: (avatarUrl: string | null) => void
  // El admin de plataforma ya eligió una contraseña propia: saca la marca de temporal en memoria (sin volver a loguear).
  marcarContrasenaPropia: () => void
  // Zona peligrosa cambió el modo de venta (checkout ↔ vidriera): el menú del panel lo lee de acá.
  cambiarModoDelNegocio: (mode: 'FULL' | 'SHOWCASE') => void
  forgotPassword: (email: string) => Promise<void>
  verifyResetCode: (email: string, code: string) => Promise<void>
  resetPassword: (email: string, code: string, newPassword: string) => Promise<{ userType: 'MEMBER' | 'CUSTOMER' | 'PLATFORM_ADMIN' }>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function authHeaders(): HeadersInit {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const slug = currentSlug()
  if (slug) headers['X-Business-Slug'] = slug
  return headers
}

// El modo demostración del superadmin (lib/platform/demo/modo.ts) depende de
// quién es el usuario de la sesión: la cuenta que se les da a Apple y a Google
// para revisar la app ve negocios de ejemplo en lugar de pedirle datos a la
// API. Se prende y se apaga ACÁ, envolviendo lo que recibe cada `setUser` que
// pone o saca al usuario (al entrar, al rearmar la sesión con /me, al salir):
// así queda fijado antes de que React vuelva a dibujar a los hijos. Con un
// `useEffect` de este proveedor llegaría tarde: los efectos de los hijos corren
// antes que los del padre, y el superadmin ya habría salido a pedir datos
// reales. Los `setUser` que solo retocan al usuario que ya está (el avatar, la
// marca de contraseña temporal, el modo de venta) no cambian quién es: no lo
// necesitan.
function conSuModo<U extends AuthUser | null>(user: U): U {
  establecerModoDemo(esCuentaDeDemostracion(user))
  return user
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)
  // Quién está logueado AHORA, legible desde login() (que es un useCallback
  // sin dependencias y vería el `user` del primer render). Solo lo usa login()
  // para saber si entró otra persona; no cambia nada del flujo de auth.
  const usuarioActual = useRef<AuthUser | null>(null)
  useEffect(() => {
    usuarioActual.current = user
  }, [user])

  // Bootstrap: en cada carga completa intentamos recuperar la sesión desde la
  // cookie httpOnly de refresh. Esto también resuelve el handoff entre
  // subdominios (dueño que aterriza en {slug}.orbita.local/panel sin token en
  // memoria): la cookie está compartida en .orbita.local, se refresca acá, y
  // /auth/me confirma que el token es válido PARA ESTE tenant (si no, 401 →
  // anónimo, preservando el aislamiento).
  //
  // El wizard de onboarding (/onboarding/*) es la única superficie donde el
  // usuario NUNCA tiene sesión previa por definición — todavía no existe ni
  // cuenta ni negocio. Ahí este refresh siempre da 401 (NO_SESSION), y
  // ninguna pantalla del wizard lee `status`/`user` (plan.tsx solo usa la
  // función `login()`, no el resultado del bootstrap) — es una llamada de
  // red garantizada a fallar, sin ningún consumidor. La salteamos ahí.
  useEffect(() => {
    if (router.pathname.startsWith('/onboarding')) {
      setStatus('anonymous')
      return
    }
    let cancelled = false
    ;(async () => {
      const refreshed = await tryRefresh()
      if (!refreshed) {
        if (!cancelled) {
          setUser(conSuModo(null))
          setStatus('anonymous')
        }
        return
      }
      const res = await bffFetch('/api/auth/me', { method: 'GET' })
      if (cancelled) return
      if (res.ok) {
        setUser(conSuModo((await res.json()) as AuthUser))
        setStatus('authenticated')
      } else {
        tokenStore.set(null) // token válido pero no para este tenant → anónimo acá
        setUser(conSuModo(null))
        setStatus('anonymous')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback(async (email: string, password: string): Promise<AuthUser | PlatformAdminMfaChallenge | ElegirEspacio> => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ email, password }),
    })
    const data = (await res.json().catch(() => null)) as
      | (AuthUser & { token: string })
      | PlatformAdminMfaChallenge
      | ElegirEspacio
      | { error?: string; message?: string }
      | null
    if (!res.ok) throw new AuthError(res.status, data as { error?: string; message?: string })

    // Contraseña correcta pero todavía falta el código de mail — sin sesión,
    // sin tokenStore/setUser: no hay nada autenticado todavía.
    if (data && (data as PlatformAdminMfaChallenge).type === 'platform_admin_mfa_required') {
      return data as PlatformAdminMfaChallenge
    }
    // La contraseña sirve en más de un espacio: falta que elija a cuál entrar (lib/auth/espacios.ts).
    if (data && (data as ElegirEspacio).type === 'elegir_espacio') return data as ElegirEspacio

    const { token, ...rest } = data as AuthUser & { token: string }
    // Otra persona u otro negocio en la misma pestaña (POS compartido entre
    // empleados): el chat de Orbi en memoria es de quien estaba antes. Se
    // corta su respuesta en curso y se vacía antes de dar paso al nuevo.
    if (cambiaDeIdentidad(usuarioActual.current, rest as AuthUser)) {
      useOrbiStore.getState().reset()
    }
    tokenStore.set(token)
    setUser(conSuModo(rest as AuthUser))
    setStatus('authenticated')
    return rest as AuthUser
  }, [])

  // Confirma el código de 6 dígitos del segundo factor y recién ahí queda
  // autenticado — mismo tratamiento de respuesta que login().
  const verifyPlatformAdminCode = useCallback(async (email: string, code: string): Promise<AuthUser> => {
    const res = await fetch('/api/auth/platform/verify-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code }),
    })
    const data = (await res.json().catch(() => null)) as (AuthUser & { token: string }) | { error?: string; message?: string } | null
    if (!res.ok) throw new AuthError(res.status, data as { error?: string; message?: string })

    const { token, ...rest } = data as AuthUser & { token: string }
    tokenStore.set(token)
    setUser(conSuModo(rest as AuthUser))
    setStatus('authenticated')
    return rest as AuthUser
  }, [])

  // El backend loguea directo al registrarse (mismo criterio que login): no
  // tiene sentido pedirle al cliente que reingrese la contraseña que acaba de
  // elegir hace 2 segundos.
  const register = useCallback(async (payload: RegisterPayload): Promise<AuthUser> => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    })
    const data = (await res.json().catch(() => null)) as (AuthUser & { token: string }) | { error?: string; message?: string } | null
    if (!res.ok) throw new AuthError(res.status, data as { error?: string; message?: string })

    const { token, ...rest } = data as AuthUser & { token: string }
    tokenStore.set(token)
    setUser(conSuModo(rest as AuthUser))
    setStatus('authenticated')
    return rest as AuthUser
  }, [])

  const updateAvatar = useCallback((avatarUrl: string | null): void => {
    setUser((prev) => (prev?.type === 'customer' ? { ...prev, customer: { ...prev.customer, avatarUrl } } : prev))
  }, [])

  const marcarContrasenaPropia = useCallback((): void => {
    setUser((prev) => (prev?.type === 'platform_admin' ? { ...prev, admin: { ...prev.admin, hasTempPassword: false } } : prev))
  }, [])

  const cambiarModoDelNegocio = useCallback((mode: 'FULL' | 'SHOWCASE'): void => {
    setUser((prev) => (prev?.type === 'member' ? { ...prev, business: { ...prev.business, mode } } : prev))
  }, [])

  const logout = useCallback(async (): Promise<void> => {
    // El chat de Orbi (y su stream en curso) es de quien se va. Hoy el logout
    // del panel recarga la página, pero el POS comparte terminal entre
    // empleados y no hay que depender de eso. reset() también aborta.
    // En try/catch: si limpiar Orbi fallara, el logout igual tiene que
    // terminar; quedarse con la sesión abierta es peor que un chat sin vaciar.
    try {
      useOrbiStore.getState().reset()
    } catch {
      // Nada que hacer: lo importante es seguir con el cierre de sesión.
    }
    // Visitante de la demo: su sesión no tiene cookie propia, y el logout del
    // BFF borraría la cookie de panel de un dueño real que esté mirando la
    // demo (ver lib/demo/modo.ts). Alcanza con olvidar el token.
    if (esVisitanteDemo() || (esTiendaDemo() && authChannel() === 'customer')) {
      marcarVisitanteDemo(false)
      tokenStore.set(null)
      setUser(conSuModo(null))
      setStatus('anonymous')
      return
    }
    // Dentro de la app, el token de notificaciones de este teléfono viaja para
    // darlo de baja: después de cerrar sesión no le llegan más avisos del equipo.
    const dispositivo = tokenDelTelefono()
    marcarCierreDeSesion()
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: authChannel(), ...(dispositivo ? { dispositivo } : {}) }),
    }).catch(() => {})
    tokenStore.set(null)
    setUser(conSuModo(null))
    setStatus('anonymous')
  }, [])

  // El backend nunca revela si el email existe (siempre 204) — no hay nada
  // que distinguir acá salvo errores reales de red/servidor (429, 500).
  const forgotPassword = useCallback(async (email: string): Promise<void> => {
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ email }),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => null)
      throw new AuthError(res.status, data)
    }
  }, [])

  // No consume el código (eso lo hace resetPassword) — solo confirma que es
  // válido antes de pedirle la contraseña nueva al usuario.
  const verifyResetCode = useCallback(async (email: string, code: string): Promise<void> => {
    const res = await fetch('/api/auth/verify-reset-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code }),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => null)
      throw new AuthError(res.status, data)
    }
  }, [])

  const resetPassword = useCallback(async (email: string, code: string, newPassword: string) => {
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code, newPassword }),
    })
    const data = (await res.json().catch(() => null)) as
      | { userType: 'MEMBER' | 'CUSTOMER' | 'PLATFORM_ADMIN' }
      | { error?: string; message?: string }
      | null
    if (!res.ok) throw new AuthError(res.status, data as { error?: string; message?: string })
    return data as { userType: 'MEMBER' | 'CUSTOMER' | 'PLATFORM_ADMIN' }
  }, [])

  return (
    <AuthContext.Provider value={{ status, user, login, verifyPlatformAdminCode, register, logout, updateAvatar, marcarContrasenaPropia, cambiarModoDelNegocio, forgotPassword, verifyResetCode, resetPassword }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}

/**
 * Como useAuth, pero null fuera de <AuthProvider>: para piezas compartidas que
 * también se dibujan sueltas (el armazón de los paneles de reservas en el
 * manual o en una prueba) y ofrecen algo de la sesión solo si la hay.
 */
export function useAuthSiHay(): AuthContextValue | null {
  return useContext(AuthContext)
}
