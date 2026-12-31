import type { AuthUser } from '@/lib/auth/AuthContext'
import type { Guardado } from './local'
import type { Quien } from './tipos'

/** Quién entra a la caja, a partir de la sesión. null si no es alguien del equipo. */
export const quienDe = (user: AuthUser | null): Quien | null =>
  user?.type === 'member'
    ? { miembroId: user.member.id, nombre: user.member.name || user.member.email, rol: user.role, negocioId: user.business.id, negocio: user.business.name, subrubros: user.business.subrubros ?? [] }
    : null

/** Se puede entrar sin sesión si acá ya se vendió: están los productos y se sabe quién era. */
export const puedeEntrarSinSesion = (g: Pick<Guardado, 'quien' | 'base'>): boolean => !!g.quien && !!g.base
