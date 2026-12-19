// Los otros espacios de la cuenta, para los menús del panel (el del avatar, Más
// en el celular y el de los paneles de reservas): cada uno los pinta con sus filas.
import { useEffect, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { esVisitanteDemo } from '@/lib/demo/modo'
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
  const miembro = user?.type === 'member' && !esVisitanteDemo() ? user : null
  const [otros, setOtros] = useState<Espacio[]>([])
  const [abriendo, setAbriendo] = useState<string | null>(null)
  const [error, setError] = useState('')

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

  return { otros, abriendo, error, abrir, crear: miembro?.role === 'owner' ? apexUrl('/onboarding/rubro') : null }
}
