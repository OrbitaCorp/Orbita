import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  _olvidarUltimoRegistro, esRutaDelEquipo, estadoDelTelefono, normalizar, probarEsteTelefono, probarTelefono, registrarTelefono, tokenDelTelefono,
} from '../telefono'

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

  it('el teléfono se registra en el superadmin y en ningún otro lado: la app es del equipo', () => {
    expect(esRutaDelEquipo('/superadmin')).toBe(true)
    expect(esRutaDelEquipo('/superadmin/negocios/[id]')).toBe(true)
    // El panel de un negocio no registra nada, y la entrada todavía no tiene sesión.
    expect(esRutaDelEquipo('/admin/[negocioId]/ventas/[[...seccion]]')).toBe(false)
    expect(esRutaDelEquipo('/panel/turnos')).toBe(false)
    expect(esRutaDelEquipo('/app')).toBe(false)
    expect(esRutaDelEquipo('/superadministracion')).toBe(false)
  })
})

describe('registrar el teléfono con la sesión del superadmin', () => {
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

  it('si la API todavía no lo tenía, lo registra y prueba otra vez', async () => {
    const adonde = () => fetchMock.mock.calls.map(([url]) => String(url).split('/').pop())
    fetchMock.mockResolvedValueOnce(respuesta(200, { enviado: false, motivo: 'sin-registrar' })).mockResolvedValueOnce(respuesta(200, { ok: true })).mockResolvedValueOnce(respuesta(200, { enviado: true }))
    expect(await probarEsteTelefono(concedido)).toBe(true)
    expect(adonde()).toEqual(['prueba', 'dispositivo', 'prueba'])
    // Sin sesión no hay a quién atarlo, y si Apple no la recibió, registrarlo de nuevo no cambia nada.
    fetchMock.mockReset()
    fetchMock.mockResolvedValueOnce(respuesta(200, { enviado: false, motivo: 'sin-registrar' })).mockResolvedValueOnce(respuesta(401))
    expect(await probarEsteTelefono(concedido)).toBe(false)
    expect(adonde()).toEqual(['prueba', 'dispositivo'])
    fetchMock.mockReset()
    fetchMock.mockResolvedValueOnce(respuesta(200, { enviado: false, motivo: 'no-llego' }))
    expect(await probarEsteTelefono(concedido)).toBe(false)
    expect(adonde()).toEqual(['prueba'])
    // Sin token no hay nada que probar.
    fetchMock.mockReset()
    expect(await probarEsteTelefono({ ...concedido, token: null })).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('el acuerdo con la API y con la app', () => {
  const leer = (...ruta: string[]) => readFileSync(new URL(`../../../../../${ruta.join('/')}`, import.meta.url), 'utf8')

  it('el panel de los negocios no ofrece el celular: los avisos al teléfono son del equipo', () => {
    const pantalla = leer('web', 'src', 'modules', 'ventas', 'panel', 'configuracion', 'Notificaciones.tsx')
    expect(pantalla).not.toMatch(/lib\/app\/telefono|En el celular|Este teléfono/)
  })

  it('la API registra el teléfono solo con la sesión de alguien del equipo', () => {
    const servicio = leer('api', 'src', 'notificaciones-app', 'notificaciones-equipo.service.ts')
    expect(servicio).toContain("fila.userType !== 'PLATFORM_ADMIN'")
    const controlador = leer('api', 'src', 'notificaciones-app', 'notificaciones-app.controller.ts')
    expect(controlador).toContain('private readonly servicio: NotificacionesEquipoService')
  })

  it('todo aviso de la API lleva a una pantalla que la entrada de la app acepta', async () => {
    const { rutaDeAviso } = await import('../destino')
    const avisos = leer('api', 'src', 'notificaciones-app', 'avisos-del-equipo.ts')
    const rutas = [...avisos.matchAll(/ruta: '([^']+)'/g)].map(m => m[1])
    expect(rutas.length).toBeGreaterThanOrEqual(5)
    for (const ruta of rutas) expect(rutaDeAviso(ruta), ruta).toBe(ruta)
  })
})
