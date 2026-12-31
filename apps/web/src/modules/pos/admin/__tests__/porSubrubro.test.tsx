// El panel se arma según qué vende el negocio y quién entra.
import { describe, expect, it } from 'vitest'
import { base } from '../../datos/__tests__/base'
import { CLAVES_SUBRUBROS, SUBRUBROS, cambiarSubrubros, modulosDe } from '../../datos/subrubros'
import type { Base } from '../../datos/tipos'
import { primerosPasos } from '../Inicio'
import { seccionesDe } from '../Panel'
import { funcionesDe } from '../usePos'

const de = (subrubros: string[], cambio: Partial<Base> = {}) => { const b = base(cambio); return { ...b, negocio: { ...b.negocio, subrubros } } }
const puede = (b: Base, permisos: Base['permisos']) => ({ ...b, permisos })
const secciones = (b: Base, rol = 'owner') => seccionesDe({ base: b, tiene: funcionesDe(b).tiene, rol }).map(i => i.id)
const sinDeuda = { clientes: [] }

describe('según el subrubro', () => {
  it('los 13 tienen un panel completo, y cada sección aparece solo donde se usa', () => {
    expect(CLAVES_SUBRUBROS).toHaveLength(13)
    for (const s of CLAVES_SUBRUBROS) {
      const b = de([s], sinDeuda)
      const usa = (m: string) => ((SUBRUBROS[s].modulos as readonly string[]).includes(m) ? [m] : [])
      const esperadas = ['inicio', 'vender', 'ventas', 'caja', ...usa('encargos').map(() => 'encargos'), ...usa('presup').map(() => 'presupuestos'), 'clientes', 'productos', 'stock', ...usa('promos'), 'cupones', ...usa('venc').map(() => 'vencimientos'), ...usa('merma'), ...usa('desposte'), ...usa('prov').flatMap(() => ['compras', 'proveedores']), 'gastos', 'reportes', 'facturas', 'equipo', 'configuracion']
      expect(secciones(b), s).toEqual(esperadas)
      expect(funcionesDe(b).vista, s).toBe(SUBRUBROS[s].vista)
    }
  })
  it('lo que elige el dueño manda sobre lo típico del rubro, y se puede prender lo que no es de su rubro', () => {
    const f = funcionesDe(de(['kiosco'], { config: { anchoTicket: 80, leyendaTicket: null, modulos: ['venc'], vista: 'botones' } }))
    expect([f.vista, f.tiene('fiado'), f.tiene('venc'), f.modulos]).toEqual(['botones', false, true, ['venc']])
  })
  it('van agrupadas por tema, cada grupo de corrido', () => {
    for (const s of CLAVES_SUBRUBROS) {
      const b = de([s])
      const grupos = seccionesDe({ base: b, tiene: funcionesDe(b).tiene, rol: 'owner' }).map(i => i.grupo ?? '')
      expect(grupos.filter((g, i) => g !== grupos[i - 1]), s).toEqual(['', 'Mostrador', 'Mercadería', 'Compras y gastos', 'Negocio'])
    }
  })
  it('los clientes: el dueño siempre; quien vende, si se fía o alguien debe', () => {
    const config = { anchoTicket: 80, leyendaTicket: null, modulos: [] }
    const nombre = (b: Base, gestiona = true) => seccionesDe({ base: puede(b, { gestiona }), tiene: funcionesDe(b).tiene, rol: 'owner' }).find(i => i.id === 'clientes')?.label
    const [conDeuda, sin] = [de(['kiosco'], { config }), de(['kiosco'], { config, ...sinDeuda })]
    expect([nombre(conDeuda), nombre(conDeuda, false), nombre(sin), nombre(sin, false)]).toEqual(['Clientes y fiado', 'Clientes y fiado', 'Clientes', undefined])
  })
  it('quien solo vende entra a Vender y no ve lo del dueño', () => {
    const ropa = de(['ropa'], sinDeuda)
    expect(secciones(puede(ropa, { gestiona: false }), 'empleado')).toEqual(['vender', 'ventas', 'caja', 'productos'])
    expect(secciones(puede(de(['kiosco']), { gestiona: false }), 'empleado')).not.toContain('promos')
    expect(secciones(ropa, 'encargada')).not.toContain('equipo')
  })
  it('con permisos sueltos se ve solo lo de esa tarea', () => {
    const ropa = (p: Partial<Base['permisos']>) => secciones(puede(de(['ropa'], sinDeuda), { gestiona: false, ...p }), 'empleado').filter(x => !['vender', 'ventas', 'caja', 'productos'].includes(x))
    expect(ropa({ reportes: true })).toEqual(['inicio', 'reportes'])
    expect(ropa({ clientes: true })).toEqual(['clientes'])
    expect(ropa({ productos: true })).toEqual(['stock', 'cupones'])
    expect(ropa({ compras: true })).toContain('gastos')
    expect(ropa({ descuentos: true, devoluciones: true })).toEqual([])
  })
  it('los pases, solo con más de un lugar', () => {
    const lugar = (id: string, principal: boolean) => ({ id, nombre: id, direccion: null, deposito: false, principal })
    expect(secciones(de(['kiosco']))).not.toContain('pases')
    expect(secciones(de(['kiosco'], { sucursales: [lugar('a', true)], sucursal: 'a' }))).not.toContain('pases')
    expect(secciones(de(['kiosco'], { sucursales: [lugar('a', true), lugar('b', false)], sucursal: 'b' }))).toContain('pases')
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
