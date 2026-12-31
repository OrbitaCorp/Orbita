// Varios espacios con la misma cuenta: una persona puede tener una tienda y un
// negocio de turnos con el mismo email. El login le deja elegir a cuál entrar y
// el menú del panel, pasar de uno a otro sin volver a poner la contraseña.
// Qué los vincula y por qué: apps/api/src/auth/espacios.ts.
import { ROOT_DOMAIN, sesionViajaASubdominios, tenantUrl } from '@/lib/tenant'
import { sitioDelNegocio } from '@/lib/reservas/destinoPanel'
import { esRubroTurismo } from '@/modules/turismo/tipos'
import { AuthError, authedFetch } from './authClient'
import type { Vuelta } from './volverAlPanel'

export interface Espacio {
  id: string
  nombre: string
  subdominio: string
  industry: string
  subrubros: string[]
}

/** Lo que devuelve el login (o Google) cuando hay más de un espacio: todavía no hay sesión. */
export interface ElegirEspacio {
  type: 'elegir_espacio'
  ticket: string
  espacios: Espacio[]
}

const RUBROS = { tienda: 'Tienda', turnos: 'Turnos', alquileres: 'Alquileres', gimnasio: 'Gimnasio', pos: 'Punto de venta' } as const

/** El módulo del espacio: "Tienda", "Turnos"… Traslados comparte el panel de Tienda, pero no es una. */
export const moduloDe = (e: Pick<Espacio, 'industry' | 'subrubros'>) =>
  esRubroTurismo(e.industry) ? 'Traslados' : RUBROS[sitioDelNegocio(e.industry, e.subrubros)]

/** "Turnos · barberia-norte.orbita.site": lo que distingue un espacio de otro con un nombre parecido. */
export const detalleDe = (e: Pick<Espacio, 'industry' | 'subrubros' | 'subdominio'>): string =>
  `${moduloDe(e)} · ${e.subdominio}.${ROOT_DOMAIN}`

/**
 * El panel de un negocio, para entrar recién logueado. Vive en su subdominio,
 * salvo donde la sesión no llega hasta ahí (dev con ROOT_DOMAIN=localhost):
 * ahí se entra por el mismo host, con el negocio en la ruta. `vuelta`: la
 * pantalla que había abierto antes del login, si era de este negocio.
 */
export const urlDelPanel = (n: { id: string; subdomain: string }, vuelta?: Vuelta | null): string => {
  if (!sesionViajaASubdominios()) return `/admin/${n.id}/ventas/dashboard`
  return tenantUrl(n.subdomain, vuelta?.slug === n.subdomain ? vuelta.ruta : '/panel')
}

type Sesion = { type: 'member'; business: { id: string; subdomain: string } }

async function sesionDe(res: Response): Promise<Sesion> {
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.business) throw new AuthError(res.status, data)
  return data as Sesion
}

/** Segundo paso del login: entra al espacio elegido. Devuelve la dirección de su panel. */
export async function elegirEspacio(ticket: string, businessId: string, vuelta?: Vuelta | null): Promise<string> {
  const res = await fetch('/api/auth/elegir-espacio', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket, businessId }),
  })
  return urlDelPanel((await sesionDe(res)).business, vuelta)
}

/** Los otros espacios de la cuenta con la que se está en el panel. */
export async function otrosEspacios(): Promise<Espacio[]> {
  const res = await authedFetch('/api/auth/espacios', { method: 'GET' })
  if (!res.ok) return []
  const data = (await res.json().catch(() => null)) as { actual: string; espacios: Espacio[] } | null
  return data?.espacios.filter(e => e.id !== data.actual) ?? []
}

/** Pasa la sesión a otro espacio de la cuenta. Devuelve la dirección de su panel. */
export async function cambiarEspacio(businessId: string): Promise<string> {
  const res = await authedFetch('/api/auth/cambiar-espacio', { method: 'POST', body: JSON.stringify({ businessId }) })
  return urlDelPanel((await sesionDe(res)).business)
}
