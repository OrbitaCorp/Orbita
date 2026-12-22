// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { armarGuion, AVISAR_REANUDAR, PEDIR_ATRAS, reemplazarPagina } from '../guion'
import { leerMensaje, type MensajeDeLaPagina } from '../mensajes'

// El guion corre adentro de la página, no en la app: acá se lo prueba contra
// un DOM simulado, y cada mensaje que manda se pasa por el mismo lector que
// usa la app (leerMensaje). Así se prueba el contrato entero: lo que el guion
// manda es lo que la app entiende.

const enviados: string[] = []
const correr = (codigo: string) => new Function(codigo)()
const mensajes = () => enviados.map(leerMensaje).filter((m): m is MensajeDeLaPagina => m !== null)
const deTipo = <T extends MensajeDeLaPagina['tipo']>(tipo: T) => mensajes().filter((m): m is Extract<MensajeDeLaPagina, { tipo: T }> => m.tipo === tipo)
const esperar = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

let urlsCreadas = 0

beforeAll(async () => {
  window.ReactNativeWebView = { postMessage: datos => { enviados.push(datos) } }
  // jsdom no trae URLs de objetos: se ponen unas de mentira, como las del navegador.
  URL.createObjectURL = () => `blob:http://localhost:3000/${++urlsCreadas}`
  URL.revokeObjectURL = () => {}
  document.body.style.backgroundColor = 'rgb(11, 16, 29)'

  correr(armarGuion({ version: '1.2.3', plataforma: 'android' }))
  // El guion mira la página a los pocos milisegundos de arrancar.
  await esperar(700)
})

beforeEach(() => {
  enviados.length = 0
})

afterEach(() => {
  document.body.innerHTML = ''
})

describe('el guion', () => {
  it('es JavaScript válido y deja su marca en la página', () => {
    expect(window.__orbitaApp).toMatchObject({ puente: 1, version: '1.2.3', plataforma: 'android' })
  })

  it('correrlo otra vez no lo duplica', () => {
    const empujar = history.pushState
    correr(armarGuion({ version: '9.9.9', plataforma: 'ios' }))
    expect(window.__orbitaApp?.version).toBe('1.2.3')
    expect(history.pushState).toBe(empujar)
  })

  it('no se rompe con una versión que traiga comillas o signos raros', () => {
    expect(() => new Function(armarGuion({ version: '1.0.0"; throw 1; //$&', plataforma: 'ios' }))).not.toThrow()
  })
})

describe('al arrancar', () => {
  it('avisó el color de la página y que quedó lista', async () => {
    // Estos salieron en el arranque (beforeAll): se vuelve a correr la parte que los manda.
    window.dispatchEvent(new Event('resize'))
    document.body.style.backgroundColor = 'rgb(255, 255, 255)'
    await esperar(300)
    expect(deTipo('tema').at(-1)).toEqual({ tipo: 'tema', arriba: '#ffffff', abajo: '#ffffff', cuadro: false })
  })

  it('lee los colores que devuelve el navegador para un color-mix()', async () => {
    const espia = vi.spyOn(window, 'getComputedStyle').mockReturnValue({ backgroundColor: 'color(srgb 0.2 0.4 0.6 / 1)' } as CSSStyleDeclaration)
    window.dispatchEvent(new Event('resize'))
    await esperar(300)
    espia.mockRestore()
    expect(deTipo('tema').at(-1)).toEqual({ tipo: 'tema', arriba: '#336699', abajo: '#336699', cuadro: false })
  })

  it('un fondo transparente no es un color: no avisa nada', async () => {
    const espia = vi.spyOn(window, 'getComputedStyle').mockReturnValue({ backgroundColor: 'rgba(0, 0, 0, 0)' } as CSSStyleDeclaration)
    window.dispatchEvent(new Event('resize'))
    await esperar(300)
    espia.mockRestore()
    expect(deTipo('tema')).toEqual([])
  })
})

describe('cambios de pantalla', () => {
  it('avisa cuando el panel cambia de pantalla sin recargar', async () => {
    history.pushState({}, '', '/admin/ventas/pedidos')
    await esperar(20)
    expect(deTipo('ruta')).toEqual([{ tipo: 'ruta', url: 'http://localhost:3000/admin/ventas/pedidos' }])
  })

  it('no avisa si la dirección no cambió', async () => {
    history.replaceState({ scroll: 10 }, '', location.href)
    await esperar(20)
    expect(deTipo('ruta')).toEqual([])
  })

  it('avisa al volver con el historial', async () => {
    history.pushState({}, '', '/admin/ventas/productos')
    await esperar(20)
    enviados.length = 0
    history.back()
    await esperar(60)
    expect(deTipo('ruta')).toEqual([{ tipo: 'ruta', url: 'http://localhost:3000/admin/ventas/pedidos' }])
  })
})

describe('descargas', () => {
  // Así baja un archivo el panel (PedidoLista.tsx): link suelto, clic y soltar la URL al toque.
  function bajarComoElPanel(contenido: string, tipo: string, nombre: string) {
    const blob = new Blob([contenido], { type: tipo })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = nombre
    a.click()
    URL.revokeObjectURL(a.href)
  }

  it('le pasa a la app el archivo que arma la página', async () => {
    bajarComoElPanel('id;total\r\n36;1500', 'text/csv;charset=utf-8;', 'pedidos.csv')
    await vi.waitFor(() => expect(deTipo('descarga')).toHaveLength(1))
    const [descarga] = deTipo('descarga')
    expect(descarga.nombre).toBe('pedidos.csv')
    expect(descarga.mime).toBe('text/csv')
    expect(atob(descarga.base64)).toBe('id;total\r\n36;1500')
  })

  it('también cuando el link está en la página y lo toca la persona', async () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['BEGIN:VCALENDAR'], { type: 'text/calendar' }))
    a.download = 'turno.ics'
    document.body.appendChild(a)
    const clic = new MouseEvent('click', { bubbles: true, cancelable: true })
    a.dispatchEvent(clic)
    expect(clic.defaultPrevented).toBe(true)
    await vi.waitFor(() => expect(deTipo('descarga')).toHaveLength(1))
    expect(deTipo('descarga')[0]).toMatchObject({ nombre: 'turno.ics', mime: 'text/calendar' })
  })

  it('un link con los datos adentro (data:) y download también baja', () => {
    const a = document.createElement('a')
    a.href = 'data:text/plain;base64,aG9sYQ=='
    a.download = 'nota.txt'
    a.click()
    expect(deTipo('descarga')).toEqual([{ tipo: 'descarga', nombre: 'nota.txt', mime: 'text/plain', base64: 'aG9sYQ==' }])
  })

  it('limpia el nombre que propone la página', async () => {
    bajarComoElPanel('x', 'text/plain', '../../etc/pass:wd')
    await vi.waitFor(() => expect(deTipo('descarga')).toHaveLength(1))
    expect(deTipo('descarga')[0].nombre).toBe('_.._etc_pass_wd')
  })

  it('avisa si el archivo es demasiado grande', () => {
    const enorme = { size: 30 * 1024 * 1024, type: 'video/mp4', slice: () => new Blob() } as unknown as Blob
    const a = document.createElement('a')
    a.href = URL.createObjectURL(enorme)
    a.download = 'video.mp4'
    a.click()
    expect(deTipo('descarga-fallida')).toEqual([{ tipo: 'descarga-fallida', nombre: 'video.mp4', motivo: 'grande' }])
  })

  it('un link común no se toca', () => {
    const a = document.createElement('a')
    a.href = 'https://mitienda.orbita.site/admin/ventas'
    document.body.appendChild(a)
    // El guion escucha antes (en captura): acá se mira si lo frenó, y recién
    // después se frena, para que el DOM simulado no intente navegar de verdad.
    let frenadoPorElGuion: boolean | null = null
    a.addEventListener('click', e => {
      frenadoPorElGuion = e.defaultPrevented
      e.preventDefault()
    })
    a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(frenadoPorElGuion).toBe(false)
    expect(mensajes()).toEqual([])
  })
})

describe('imprimir y compartir', () => {
  it('window.print() le pasa la página a la app, sin scripts y con la base para sus estilos', () => {
    document.body.innerHTML = '<main><h1>Comprobante 36</h1></main><script>window.x = 1</script>'
    window.print()
    const [impresion] = deTipo('imprimir')
    expect(impresion.html).toContain('<h1>Comprobante 36</h1>')
    expect(impresion.html).toContain('<base href="http://localhost:3000/">')
    expect(impresion.html).not.toContain('<script')
    expect(impresion.html.startsWith('<!DOCTYPE html>')).toBe(true)
  })

  it('navigator.share lo resuelve la app donde el navegador no lo trae', async () => {
    await navigator.share({ title: 'Turno', text: 'Tu turno es el lunes', url: 'https://x.orbita.site/mi-turno/abc' })
    expect(deTipo('compartir')).toEqual([{ tipo: 'compartir', titulo: 'Turno', texto: 'Tu turno es el lunes', url: 'https://x.orbita.site/mi-turno/abc' }])
  })
})

describe('lo que la app le pide a la página', () => {
  it('atrás sin nada abierto: que lo resuelva la app', () => {
    correr(PEDIR_ATRAS)
    expect(deTipo('atras')).toEqual([{ tipo: 'atras', resuelto: false }])
  })

  it('atrás con un cuadro de diálogo abierto: lo cierra la página, como con Escape', () => {
    const dialogo = document.createElement('div')
    dialogo.setAttribute('role', 'dialog')
    dialogo.getBoundingClientRect = () => ({ width: 300, height: 200 }) as DOMRect
    document.body.appendChild(dialogo)
    const teclas: string[] = []
    const escuchar = (e: KeyboardEvent) => { teclas.push(e.key) }
    document.addEventListener('keydown', escuchar)

    correr(PEDIR_ATRAS)

    document.removeEventListener('keydown', escuchar)
    expect(teclas).toEqual(['Escape'])
    expect(deTipo('atras')).toEqual([{ tipo: 'atras', resuelto: true }])
  })

  it('el Escape sale desde adentro del cuadro: le llega también a quien escucha en el cuadro', () => {
    const dialogo = document.createElement('div')
    dialogo.setAttribute('role', 'dialog')
    dialogo.getBoundingClientRect = () => ({ width: 300, height: 200 }) as DOMRect
    const campo = document.createElement('input')
    dialogo.appendChild(campo)
    document.body.appendChild(dialogo)
    campo.focus()
    const desde: string[] = []
    dialogo.addEventListener('keydown', e => { desde.push((e.target as HTMLElement).tagName) })

    correr(PEDIR_ATRAS)

    expect(desde).toEqual(['INPUT'])
  })

  it('si el cuadro no atiende Escape, toca su X, y nunca un botón con texto', async () => {
    const dialogo = document.createElement('div')
    dialogo.setAttribute('role', 'dialog')
    dialogo.setAttribute('aria-label', 'Creá tu primer producto')
    dialogo.getBoundingClientRect = () => ({ width: 300, height: 200 }) as DOMRect
    const tocados: string[] = []
    const boton = (etiqueta: string, texto: string) => {
      const b = document.createElement('button')
      b.setAttribute('aria-label', etiqueta)
      b.textContent = texto
      b.addEventListener('click', () => tocados.push(etiqueta))
      dialogo.appendChild(b)
    }
    boton('Cerrar caja', 'Cerrar caja')
    boton('Cerrar', '')
    document.body.appendChild(dialogo)

    correr(PEDIR_ATRAS)
    expect(deTipo('atras')).toEqual([{ tipo: 'atras', resuelto: true }])
    await esperar(450)

    expect(tocados).toEqual(['Cerrar'])
  })

  it('si Escape lo cerró, no toca nada más', async () => {
    const dialogo = document.createElement('div')
    dialogo.setAttribute('role', 'dialog')
    dialogo.getBoundingClientRect = () => ({ width: 300, height: 200 }) as DOMRect
    const x = document.createElement('button')
    x.setAttribute('aria-label', 'Cerrar')
    let tocada = false
    x.addEventListener('click', () => { tocada = true })
    dialogo.appendChild(x)
    document.body.appendChild(dialogo)
    const cerrar = (e: KeyboardEvent) => { if (e.key === 'Escape') dialogo.remove() }
    window.addEventListener('keydown', cerrar)

    correr(PEDIR_ATRAS)
    await esperar(450)

    window.removeEventListener('keydown', cerrar)
    expect(dialogo.isConnected).toBe(false)
    expect(tocada).toBe(false)
  })

  // El menú de la cuenta y la campana del panel de Tienda: desplegables, no cuadros.
  // En la tablet, atrás con el menú abierto mandaba la app al fondo.
  const desplegable = (atributos: Record<string, string>) => {
    const b = document.createElement('button')
    for (const [k, v] of Object.entries(atributos)) b.setAttribute(k, v)
    b.getBoundingClientRect = () => ({ width: 36, height: 36 }) as DOMRect
    document.body.appendChild(b)
    return b
  }

  it('atrás con un desplegable abierto: lo cierra con Escape y no deja la pantalla', async () => {
    const boton = desplegable({ 'aria-haspopup': 'menu', 'aria-expanded': 'true' })
    const cerrar = (e: KeyboardEvent) => { if (e.key === 'Escape') boton.setAttribute('aria-expanded', 'false') }
    document.addEventListener('keydown', cerrar)
    const toques: string[] = []
    const anotar = (e: Event) => toques.push(e.type)
    document.addEventListener('mousedown', anotar)

    correr(PEDIR_ATRAS)
    await esperar(450)

    document.removeEventListener('keydown', cerrar)
    document.removeEventListener('mousedown', anotar)
    expect(deTipo('atras')).toEqual([{ tipo: 'atras', resuelto: true }])
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    expect(toques).toEqual([])
  })

  it('si el desplegable no atiende Escape, un toque afuera (como se cierran casi todos)', async () => {
    const boton = desplegable({ 'aria-haspopup': 'true', 'aria-expanded': 'true' })
    const afuera = (e: MouseEvent) => { if (!boton.contains(e.target as Node)) boton.setAttribute('aria-expanded', 'false') }
    document.addEventListener('mousedown', afuera)

    correr(PEDIR_ATRAS)
    expect(boton.getAttribute('aria-expanded')).toBe('true')
    await esperar(450)

    document.removeEventListener('mousedown', afuera)
    expect(boton.getAttribute('aria-expanded')).toBe('false')
  })

  it('un acordeón abierto (aria-expanded sin aria-haspopup) no es un desplegable: atrás vuelve', () => {
    desplegable({ 'aria-expanded': 'true' })
    desplegable({ 'aria-haspopup': 'false', 'aria-expanded': 'true' })
    desplegable({ 'aria-haspopup': 'menu', 'aria-expanded': 'false' })
    correr(PEDIR_ATRAS)
    expect(deTipo('atras')).toEqual([{ tipo: 'atras', resuelto: false }])
  })

  it('un cuadro abierto va antes que un desplegable', () => {
    desplegable({ 'aria-haspopup': 'menu', 'aria-expanded': 'true' })
    const dialogo = document.createElement('div')
    dialogo.setAttribute('role', 'dialog')
    dialogo.getBoundingClientRect = () => ({ width: 300, height: 200 }) as DOMRect
    const desde: string[] = []
    dialogo.addEventListener('keydown', e => { desde.push((e.target as HTMLElement).getAttribute('role') ?? '') })
    document.body.appendChild(dialogo)

    correr(PEDIR_ATRAS)

    expect(desde).toEqual(['dialog'])
  })

  it('un diálogo que no se ve no cuenta', () => {
    const dialogo = document.createElement('div')
    dialogo.setAttribute('role', 'dialog')
    document.body.appendChild(dialogo)
    correr(PEDIR_ATRAS)
    expect(deTipo('atras')).toEqual([{ tipo: 'atras', resuelto: false }])
  })

  it('atrás contesta aunque el guion no esté en la página', () => {
    const guardado = window.__orbitaApp
    window.__orbitaApp = undefined
    correr(PEDIR_ATRAS)
    window.__orbitaApp = guardado
    expect(deTipo('atras')).toEqual([{ tipo: 'atras', resuelto: false }])
  })

  it('al volver a la app, la página se entera como una pestaña que recupera el foco', () => {
    const eventos: string[] = []
    const foco = () => eventos.push('focus')
    const visible = () => eventos.push('visibilitychange')
    const propio = () => eventos.push('orbitaapp:reanudar')
    window.addEventListener('focus', foco)
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('orbitaapp:reanudar', propio)

    correr(AVISAR_REANUDAR)

    window.removeEventListener('focus', foco)
    document.removeEventListener('visibilitychange', visible)
    window.removeEventListener('orbitaapp:reanudar', propio)
    expect(eventos).toEqual(['focus', 'visibilitychange', 'orbitaapp:reanudar'])
  })
})

describe('cambio de tema', () => {
  // Después de cada aviso el guion vuelve a medir solo durante un segundo y
  // medio (por si la pantalla tarda en pintarse). Estas pruebas cambian el tema
  // pasado ese rato: así lo único que puede avisar el cambio es quien vigila
  // a <html>, que es lo que se prueba.
  const HASTA_QUE_DEJA_DE_MEDIR_MS = 1900

  it('avisa los colores nuevos cuando la web cambia la clase de <html>', async () => {
    document.body.style.backgroundColor = 'rgb(255, 255, 255)'
    window.dispatchEvent(new Event('resize'))
    await esperar(HASTA_QUE_DEJA_DE_MEDIR_MS)
    enviados.length = 0

    // Sin tocar <body>: lo que cambia es la clase de <html> y, con ella, el color que resuelve el navegador.
    const espia = vi.spyOn(window, 'getComputedStyle').mockReturnValue({ backgroundColor: 'rgb(5, 8, 15)' } as CSSStyleDeclaration)
    document.documentElement.classList.add('dark')
    await esperar(300)
    espia.mockRestore()
    document.documentElement.classList.remove('dark')
    expect(deTipo('tema').at(-1)).toEqual({ tipo: 'tema', arriba: '#05080f', abajo: '#05080f', cuadro: false })
  })

  it('si corrió antes de que existiera <html> (pasa en Android), la espera y la vigila igual', async () => {
    // Una página aparte, vacía de verdad. (jsdom no trae tipos acá: alcanza con lo que usa esta prueba.)
    type OtraPagina = { window: Window & { eval: (codigo: string) => unknown } }
    const { JSDOM } = (await import('jsdom' as string)) as { JSDOM: new (html: string, opciones: { runScripts: 'outside-only' }) => OtraPagina }
    const { window: otra } = new JSDOM('<!doctype html>', { runScripts: 'outside-only' })
    const idos: string[] = []
    Object.assign(otra, { ReactNativeWebView: { postMessage: (datos: string) => { idos.push(datos) } } })
    const doc = otra.document
    doc.documentElement.remove()
    expect(doc.documentElement).toBeNull()

    otra.eval(armarGuion({ version: '1.0.0', plataforma: 'android' }))
    // Que pasen los avisos de carga de esta página vacía: lo que sigue lo tiene
    // que notar el guion mirando el documento, sin otra ayuda.
    await esperar(60)

    // La página llega después: primero <html>, después lo de adentro.
    const html = doc.createElement('html')
    doc.appendChild(html)
    await esperar(20)
    const estilos = doc.createElement('style')
    estilos.textContent = 'html { background-color: rgb(255, 255, 255) } html.dark { background-color: rgb(5, 8, 15) }'
    html.appendChild(doc.createElement('head')).appendChild(estilos)
    html.appendChild(doc.createElement('body'))
    await esperar(HASTA_QUE_DEJA_DE_MEDIR_MS)
    idos.length = 0

    // Pasa a oscuro como lo hace la web: cambiando la clase de <html>, sin tocar <body>.
    html.className = 'dark'
    await esperar(300)
    const temas = idos.map(leerMensaje).filter((m): m is Extract<MensajeDeLaPagina, { tipo: 'tema' }> => m?.tipo === 'tema')
    otra.close()
    expect(temas.at(-1)).toEqual({ tipo: 'tema', arriba: '#05080f', abajo: '#05080f', cuadro: false })
  })
})

describe('reemplazarPagina()', () => {
  it('arma el salto sin que la dirección pueda meter código', () => {
    expect(reemplazarPagina('https://www.orbita.site/app')).toBe('window.location.replace("https://www.orbita.site/app"); true;')
    const raro = reemplazarPagina('https://x/"); alert(1); ("')
    expect(raro).toBe('window.location.replace("https://x/\\"); alert(1); (\\""); true;')
    expect(() => new Function(raro)).not.toThrow()
  })
})
