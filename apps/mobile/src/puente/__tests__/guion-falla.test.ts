// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { armarGuion } from '../guion'
import { leerMensaje, type MensajeDeLaPagina } from '../mensajes'

// La página que llega a medias: el documento sí, sus scripts o sus estilos no.
// Pasa con una conexión que se corta, y la vista web no lo cuenta como un
// error: sin este aviso la app mostraba una pantalla vacía que no se
// arreglaba sola al volver internet.

const enviados: string[] = []
const mensajes = () => enviados.map(leerMensaje).filter((m): m is MensajeDeLaPagina => m !== null)
const fallas = () => mensajes().filter(m => m.tipo === 'falla')

function arrancarGuion() {
  window.__orbitaApp = undefined
  new Function(armarGuion({ version: '1.0.0', plataforma: 'android' }))()
}

// Lo que hace el navegador cuando un archivo no llega: un evento `error` en su etiqueta, que no sube.
function noLlega(etiqueta: 'script' | 'link', direccion: string, rel = 'stylesheet') {
  const el = document.createElement(etiqueta)
  if (etiqueta === 'script') el.setAttribute('src', direccion)
  else {
    el.setAttribute('rel', rel)
    el.setAttribute('href', direccion)
  }
  document.head.appendChild(el)
  el.dispatchEvent(new Event('error'))
}

function promesaRechazada(motivo: unknown) {
  const e = new Event('unhandledrejection')
  Object.defineProperty(e, 'reason', { value: motivo })
  window.dispatchEvent(e)
}

// Cada caso corre el guion de cero en la misma ventana: lo que dejó escuchando el
// caso anterior se saca al terminar, como pasa en una página nueva.
const escuchas: Array<[string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined]> = []

beforeEach(() => {
  const escuchar = window.addEventListener.bind(window)
  vi.spyOn(window, 'addEventListener').mockImplementation((tipo: string, fn: EventListenerOrEventListenerObject, op?: boolean | AddEventListenerOptions) => {
    escuchas.push([tipo, fn, op])
    escuchar(tipo, fn, op)
  })
  vi.useFakeTimers()
  enviados.length = 0
  document.head.innerHTML = ''
  document.body.innerHTML = ''
  window.ReactNativeWebView = { postMessage: datos => { enviados.push(datos) } }
  // Mientras carga: la pantalla de carga de la web en el centro (así el guion no la da por lista).
  const carga = document.createElement('div')
  carga.getBoundingClientRect = () => ({ width: window.innerWidth, height: window.innerHeight }) as DOMRect
  document.body.appendChild(carga)
  document.elementFromPoint = () => carga
  vi.spyOn(window, 'getComputedStyle').mockImplementation(el =>
    (el === carga
      ? { position: 'fixed', zIndex: '9999', backgroundColor: 'rgb(7, 11, 20)', opacity: '1' }
      : { position: 'static', zIndex: 'auto', backgroundColor: 'rgba(0, 0, 0, 0)', opacity: '1' }) as unknown as CSSStyleDeclaration)
})

afterEach(() => {
  vi.clearAllTimers()
  for (const [tipo, fn, op] of escuchas.splice(0)) window.removeEventListener(tipo, fn, op)
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('la página llegó a medias', () => {
  it('un script del mismo sitio que no llega: avisa a la app con la dirección de la página', () => {
    arrancarGuion()
    noLlega('script', '/_next/static/chunks/pages/admin.js')
    expect(fallas()).toEqual([{ tipo: 'falla', url: location.href, sinRed: false }])
  })

  it('una hoja de estilos del mismo sitio, también', () => {
    arrancarGuion()
    noLlega('link', '/_next/static/css/app.css')
    expect(fallas()).toHaveLength(1)
  })

  it('si el navegador ya sabía que no había conexión, lo dice', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    arrancarGuion()
    noLlega('script', '/_next/static/chunks/main.js')
    expect(fallas()[0]).toMatchObject({ sinRed: true })
  })

  it('un script de otro sitio que falla (una estadística) no deja a la página a medias', () => {
    arrancarGuion()
    noLlega('script', 'https://www.googletagmanager.com/gtm.js')
    expect(fallas()).toHaveLength(0)
  })

  it('un link que no es de estilos (una precarga, un ícono) tampoco', () => {
    arrancarGuion()
    noLlega('link', '/_next/static/chunks/otra.js', 'prefetch')
    noLlega('link', '/favicon.ico', 'icon')
    expect(fallas()).toHaveLength(0)
  })

  it('un pedazo de la página que se carga aparte y no llegó', () => {
    arrancarGuion()
    const error = new Error('Loading chunk 412 failed.')
    error.name = 'ChunkLoadError'
    promesaRechazada(error)
    expect(fallas()).toHaveLength(1)
  })

  it('cualquier otra promesa rechazada es cosa de la página', () => {
    arrancarGuion()
    promesaRechazada(new Error('Request failed with status code 401'))
    expect(fallas()).toHaveLength(0)
  })

  it('avisa una sola vez, y después de avisar no dice que la página está lista', () => {
    arrancarGuion()
    noLlega('script', '/_next/static/chunks/a.js')
    noLlega('script', '/_next/static/chunks/b.js')
    vi.advanceTimersByTime(15_000)
    expect(fallas()).toHaveLength(1)
    expect(mensajes().some(m => m.tipo === 'lista')).toBe(false)
  })

  it('con la página ya a la vista no avisa: esa falla termina en una navegación que la app ve', () => {
    const contenido = document.createElement('main')
    document.body.appendChild(contenido)
    document.elementFromPoint = () => contenido
    arrancarGuion()
    vi.advanceTimersByTime(500)
    expect(mensajes().some(m => m.tipo === 'lista')).toBe(true)
    noLlega('script', '/_next/static/chunks/pages/pedidos.js')
    expect(fallas()).toHaveLength(0)
  })
})

// Lo que mostró el emulador con la web cortada a medias: archivos que no fallan
// ni llegan, y la página en blanco para siempre, también después de volver la web.
describe('la carga que se traba', () => {
  // Los archivos que el navegador ya terminó de bajar (performance.getEntriesByType('resource')).
  let llegados: PerformanceEntry[] = []
  const llegaUno = () => { llegados = [...llegados, { name: `/_next/static/chunks/${llegados.length}.js` } as PerformanceEntry] }

  beforeEach(() => {
    llegados = [{ name: '/_next/static/chunks/webpack.js' } as PerformanceEntry]
    vi.spyOn(performance, 'getEntriesByType').mockImplementation(() => llegados)
    // El documento todavía espera archivos: no terminó de cargar.
    vi.spyOn(document, 'readyState', 'get').mockReturnValue('interactive')
  })

  const enBlanco = () => { document.elementFromPoint = () => document.body }

  it('en blanco, y quince segundos sin que llegue nada: avisa a la app', () => {
    enBlanco()
    arrancarGuion()
    vi.advanceTimersByTime(14_000)
    expect(fallas()).toHaveLength(0)
    vi.advanceTimersByTime(1_500)
    expect(fallas()).toEqual([{ tipo: 'falla', url: location.href, sinRed: false }])
    expect(mensajes().some(m => m.tipo === 'lista')).toBe(false)
  })

  it('con la carga de la web encima, lo mismo (antes, a los diez segundos la daba por lista)', () => {
    arrancarGuion()
    vi.advanceTimersByTime(15_500)
    expect(fallas()).toHaveLength(1)
    expect(mensajes().some(m => m.tipo === 'lista')).toBe(false)
  })

  it('con una conexión lenta, mientras siguen llegando archivos, espera lo que haga falta', () => {
    enBlanco()
    arrancarGuion()
    for (let s = 0; s < 60; s += 10) {
      vi.advanceTimersByTime(10_000)
      llegaUno()
    }
    vi.advanceTimersByTime(10_000)
    expect(fallas()).toHaveLength(0)
    // Dejaron de llegar.
    vi.advanceTimersByTime(6_000)
    expect(fallas()).toHaveLength(1)
  })

  it('cuando termina de cargar y se ve, está lista y no hay falla', () => {
    enBlanco()
    arrancarGuion()
    vi.advanceTimersByTime(8_000)
    const contenido = document.createElement('main')
    document.body.appendChild(contenido)
    document.elementFromPoint = () => contenido
    vi.spyOn(document, 'readyState', 'get').mockReturnValue('complete')
    vi.advanceTimersByTime(30_000)
    expect(mensajes().some(m => m.tipo === 'lista')).toBe(true)
    expect(fallas()).toHaveLength(0)
  })

  it('en blanco pero con todo llegado no es una falla: la página es así', () => {
    enBlanco()
    vi.spyOn(document, 'readyState', 'get').mockReturnValue('complete')
    arrancarGuion()
    vi.advanceTimersByTime(30_000)
    expect(fallas()).toHaveLength(0)
    expect(mensajes().some(m => m.tipo === 'lista')).toBe(true)
  })

  it('a la vista con algo pendiente (una foto lenta) tampoco: la página ya se usa', () => {
    const contenido = document.createElement('main')
    document.body.appendChild(contenido)
    document.elementFromPoint = () => contenido
    arrancarGuion()
    vi.advanceTimersByTime(30_000)
    expect(fallas()).toHaveLength(0)
    expect(mensajes().some(m => m.tipo === 'lista')).toBe(true)
  })
})
