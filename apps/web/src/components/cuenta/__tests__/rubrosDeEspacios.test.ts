import { describe, expect, it } from 'vitest'
import { RUBROS_TURNOS } from '@/modules/turnos/datos'
import { detalleDe, type Espacio } from '@/lib/auth/espacios'
import { DE_TURNOS, anchoDeLaTarjeta, columnasDe, espaciosAMostrar, rubroDeEspacio } from '../rubrosDeEspacios'

const espacio = (nombre: string, industry = 'tienda', subrubros: string[] = []): Espacio =>
  ({ id: nombre, nombre, subdominio: nombre.toLowerCase().replace(/\W+/g, '-'), industry, subrubros })

describe('los rubros de la grilla de espacios', () => {
  it('son los de Turnos, con el mismo nombre e ícono', () => {
    expect(Object.keys(DE_TURNOS).sort()).toEqual(RUBROS_TURNOS.map(r => r.key).sort())
    for (const r of RUBROS_TURNOS) {
      expect(DE_TURNOS[r.key].label).toBe(r.label)
      expect(DE_TURNOS[r.key].Icon === r.Icon, `el ícono de ${r.key}`).toBe(true)
    }
  })

  it('un negocio que no es de Turnos muestra su módulo', () => {
    expect(rubroDeEspacio(espacio('Moda Sur', 'tienda', ['indumentaria'])).label).toBe('Tienda')
    expect(rubroDeEspacio(espacio('Norte', 'turnos', ['barberia'])).label).toBe('Barbería')
  })

  it('uno de Traslados no dice que es una tienda', () => {
    const maxi = espacio('Maxi', 'turismo')
    expect(rubroDeEspacio(maxi).label).toBe('Página web de traslados')
    expect(detalleDe(maxi)).toMatch(/^Traslados · /)
    expect(espaciosAMostrar([maxi, espacio('Moda Sur')], 'tienda').map(e => e.nombre)).toEqual(['Moda Sur'])
  })
})

describe('qué espacios se muestran', () => {
  const pocos = [espacio('Zeta'), espacio('Alfa', 'turnos', ['unas'])]
  const muchos = [...'hgfedcba'].map(l => espacio(`Local ${l}`)).concat(espacio('Árbol', 'turnos', ['psico']))

  it('con pocos respeta el orden en que llegan; con muchos, por nombre', () => {
    expect(espaciosAMostrar(pocos, '').map(e => e.nombre)).toEqual(['Zeta', 'Alfa'])
    expect(espaciosAMostrar(muchos, '').slice(0, 2).map(e => e.nombre)).toEqual(['Árbol', 'Local a'])
  })

  it('busca por nombre, rubro o módulo, sin importar tildes ni mayúsculas', () => {
    expect(espaciosAMostrar(muchos, 'ARBOL').map(e => e.nombre)).toEqual(['Árbol'])
    expect(espaciosAMostrar(muchos, 'psicologia').map(e => e.nombre)).toEqual(['Árbol'])
    expect(espaciosAMostrar(muchos, 'tienda local-c').map(e => e.nombre)).toEqual(['Local c'])
    expect(espaciosAMostrar(muchos, 'nada')).toEqual([])
  })

  it('las columnas y el ancho acompañan la cantidad', () => {
    expect([2, 3, 4, 6, 9, 10, 23].map(columnasDe)).toEqual([2, 3, 2, 3, 3, 4, 4])
    expect([2, 3, 23].map(anchoDeLaTarjeta)).toEqual([520, 720, 940])
  })
})
