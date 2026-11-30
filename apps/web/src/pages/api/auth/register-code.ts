import type { NextApiRequest, NextApiResponse } from 'next'
import { callBackend, firstHeader, origenPermitido } from '@/lib/auth/bff'

// POST /api/auth/register-code
// Proxy de POST /auth/register/code: el código por email para registrarse con
// un email que ya está en la tienda. El backend responde igual exista o no.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' })
  if (!origenPermitido(req)) return res.status(403).json({ error: 'ORIGEN_NO_PERMITIDO' })

  const slug = firstHeader(req.headers['x-business-slug'])
  if (!slug) return res.status(400).json({ error: 'MISSING_SLUG', message: 'Falta la tienda de destino' })

  const { status, body } = await callBackend('/auth/register/code', {
    req,
    method: 'POST',
    body: req.body,
    slug,
  })

  return res.status(status).json(body ?? {})
}
