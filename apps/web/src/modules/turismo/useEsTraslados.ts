import { useAuth } from '@/hooks/useAuth'
import { esRubroTurismo } from './tipos'

/** ¿El panel abierto es el de un negocio de Traslados? Para las pantallas que comparte con la tienda. */
export function useEsTraslados(): boolean {
  const { user } = useAuth()
  return user?.type === 'member' && esRubroTurismo(user.business.industry)
}
