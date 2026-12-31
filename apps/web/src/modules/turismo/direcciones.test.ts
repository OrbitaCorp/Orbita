import { describe, expect, it } from 'vitest'
import { temaDelNegocio } from './tipos'
import { buscarDestino, direccionesDeDestinos, hrefsDeDestinos, slugDestino } from './direcciones'

const d = (id: string, nombre: string) => ({ id, nombre })

describe('slugDestino', () => {
  it('saca tildes, eñes y signos', () => {
    expect(slugDestino('Cataratas del Iguazú, lado argentino')).toBe('cataratas-del-iguazu-lado-argentino')
    expect(slugDestino('  Ñandú & Selva (½ día) ')).toBe('nandu-selva-dia')
  })
  it('corta los largos sin partir una palabra', () => {
    const s = slugDestino('Traslado '.repeat(20))
    expect(s.length).toBeLessThanOrEqual(70)
    expect(s.endsWith('traslado')).toBe(true)
  })
})

describe('direccionesDeDestinos', () => {
  it('dos con el mismo nombre tienen direcciones distintas, sin importar el orden', () => {
    const a = d('aaaaaaaa-1', 'Aeropuerto'), b = d('bbbbbbbb-2', 'aeropuerto')
    const uno = direccionesDeDestinos([a, b]), otro = direccionesDeDestinos([b, a])
    expect(uno.get(a.id)).toBe('aeropuerto')
    expect(uno.get(b.id)).toBe('aeropuerto-bbbbbbbb')
    expect(otro).toEqual(uno)
  })
  it('un nombre sin letras usa el id', () => expect(direccionesDeDestinos([d('x1', '★')]).get('x1')).toBe('x1'))
})

describe('buscarDestino', () => {
  const lista = [d('1', 'Cataratas lado argentino'), d('2', 'Cataratas lado brasileño'), d('3', 'Aeropuerto de Iguazú')]
  it('encuentra la dirección exacta', () => expect(buscarDestino(lista, 'cataratas-lado-brasileno')?.destino.id).toBe('2'))
  it('si le agregaron o sacaron palabras, lleva a la nueva', () => {
    expect(buscarDestino(lista, 'aeropuerto')).toMatchObject({ destino: { id: '3' }, direccion: 'aeropuerto-de-iguazu' })
    expect(buscarDestino(lista, 'traslado-al-aeropuerto-de-iguazu-ida-y-vuelta')?.destino.id).toBe('3')
  })
  it('con dos posibles o ninguno, no adivina', () => {
    expect(buscarDestino(lista, 'cataratas')).toBeNull()
    expect(buscarDestino(lista, 'ruinas-de-san-ignacio')).toBeNull()
    expect(buscarDestino(lista, 'traslado-a')).toBeNull()
  })
})

it('hrefsDeDestinos en otro idioma lleva el prefijo y la misma dirección', () => {
  expect(hrefsDeDestinos('demo', '/en', [d('1', 'Cataratas')], 'en')({ id: '1' })).toBe('/en/traslados/cataratas')
  expect(hrefsDeDestinos('demo', '/tienda/demo/pt', [d('1', 'Cataratas')], 'pt')({ id: '1' })).toBe('/tienda/demo/pt/traslados/cataratas')
})

it('hrefsDeDestinos: corto en el subdominio, completo por /tienda, y mantiene el diseño en prueba', () => {
  const lista = [d('1', 'Cataratas')]
  expect(hrefsDeDestinos('demo', '/', lista)({ id: '1' })).toBe('/traslados/cataratas')
  expect(hrefsDeDestinos('demo', '/tienda/demo', lista)({ id: '1' }, 'turismo-vip')).toBe('/tienda/demo/traslados/cataratas?plantilla=turismo-vip')
})

it('temaDelNegocio: con un color claro el texto del botón pasa a oscuro, y en un diseño oscuro no se toca', () => {
  expect(temaDelNegocio('turismo-iguazu', '#FACC15')).toMatchObject({ primary: '#FACC15', onPrimary: '#0F172A' })
  expect(temaDelNegocio('turismo-iguazu', '#1E3A8A').onPrimary).toBe('#FFFFFF')
  expect(temaDelNegocio('turismo-nocturno', '#FACC15')).toEqual(temaDelNegocio('turismo-nocturno'))
})

describe('la copia de la API', () => {
  it('arma las mismas direcciones que la web', async () => {
    const api = await import('../../../../api/src/common/utils/direccion-destino')
    const casos = ['Cataratas del Iguazú — Lado Argentino', 'Aeropuerto', 'aeropuerto', '¡¡!!', 'Ñandú & Güirá Oga', 'Traslado '.repeat(20)]
    const destinos = casos.map((nombre, i) => ({ id: `${i}bcdef12-0000-4000-8000-000000000000`, nombre }))
    expect([...api.direccionesDeDestinos(destinos)]).toEqual([...direccionesDeDestinos(destinos)])
  })
})
