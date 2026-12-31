import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PlatformApiError, platformApi } from '../../api'
import { ROL_DE_DEMOSTRACION, enModoDemo, establecerModoDemo } from '../modo'
import { NO_SE_CAMBIA_EN_LA_DEMO, SIEMPRE_A_LA_API } from '../resolver'
import { _reiniciarAvisosDeEjemplo } from '../avisos'
import { _reiniciarSoporteDeEjemplo } from '../soporte'

// El cliente de plataforma con la cuenta de demostración: nada sale a la red (se
// espía authedFetch, que es por donde sale todo) y lo que piden las pantallas que
// ve esa cuenta tiene respuesta. La lista de pedidos de esas pantallas se lee del
// código: si alguien les suma uno, la prueba avisa que falta en la demostración.

const authedFetch = vi.hoisted(() => vi.fn())
vi.mock('@/lib/auth/authClient', () => ({ authedFetch }))

const NEGOCIO = 'demo-lapacho-deco'
const CONSULTA = 'demo-consulta-48'
const respuesta = (status: number, cuerpo: unknown = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => cuerpo }) as Response
const leer = (...ruta: string[]) => readFileSync(join(process.cwd(), 'src', ...ruta), 'utf8')

/** El código de una función de un archivo: desde que empieza hasta la siguiente declaración pegada al margen. */
function funcion(fuente: string, nombre: string): string {
  const desde = fuente.search(new RegExp(`^(?:export )?function ${nombre}\\b`, 'm'))
  if (desde === -1) throw new Error(`No está la función ${nombre}`)
  const resto = fuente.slice(desde + 1)
  const hasta = resto.search(/^(?:export |const |function |type |interface |\/\/ ─)/m)
  return hasta === -1 ? resto : resto.slice(0, hasta)
}

const pedidosDe = (codigo: string): string[] => [...new Set([...codigo.matchAll(/platformApi\.(\w+)/g)].map((m) => m[1]))]

// Lo que piden las pantallas de la cuenta de demostración: su menú (las pastillas),
// elegir la contraseña al entrar con la temporal, Resumen, Negocios, la ficha de un
// negocio (con «Cómo te ve Google»), Soporte y «Notificaciones», al pie del menú.
function pedidosDeLasPantallas(): string[] {
  const tablero = leer('modules', 'superadmin', 'SuperAdminDashboard.tsx')
  return pedidosDe([
    funcion(tablero, 'SuperAdminDashboard'),
    funcion(tablero, 'ElegirContrasena'),
    funcion(tablero, 'TabResumen'),
    funcion(tablero, 'TabNegocios'),
    leer('modules', 'superadmin', 'BusinessDetailPage.tsx'),
    leer('modules', 'superadmin', 'GoogleCard.tsx'),
    leer('modules', 'superadmin', 'Soporte.tsx'),
    leer('modules', 'superadmin', 'avisos', 'datos.ts'),
  ].join('\n')).sort()
}

// Cada pedido de esas pantallas, como lo hace la pantalla, y lo que tiene que pasar en
// la demostración: `datos` = contesta con datos de ejemplo; un número = ese error.
const PEDIDOS: Record<string, { pedir: () => Promise<unknown>; da: 'datos' | 403 | 404 }> = {
  // El menú
  supportSummary: { pedir: () => platformApi.supportSummary(), da: 'datos' },
  // La pastilla de Orbi: a la cuenta de demostración no se le pide (no tiene esa sección) y, si se pidiera, no está.
  orbiEstado: { pedir: () => platformApi.orbiEstado(), da: 404 },
  // Elegir la contraseña con la temporal: es la única que va a la API de verdad (se prueba aparte).
  changeOwnPassword: { pedir: () => platformApi.changeOwnPassword('temporal', 'una-propia'), da: 'datos' },
  // Resumen
  overview: { pedir: () => platformApi.overview(), da: 'datos' },
  growthSeries: { pedir: () => platformApi.growthSeries(90), da: 'datos' },
  revenueSeries: { pedir: () => platformApi.revenueSeries(180), da: 'datos' },
  subscriptions: { pedir: () => platformApi.subscriptions(), da: 'datos' },
  // Negocios
  businesses: { pedir: () => platformApi.businesses({ search: 'lapacho', tipo: 'reales', modulo: undefined, limit: 50 }), da: 'datos' },
  // La ficha
  business: { pedir: () => platformApi.business(NEGOCIO), da: 'datos' },
  businessSeries: { pedir: () => platformApi.businessSeries(NEGOCIO, 7), da: 'datos' },
  businessProducts: { pedir: () => platformApi.businessProducts(NEGOCIO), da: 'datos' },
  businessReviews: { pedir: () => platformApi.businessReviews(NEGOCIO), da: 'datos' },
  businessSearchConsole: { pedir: () => platformApi.businessSearchConsole(NEGOCIO), da: 'datos' },
  // Lo que en la ficha toca plata o el estado de un negocio: se lee, no se cambia.
  syncBusinessSearchConsole: { pedir: () => platformApi.syncBusinessSearchConsole(NEGOCIO), da: 403 },
  suspendBusiness: { pedir: () => platformApi.suspendBusiness(NEGOCIO, 'motivo'), da: 403 },
  reactivateBusiness: { pedir: () => platformApi.reactivateBusiness(NEGOCIO), da: 403 },
  markBusinessTest: { pedir: () => platformApi.markBusinessTest(NEGOCIO), da: 403 },
  unmarkBusinessTest: { pedir: () => platformApi.unmarkBusinessTest(NEGOCIO), da: 403 },
  hideBusinessFromSearch: { pedir: () => platformApi.hideBusinessFromSearch(NEGOCIO, 'motivo'), da: 403 },
  showBusinessInSearch: { pedir: () => platformApi.showBusinessInSearch(NEGOCIO), da: 403 },
  grantComp: { pedir: () => platformApi.grantComp(NEGOCIO, { currentPeriodEnd: '2027-03-01T02:59:59.000Z', grantReason: 'motivo' }), da: 403 },
  updateComp: { pedir: () => platformApi.updateComp(NEGOCIO, { currentPeriodEnd: '2027-03-01T02:59:59.000Z' }), da: 403 },
  linkDePago: { pedir: () => platformApi.linkDePago(NEGOCIO), da: 403 },
  // Soporte
  supportRequests: { pedir: () => platformApi.supportRequests({ status: 'OPEN', category: undefined, account: undefined, q: undefined, page: 1, limit: 20 }), da: 'datos' },
  supportRequest: { pedir: () => platformApi.supportRequest(CONSULTA), da: 'datos' },
  supportReply: { pedir: () => platformApi.supportReply(CONSULTA, 'Hola. Ya lo estamos mirando.'), da: 'datos' },
  supportStatus: { pedir: () => platformApi.supportStatus(CONSULTA, 'CLOSED'), da: 'datos' },
  // «Notificaciones»
  misAvisos: { pedir: () => platformApi.misAvisos(), da: 'datos' },
  elegirAviso: { pedir: () => platformApi.elegirAviso('soporte', false), da: 'datos' },
  avisosRecibidos: { pedir: () => platformApi.avisosRecibidos(), da: 'datos' },
}

beforeEach(() => {
  authedFetch.mockReset()
  authedFetch.mockResolvedValue(respuesta(200, { message: 'ok' }))
  _reiniciarSoporteDeEjemplo()
  _reiniciarAvisosDeEjemplo()
  establecerModoDemo(true)
})
afterEach(() => establecerModoDemo(false))

describe('lo que piden las pantallas de la demostración', () => {
  it('es esta lista: un pedido nuevo en Resumen, Negocios, la ficha o Soporte se suma acá y a la demostración', () => {
    expect(pedidosDeLasPantallas()).toEqual(Object.keys(PEDIDOS).sort())
  })

  it('cada uno tiene respuesta, y ninguno sale a la red', async () => {
    for (const [nombre, { pedir, da }] of Object.entries(PEDIDOS)) {
      // La contraseña es la excepción: va a la API, y se prueba más abajo.
      if (nombre === 'changeOwnPassword') continue
      if (da === 'datos') {
        const datos = await pedir()
        expect(datos, nombre).toBeTruthy()
      } else {
        const error = await pedir().then(() => null, (e: unknown) => e)
        expect(error, nombre).toBeInstanceOf(PlatformApiError)
        expect((error as PlatformApiError).status, nombre).toBe(da)
        // Lo que se frena se dice con palabras: la pantalla muestra ese mensaje tal cual.
        expect((error as PlatformApiError).message, nombre).toMatch(/demostración/)
      }
    }
    expect(authedFetch).not.toHaveBeenCalled()
  })

  it('las acciones de la ficha dicen que ahí no se puede cambiar nada', async () => {
    await expect(platformApi.suspendBusiness(NEGOCIO, 'motivo')).rejects.toMatchObject({ name: 'PlatformApiError', status: 403, message: NO_SE_CAMBIA_EN_LA_DEMO })
    await expect(platformApi.grantComp(NEGOCIO, { currentPeriodEnd: '2027-03-01T02:59:59.000Z', grantReason: 'x' })).rejects.toMatchObject({ status: 403, message: 'Esto no se puede cambiar en la demostración.' })
    await expect(platformApi.linkDePago(NEGOCIO)).rejects.toMatchObject({ status: 403, message: 'En la demostración no se generan links de pago.' })
  })

  it('las devuelve con la forma que espera cada pantalla', async () => {
    const [resumen, lista, ficha, serie, soporte] = await Promise.all([
      platformApi.overview(),
      platformApi.businesses({ search: '', tipo: 'reales', limit: 50 }),
      platformApi.business(NEGOCIO),
      platformApi.businessSeries(NEGOCIO, 30),
      platformApi.supportRequests({ status: 'OPEN', page: 1, limit: 20 }),
    ])
    expect(resumen.businesses.total).toBe(lista.tipos.reales)
    expect(lista.data.map((b) => b.id)).toContain(ficha.id)
    expect(serie.series).toHaveLength(30)
    expect(soporte.data.every((c) => c.status === 'OPEN')).toBe(true)
    // La búsqueda, el tipo y el módulo viajan en la ruta, como a la API.
    expect((await platformApi.businesses({ search: 'barbería', tipo: 'reales', modulo: 'TURNOS', limit: 50 })).data.map((b) => b.name)).toEqual(['Barbería Don Aurelio'])
    expect((await platformApi.businesses({ tipo: 'pruebas', limit: 50 })).data.every((b) => b.esPrueba)).toBe(true)
    expect(authedFetch).not.toHaveBeenCalled()
  })

  it('responder y cerrar una consulta desde el cliente cambia lo que después devuelven la lista y la conversación', async () => {
    const antes = await platformApi.supportRequest(CONSULTA)
    await platformApi.supportReply(CONSULTA, 'Hola. Ya lo estamos mirando.')
    const respondida = await platformApi.supportRequest(CONSULTA)
    expect(respondida.status).toBe('ANSWERED')
    expect(respondida.messages).toHaveLength(antes.messages.length + 1)
    expect((await platformApi.supportRequests({ status: 'OPEN' })).data.map((c) => c.id)).not.toContain(CONSULTA)
    expect((await platformApi.supportSummary()).open).toBe(2)

    await platformApi.supportStatus(CONSULTA, 'CLOSED')
    expect((await platformApi.supportRequest(CONSULTA)).status).toBe('CLOSED')
    expect((await platformApi.supportRequests({ status: 'CLOSED' })).data.map((c) => c.id)).toContain(CONSULTA)
    await platformApi.supportStatus(CONSULTA, 'OPEN')
    expect((await platformApi.supportSummary()).open).toBe(3)
    expect(authedFetch).not.toHaveBeenCalled()
  })
})

describe('con el modo demostración activo, el resto del superadmin tampoco sale a la red', () => {
  it('leer algo que no es de la demostración da 404, como una API que no tiene ese módulo', async () => {
    for (const pedir of [
      () => platformApi.admins(),
      () => platformApi.logs({ limit: 50 }),
      () => platformApi.domains(),
      () => platformApi.owners(),
      () => platformApi.cartera(),
      () => platformApi.seguimiento(),
      () => platformApi.costsOverview(),
      () => platformApi.audit(),
      // Los que llevan el mensaje del servidor (getJSONConMensaje) también.
      () => platformApi.sitio(),
      () => platformApi.leadsListar({ rubro: 'TURNOS' }),
      () => platformApi.waBandeja(),
      () => platformApi.mcpEstado(),
    ]) {
      await expect(pedir()).rejects.toMatchObject({ name: 'PlatformApiError', status: 404 })
    }
    expect(authedFetch).not.toHaveBeenCalled()
  })

  it('cambiar algo da 403, también las subidas de archivos, que no pasan por sendJSON', async () => {
    const archivo = { name: 'foto.jpg', type: 'image/jpeg', size: 10 } as File
    for (const pedir of [
      () => platformApi.createAdmin({ name: 'x', email: 'x@ejemplo.com', role: 'SUPERADMIN' }),
      () => platformApi.removeAdmin('1'),
      () => platformApi.resetAdminPassword('1', 'x@ejemplo.com'),
      () => platformApi.updatePlanPrices({ mensual: 1, semestral: 1, anual: 1, mensualAvanzado: 1, semestralAvanzado: 1, anualAvanzado: 1 }),
      () => platformApi.enviarCorreo({ senderId: '1', to: 'x@ejemplo.com', subject: 'x', body: 'x' }),
      () => platformApi.leadsActualizar('1', { contactado: true }),
      () => platformApi.orbiMantenimiento('x'),
      () => platformApi.createAlquileresBusiness({ nombre: 'x', subdominio: 'x', rubro: 'x', duenoNombre: 'x', duenoEmail: 'x@ejemplo.com', contrasena: 'x' }),
      () => platformApi.createTurnosBusiness({ nombre: 'x', subdominio: 'x', rubro: 'x', plan: 'equipo', duenoNombre: 'x', duenoEmail: 'x@ejemplo.com', contrasena: 'x', cortesiaHasta: 'x', motivo: 'x' }),
      () => platformApi.igSubirFoto(archivo),
      () => platformApi.igSubirVideo(archivo),
      () => platformApi.subirImagenFirma(archivo),
    ]) {
      await expect(pedir()).rejects.toMatchObject({ name: 'PlatformApiError', status: 403, message: NO_SE_CAMBIA_EN_LA_DEMO })
    }
    expect(authedFetch).not.toHaveBeenCalled()
  })
})

describe('la contraseña y el modo apagado', () => {
  it('elegir la contraseña con la temporal sí va a la API, con la demostración activa', async () => {
    await expect(platformApi.changeOwnPassword('temporal', 'una-propia')).resolves.toEqual({ message: 'ok' })
    expect(authedFetch).toHaveBeenCalledTimes(1)
    const [url, init] = authedFetch.mock.calls[0]
    expect(url).toMatch(/\/platform\/me\/change-password$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ currentPassword: 'temporal', newPassword: 'una-propia' })
    // Y si la API la rechaza, llega su motivo, no uno de la demostración.
    authedFetch.mockResolvedValueOnce(respuesta(400, { message: 'La contraseña actual no es correcta.' }))
    await expect(platformApi.changeOwnPassword('mal', 'una-propia')).rejects.toMatchObject({ status: 400, message: 'La contraseña actual no es correcta.' })
  })

  it('con el modo apagado todo sigue yendo a la API, como siempre', async () => {
    establecerModoDemo(false)
    expect(enModoDemo()).toBe(false)
    authedFetch.mockResolvedValueOnce(respuesta(200, { businesses: { total: 99 } }))
    expect(await platformApi.overview()).toEqual({ businesses: { total: 99 } })
    expect(authedFetch.mock.calls[0][0]).toMatch(/\/platform\/overview$/)
    expect(authedFetch.mock.calls[0][1]).toEqual({ method: 'GET' })

    authedFetch.mockResolvedValueOnce(respuesta(403, { message: 'La cuenta de demostración no tiene acceso a esta parte' }))
    await expect(platformApi.suspendBusiness('un-negocio', 'motivo')).rejects.toMatchObject({ status: 403, message: 'La cuenta de demostración no tiene acceso a esta parte' })
    expect(authedFetch.mock.calls[1][0]).toMatch(/\/platform\/businesses\/un-negocio\/suspend$/)
    expect(authedFetch).toHaveBeenCalledTimes(2)
  })
})

describe('el acuerdo con la API (apps/api)', () => {
  // Sin los retornos de carro: en Windows el repo se baja con finales de línea CRLF.
  const leerApi = (...ruta: string[]) => readFileSync(join(process.cwd(), '..', 'api', ...ruta), 'utf8').replace(/\r\n/g, '\n')
  /** Los decoradores que lleva un método de un controlador: lo que hay escrito justo antes de su nombre. */
  const decoradoresDe = (controlador: string, metodo: string) => {
    const hasta = controlador.indexOf(`  ${metodo}(`)
    expect(hasta, metodo).toBeGreaterThan(-1)
    return controlador.slice(controlador.lastIndexOf('\n\n', hasta), hasta)
  }

  it('lo único que la web le pide de verdad con esa cuenta es lo que la API le abre', () => {
    // Su sesión: con /auth/me se rearma en cada carga (AuthContext).
    const sesion = decoradoresDe(leerApi('src', 'auth', 'auth.controller.ts'), 'getMe')
    expect(sesion).toContain("@Get('me')")
    expect(sesion).toContain('@AbiertoAlRevisor()')
    // Y elegir su contraseña: la ruta que este cliente deja pasar con la demostración activa.
    const contrasena = decoradoresDe(leerApi('src', 'platform', 'platform.controller.ts'), 'changeOwnPassword')
    expect(contrasena).toContain('@AbiertoAlRevisor()')
    expect(contrasena).toContain("@Post('me/change-password')")
    expect(SIEMPRE_A_LA_API).toBe('/platform/me/change-password')
  })

  it('el rol se llama igual en las dos puntas', () => {
    expect(ROL_DE_DEMOSTRACION).toBe('REVISOR')
    expect(leerApi('prisma', 'schema.prisma')).toMatch(/enum PlatformAdminRole \{[^}]*\bREVISOR\b[^}]*\}/)
    expect(leerApi('src', 'common', 'guards', 'auth.guard.ts')).toContain("user.adminRole === 'REVISOR'")
  })
})
