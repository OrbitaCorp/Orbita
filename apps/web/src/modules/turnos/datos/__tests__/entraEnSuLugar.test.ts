import { describe, expect, it } from 'vitest'
import { entraEnSuLugar } from '../agenda'
import type { Turno } from '@/modules/turnos/datos'

const t = (id: string, inicio: number, duracion: number, over: Partial<Turno> = {}): Turno =>
  ({ id, recursoId: 'juan', clienteId: 'c', servicio: 'Corte', inicio, duracion, precio: 1, estado: 'confirmado', senaPagada: false, ...over }) as Turno
const TRAMOS: [number, number][] = [[540, 780], [960, 1200]]

describe('cambiar el servicio: si el nuevo entra a la misma hora', () => {
  const mio = t('a', 600, 30)
  it('más corto o igual entra siempre', () => {
    expect(entraEnSuLugar([mio, t('b', 630, 30)], TRAMOS, mio, 30)).toBe('si')
  })
  it('más largo no pisa al que sigue, y sí entra justo antes', () => {
    expect(entraEnSuLugar([mio, t('b', 630, 30)], TRAMOS, mio, 60)).toBe('ocupado')
    expect(entraEnSuLugar([mio, t('b', 660, 30)], TRAMOS, mio, 60)).toBe('si')
  })
  it('uno cancelado o de otra agenda no molesta', () => {
    expect(entraEnSuLugar([mio, t('b', 630, 30, { estado: 'cancelado' }), t('c', 630, 30, { recursoId: 'ana' })], TRAMOS, mio, 60)).toBe('si')
  })
  it('no se pasa del cierre, salvo que ya estuviera fuera de horario', () => {
    const ultimo = t('a', 750, 30)
    expect(entraEnSuLugar([ultimo], TRAMOS, ultimo, 60)).toBe('cierra')
    const fuera = t('a', 1260, 30)
    expect(entraEnSuLugar([fuera], TRAMOS, fuera, 60)).toBe('si')
  })
})
