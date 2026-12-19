// Cambiar de espacio: la cookie del panel queda en la sesión nueva, la anterior se
// revoca y el refresh token nunca llega al navegador en el cuerpo.
import { afterEach, describe, expect, it, vi } from 'vitest'
import cambiar from '@/pages/api/auth/cambiar-espacio'

function pedir(respuesta: { status: number; body: unknown }, headers: Record<string, string> = {}) {
  const llamadas: { url: string; body: unknown }[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    llamadas.push({ url, body: JSON.parse(String(init.body)) })
    return new Response(JSON.stringify(respuesta.body), { status: respuesta.status, headers: { 'content-type': 'application/json' } })
  }))
  const salida: { status?: number; json?: unknown; cookie?: string } = {}
  const res = {
    status(s: number) { salida.status = s; return this },
    json(j: unknown) { salida.json = j; return this },
    setHeader(_: string, v: string) { salida.cookie = v },
  }
  const req = {
    method: 'POST', body: { businessId: 'b2' }, socket: {},
    headers: { host: 'tienda.orbita.local', origin: 'http://tienda.orbita.local', authorization: 'Bearer t', cookie: 'orbita_refresh_panel=viejo', ...headers },
  }
  return cambiar(req as never, res as never).then(() => ({ salida, llamadas }))
}

afterEach(() => vi.unstubAllGlobals())

describe('POST /api/auth/cambiar-espacio', () => {
  it('guarda la sesión nueva en la cookie y revoca la anterior', async () => {
    const { salida, llamadas } = await pedir({ status: 200, body: { type: 'member', refreshToken: 'nuevo', business: { id: 'b2' } } })
    expect(salida.status).toBe(200)
    expect(salida.json).toEqual({ type: 'member', business: { id: 'b2' } })
    expect(salida.cookie).toContain('orbita_refresh_panel=nuevo')
    expect(llamadas[1].url).toMatch(/\/auth\/logout$/)
    expect(llamadas[1].body).toEqual({ refreshToken: 'viejo' })
  })
  it('si la API no lo permite, la sesión actual queda como estaba', async () => {
    const { salida, llamadas } = await pedir({ status: 403, body: { message: 'no' } })
    expect(salida.status).toBe(403)
    expect(salida.cookie).toBeUndefined()
    expect(llamadas).toHaveLength(1)
  })
  it('no acepta un pedido de otro sitio', async () => {
    const { salida, llamadas } = await pedir({ status: 200, body: {} }, { origin: 'https://otro.com' })
    expect(salida.status).toBe(403)
    expect(llamadas).toHaveLength(0)
  })
})
