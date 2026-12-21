import type { NextApiRequest, NextApiResponse } from 'next'
import { callBackend, firstHeader, readRefreshCookie, setRefreshCookie, origenPermitido } from '@/lib/auth/bff'

// POST /api/auth/cambiar-espacio
// Pasa la sesión del panel a otro espacio de la misma cuenta. La cookie del
// panel es una sola para todos los subdominios: queda la del espacio nuevo y la
// sesión del anterior se revoca, para no dejar una abierta que nadie ve.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' })
  if (!origenPermitido(req)) return res.status(403).json({ error: 'ORIGEN_NO_PERMITIDO' })

  const authorization = firstHeader(req.headers['authorization'])
  if (!authorization) return res.status(401).json({ error: 'NO_TOKEN' })

  const { status, body } = await callBackend('/auth/cambiar-espacio', {
    req,
    method: 'POST',
    body: { businessId: req.body?.businessId },
    authorization,
    slug: firstHeader(req.headers['x-business-slug']),
  })
  if (status >= 400 || !body || typeof body !== 'object') {
    return res.status(status).json(body ?? { error: 'CAMBIAR_ESPACIO_FAILED' })
  }

  const { refreshToken, ...rest } = body as Record<string, unknown>
  if (typeof refreshToken !== 'string') return res.status(502).json({ error: 'CAMBIAR_ESPACIO_FAILED' })
  const anterior = readRefreshCookie(req, 'panel')
  setRefreshCookie(res, req, refreshToken, 'panel')
  // Si no se puede revocar, vence sola: no es motivo para frenar el cambio.
  if (anterior) await callBackend('/auth/logout', { req, method: 'POST', body: { refreshToken: anterior } }).catch(() => undefined)
  return res.status(200).json(rest)
}
