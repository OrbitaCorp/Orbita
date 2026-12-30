import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import {
  CANALES, ESPERA_ENTRE_INVITACIONES_MS, MAXIMO_DE_RECHAZOS, SIN_RECHAZOS, TOKEN_DE_EXPO,
  avisosDePrueba, conRechazo, corresponderInvitar, leerRecuerdo, permisoDe, puedeRecibir, urlDeLaNotificacion, type EstadoDelTelefono,
} from '../aviso'

const ENTRADA = 'https://www.orbita.site/app'
const API = readFileSync(new URL('../../../../api/src/notificaciones-app/avisos.ts', import.meta.url), 'utf8')
const DEL_EQUIPO = readFileSync(new URL('../../../../api/src/notificaciones-app/avisos-del-equipo.ts', import.meta.url), 'utf8')
// Solo la lista de avisos: un ejemplo en un comentario de más abajo no es un aviso.
const CATALOGO = /export const EVENTOS_DEL_EQUIPO = \{([\s\S]*?)\r?\n\} as const/.exec(DEL_EQUIPO)?.[1] ?? ''
const TELEFONO = readFileSync(new URL('../telefono.ts', import.meta.url), 'utf8')

// app.config.js: lo que Expo usa al compilar. Devuelve la configuración final de la app.
type ConfigArmada = { extra: Record<string, unknown>; android: Record<string, unknown> }
const armarConfig = createRequire(import.meta.url)('../../../app.config.js') as (entrada: { config: Record<string, unknown> }) => ConfigArmada

describe('lo que se comparte con la API', () => {
  it('los canales de Android son los que nombra la API para el equipo (si no, Android no muestra el aviso)', () => {
    const tipo = /export type CanalDelEquipo = ([^;]+);/.exec(DEL_EQUIPO)?.[1] ?? ''
    const deLaApi = [...tipo.matchAll(/'([a-z]+)'/g)].map(m => m[1]).sort()
    expect(deLaApi.length).toBe(3)
    expect(CANALES.map(c => c.id).sort()).toEqual(deLaApi)
    // Y cada evento usa uno de esos tres.
    const usados = [...CATALOGO.matchAll(/canal: '([a-z]+)'/g)].map(m => m[1])
    expect(usados.length).toBeGreaterThanOrEqual(5)
    for (const canal of usados) expect(CANALES.some(c => c.id === canal), canal).toBe(true)
  })

  it('toda pantalla que manda la API es una que la app abre', () => {
    const rutas = [...CATALOGO.matchAll(/ruta: '([^']+)'/g)].map(m => m[1])
    expect(rutas.length).toBeGreaterThanOrEqual(5)
    for (const ir of rutas) expect(urlDeLaNotificacion({ ir }, ENTRADA), ir).toBe(`${ENTRADA}?ir=${encodeURIComponent(ir)}`)
  })

  it('la forma del token es la misma', () => {
    const regla = /export const TOKEN_DE_EXPO = (\/.+\/);/.exec(API)?.[1]
    expect(regla).toBe(String(TOKEN_DE_EXPO))
    expect(TOKEN_DE_EXPO.test('ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]')).toBe(true)
    expect(TOKEN_DE_EXPO.test('ExpoPushToken[abcdefghij]')).toBe(true)
    expect(TOKEN_DE_EXPO.test('ExponentPushToken[ con espacios ]')).toBe(false)
    expect(TOKEN_DE_EXPO.test('fcm:abcdef')).toBe(false)
  })

  it('soporte no muestra qué dice en la pantalla bloqueada: trae lo que escribió un negocio', () => {
    expect(CANALES.find(c => c.id === 'soporte')?.privado).toBe(true)
    expect(CANALES.find(c => c.id === 'negocios')?.privado).toBe(false)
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

describe('si esta app puede recibir notificaciones', () => {
  const base = { prueba: false, proyecto: true, plataforma: 'android', firebase: true }

  it('con el proyecto de EAS, y en Android también con Firebase', () => {
    expect(puedeRecibir(base)).toBe(true)
    expect(puedeRecibir({ ...base, plataforma: 'ios', firebase: false })).toBe(true)
  })

  it('en Android sin Firebase no: el teléfono no consigue token, y ofrecerlas sería pedir un permiso para nada', () => {
    expect(puedeRecibir({ ...base, firebase: false })).toBe(false)
  })

  it('sin el proyecto de EAS no, en ningún teléfono', () => {
    expect(puedeRecibir({ ...base, proyecto: false })).toBe(false)
    expect(puedeRecibir({ ...base, proyecto: false, plataforma: 'ios' })).toBe(false)
  })

  it('con el servidor de prueba de una computadora sí, aunque falte todo lo demás', () => {
    expect(puedeRecibir({ prueba: true, proyecto: false, plataforma: 'android', firebase: false })).toBe(true)
  })

  it('app.config.js le dice a la app si se compiló con Firebase, y la app lo lee con el mismo nombre', () => {
    const config = { extra: { eas: { projectId: 'un-proyecto' } }, android: { package: 'site.orbita.app' }, plugins: [] }
    const antes = process.env.GOOGLE_SERVICES_JSON
    try {
      process.env.GOOGLE_SERVICES_JSON = './un-archivo-de-firebase.json'
      const con = armarConfig({ config })
      expect(con.extra).toEqual({ eas: { projectId: 'un-proyecto' }, conFirebase: true })
      expect(con.android.googleServicesFile).toBe('./un-archivo-de-firebase.json')

      delete process.env.GOOGLE_SERVICES_JSON
      const enLaCarpeta = existsSync(new URL('../../../google-services.json', import.meta.url))
      const sin = armarConfig({ config })
      expect(sin.extra.conFirebase).toBe(enLaCarpeta)
      expect('googleServicesFile' in sin.android).toBe(enLaCarpeta)
    } finally {
      if (antes === undefined) delete process.env.GOOGLE_SERVICES_JSON
      else process.env.GOOGLE_SERVICES_JSON = antes
    }
    expect(TELEFONO).toContain('firebase: extra?.conFirebase === true')
  })
})

describe('al tocar una notificación', () => {
  it('abre la entrada de la app con la pantalla del superadmin del aviso', () => {
    expect(urlDeLaNotificacion({ ir: '/superadmin?seccion=soporte', evento: 'soporte_consulta' }, ENTRADA))
      .toBe('https://www.orbita.site/app?ir=%2Fsuperadmin%3Fseccion%3Dsoporte')
    expect(urlDeLaNotificacion({ ir: '/superadmin/negocios/0b8f3c1e-5a2d-4c6b-9e7f-1a2b3c4d5e6f' }, ENTRADA))
      .toBe('https://www.orbita.site/app?ir=%2Fsuperadmin%2Fnegocios%2F0b8f3c1e-5a2d-4c6b-9e7f-1a2b3c4d5e6f')
  })

  it('no le agrega ningún negocio: la app no abre el panel de ninguno', () => {
    expect(urlDeLaNotificacion({ ir: '/superadmin', negocio: 'mitienda' }, ENTRADA)).toBe('https://www.orbita.site/app?ir=%2Fsuperadmin')
  })

  it('lo que no es una pantalla del superadmin no se abre: tampoco el panel de un negocio', () => {
    for (const ir of ['https://otro.com/superadmin', '//otro.com', '/admin/ventas/pedidos', '/panel/turnos', '/login', '/superadmin/../admin', '/superadmin?x=<b>', '/superadministracion', 'javascript:alert(1)', 42, null]) {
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
      { to: 'ExponentPushToken[prueba-abc123]', title: 'Consulta nueva #12 · Tienda Uno', body: 'No puedo cobrar', data: { ir: '/superadmin?seccion=soporte', evento: 'soporte_consulta' }, channelId: 'soporte' },
      { title: 'Sin canal conocido', body: 'va a avisos', channelId: 'otro' },
      { title: 'sin cuerpo' },
      'cualquier cosa',
    ] }
    expect(avisosDePrueba(crudo)).toEqual([
      { titulo: 'Consulta nueva #12 · Tienda Uno', cuerpo: 'No puedo cobrar', datos: { ir: '/superadmin?seccion=soporte', evento: 'soporte_consulta' }, canal: 'soporte' },
      { titulo: 'Sin canal conocido', cuerpo: 'va a avisos', datos: {}, canal: 'avisos' },
    ])
    expect(avisosDePrueba(null)).toEqual([])
    expect(avisosDePrueba({ avisos: 'no' })).toEqual([])
  })
})
