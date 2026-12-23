import type { NextApiRequest, NextApiResponse } from 'next'
import { callBackend, readRefreshCookie, clearRefreshCookie, origenPermitido } from '@/lib/auth/bff'
import { TOKEN_DE_EXPO } from '@/lib/app/telefono'

// POST /api/auth/logout
// Revoca el refresh token en el backend y limpia la cookie httpOnly del canal
// indicado (panel o customer). Solo toca la cookie de ESE canal — cerrar
// sesión de cliente en una pestaña no puede afectar la sesión de dueño (u
// otra de cliente) que viva en la otra cookie.
// Idempotente: si no hay cookie, igual responde 200.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' })
  if (!origenPermitido(req)) return res.status(403).json({ error: 'ORIGEN_NO_PERMITIDO' })

  const channel: unknown = req.body?.channel
  if (channel !== 'panel' && channel !== 'customer') {
    return res.status(400).json({ error: 'INVALID_CHANNEL' })
  }

  // Dentro de la app de celular, el superadmin manda el token de notificaciones
  // de este teléfono para darlo de baja: quien cierra sesión deja de recibir los
  // avisos del equipo en este teléfono (lib/app/telefono.ts).
  const dispositivo: unknown = req.body?.dispositivo
  const refreshToken = readRefreshCookie(req, channel)
  if (refreshToken) {
    await callBackend('/auth/logout', {
      req,
      method: 'POST',
      body: { refreshToken, ...(channel === 'panel' && typeof dispositivo === 'string' && TOKEN_DE_EXPO.test(dispositivo) ? { dispositivo } : {}) },
    })
  }

  clearRefreshCookie(res, req, channel)
  return res.status(200).json({ ok: true })
}
