import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RUBROS_DE_POS } from '@/lib/reservas/destinoPanel'
import { CLAVES_SUBRUBROS, CONSTRUIDAS, MODULOS_ORDEN, SUBRUBROS, categoriasDe, modulosDe, nombreDe, vistaDe } from '../subrubros'

// La lista de la API se lee como texto: son dos aplicaciones y ninguna importa a la otra.
const api = readFileSync('../api/src/pos/dominio/subrubros.ts', 'utf8')
const claves = (s: string) => [...s.matchAll(/'([a-z]+)'/g)].map(m => m[1])

describe('subrubros del punto de venta', () => {
  it('la web y la API tienen los mismos, con las mismas funciones', () => {
    const modulos = api.match(/MODULOS_POS = \[([\s\S]*?)\] as const/)![1]
    expect(claves(modulos)).toEqual(MODULOS_ORDEN)
    const tabla = api.match(/SUBRUBROS_POS = \{([\s\S]*?)\n\}/)![1]
    const deLaApi = Object.fromEntries([...tabla.matchAll(/^ {2}(\w+): \[(.*)\],$/gm)].map(m => [m[1], claves(m[2])]))
    expect(deLaApi).toEqual(Object.fromEntries(CLAVES_SUBRUBROS.map(k => [k, [...SUBRUBROS[k].modulos]])))
  })
  it('los 13 entran a su caja desde el panel', () => {
    expect([...RUBROS_DE_POS]).toEqual(CLAVES_SUBRUBROS)
    expect(CLAVES_SUBRUBROS).toHaveLength(13)
  })
  it('varios subrubros suman, sin repetir', () => {
    expect(modulosDe(['kiosco', 'verduleria'])).toEqual(['peso', 'fiado', 'promos', 'venc', 'merma', 'precios', 'prov'])
    expect(nombreDe(['kiosco', 'verduleria', 'panaderia'])).toBe('Kiosco, Verdulería y Panadería')
    expect(vistaDe(['verduleria', 'kiosco'])).toBe('botones')
    expect(categoriasDe(['almacen', 'super']).filter(c => c === 'Lácteos')).toHaveLength(1)
  })
  it('lo que no conoce no rompe nada', () => {
    expect([modulosDe(['otro', 'toString']), nombreDe([]), vistaDe(['otro'])]).toEqual([[], 'Punto de venta', 'lista'])
    for (const m of CONSTRUIDAS) expect(MODULOS_ORDEN).toContain(m)
  })
})
