// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { armarGuion } from '../guion'
import { leerMensaje } from '../mensajes'

// Cuándo el guion le dice a la app que la página "ya se ve". Es lo que decide
// cuánto dura la pantalla de carga de la app, así que va aparte y con reloj de
// mentira: cada caso arranca el guion de cero.
//
// jsdom no dibuja nada: qué hay en el centro de la pantalla y con qué estilos
// se le dice a mano.

const enviados: string[] = []
const avisoLista = () => enviados.map(leerMensaje).some(m => m?.tipo === 'lista')

type Estilo = { position: string; zIndex: string; backgroundColor: string; opacity: string }
const COMUN: Estilo = { position: 'static', zIndex: 'auto', backgroundColor: 'rgb(255, 255, 255)', opacity: '1' }

let enElCentro: Element | null = null
const estilos = new Map<Element, Estilo>()

function capa(estilo: Partial<Estilo>): HTMLElement {
  const el = document.createElement('div')
  el.getBoundingClientRect = () => ({ width: window.innerWidth, height: window.innerHeight }) as DOMRect
  document.body.appendChild(el)
  estilos.set(el, { ...COMUN, position: 'fixed', zIndex: '9999', ...estilo })
  return el
}

function arrancarGuion() {
  window.__orbitaApp = undefined
  new Function(armarGuion({ version: '1.0.0', plataforma: 'ios' }))()
}

beforeEach(() => {
  vi.useFakeTimers()
  enviados.length = 0
  estilos.clear()
  enElCentro = null
  document.body.innerHTML = ''
  window.ReactNativeWebView = { postMessage: datos => { enviados.push(datos) } }
  document.elementFromPoint = () => enElCentro
  vi.spyOn(window, 'getComputedStyle').mockImplementation(el => (estilos.get(el) ?? COMUN) as unknown as CSSStyleDeclaration)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

// Lo que la página tiene a la vista en el centro cuando no hay ninguna capa encima.
function contenido(): HTMLElement {
  const el = document.createElement('main')
  document.body.appendChild(el)
  return el
}

describe('cuándo la página ya se ve', () => {
  it('sin nada encima, enseguida', () => {
    enElCentro = contenido()
    arrancarGuion()
    vi.advanceTimersByTime(300)
    expect(avisoLista()).toBe(true)
  })

  it('en blanco (en el centro solo el fondo del documento) todavía no se ve', () => {
    enElCentro = document.body
    arrancarGuion()
    vi.advanceTimersByTime(2000)
    expect(avisoLista()).toBe(false)

    // Aparece la primera pantalla de la página.
    enElCentro = contenido()
    vi.advanceTimersByTime(300)
    expect(avisoLista()).toBe(true)
  })

  it('si la página sigue en blanco, a los tres segundos avisa igual (hay páginas así)', () => {
    enElCentro = document.documentElement
    arrancarGuion()
    vi.advanceTimersByTime(2800)
    expect(avisoLista()).toBe(false)
    vi.advanceTimersByTime(600)
    expect(avisoLista()).toBe(true)
  })

  it('con la pantalla de carga de la web encima, espera a que se vaya', () => {
    enElCentro = capa({ backgroundColor: 'rgb(255, 255, 255)' })
    arrancarGuion()
    vi.advanceTimersByTime(3000)
    expect(avisoLista()).toBe(false)

    // La web saca su carga: deja de estar en el centro (queda sin eventos de puntero) y se ve la página.
    enElCentro = contenido()
    vi.advanceTimersByTime(300)
    expect(avisoLista()).toBe(true)
  })

  it('también si lo que está en el centro es algo de adentro de esa capa (el logo)', () => {
    const carga = capa({ backgroundColor: 'rgb(7, 11, 20)' })
    const logo = document.createElement('span')
    carga.appendChild(logo)
    enElCentro = logo
    arrancarGuion()
    vi.advanceTimersByTime(2000)
    expect(avisoLista()).toBe(false)
  })

  it('el fondo oscurecido de un cuadro de diálogo no es una carga', () => {
    enElCentro = capa({ backgroundColor: 'rgba(0, 0, 0, 0.5)', zIndex: '10000' })
    arrancarGuion()
    vi.advanceTimersByTime(300)
    expect(avisoLista()).toBe(true)
  })

  it('una capa fija que no tapa la pantalla (una barra, un aviso) tampoco', () => {
    const barra = capa({})
    barra.getBoundingClientRect = () => ({ width: window.innerWidth, height: 64 }) as DOMRect
    enElCentro = barra
    arrancarGuion()
    vi.advanceTimersByTime(300)
    expect(avisoLista()).toBe(true)
  })

  it('una capa de la página con un z-index normal tampoco', () => {
    enElCentro = capa({ zIndex: '50' })
    arrancarGuion()
    vi.advanceTimersByTime(300)
    expect(avisoLista()).toBe(true)
  })

  it('si la carga de la web no se va nunca, a los diez segundos avisa igual', () => {
    enElCentro = capa({})
    arrancarGuion()
    vi.advanceTimersByTime(9000)
    expect(avisoLista()).toBe(false)
    vi.advanceTimersByTime(1500)
    expect(avisoLista()).toBe(true)
  })

  it('avisa una sola vez por página', () => {
    enElCentro = contenido()
    arrancarGuion()
    vi.advanceTimersByTime(5000)
    expect(enviados.map(leerMensaje).filter(m => m?.tipo === 'lista')).toHaveLength(1)
  })
})
