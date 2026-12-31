import { describe, expect, it } from 'vitest'
import { bloquesDeTexto, datosFaltantes, fechaDeNota } from './blog'

describe('bloquesDeTexto', () => {
  it('separa párrafos y listas', () => {
    expect(bloquesDeTexto('Uno\nsigue\n\nDos\n- agua\n• calzado\nAl final')).toEqual([
      { tipo: 'parrafo', texto: 'Uno\nsigue' }, { tipo: 'parrafo', texto: 'Dos' }, { tipo: 'lista', items: ['agua', 'calzado'] }, { tipo: 'parrafo', texto: 'Al final' },
    ])
  })
  it('dos listas separadas por un renglón en blanco no se juntan, y un guion en el medio no es una lista', () => {
    expect(bloquesDeTexto('- a\n\n- b')).toHaveLength(2)
    expect(bloquesDeTexto('Iguazú - Posadas')).toEqual([{ tipo: 'parrafo', texto: 'Iguazú - Posadas' }])
    expect(bloquesDeTexto(' \n ')).toEqual([])
  })
})

it('datosFaltantes junta lo que Orbi dejó marcado, sin repetir', () => {
  const nota = { title: 'x', excerpt: 'Abre a las [completar: horario]', sections: [{ titulo: '[COMPLETAR]', texto: 'Sale [COMPLETAR: precio] y [COMPLETAR: horario]. [sic]' }] }
  expect(datosFaltantes(nota)).toEqual(['horario', 'un dato', 'precio'])
  expect(datosFaltantes({ title: 'x', excerpt: '', sections: [] })).toEqual([])
})

it('la fecha es la de Argentina, no la del servidor', () => {
  expect(fechaDeNota('2026-12-11T01:00:00.000Z')).toBe('10 de diciembre de 2026')
})
