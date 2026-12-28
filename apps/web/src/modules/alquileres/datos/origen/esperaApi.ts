// «Avisame si se libera» en el sitio de un negocio real: GET y POST
// /storefront/:slug/alquileres/espera, sin sesión. Si la API todavía no lo
// tiene (el front sale unos minutos antes) o el negocio no lo usa, no se ofrece.
import type { PedidoDeAviso } from '../huecos'

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'
const url = (slug: string) => `${API_BASE}/storefront/${encodeURIComponent(slug)}/alquileres/espera`

export async function tomaAvisos(slug: string): Promise<boolean> {
  try {
    const res = await fetch(url(slug))
    return res.ok && ((await res.json()) as { abierta?: unknown }).abierta === true
  } catch {
    return false
  }
}

/** null si quedó anotado; si no, qué decirle a la persona. */
export async function pedirAviso(slug: string, p: PedidoDeAviso): Promise<string | null> {
  const { unidadId, ...resto } = p
  try {
    const res = await fetch(url(slug), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recursoId: unidadId, ...resto }) })
    if (res.ok) return null
    if (res.status === 429) return 'Hiciste varios pedidos seguidos. Esperá un minuto y probá de nuevo.'
    const m = ((await res.json().catch(() => null)) as { message?: unknown } | null)?.message
    const texto = Array.isArray(m) ? m[0] : m
    return typeof texto === 'string' && texto ? texto : 'No pudimos anotarte. Probá de nuevo en un rato.'
  } catch {
    return 'No pudimos conectarnos. Revisá tu conexión y probá de nuevo.'
  }
}
