import type { NextApiRequest, NextApiResponse } from 'next'
import { callBackend, firstHeader, origenPermitido, readRefreshCookie } from '@/lib/auth/bff'
import { appDesdeUserAgent } from '@/lib/app/enApp'
import { TOKEN_DE_EXPO } from '@/lib/app/telefono'

// POST /api/app/dispositivo  { token }
// Ata el teléfono (su token de Expo) a la sesión del superadmin, para que le
// lleguen los avisos del equipo de Órbita (lib/app/telefono.ts). La sesión es la
// cookie httpOnly del panel: la app no la puede leer, por eso el registro pasa
// por acá y no lo hace la app sola. La API valida que la sesión sea de alguien
// del equipo y guarda el teléfono (apps/api/src/notificaciones-app); con la de
// un negocio responde 401.
//
// Solo desde la app: la plataforma y la versión salen de su User-Agent
// (lib/app/enApp.ts). No es una barrera de seguridad (el User-Agent se puede
// inventar), es no guardar teléfonos que nunca van a existir.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' })
  if (!origenPermitido(req)) return res.status(403).json({ error: 'ORIGEN_NO_PERMITIDO' })

  const app = appDesdeUserAgent(firstHeader(req.headers['user-agent']))
  if (!app?.plataforma) return res.status(400).json({ error: 'SOLO_EN_LA_APP' })

  const token: unknown = req.body?.token
  if (typeof token !== 'string' || !TOKEN_DE_EXPO.test(token)) return res.status(400).json({ error: 'TOKEN_INVALIDO' })

  const refreshToken = readRefreshCookie(req, 'panel')
  if (!refreshToken) return res.status(401).json({ error: 'SIN_SESION' })

  try {
    const r = await callBackend('/app/dispositivos', {
      req,
      method: 'POST',
      body: { refreshToken, token, plataforma: app.plataforma, version: app.version },
    })
    return res.status(r.status).json(r.body ?? {})
  } catch {
    return res.status(502).json({ error: 'API_NO_RESPONDE' })
  }
}
