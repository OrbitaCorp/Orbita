// Puntos y premios (datos/puntos.ts): lo guardado, lo que se escribe en la pantalla y en qué rubros está.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { RUBROS_TURNOS } from '@/modules/turnos/datos'
import { funcionesDe } from '@/modules/turnos/admin/avanzado/datosAvanzado'
import { leerAvanzado, ofreceFidelidad } from '../avanzado'
import { LIMITES_PUNTOS, PUNTOS_DE_FABRICA, borradorDe, deBorrador, leerPuntos, ofrecePuntos, puntosTxt, turnosPara, venceTxt, type BorradorPuntos } from '../puntos'

const premio = { id: 'a', nombre: 'Pomada', puntos: 500 }
const b = (x: Partial<BorradorPuntos> = {}): BorradorPuntos => ({ porTurno: '100', servicios: null, bienvenida: '', venceMeses: 12, premios: [{ ...premio, puntos: '500' }], ...x })

describe('en qué rubros', () => {
  it('son diez, todos con tarjeta de fidelidad', () => {
    const con = RUBROS_TURNOS.filter(ofrecePuntos)
    expect(con).toHaveLength(10)
    expect(con.every(ofreceFidelidad)).toBe(true)
    for (const key of ['maquillaje', 'tatuajes', 'clases', 'consulta', 'odonto']) expect(ofrecePuntos({ key })).toBe(false)
  })
  it('la tarjeta del Avanzado nombra los puntos solo donde están', () => {
    for (const r of RUBROS_TURNOS) expect(!!funcionesDe(r, true).find(f => f.id === 'fidelidad')?.desc.includes('puntos')).toBe(ofrecePuntos(r))
  })
})

describe('leer lo guardado', () => {
  it('sin nada, de fábrica; en modo sellos, como siempre', () => {
    expect(leerPuntos(null)).toEqual(PUNTOS_DE_FABRICA)
    expect(leerAvanzado({ fidelidad: { activa: true, cada: 5 } }).fidelidad).toMatchObject({ activa: true, modo: 'sellos', cada: 5, puntos: PUNTOS_DE_FABRICA })
    expect(leerAvanzado({ fidelidad: { modo: 'puntos', puntos: { porTurno: 50, premios: [premio] } } }).fidelidad).toMatchObject({ modo: 'puntos', puntos: { porTurno: 50, premios: [premio] } })
  })
  it('descarta lo que no tiene forma', () => {
    expect(leerPuntos({ porTurno: -1, venceMeses: 3, servicios: { x: 10, y: 'z' }, premios: [premio, premio, { id: 'c', nombre: ' ', puntos: 5 }, 'x'] }))
      .toEqual({ ...PUNTOS_DE_FABRICA, servicios: { x: 10 }, premios: [premio] })
  })
  it('los límites son los de la API', () => {
    const api = readFileSync(join(process.cwd(), '../api/src/reservas/dominio/puntos-turnos.ts'), 'utf8')
    const linea = api.split('\n').find(l => l.includes('export const LIMITES_PUNTOS'))!
    const deLaApi = JSON.parse(linea.slice(linea.indexOf('{'), linea.lastIndexOf('}') + 1).replace(/_/g, '').replace(/(\w+):/g, '"$1":'))
    expect(deLaApi).toEqual(JSON.parse(JSON.stringify(LIMITES_PUNTOS)))
  })
})

describe('lo que se escribe', () => {
  it('ida y vuelta sin cambiar nada', () => {
    const c = { porTurno: 100, servicios: { s1: 0, s2: 250 }, bienvenida: 50, venceMeses: 6 as const, premios: [premio] }
    expect(deBorrador(borradorDe(c), ['s1', 's2', 's3'])).toEqual({ config: c })
  })
  it('un servicio vacío da lo de siempre, uno borrado se olvida y un premio en blanco no molesta', () => {
    expect(deBorrador(b({ servicios: { s1: '', s2: '30', viejo: '9' }, premios: [{ ...premio, puntos: '500' }, { id: 'z', nombre: '', puntos: '' }] }), ['s1', 's2']))
      .toEqual({ config: { ...PUNTOS_DE_FABRICA, servicios: { s2: 30 }, premios: [premio] } })
  })
  it('dice qué falta', () => {
    const error = (x: Partial<BorradorPuntos>, servicios = ['s1']) => { const r = deBorrador(b(x), servicios); return 'error' in r ? r.error : null }
    expect(error({ porTurno: '' })).toContain('puntos por turno')
    expect(error({ porTurno: '0' })).toBe('Así ningún servicio da puntos.')
    expect(error({ porTurno: '0', servicios: { s1: '10' } })).toBeNull()
    expect(error({ premios: [] })).toContain('al menos un premio')
    expect(error({ premios: [{ id: 'a', nombre: 'Café', puntos: '' }] })).toBe('Decí cuántos puntos cuesta «Café».')
    expect(error({ premios: [{ id: 'a', nombre: '', puntos: '10' }] })).toContain('falta el nombre')
    expect(error({ bienvenida: '999999' })).toContain('bienvenida')
  })
})

it('los textos', () => {
  expect([puntosTxt(1), puntosTxt(1500)]).toEqual(['1 punto', '1.500 puntos'])
  expect(venceTxt({ puntos: 100, hasta: '2027-06-24' })).toBe('100 puntos vencen el 24/6/2027')
  expect([turnosPara(500, 100), turnosPara(550, 100), turnosPara(500, 0)]).toEqual([5, 6, null])
})
