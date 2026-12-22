import type { NextApiRequest, NextApiResponse } from 'next'
import { callBackend, origenPermitido, readRefreshCookie } from '@/lib/auth/bff'
import { TOKEN_DE_EXPO } from '@/lib/app/telefono'

// POST /api/app/prueba  { token }
// "Probar en este teléfono" (Configuración → Notificaciones, dentro de la app):
// la API le manda una notificación de prueba solo a este teléfono, y solo si
// está atado a la sesión del panel que la pide. Responde { enviado, motivo? }.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' })
  if (!origenPermitido(req)) return res.status(403).json({ error: 'ORIGEN_NO_PERMITIDO' })

  const token: unknown = req.body?.token
  if (typeof token !== 'string' || !TOKEN_DE_EXPO.test(token)) return res.status(400).json({ error: 'TOKEN_INVALIDO' })

  const refreshToken = readRefreshCookie(req, 'panel')
  if (!refreshToken) return res.status(401).json({ error: 'SIN_SESION' })

  try {
    const r = await callBackend('/app/dispositivos/prueba', { req, method: 'POST', body: { refreshToken, token } })
    return res.status(r.status).json(r.body ?? {})
  } catch {
    return res.status(502).json({ error: 'API_NO_RESPONDE' })
  }
}
