// Los otros espacios de la cuenta, para los menús del panel (el del avatar, Más
// en el celular y el de los paneles de reservas): cada uno los pinta con sus filas.
import { useEffect, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useAlVolverAtras } from '@/hooks/useAlVolverAtras'
import { esVisitanteDemo } from '@/lib/demo/modo'
import { useEnApp } from '@/lib/app/enApp'
import { apexUrl } from '@/lib/tenant'
import { cambiarEspacio, otrosEspacios, type Espacio } from '@/lib/auth/espacios'

export interface EspaciosDeLaCuenta {
  otros: Espacio[]
  /** El que se está abriendo: mientras tanto no se puede tocar otro. */
  abriendo: string | null
  error: string
  abrir: (id: string) => void
  /** Dónde se crea otro espacio; null si no corresponde ofrecerlo. */
  crear: string | null
}

/** `activo`: recién cuando el menú se abre, para no pedir la lista en cada pantalla del panel. */
export function useEspacios(activo: boolean): EspaciosDeLaCuenta {
  const { user } = useAuth()
  // Crear otro espacio es el alta, que termina en elegir un plan: dentro de la app de celular no se ofrece
  // (las tiendas de apps no lo permiten, lib/app/enApp.ts). Cambiar entre los que ya tiene, sí.
  const enLaApp = useEnApp()
  const miembro = user?.type === 'member' && !esVisitanteDemo() ? user : null
  const [otros, setOtros] = useState<Espacio[]>([])
  const [abriendo, setAbriendo] = useState<string | null>(null)
  const [error, setError] = useState('')
  useAlVolverAtras(() => setAbriendo(null))

  const memberId = miembro?.member.id
  useEffect(() => {
    if (!activo || !memberId) return
    let vigente = true
    otrosEspacios().then(e => { if (vigente) setOtros(e) }).catch(() => undefined)
    return () => { vigente = false }
  }, [activo, memberId])

  const abrir = (id: string) => {
    if (abriendo) return
    setAbriendo(id)
    setError('')
    cambiarEspacio(id).then(
      url => { window.location.href = url },
      () => { setAbriendo(null); setError('No pudimos cambiar de espacio. Probá de nuevo.') },
    )
  }

  return { otros, abriendo, error, abrir, crear: miembro?.role === 'owner' && !enLaApp ? apexUrl('/onboarding/rubro') : null }
}
