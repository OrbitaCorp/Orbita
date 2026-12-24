import { describe, expect, it } from 'vitest'
import { leerMensaje } from '../mensajes'

const m = (datos: object) => leerMensaje(JSON.stringify({ orbita: 1, ...datos }))

describe('leerMensaje()', () => {
  it('lee que hay una sesión del equipo, y "recién entró" solo si viene dicho tal cual', () => {
    expect(m({ tipo: 'cuenta', de: 'equipo' })).toEqual({ tipo: 'cuenta', de: 'equipo', recien: false })
    expect(m({ tipo: 'cuenta', de: 'equipo', recien: true })).toEqual({ tipo: 'cuenta', de: 'equipo', recien: true })
    expect(m({ tipo: 'cuenta', de: 'equipo', recien: 'true' })).toEqual({ tipo: 'cuenta', de: 'equipo', recien: false })
    // La sesión de un negocio no existe para la app: la web ya no la avisa y, si llegara, se descarta.
    expect(m({ tipo: 'cuenta', de: 'negocio', recien: true })).toBeNull()
    expect(m({ tipo: 'cuenta', de: 'otra-cosa' })).toBeNull()
    expect(m({ tipo: 'cuenta' })).toBeNull()
  })

  it('lee los colores de los bordes', () => {
    expect(m({ tipo: 'tema', arriba: '#FFFFFF', abajo: '#0b101d' })).toEqual({ tipo: 'tema', arriba: '#ffffff', abajo: '#0b101d', cuadro: false })
    expect(m({ tipo: 'tema', arriba: null, abajo: '#000000' })).toEqual({ tipo: 'tema', arriba: null, abajo: '#000000', cuadro: false })
  })

  it('descarta un color que no es un color', () => {
    expect(m({ tipo: 'tema', arriba: 'red', abajo: 'url(x)' })).toBeNull()
    expect(m({ tipo: 'tema', arriba: '#fff', abajo: '#12345' })).toBeNull()
  })

  it('lee la entrada, la página lista y los cambios de pantalla', () => {
    expect(m({ tipo: 'entrada', estado: 'formulario' })).toEqual({ tipo: 'entrada', estado: 'formulario' })
    expect(m({ tipo: 'entrada', estado: 'otra-cosa' })).toBeNull()
    expect(m({ tipo: 'lista', url: 'https://x.orbita.site/admin' })).toEqual({ tipo: 'lista', url: 'https://x.orbita.site/admin' })
    expect(m({ tipo: 'ruta', url: 'https://x.orbita.site/admin/ventas' })).toEqual({ tipo: 'ruta', url: 'https://x.orbita.site/admin/ventas' })
    expect(m({ tipo: 'ruta' })).toBeNull()
  })

  it('lee una descarga y limpia el tipo de archivo', () => {
    expect(m({ tipo: 'descarga', nombre: 'pedidos.csv', mime: 'text/csv;charset=utf-8;', base64: 'YQ==' }))
      .toEqual({ tipo: 'descarga', nombre: 'pedidos.csv', mime: 'text/csv', base64: 'YQ==' })
    expect(m({ tipo: 'descarga', nombre: 'x', mime: 'no es un tipo', base64: 'YQ==' })).toEqual({ tipo: 'descarga', nombre: 'x', mime: '', base64: 'YQ==' })
  })

  it('una descarga sin nombre o sin contenido no sirve', () => {
    expect(m({ tipo: 'descarga', nombre: '', mime: 'text/csv', base64: 'YQ==' })).toBeNull()
    expect(m({ tipo: 'descarga', nombre: 'x.csv', mime: 'text/csv', base64: '' })).toBeNull()
    expect(m({ tipo: 'descarga', nombre: 'x.csv', mime: 'text/csv' })).toBeNull()
  })

  it('lee el resto', () => {
    expect(m({ tipo: 'descarga-fallida', nombre: 'x.csv', motivo: 'grande' })).toEqual({ tipo: 'descarga-fallida', nombre: 'x.csv', motivo: 'grande' })
    expect(m({ tipo: 'imprimir', html: '<html></html>', titulo: 'Comprobante' })).toEqual({ tipo: 'imprimir', html: '<html></html>', titulo: 'Comprobante' })
    expect(m({ tipo: 'compartir', titulo: '', texto: 'Hola', url: '' })).toEqual({ tipo: 'compartir', titulo: '', texto: 'Hola', url: '' })
    expect(m({ tipo: 'compartir', titulo: '', texto: '', url: '' })).toBeNull()
    expect(m({ tipo: 'atras', resuelto: true })).toEqual({ tipo: 'atras', resuelto: true })
    expect(m({ tipo: 'atras' })).toEqual({ tipo: 'atras', resuelto: false })
    // Lo que venga de más en el aviso no se arrastra.
    expect(m({ tipo: 'sesion', cookie: 'no-se-lee' })).toEqual({ tipo: 'sesion' })
  })

  it('la página que llegó a medias trae su dirección; "sin red" solo si lo dice con todas las letras', () => {
    expect(m({ tipo: 'falla', url: 'https://x.orbita.site/admin', sinRed: true })).toEqual({ tipo: 'falla', url: 'https://x.orbita.site/admin', sinRed: true })
    expect(m({ tipo: 'falla', url: 'https://x.orbita.site/admin', sinRed: 'si' })).toEqual({ tipo: 'falla', url: 'https://x.orbita.site/admin', sinRed: false })
    expect(m({ tipo: 'falla' })).toBeNull()
  })

  it('ignora lo que no conoce: una web más nueva no rompe la app', () => {
    expect(m({ tipo: 'algo-del-futuro', dato: 1 })).toBeNull()
  })

  it('ignora lo que no es un mensaje de Órbita', () => {
    expect(leerMensaje(JSON.stringify({ tipo: 'tema', arriba: '#000000', abajo: '#000000' }))).toBeNull()
    expect(leerMensaje(JSON.stringify({ orbita: 2, tipo: 'atras', resuelto: true }))).toBeNull()
    expect(leerMensaje('no es json')).toBeNull()
    expect(leerMensaje('[1,2,3]')).toBeNull()
    expect(leerMensaje('null')).toBeNull()
    expect(leerMensaje('')).toBeNull()
    expect(leerMensaje(undefined)).toBeNull()
    expect(leerMensaje({ orbita: 1, tipo: 'atras' })).toBeNull()
  })

  it('descarta un texto más largo de lo razonable', () => {
    expect(m({ tipo: 'ruta', url: `https://x.orbita.site/${'a'.repeat(5000)}` })).toBeNull()
    expect(m({ tipo: 'descarga', nombre: 'a'.repeat(400), mime: 'text/csv', base64: 'YQ==' })).toBeNull()
  })
})
