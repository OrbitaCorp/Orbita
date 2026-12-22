import { describe, expect, it } from 'vitest'
import { miClaseDelNegocio, rutaDelNegocio, rutaDemo } from '../rutas'
import { desdeCorto } from '../HomeReal'
import { ruta, siglaDe } from '../Sitio'

describe('rutaDemo', () => {
  it('lleva el rubro en ?rubro= y conserva lo demás', () => {
    expect(rutaDemo('inicio', 'crossfit')).toBe('/gimnasio-demo/negocio?rubro=crossfit')
    expect(rutaDemo('reserva', 'yoga', { clase: 'c1', fecha: '2026-11-16' })).toBe('/gimnasio-demo/reserva?rubro=yoga&clase=c1&fecha=2026-11-16')
    expect(rutaDemo('mis-clases', 'gym', {}, '#plan')).toBe('/gimnasio-demo/mis-clases?rubro=gym#plan')
  })
  it('es la `ruta` que usan las pantallas de la demo', () => {
    expect(ruta).toBe(rutaDemo)
  })
})

describe('rutaDelNegocio', () => {
  const r = rutaDelNegocio('box-norte')
  it('arma los links del sitio del negocio, sin el rubro', () => {
    expect(r('inicio', 'crossfit')).toBe('/tienda/box-norte')
    expect(r('reserva', 'crossfit')).toBe('/tienda/box-norte/reserva')
    expect(r('reserva', 'crossfit', { clase: 'r-wod', fecha: '2026-11-30' })).toBe('/tienda/box-norte/reserva?clase=r-wod&fecha=2026-11-30')
    expect(r('inicio', 'crossfit', {}, '#gis-planes')).toBe('/tienda/box-norte#gis-planes')
  })
  it('"Mis clases" todavía no existe en el sitio real: cae en la portada', () => {
    expect(r('mis-clases', 'crossfit')).toBe('/tienda/box-norte')
  })
  it('un id de clase con sesión (recurso~día-hora) viaja escapado', () => {
    expect(r('reserva', 'crossfit', { clase: 'r-wod~0-1140', fecha: '2026-11-30' })).toBe('/tienda/box-norte/reserva?clase=r-wod%7E0-1140&fecha=2026-11-30')
  })
})

describe('el sitio real en su subdominio y el enlace personal', () => {
  it('en <slug>.orbita.site los links van sin /tienda/<slug> (base vacía) y la portada es /', () => {
    const r = rutaDelNegocio('box-norte', '')
    expect(r('inicio', 'crossfit')).toBe('/')
    expect(r('inicio', 'crossfit', { x: '1' })).toBe('/?x=1')
    expect(r('reserva', 'crossfit', { clase: 'c1' })).toBe('/reserva?clase=c1')
  })
  it('el enlace personal es /mi-clase/<token>, el mismo que arma la API para los emails', () => {
    expect(miClaseDelNegocio('box-norte')('tok_1-a')).toBe('/tienda/box-norte/mi-clase/tok_1-a')
    expect(miClaseDelNegocio('box-norte', '')('tok_1-a')).toBe('/mi-clase/tok_1-a')
  })
})

describe('detalles de la portada', () => {
  it('el "desde" del hero no redondea para arriba ni dice "$0k"', () => {
    expect(desdeCorto(10000)).toBe('$10k')
    expect(desdeCorto(1500)).toBe('$1,5k')
    expect(desdeCorto(1999)).toBe('$1,9k')
    expect(desdeCorto(400)).toMatch(/^\$\s?400$/)
  })
  it('la sigla de la marca: solo letras o números, sin medio emoji', () => {
    expect(siglaDe('Box Norte')).toBe('BN')
    expect(siglaDe('💪 Fuerza Total')).toBe('FT')
    expect(siglaDe('  yoga  ')).toBe('Y')
    expect(siglaDe('🔥')).toBe('·')
  })
})
