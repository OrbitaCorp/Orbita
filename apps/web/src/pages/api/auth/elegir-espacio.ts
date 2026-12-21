import type { NextApiRequest, NextApiResponse } from 'next'
import { callBackend, setRefreshCookie, origenPermitido } from '@/lib/auth/bff'

// POST /api/auth/elegir-espacio
// Segundo paso del login cuando la cuenta tiene más de un espacio: cambia el
// ticket que devolvió /api/auth/login (o Google) por la sesión del elegido.
// Mismo trato que el login: el refresh token va a la cookie httpOnly.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' })
  if (!origenPermitido(req)) return res.status(403).json({ error: 'ORIGEN_NO_PERMITIDO' })

  const { status, body } = await callBackend('/auth/elegir-espacio', {
    req,
    method: 'POST',
    body: { ticket: req.body?.ticket, businessId: req.body?.businessId },
  })
  if (status >= 400 || !body || typeof body !== 'object') {
    return res.status(status).json(body ?? { error: 'ELEGIR_ESPACIO_FAILED' })
  }

  const { refreshToken, ...rest } = body as Record<string, unknown>
  if (typeof refreshToken === 'string') setRefreshCookie(res, req, refreshToken, 'panel')
  return res.status(200).json(rest)
}
