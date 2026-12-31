// Cerrar sesión desde un panel de reservas, solo con una sesión de verdad (no en la demo ni dibujado
// suelto). Como en Tienda (Header.tsx): con recarga completa a /login, que la app de celular atrapa
// para volver a su entrada. El cierre da de baja este teléfono para las notificaciones
// (lib/auth/AuthContext.tsx#logout).
import { useState } from 'react'
import { useAuthSiHay } from '@/lib/auth/AuthContext'

/** `antes`: si contesta false, no se cierra (en la caja, si quedan ventas sin mandar). */
export function useSalir(antes?: () => Promise<boolean>) {
  const auth = useAuthSiHay()
  const conSesion = auth?.status === 'authenticated' && !!auth.user && auth.user.type !== 'customer'
  const [saliendo, setSaliendo] = useState(false)
  const salir = async () => {
    if (!auth || saliendo || (antes && !(await antes()))) return
    setSaliendo(true)
    await auth.logout()
    window.location.href = '/login'
  }
  return { auth, conSesion, saliendo, salir }
}
