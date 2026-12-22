import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  _olvidarUltimoRegistro, esRutaDePanel, estadoDelTelefono, normalizar, probarTelefono, registrarTelefono, tokenDelTelefono,
} from '../telefono'
import { AL_CELULAR_POR_DEFECTO, GRUPOS, aplica, completar } from '@/modules/ventas/panel/configuracion/Notificaciones'

const TOKEN = 'ExponentPushToken[abcdefghijklmnop]'
const UA_APP = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Mobile Safari/537.36 OrbitaApp/1.0.0 (android)'
const concedido = { disponible: true, permiso: 'concedido' as const, puedePreguntar: false, token: TOKEN }

function respuesta(status: number, cuerpo: unknown = {}) {
  return { ok: status >= 200 && status < 300, status, json: async () => cuerpo } as Response
}

describe('lo que cuenta la app del teléfono', () => {
  it('se revisa antes de creerlo', () => {
    expect(normalizar(null)).toBeNull()
    expect(normalizar('hola')).toBeNull()
    expect(normalizar({ disponible: true, permiso: 'concedido', puedePreguntar: false, token: TOKEN })).toEqual(concedido)
    // Un token que no es de Expo no se usa; sin permiso, tampoco hay token.
    expect(normalizar({ disponible: true, permiso: 'concedido', token: 'cualquier-cosa' })?.token).toBeNull()
    expect(normalizar({ disponible: true, permiso: 'denegado', puedePreguntar: true, token: TOKEN })).toEqual({ disponible: true, permiso: 'denegado', puedePreguntar: true, token: null })
    expect(normalizar({ permiso: 'raro' })).toEqual({ disponible: false, permiso: 'sin-preguntar', puedePreguntar: false, token: null })
  })

  it('fuera de la app no hay teléfono', () => {
    vi.stubGlobal('window', {})
    expect(estadoDelTelefono()).toBeNull()
    expect(tokenDelTelefono()).toBeNull()
    vi.stubGlobal('window', { __orbitaApp: { notificaciones: concedido } })
    expect(tokenDelTelefono()).toBe(TOKEN)
    vi.unstubAllGlobals()
  })

  it('las rutas del panel de un negocio (el superadmin no recibe avisos de un negocio)', () => {
    expect(esRutaDePanel('/admin/[negocioId]/ventas/[[...seccion]]')).toBe(true)
    expect(esRutaDePanel('/panel/turnos')).toBe(true)
    expect(esRutaDePanel('/panel')).toBe(true)
    expect(esRutaDePanel('/superadmin')).toBe(false)
    expect(esRutaDePanel('/app')).toBe(false)
    expect(esRutaDePanel('/administracion')).toBe(false)
  })
})

describe('registrar el teléfono con la sesión del panel', () => {
  const fetchMock = vi.fn()
  beforeEach(() => {
    _olvidarUltimoRegistro()
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('navigator', { userAgent: UA_APP })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('manda el token con la plataforma y la versión de la app', async () => {
    fetchMock.mockResolvedValue(respuesta(200, { ok: true }))
    expect(await registrarTelefono(concedido)).toBe('ok')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/app/dispositivo')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ token: TOKEN, plataforma: 'android', version: '1.0.0' })
  })

  it('no repite el mismo registro en 10 minutos, salvo que se fuerce', async () => {
    fetchMock.mockResolvedValue(respuesta(200))
    await registrarTelefono(concedido, { ahora: 1_000_000 })
    await registrarTelefono(concedido, { ahora: 1_000_000 + 5 * 60_000 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await registrarTelefono(concedido, { ahora: 1_000_000 + 5 * 60_000, forzar: true })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await registrarTelefono(concedido, { ahora: 1_000_000 + 16 * 60_000 })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('sin sesión lo dice (se reintenta), y un error no queda como registrado', async () => {
    fetchMock.mockResolvedValueOnce(respuesta(401)).mockResolvedValueOnce(respuesta(500)).mockRejectedValueOnce(new Error('sin red'))
    expect(await registrarTelefono(concedido)).toBe('sin-sesion')
    expect(await registrarTelefono(concedido)).toBe('fallo')
    expect(await registrarTelefono(concedido)).toBe('fallo')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('fuera de la app, o sin token, no manda nada', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 Chrome/140' })
    expect(await registrarTelefono(concedido)).toBe('fallo')
    vi.stubGlobal('navigator', { userAgent: UA_APP })
    expect(await registrarTelefono({ ...concedido, token: null })).toBe('fallo')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('la prueba devuelve si salió y, si no, por qué', async () => {
    fetchMock.mockResolvedValueOnce(respuesta(200, { enviado: true }))
    expect(await probarTelefono(TOKEN)).toEqual({ enviado: true, motivo: undefined })
    fetchMock.mockResolvedValueOnce(respuesta(200, { enviado: false, motivo: 'sin-registrar' }))
    expect(await probarTelefono(TOKEN)).toEqual({ enviado: false, motivo: 'sin-registrar' })
    fetchMock.mockRejectedValueOnce(new Error('sin red'))
    expect(await probarTelefono(TOKEN)).toEqual({ enviado: false, motivo: 'red' })
  })
})

describe('Configuración → Notificaciones: el celular', () => {
  // Lo que viene prendido al celular tiene que ser lo mismo en la pantalla y en
  // la API: si no, la pantalla mostraría prendido algo que no llega (o al revés).
  it('los valores por defecto son los de la API', () => {
    const fuente = readFileSync(new URL('../../../../../api/src/notificaciones-app/avisos.ts', import.meta.url), 'utf8')
    const bloque = /CELULAR_POR_DEFECTO[^=]*=\s*\{([\s\S]*?)\};/.exec(fuente)?.[1] ?? ''
    const api = Object.fromEntries([...bloque.matchAll(/(\w+):\s*(true|false)/g)].map(m => [m[1], m[2] === 'true']))
    const eventos = GRUPOS.flatMap(g => g.eventos.map(e => e.key)).filter(k => aplica(k, 'app'))
    expect(eventos.length).toBeGreaterThan(10)
    for (const evento of eventos) expect(AL_CELULAR_POR_DEFECTO[evento], evento).toBe(api[evento])
  })

  it('una matriz guardada antes del celular toma los de fábrica; lo guardado gana', () => {
    const m = completar({ nuevo_pedido: { panel: true, email: true }, resumen_diario: { panel: true, email: false, app: true } })
    expect(m.nuevo_pedido).toEqual({ panel: true, email: true, app: true })
    expect(m.resumen_diario).toEqual({ panel: true, email: false, app: true })
    expect(m.cliente_nuevo).toEqual({ panel: true, email: false, app: false })
    // La invitación le llega al cliente: no tiene celular.
    expect(m.invitacion_cuenta_invitado).not.toHaveProperty('app')
    // Lo viejo de WhatsApp no vuelve.
    expect(completar({ nuevo_pedido: { panel: true, email: false, whatsapp: true } }).nuevo_pedido).not.toHaveProperty('whatsapp')
  })
})
