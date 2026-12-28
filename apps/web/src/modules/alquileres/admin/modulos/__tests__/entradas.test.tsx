import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CLIENTES, ahoraEnArgentina } from '../../../datos'
import { negocioDeEjemplo, registrosDeEjemplo } from '../../../datos/ejemplos'
import { infoDeModulo } from '../../../datos/modulos'
import type { DatosDe, EstadoDe, Registro } from '../../../datos/registros'
import Entradas, { adentroAhora, pendientesDeAntes, precioPorPersona, restanteDe, restanteTxt, resumenDelDia, salidaDe } from '../Entradas'

const HOY = '2026-11-14'
const e = (id: string, d: Partial<DatosDe['entrada']> = {}, fecha = HOY, estado: EstadoDe<'entrada'> = 'adentro'): Registro<'entrada'> =>
  ({ id, tipo: 'entrada', estado, fecha, version: 1, creado: `${fecha}T12:00:00Z`, datos: { nombre: id, cantidad: 1, precio: 8000, pagado: true, ingreso: 600, duracionMin: 60, ...d } })
const ids = (l: Registro<'entrada'>[]) => l.map(x => x.id)

describe('quién está adentro', () => {
  it('primero el que se pasa antes; sin límite, al final; ni los que salieron ni los de ayer', () => {
    const l = [e('libre2', { duracionMin: undefined, ingreso: 610 }), e('libre', { duracionMin: undefined }), e('largo', { duracionMin: 120 }), e('corto', { duracionMin: 30 }), e('fue', {}, HOY, 'salio'), e('ayer', {}, '2026-11-13')]
    expect(ids(adentroAhora(l, HOY, 640))).toEqual(['corto', 'largo', 'libre', 'libre2'])
  })
  it('cuánto queda o cuánto se pasó', () => {
    expect([590, 659, 660, 675].map(a => restanteTxt(restanteDe({ ingreso: 600, duracionMin: 60 }, a)!))).toEqual(['Le quedan 1 h 10 min', 'Le queda 1 min', 'Se cumple ahora', 'Se pasó 15 min'])
    expect(restanteDe({ ingreso: 600 }, 700)).toBeNull()
  })
  it('la salida es ahora; la de otro día, cuando se le cumplía', () => {
    expect(salidaDe(e('a'), HOY, 700)).toBe(700)
    expect(salidaDe(e('a'), HOY, 500)).toBe(600)
    expect(salidaDe(e('a', {}, '2026-11-13'), HOY, 30)).toBe(660)
    expect(salidaDe(e('a', { duracionMin: undefined }, '2026-11-13'), HOY, 30)).toBe(1439)
  })
})

describe('la plata y la gente', () => {
  const l = [e('a', { cantidad: 2, precio: 16000 }), e('b', { pagado: false }), e('c', {}, HOY, 'salio'), e('d', { precio: 5000 }, '2026-11-13', 'salio'), e('f', { pagado: false }, '2026-11-12', 'salio'), e('g', {}, '2026-11-12')]
  it('por día: personas, cobrado y sin cobrar', () => {
    expect(resumenDelDia(l, HOY)).toEqual({ ingresos: 3, personas: 4, recaudado: 24000, sinCobrar: 8000 })
    expect(resumenDelDia(l, '2026-11-13')).toEqual({ ingresos: 1, personas: 1, recaudado: 5000, sinCobrar: 0 })
  })
  it('de otros días, los que no salieron o no pagaron', () => { expect(ids(pendientesDeAntes(l, HOY)).sort()).toEqual(['f', 'g']) })
  it('propone el precio por persona de la última vez', () => {
    expect(precioPorPersona([e('v', { precio: 100 }, '2026-11-01'), e('a', { cantidad: 5, precio: 30000 }), e('z', { precio: 0, ingreso: 700 })])).toBe(6000)
    expect(precioPorPersona([])).toBe(0)
  })
})

describe('la pantalla', () => {
  const nada = async () => null
  const dibujar = (rubro: string, real = false, registros = registrosDeEjemplo(rubro)) => renderToStaticMarkup(<Entradas negocio={negocioDeEjemplo(rubro)} reservas={[]} clientes={CLIENTES} real={real} modulo={infoDeModulo(rubro, 'entradas')} registros={registros}
    crear={nada} cambiar={nada} borrar={nada} crearSerie={nada} terminarSerie={nada} onCambiarReserva={nada} onVerReserva={() => {}} />)
  it('pelotero: cuánto le queda a cada uno, con la hora fija de la demo', () => {
    const html = dibujar('pelotero')
    expect(html).toContain('10:40')
    expect(html).toContain('Les quedan 10 min')
    expect(html).toContain('Le quedan 45 min')
    expect(html).toContain('Ya salieron hoy')
  })
  it('camping: visitantes con su patente, sin minutos', () => {
    const html = dibujar('camping')
    expect(html).toContain('Visitantes de día')
    expect(html).toContain('Auto AC 456 EF')
    expect(html).not.toMatch(/Les? queda|Se pas/)
  })
  it('un negocio real usa el día y la hora de ahora, no la de cuando se abrió el panel', () => {
    const [fecha, min] = ahoraEnArgentina()
    const html = dibujar('camping', true, [e('hoy', { duracionMin: undefined, nota: 'de hoy', ingreso: min }, fecha), e('demo', { duracionMin: undefined, nota: 'de la demo' })])
    expect(html.indexOf('Quedó pendiente de otros días')).toBeLessThan(html.indexOf('de la demo'))
    expect(html.indexOf('de hoy')).toBeGreaterThan(html.indexOf('Adentro ahora</h2>'))
  })
})
