import { describe, expect, it } from 'vitest'
import { nombreDeArchivo, tipoDeArchivo } from '../archivos'

describe('nombreDeArchivo()', () => {
  it('deja como está un nombre normal', () => {
    expect(nombreDeArchivo('pedidos-2026-12-06.csv', 'text/csv')).toBe('pedidos-2026-12-06.csv')
    expect(nombreDeArchivo('Reporte de ventas.xlsx', '')).toBe('Reporte de ventas.xlsx')
  })

  it('nunca deja salir de la carpeta de descargas', () => {
    expect(nombreDeArchivo('../../databases/app.db', '')).toBe('app.db')
    expect(nombreDeArchivo('..\\..\\secreto.txt', '')).toBe('secreto.txt')
    expect(nombreDeArchivo('/etc/passwd', '')).toBe('passwd')
    expect(nombreDeArchivo('..', '')).toBe('archivo')
    expect(nombreDeArchivo('.oculto', 'text/plain')).toBe('oculto.txt')
  })

  it('saca los caracteres que un nombre de archivo no puede tener', () => {
    expect(nombreDeArchivo('ventas: "enero" <2026>?.csv', '')).toBe('ventas_ _enero_ _2026__.csv')
    expect(nombreDeArchivo('a\u0000b\u001fc.txt', '')).toBe('a_b_c.txt')
  })

  it('sin nombre, pone uno', () => {
    expect(nombreDeArchivo('', 'text/csv')).toBe('archivo.csv')
    expect(nombreDeArchivo('   ', '')).toBe('archivo')
  })

  it('le pone la extensión del tipo si no trae', () => {
    expect(nombreDeArchivo('turno', 'text/calendar')).toBe('turno.ics')
    expect(nombreDeArchivo('clientes', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')).toBe('clientes.xlsx')
    expect(nombreDeArchivo('foto', 'IMAGE/PNG')).toBe('foto.png')
    expect(nombreDeArchivo('raro', 'application/x-desconocido')).toBe('raro')
  })

  it('un punto en el medio del nombre no es una extensión', () => {
    expect(nombreDeArchivo('Reporte v1.2 final', 'text/csv')).toBe('Reporte v1.2 final.csv')
  })

  it('acorta un nombre larguísimo sin perder la extensión', () => {
    const nombre = nombreDeArchivo(`${'a'.repeat(300)}.xlsx`, '')
    expect(nombre).toHaveLength(100)
    expect(nombre.endsWith('.xlsx')).toBe(true)
  })
})

describe('tipoDeArchivo()', () => {
  it('usa el que dijo la página', () => {
    expect(tipoDeArchivo('x.csv', 'Text/CSV')).toBe('text/csv')
  })

  it('si no dijo, lo saca de la extensión', () => {
    expect(tipoDeArchivo('pedidos.csv', '')).toBe('text/csv')
    expect(tipoDeArchivo('foto.JPEG', '')).toBe('image/jpeg')
    expect(tipoDeArchivo('turno.ics', '')).toBe('text/calendar')
  })

  it('si no hay forma de saber, es un archivo cualquiera', () => {
    expect(tipoDeArchivo('archivo', '')).toBe('application/octet-stream')
    expect(tipoDeArchivo('datos.xyz', '')).toBe('application/octet-stream')
  })
})
