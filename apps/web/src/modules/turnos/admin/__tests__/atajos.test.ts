// Los atajos de la agenda: qué se puede soltar en cada columna de "Por estado" (lo mismo que deja
// hacer el detalle del turno y acepta la API) y cuáles se resuelven juntos.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { EstadoTurno } from '../../datos'
import { fijarReloj } from '../../horario'
import type { TurnoAgenda } from '../../datos/agenda'
import { JUNTOS, alSoltarEn, paraAtender, paraConfirmar } from '../../datos/atajos'
import { AgendaPorEstado, Juntos } from '../AgendaFormas'
import { rubroPorKey } from '../../datos'

beforeEach(() => fijarReloj({ hoy: '2026-12-05', minutos: 11 * 60 }))
afterEach(() => fijarReloj(null))
const t = (estado: EstadoTurno, inicio: number, dia = 0, id = `${estado}${dia}-${inicio}`) => ({ id, recursoId: 'r1', clienteId: 'c', servicio: 'Corte', precio: 1, duracion: 30, dia, inicio, estado }) as TurnoAgenda

describe('soltar en una columna', () => {
  it('un pendiente se confirma o se cancela, nada más', () => {
    const p = t('pendiente', 900)
    expect(alSoltarEn(p, 'confirmado').estado).toBe('confirmado')
    expect(alSoltarEn(p, 'cancelado').estado).toBe('cancelado')
    for (const z of ['falta', 'ahora', 'listo', 'ausente'] as const) expect(alSoltarEn(p, z).estado, z).toBeNull()
  })
  it('un confirmado se marca atendido o ausente recién cuando llegó la hora', () => {
    for (const [zona, estado] of [['listo', 'completado'], ['ausente', 'ausente']] as const) {
      expect(alSoltarEn(t('confirmado', 600), zona).estado).toBe(estado)
      expect(alSoltarEn(t('confirmado', 600, -1), zona).estado).toBe(estado)
      expect(alSoltarEn(t('confirmado', 900), zona)).toMatchObject({ estado: null, texto: 'Todavía no es la hora' })
      expect(alSoltarEn(t('confirmado', 600, 1), zona).estado).toBeNull()
    }
    expect(alSoltarEn(t('confirmado', 600), 'falta').estado).toBeNull()
  })
  it('en su propia columna no dice nada', () => { expect(alSoltarEn(t('pendiente', 900), 'falta')).toEqual({ zona: 'falta', estado: null, texto: '' }) })
})

describe('resolver varios juntos', () => {
  const lista = [t('pendiente', 900), t('pendiente', 600, 2), t('pendiente', 600, -1), t('confirmado', 600), t('confirmado', 640), t('confirmado', 600, -2), t('completado', 540)]
  it('se confirman los que no pasaron y se atienden los que terminaron', () => {
    expect(paraConfirmar(lista).map(x => x.id)).toEqual(['pendiente0-900', 'pendiente2-600'])
    expect(paraAtender(lista).map(x => x.id)).toEqual(['confirmado-2-600', 'confirmado0-600'])
    expect(paraConfirmar(Array.from({ length: 80 }, (_, i) => t('pendiente', 900, i + 1)))).toHaveLength(JUNTOS)
  })
  const boton = (editables: string[]) => renderToStaticMarkup(createElement(Juntos, { turnos: lista, editables, hacer: 'confirmar', onVarios: async () => {} }))
  it('solo a quien puede tocarlos', () => { expect(boton(['r1'])).toContain('Confirmar los 2'); expect(boton([])).toBe('') })
})

it('por estado: se arrastra lo que todavía no terminó, y el día se dice una vez', () => {
  const ver = (editables: string[]) => renderToStaticMarkup(createElement(AgendaPorEstado, {
    rubro: rubroPorKey('barberia'), recursos: [], conHoy: false, conQuien: false, variosDias: true, editables, nombreCliente: () => 'Ana Ruiz',
    turnos: [t('pendiente', 600, 1), t('pendiente', 660, 1), t('completado', 600, -1)], onAbrir: () => {}, onEstado: async () => {}, onVarios: async () => {},
  }))
  expect(ver(['r1']).match(/data-movible="true"/g)).toHaveLength(2)
  expect(ver([])).not.toContain('data-movible="true"')
  expect(ver(['r1']).match(/<h3>Dom 6<\/h3>/g)).toHaveLength(1)
})
