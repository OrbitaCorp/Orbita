// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { armarGuion } from '../guion'
import { leerMensaje } from '../mensajes'

// Cuándo el guion le avisa a la app que la sesión cambió. La web renueva la
// sesión con un pedido a su propio servidor (/api/auth/…) que deja una cookie
// nueva; la app aprovecha el aviso para guardar las cookies en disco en ese
// momento y no cuando al teléfono le parezca (ver modules/orbita-nativo).
//
// jsdom no trae un PerformanceObserver que vea pedidos de red: se pone uno de
// mentira que deja dispararlos a mano. Cada caso arranca el guion de cero.

const enviados: string[] = []
const avisosDeSesion = () => enviados.map(leerMensaje).filter(m => m?.tipo === 'sesion').length

type Pedido = { name: string }
let llegan: (pedidos: Pedido[]) => void = () => {}
let observado: unknown = null

function arrancarGuion() {
  window.__orbitaApp = undefined
  new Function(armarGuion({ version: '1.0.0', plataforma: 'android' }))()
}

class ObservadorDeMentira {
  constructor(alVer: (lista: { getEntries: () => Pedido[] }) => void) {
    llegan = pedidos => alVer({ getEntries: () => pedidos })
  }
  observe(opciones: unknown) { observado = opciones }
}

beforeEach(() => {
  enviados.length = 0
  observado = null
  llegan = () => {}
  window.ReactNativeWebView = { postMessage: datos => { enviados.push(datos) } }
  Object.defineProperty(window, 'PerformanceObserver', { value: ObservadorDeMentira, configurable: true, writable: true })
})

describe('la sesión cambió', () => {
  it('mira los pedidos de la página, también los que salieron antes de que el guion llegara', () => {
    arrancarGuion()
    expect(observado).toEqual({ type: 'resource', buffered: true })
  })

  it.each([
    ['renovar la sesión', 'https://tienda.orbita.site/api/auth/refresh'],
    ['entrar', 'https://www.orbita.site/api/auth/login'],
    ['salir', 'https://tienda.orbita.site/api/auth/logout'],
    ['el segundo paso del equipo', 'https://www.orbita.site/api/auth/platform-admin/verify?x=1'],
    ['en desarrollo, con puerto', 'http://www.orbita.local:3001/api/auth/refresh'],
  ])('avisa al %s', (_caso, url) => {
    arrancarGuion()
    llegan([{ name: url }])
    expect(avisosDeSesion()).toBe(1)
  })

  it('varios pedidos juntos son un solo aviso', () => {
    arrancarGuion()
    llegan([{ name: 'https://www.orbita.site/api/auth/has-session' }, { name: 'https://www.orbita.site/api/auth/refresh' }])
    expect(avisosDeSesion()).toBe(1)
  })

  it('lo que no es de la sesión no avisa', () => {
    arrancarGuion()
    llegan([
      { name: 'https://api.orbita.site/api/v1/products' },
      { name: 'https://tienda.orbita.site/_next/static/chunks/main.js' },
      { name: 'https://tienda.orbita.site/api/csp-report' },
      { name: 'https://tienda.orbita.site/admin/ventas/autenticar' },
    ])
    expect(avisosDeSesion()).toBe(0)
  })

  it('en una vista web sin PerformanceObserver el guion arranca igual', () => {
    Object.defineProperty(window, 'PerformanceObserver', { value: undefined, configurable: true, writable: true })
    expect(() => arrancarGuion()).not.toThrow()
    expect(window.__orbitaApp?.puente).toBe(1)
  })
})
