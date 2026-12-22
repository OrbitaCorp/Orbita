// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { armarGuion } from '../guion'
import { leerMensaje, type MensajeDeLaPagina } from '../mensajes'

// De qué color pinta la app la barra de estado y el borde de abajo: el que se
// ve arriba y abajo de la página, contando los velos semitransparentes que haya
// encima (el fondo oscurecido de un cuadro de diálogo o del menú lateral).
//
// jsdom no dibuja: qué hay en cada punto de la pantalla y con qué estilos se le
// dice a mano. Cada caso arranca el guion de cero.

const enviados: string[] = []
const temas = () => enviados.map(leerMensaje).filter((m): m is Extract<MensajeDeLaPagina, { tipo: 'tema' }> => m?.tipo === 'tema')

type Estilo = { backgroundColor: string; opacity: string; position: string; zIndex: string; boxShadow: string }
const estilos = new Map<Element, Partial<Estilo>>()
let pila: Element[] = []

function elemento(estilo: Partial<Estilo>): HTMLElement {
  const el = document.createElement('div')
  document.body.appendChild(el)
  estilos.set(el, estilo)
  return el
}

function arrancarGuion() {
  window.__orbitaApp = undefined
  new Function(armarGuion({ version: '1.0.0', plataforma: 'android' }))()
}

beforeEach(() => {
  vi.useFakeTimers()
  enviados.length = 0
  estilos.clear()
  document.body.innerHTML = ''
  window.ReactNativeWebView = { postMessage: datos => { enviados.push(datos) } }
  document.elementsFromPoint = () => pila
  document.elementFromPoint = () => pila[0] ?? null
  vi.spyOn(window, 'getComputedStyle').mockImplementation(el => ({
    backgroundColor: 'rgba(0, 0, 0, 0)', opacity: '1', position: 'static', zIndex: 'auto', boxShadow: 'none', ...estilos.get(el),
  }) as unknown as CSSStyleDeclaration)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('el color de los bordes', () => {
  it('el del primer fondo opaco', () => {
    pila = [elemento({ backgroundColor: 'rgb(255, 255, 255)' })]
    arrancarGuion()
    vi.advanceTimersByTime(500)
    expect(temas().at(-1)).toEqual({ tipo: 'tema', arriba: '#ffffff', abajo: '#ffffff', cuadro: false })
  })

  it('con el velo de un cuadro de diálogo encima, oscurecido como se ve', () => {
    // El velo del tutorial del panel: rgba(15, 23, 42, 0.5) sobre el encabezado blanco.
    pila = [elemento({ backgroundColor: 'rgba(15, 23, 42, 0.5)' }), elemento({ backgroundColor: 'rgb(255, 255, 255)' })]
    arrancarGuion()
    vi.advanceTimersByTime(500)
    // Un velo sin un cuadro (role="dialog") no cuenta como cuadro abierto.
    expect(temas().at(-1)).toEqual({ tipo: 'tema', arriba: '#878b95', abajo: '#878b95', cuadro: false })
  })

  it('dos velos, uno sobre otro, se suman', () => {
    pila = [
      elemento({ backgroundColor: 'rgba(0, 0, 0, 0.5)' }),
      elemento({ backgroundColor: 'rgba(0, 0, 0, 0.5)' }),
      elemento({ backgroundColor: 'rgb(200, 200, 200)' }),
    ]
    arrancarGuion()
    vi.advanceTimersByTime(500)
    expect(temas().at(-1)?.arriba).toBe('#323232')
  })

  it('un velo que todavía está apareciendo pesa lo que se ve (su opacidad)', () => {
    pila = [elemento({ backgroundColor: 'rgba(0, 0, 0, 0.5)', opacity: '0' }), elemento({ backgroundColor: 'rgb(255, 255, 255)' })]
    arrancarGuion()
    vi.advanceTimersByTime(500)
    expect(temas().at(-1)?.arriba).toBe('#ffffff')
  })

  it('una capa opaca que se está yendo deja ver lo de abajo', () => {
    // La pantalla de carga de la web, a mitad de su fundido.
    pila = [elemento({ backgroundColor: 'rgb(0, 0, 0)', opacity: '0.5' }), elemento({ backgroundColor: 'rgb(255, 255, 255)' })]
    arrancarGuion()
    vi.advanceTimersByTime(500)
    expect(temas().at(-1)?.arriba).toBe('#808080')
  })

  it('sin nada opaco en el punto, el fondo del documento', () => {
    pila = []
    estilos.set(document.documentElement, { backgroundColor: 'rgb(238, 244, 255)' })
    arrancarGuion()
    vi.advanceTimersByTime(500)
    expect(temas().at(-1)).toEqual({ tipo: 'tema', arriba: '#eef4ff', abajo: '#eef4ff', cuadro: false })
  })
})

// Lo que se encontró en el emulador: el cuadro de Novedades y la hoja de
// "Creá tu primer producto" se agregan al final de la página sin tocar <html>
// ni <body>, y la barra de estado quedaba blanca encima del panel oscurecido.
describe('cuando se abre o se cierra un cuadro encima de la página', () => {
  const encabezado = () => elemento({ backgroundColor: 'rgb(255, 255, 255)' })
  // El velo de Novedades: rgba(15, 23, 42, 0.5) a pantalla completa.
  const velo = () => elemento({ backgroundColor: 'rgba(15, 23, 42, 0.5)' })

  it('el que se agrega al final de la página oscurece los bordes, y al irse vuelven', async () => {
    const fondo = encabezado()
    pila = [fondo]
    arrancarGuion()
    await vi.advanceTimersByTimeAsync(2000)
    expect(temas().at(-1)?.arriba).toBe('#ffffff')

    const cuadro = document.createElement('div')
    cuadro.innerHTML = '<div><div role="dialog" aria-modal="true">Novedades</div></div>'
    // jsdom no mide: el cuadro se da por visible a mano.
    const dialogo = cuadro.querySelector('[role="dialog"]') as HTMLElement
    dialogo.getBoundingClientRect = () => ({ left: 16, right: 1008, top: 100, bottom: 700, x: 16, y: 100, width: 992, height: 600, toJSON: () => ({}) })
    const capa = velo()
    cuadro.appendChild(capa)
    pila = [capa, fondo]
    document.body.appendChild(cuadro)
    await vi.advanceTimersByTimeAsync(2000)
    expect(temas().at(-1)).toEqual({ tipo: 'tema', arriba: '#878b95', abajo: '#878b95', cuadro: true })

    pila = [fondo]
    cuadro.remove()
    await vi.advanceTimersByTimeAsync(2000)
    // Y la app se entera de que ya no hay cuadro (la invitación a las notificaciones lo espera).
    expect(temas().at(-1)).toEqual({ tipo: 'tema', arriba: '#ffffff', abajo: '#ffffff', cuadro: false })
  })

  it('el que queda montado y se muestra cambiando un atributo, también', async () => {
    const fondo = encabezado()
    const cuadro = document.createElement('div')
    cuadro.setAttribute('role', 'dialog')
    cuadro.hidden = true
    document.body.appendChild(cuadro)
    pila = [fondo]
    arrancarGuion()
    await vi.advanceTimersByTimeAsync(2000)
    expect(temas().at(-1)?.arriba).toBe('#ffffff')

    pila = [velo(), fondo]
    await vi.advanceTimersByTimeAsync(2000)
    cuadro.hidden = false
    await vi.advanceTimersByTimeAsync(2000)
    expect(temas().at(-1)?.arriba).toBe('#878b95')
  })

  it('el que deja de ser cuadro sin irse de la página (el menú lateral del celular), también', async () => {
    // Sidebar.tsx: role="dialog" y aria-modal solo mientras está abierto; cerrado sigue ahí, corrido.
    const fondo = encabezado()
    const menu = elemento({ backgroundColor: 'rgb(255, 255, 255)' })
    pila = [fondo]
    arrancarGuion()
    await vi.advanceTimersByTimeAsync(2000)

    pila = [velo(), fondo]
    menu.setAttribute('role', 'dialog')
    menu.setAttribute('aria-modal', 'true')
    await vi.advanceTimersByTimeAsync(2000)
    expect(temas().at(-1)?.arriba).toBe('#878b95')

    pila = [fondo]
    menu.removeAttribute('role')
    menu.removeAttribute('aria-modal')
    await vi.advanceTimersByTimeAsync(2000)
    expect(temas().at(-1)?.arriba).toBe('#ffffff')
  })

  // Lo que quedaba del 07/12: con Novedades abierto, la página de abajo se veía
  // apenas más oscura que la franja. Era la sombra de la tarjeta, que el
  // navegador pinta encima del velo y no es un elemento.
  describe('la sombra del cuadro, que cae sobre el borde', () => {
    // jsdom mide 1024 × 768: la franja de abajo se mira en (512, 766).
    function tarjeta(sombra: string, marco: { left: number; right: number; top: number; bottom: number }) {
      const el = elemento({ backgroundColor: 'rgb(255, 255, 255)', boxShadow: sombra })
      el.setAttribute('role', 'dialog')
      el.getBoundingClientRect = () => ({ ...marco, x: marco.left, y: marco.top, width: marco.right - marco.left, height: marco.bottom - marco.top, toJSON: () => ({}) })
      return el
    }

    it('la de Novedades (16 px de margen, 60 de difuminado) oscurece la franja de abajo como se ve, y arriba no llega', async () => {
      pila = [velo(), encabezado()]
      tarjeta('rgba(15, 23, 42, 0.24) 0px 24px 60px 0px', { left: 312, right: 712, top: 100, bottom: 752 })
      arrancarGuion()
      await vi.advanceTimersByTimeAsync(2000)
      // Velo sobre blanco: #878b95. Sobre eso, la sombra con 0,24 × Φ(10/30) ≈ 15 % de fuerza.
      expect(temas().at(-1)).toEqual({ tipo: 'tema', arriba: '#878b95', abajo: '#757984', cuadro: true })
    })

    it('las sombras de adentro (inset) y las de un elemento que no está en un cuadro no cuentan', async () => {
      pila = [velo(), encabezado()]
      tarjeta('rgba(255, 255, 255, 0.06) 0px 1px 0px 0px inset', { left: 312, right: 712, top: 100, bottom: 752 })
      const suelto = elemento({ boxShadow: 'rgba(0, 0, 0, 0.5) 0px 24px 60px 0px' })
      suelto.getBoundingClientRect = () => ({ left: 312, right: 712, top: 100, bottom: 752, x: 312, y: 100, width: 400, height: 652, toJSON: () => ({}) })
      arrancarGuion()
      await vi.advanceTimersByTimeAsync(2000)
      expect(temas().at(-1)?.abajo).toBe('#878b95')
    })

    it('una tarjeta lejos del borde no lo toca', async () => {
      pila = [velo(), encabezado()]
      tarjeta('rgba(15, 23, 42, 0.24) 0px 24px 60px 0px', { left: 312, right: 712, top: 200, bottom: 500 })
      arrancarGuion()
      await vi.advanceTimersByTimeAsync(2000)
      expect(temas().at(-1)?.abajo).toBe('#878b95')
    })
  })

  it('los demás cambios de la página no hacen medir de nuevo', async () => {
    pila = [encabezado()]
    arrancarGuion()
    await vi.advanceTimersByTimeAsync(3000)
    const medir = vi.spyOn(document, 'elementsFromPoint')
    for (let i = 0; i < 50; i++) document.body.appendChild(document.createElement('p')).className = `fila-${i}`
    document.body.lastElementChild?.setAttribute('class', 'otra')
    await vi.advanceTimersByTimeAsync(3000)
    expect(medir).not.toHaveBeenCalled()
  })
})
