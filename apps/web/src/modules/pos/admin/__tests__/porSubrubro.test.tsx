// El panel se arma según qué vende el negocio y quién entra.
import { describe, expect, it } from 'vitest'
import { base } from '../../datos/__tests__/base'
import { CLAVES_SUBRUBROS, SUBRUBROS, cambiarSubrubros, modulosDe } from '../../datos/subrubros'
import type { Base } from '../../datos/tipos'
import { primerosPasos } from '../Inicio'
import { seccionesDe } from '../Panel'
import { funcionesDe } from '../usePos'

const de = (subrubros: string[], cambio: Partial<Base> = {}) => { const b = base(cambio); return { ...b, negocio: { ...b.negocio, subrubros } } }
const secciones = (b: Base, rol = 'owner', gestiona = true) => seccionesDe({ base: b, gestiona, tiene: funcionesDe(b).tiene, rol }).map(i => i.id)
const sinDeuda = { clientes: [] }

describe('según el subrubro', () => {
  it('los 13 tienen un panel completo, con Promociones y Fiado solo donde se usan', () => {
    expect(CLAVES_SUBRUBROS).toHaveLength(13)
    for (const s of CLAVES_SUBRUBROS) {
      const b = de([s], sinDeuda)
      const usa = (m: string) => ((SUBRUBROS[s].modulos as readonly string[]).includes(m) ? [m] : [])
      const esperadas = ['inicio', 'vender', 'ventas', 'caja', 'productos', ...usa('promos'), ...usa('fiado'), 'equipo', 'configuracion']
      expect(secciones(b), s).toEqual(esperadas)
      expect(funcionesDe(b).vista, s).toBe(SUBRUBROS[s].vista)
    }
  })
  it('lo que elige el dueño manda sobre lo típico del rubro, y lo que no está hecho no se prende', () => {
    const f = funcionesDe(de(['kiosco'], { config: { anchoTicket: 80, leyendaTicket: null, modulos: ['peso'], vista: 'botones' } }))
    expect([f.vista, f.tiene('fiado'), f.tiene('peso'), f.modulos]).toEqual(['botones', false, false, ['peso']])
  })
  it('con el fiado apagado, la sección sigue mientras alguien deba', () => {
    const config = { anchoTicket: 80, leyendaTicket: null, modulos: [] }
    expect(secciones(de(['kiosco'], { config }))).toContain('fiado')
    expect(secciones(de(['kiosco'], { config, ...sinDeuda }))).not.toContain('fiado')
  })
  it('quien solo vende entra a Vender y no ve lo del dueño', () => {
    expect(secciones(de(['ropa'], sinDeuda), 'empleado', false)).toEqual(['vender', 'ventas', 'caja', 'productos'])
    expect(secciones(de(['kiosco']), 'empleado', false)).not.toContain('promos')
    expect(secciones(de(['ropa'], sinDeuda), 'encargada', true)).not.toContain('equipo')
  })
})

describe('sumar o sacar un subrubro', () => {
  it('suma lo del nuevo y no toca lo que se apagó a mano', () => {
    const r = cambiarSubrubros(modulosDe(['kiosco']).filter(m => m !== 'fiado'), ['kiosco'], ['kiosco', 'ropa'])
    expect(r).not.toContain('fiado')
    for (const m of SUBRUBROS.ropa.modulos.filter(x => (x as string) !== 'fiado')) expect(r).toContain(m)
  })
  it('sacarlo lo deja como estaba', () => {
    const antes = modulosDe(['kiosco'])
    expect(cambiarSubrubros(cambiarSubrubros(antes, ['kiosco'], ['kiosco', 'carniceria']), ['kiosco', 'carniceria'], ['kiosco'])).toEqual(antes)
  })
})

it('los primeros pasos salen de lo que hay cargado', () => {
  expect(primerosPasos(base({ productos: [] })).map(p => p.hecho)).toEqual([false, false, false])
  expect(primerosPasos(base({ masVendidos: ['alfajor'] })).map(p => p.hecho)).toEqual([true, true, true])
})
