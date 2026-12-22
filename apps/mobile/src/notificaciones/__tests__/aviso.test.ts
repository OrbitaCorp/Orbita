import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CANALES, ESPERA_ENTRE_INVITACIONES_MS, MAXIMO_DE_RECHAZOS, SIN_RECHAZOS, TOKEN_DE_EXPO,
  avisosDePrueba, conRechazo, corresponderInvitar, leerRecuerdo, permisoDe, urlDeLaNotificacion, type EstadoDelTelefono,
} from '../aviso'

const ENTRADA = 'https://www.orbita.site/app'
const API = readFileSync(new URL('../../../../api/src/notificaciones-app/avisos.ts', import.meta.url), 'utf8')

describe('lo que se comparte con la API', () => {
  it('los canales de Android son los que nombra la API (si no, Android no muestra el aviso)', () => {
    const tipo = /export type CanalAndroid = ([^;]+);/.exec(API)?.[1] ?? ''
    const deLaApi = [...tipo.matchAll(/'([a-z]+)'/g)].map(m => m[1]).sort()
    expect(deLaApi.length).toBe(3)
    expect(CANALES.map(c => c.id).sort()).toEqual(deLaApi)
  })

  it('la forma del token es la misma', () => {
    const regla = /export const TOKEN_DE_EXPO = (\/.+\/);/.exec(API)?.[1]
    expect(regla).toBe(String(TOKEN_DE_EXPO))
    expect(TOKEN_DE_EXPO.test('ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]')).toBe(true)
    expect(TOKEN_DE_EXPO.test('ExpoPushToken[abcdefghij]')).toBe(true)
    expect(TOKEN_DE_EXPO.test('ExponentPushToken[ con espacios ]')).toBe(false)
    expect(TOKEN_DE_EXPO.test('fcm:abcdef')).toBe(false)
  })

  it('las reservas no muestran qué dicen en la pantalla bloqueada', () => {
    expect(CANALES.find(c => c.id === 'reservas')?.privado).toBe(true)
    expect(CANALES.find(c => c.id === 'pedidos')?.privado).toBe(false)
  })
})

describe('el permiso del sistema', () => {
  it('en las palabras de la app', () => {
    expect(permisoDe({ status: 'granted', granted: true, canAskAgain: true })).toEqual({ permiso: 'concedido', puedePreguntar: false })
    expect(permisoDe({ status: 'undetermined', granted: false, canAskAgain: true })).toEqual({ permiso: 'sin-preguntar', puedePreguntar: true })
    // Android 13+ deja preguntar una segunda vez; iOS, no.
    expect(permisoDe({ status: 'denied', granted: false, canAskAgain: true })).toEqual({ permiso: 'denegado', puedePreguntar: true })
    expect(permisoDe({ status: 'denied', granted: false, canAskAgain: false })).toEqual({ permiso: 'denegado', puedePreguntar: false })
  })
})

describe('al tocar una notificación', () => {
  it('abre la entrada de la app con la pantalla del aviso y su negocio', () => {
    expect(urlDeLaNotificacion({ ir: '/admin/ventas/pedidos?vista=detalle&id=0b8f3c1e-5a2d-4c6b-9e7f-1a2b3c4d5e6f', negocio: 'mitienda', evento: 'nuevo_pedido' }, ENTRADA))
      .toBe('https://www.orbita.site/app?ir=%2Fadmin%2Fventas%2Fpedidos%3Fvista%3Ddetalle%26id%3D0b8f3c1e-5a2d-4c6b-9e7f-1a2b3c4d5e6f&negocio=mitienda')
    expect(urlDeLaNotificacion({ ir: '/panel/gimnasio?vista=clases&dia=2026-12-07', negocio: 'migym' }, ENTRADA))
      .toBe('https://www.orbita.site/app?ir=%2Fpanel%2Fgimnasio%3Fvista%3Dclases%26dia%3D2026-12-07&negocio=migym')
  })

  it('sin negocio válido, igual abre la pantalla (la web decide con la sesión)', () => {
    expect(urlDeLaNotificacion({ ir: '/admin/ventas/dashboard', negocio: 'Otro Sitio' }, ENTRADA)).toBe('https://www.orbita.site/app?ir=%2Fadmin%2Fventas%2Fdashboard')
  })

  it('lo que no es una pantalla del panel de un negocio no se abre', () => {
    for (const ir of ['https://otro.com/admin', '//otro.com', '/superadmin', '/login', '/admin/../superadmin', '/admin/ventas?x=<b>', 'javascript:alert(1)', 42, null]) {
      expect(urlDeLaNotificacion({ ir, negocio: 'x' }, ENTRADA)).toBeNull()
    }
    expect(urlDeLaNotificacion(null, ENTRADA)).toBeNull()
    expect(urlDeLaNotificacion('texto', ENTRADA)).toBeNull()
    // Un aviso sin pantalla: tocarlo solo abre la app, donde estaba.
    expect(urlDeLaNotificacion({}, ENTRADA)).toBeNull()
  })
})

describe('la invitación a activarlas', () => {
  const AHORA = Date.UTC(2026, 11, 7, 12)
  const sinPreguntar: EstadoDelTelefono = { disponible: true, permiso: 'sin-preguntar', puedePreguntar: true, token: null }

  it('la primera vez que se ve el panel, sí', () => {
    expect(corresponderInvitar(sinPreguntar, SIN_RECHAZOS, AHORA)).toBe(true)
  })

  it('con el permiso dado, sin poder preguntar o en una app sin notificaciones, no', () => {
    expect(corresponderInvitar({ ...sinPreguntar, permiso: 'concedido', puedePreguntar: false }, SIN_RECHAZOS, AHORA)).toBe(false)
    expect(corresponderInvitar({ ...sinPreguntar, permiso: 'denegado', puedePreguntar: false }, SIN_RECHAZOS, AHORA)).toBe(false)
    expect(corresponderInvitar({ ...sinPreguntar, disponible: false }, SIN_RECHAZOS, AHORA)).toBe(false)
  })

  it('después de un "Ahora no", recién a la semana; y no más de tres veces', () => {
    const uno = conRechazo(SIN_RECHAZOS, AHORA)
    expect(corresponderInvitar(sinPreguntar, uno, AHORA + 60_000)).toBe(false)
    expect(corresponderInvitar(sinPreguntar, uno, AHORA + ESPERA_ENTRE_INVITACIONES_MS)).toBe(true)
    const tres = { rechazos: MAXIMO_DE_RECHAZOS, ultimoRechazo: AHORA }
    expect(corresponderInvitar(sinPreguntar, tres, AHORA + 10 * ESPERA_ENTRE_INVITACIONES_MS)).toBe(false)
  })

  it('lo guardado se lee con cuidado', () => {
    expect(leerRecuerdo(null)).toEqual(SIN_RECHAZOS)
    expect(leerRecuerdo('roto')).toEqual(SIN_RECHAZOS)
    expect(leerRecuerdo(JSON.stringify({ rechazos: 2, ultimoRechazo: AHORA }))).toEqual({ rechazos: 2, ultimoRechazo: AHORA })
    expect(leerRecuerdo(JSON.stringify({ rechazos: -3, ultimoRechazo: 'ayer' }))).toEqual({ rechazos: 0, ultimoRechazo: null })
  })
})

describe('los avisos del servidor de prueba', () => {
  it('se leen como los manda la API a Expo', () => {
    const crudo = { avisos: [
      { to: 'ExponentPushToken[prueba-abc123]', title: 'Nuevo pedido #12 · $45.000', body: 'Ana: Remera ×2', data: { ir: '/admin/ventas/pedidos', negocio: 'mitienda' }, channelId: 'pedidos' },
      { title: 'Sin canal conocido', body: 'va a avisos', channelId: 'otro' },
      { title: 'sin cuerpo' },
      'cualquier cosa',
    ] }
    expect(avisosDePrueba(crudo)).toEqual([
      { titulo: 'Nuevo pedido #12 · $45.000', cuerpo: 'Ana: Remera ×2', datos: { ir: '/admin/ventas/pedidos', negocio: 'mitienda' }, canal: 'pedidos' },
      { titulo: 'Sin canal conocido', cuerpo: 'va a avisos', datos: {}, canal: 'avisos' },
    ])
    expect(avisosDePrueba(null)).toEqual([])
    expect(avisosDePrueba({ avisos: 'no' })).toEqual([])
  })
})
