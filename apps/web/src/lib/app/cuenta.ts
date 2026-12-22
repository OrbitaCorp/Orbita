// ─── De quién es la sesión, para la app ─────────────────────────────────────
//
// Dentro de la app (apps/mobile), una sesión del equipo de Órbita queda detrás
// del bloqueo del teléfono: cada vez que se abre la app se pide la huella, la
// cara o el patrón, en lugar del email, la contraseña y el código que llega por
// mail (apps/mobile/src/bloqueo). La app no sabe quién entró (la sesión es de
// la web, una cookie que ella no lee), así que se lo dice la web:
//
//   - En cada pantalla con sesión de panel, de quién es: del equipo de Órbita
//     (superadmin) o de un negocio. La de un negocio no se bloquea.
//   - Que no hay sesión no se avisa desde acá: lo dice la entrada de la app
//     cuando muestra el formulario (pages/app/index.tsx), que es a donde
//     termina toda sesión cerrada o vencida.
//   - "Recién entró con su contraseña" lo dice solo la entrada, que es donde se
//     entra: a esa persona la app no le pide además la huella.
//
// Y al revés: desde la pantalla de bloqueo se puede elegir "Entrar con email y
// contraseña". La app le pide a la página que cierre la sesión (el evento
// `orbitaapp:salir`, que despacha su guion) y la página la cierra como siempre.
//
// Fuera de la app nada de esto hace nada.

import { useEffect } from 'react'
import { useRouter } from 'next/router'
import type { AuthUser } from '@/lib/auth/AuthContext'
import { useAuth } from '@/hooks/useAuth'
import { apexUrl } from '@/lib/tenant'
import { avisarALaApp } from './puente'
import { datosDeApp } from './enApp'

export const EVENTO_SALIR = 'orbitaapp:salir'

export type CuentaDeLaApp = 'equipo' | 'negocio'

/** De quién es la sesión a los ojos de la app. Un cliente de una tienda no tiene panel: null. */
export function cuentaDe(user: AuthUser | null | undefined): CuentaDeLaApp | null {
  if (user?.type === 'platform_admin') return 'equipo'
  if (user?.type === 'member') return 'negocio'
  return null
}

/** La entrada de la app avisa ella misma (sabe si la persona recién entró): acá no se repite. */
export const avisaLaEntrada = (ruta: string): boolean => ruta === '/app'

/**
 * Le cuenta a la app de quién es la sesión y atiende su pedido de cerrarla. Va
 * en _app.tsx: vale igual para el superadmin y para el panel de cualquier rubro.
 */
export function useCuentaEnLaApp(): void {
  const router = useRouter()
  const { status, user, logout } = useAuth()
  const de = status === 'authenticated' ? cuentaDe(user) : null
  const enLaEntrada = avisaLaEntrada(router.pathname)

  useEffect(() => {
    if (!de || enLaEntrada || !datosDeApp()) return
    avisarALaApp({ tipo: 'cuenta', de })
  }, [de, enLaEntrada])

  useEffect(() => {
    if (!datosDeApp()) return
    const salir = () => {
      // Con `replace`: la pantalla que se deja no queda en el historial. La entrada muestra el formulario.
      void logout().finally(() => window.location.replace(apexUrl('/app')))
    }
    window.addEventListener(EVENTO_SALIR, salir)
    return () => window.removeEventListener(EVENTO_SALIR, salir)
  }, [logout])
}

/** Para _app.tsx: no dibuja nada. */
export function CuentaEnLaApp(): null {
  useCuentaEnLaApp()
  return null
}
