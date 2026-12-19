import type { NextApiRequest, NextApiResponse } from 'next'
import { callBackend, firstHeader } from '@/lib/auth/bff'

// GET /api/auth/espacios
// Los espacios de la cuenta con la que se está en el panel. Pasa por el BFF por
// lo mismo que /api/auth/me: evitar CORS bajo subdominios.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' })

  const authorization = firstHeader(req.headers['authorization'])
  if (!authorization) return res.status(401).json({ error: 'NO_TOKEN' })

  const slug = firstHeader(req.headers['x-business-slug'])
  const { status, body } = await callBackend('/auth/espacios', { req, method: 'GET', authorization, slug })
  return res.status(status).json(body ?? { error: 'ESPACIOS_FAILED' })
}
