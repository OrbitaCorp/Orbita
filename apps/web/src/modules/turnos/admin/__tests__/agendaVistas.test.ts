// La forma elegida en "Ver como" vale para el día, la semana y el mes (27/12: al pasar a Semana
// o a Mes se perdía). Sin DOM no se tocan los botones: la vista y la forma se ponen desde acá.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rubroPorKey } from '../../datos'
import { SEMANA_PARTIDA, fijarReloj } from '../../horario'
import type { TurnoAgenda } from '../../datos/agenda'
import Agenda from '../Agenda'

const puesto = vi.hoisted(() => ({ vista: 'dia', forma: 'columnas' }))
vi.mock('react', async original => {
  const r = await original<typeof import('react')>()
  return { ...r, useState: (i: unknown) => r.useState(i === 'dia' ? puesto.vista : i) }
})
vi.mock('../VerComo', () => ({
  useForma: (_: string, o?: { rotulos?: { columnas?: { nombre: string } } }) => ({ forma: puesto.forma, verComo: `[ver como ${o?.rotulos?.columnas?.nombre ?? 'Columnas'}]` }),
}))
beforeEach(() => fijarReloj({ hoy: '2026-12-05', minutos: 11 * 60 }))
afterEach(() => fijarReloj(null))

const recursos = ['r1', 'r2'].map((id, i) => ({ id, nombre: ['Lucas Díaz', 'Ema Paz'][i], rol: 'Barbero', color: '#3B82F6', horario: '', dias: '', atiende: [] }))
// Un turno por día y por agenda, de 14 días para atrás a 14 para adelante.
const delDia = (dia: number) => (Math.abs(dia) > 14 ? [] : recursos.map(r => ({ id: `${r.id}${dia}`, recursoId: r.id, dia, inicio: 720, duracion: 30, clienteId: r.id, servicio: 'Corte', precio: 1000, estado: dia < 0 ? 'completado' : 'pendiente' })) as TurnoAgenda[])
const ver = (vista: string, forma: string) => {
  Object.assign(puesto, { vista, forma })
  return renderToStaticMarkup(createElement(Agenda, {
    rubro: rubroPorKey('barberia'), semana: SEMANA_PARTIDA, recursos, turnosDelDia: delDia, jornada: () => [[540, 780], [960, 1200]],
    clientes: [{ id: 'r1', nombre: 'Ana Ruiz' }, { id: 'r2', nombre: 'Beto Sosa' }], puedeAgendar: true, editables: ['r1', 'r2'],
    onMover: async () => {}, onAbrir: () => {}, onNuevo: () => {}, onEstado: async () => {},
  } as unknown as Parameters<typeof Agenda>[0])).replace(/<style>[\s\S]*?<\/style>/g, '')
}

/** Lo que solo tiene cada forma. */
const SENA: Record<string, RegExp> = { columnas: /tu-ag-cuerpo/, tablero: /class="(tu-tb|tu-pe)"/, libreta: /class="tuf-libreta"/, estados: /class="tu-est"/ }

describe.each(['dia', 'semana', 'mes'])('en %s', vista => {
  it.each(Object.keys(SENA))('%s: está el selector y se ve solo esa forma, con sus turnos', forma => {
    const html = ver(vista, forma)
    expect(html).toContain(`[ver como ${vista === 'mes' ? 'Calendario' : 'Columnas'}]`)
    for (const [f, sena] of Object.entries(SENA)) expect(sena.test(html), f).toBe(f === forma)
    expect(html).toContain('Ana')
    // La semana en columnas es de una agenda por vez; en las demás se ven todas.
    if (!(vista === 'semana' && forma === 'columnas')) expect(html).toContain('Beto')
    expect(html.includes('>Todos<')).toBe(vista === 'mes' || (vista === 'semana' && forma !== 'columnas'))
  })
})
