// Ganancias en un negocio real (09/12): lo cobrado del período sale de la API; la demo sigue igual.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rubroPorKey } from '../../datos'
import { fijarReloj } from '../../horario'
import type { TurnoAgenda } from '../../datos/agenda'
import { rolesDe, type Persona } from '../../datos/equipo'
import Ganancias from '../Ganancias'

const rubro = rubroPorKey('barberia')
const texto = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
beforeEach(() => fijarReloj({ hoy: '2026-12-05', minutos: 11 * 60 }))
afterEach(() => fijarReloj(null))

const lu: Persona = {
  id: 'p1', nombre: 'Lu Benítez', rolId: 'profesional', email: '', telefono: '', color: '#3B82F6', recursoId: 'r1',
  pago: { forma: 'comision', comision: 40, sueldo: 0, alquiler: 0, cada: 'semana' },
}
const turno = (dia: number, precio: number): TurnoAgenda => ({ id: `t${dia}`, recursoId: 'r1', estado: 'completado', precio, inicio: 600, duracion: 30, clienteId: 'c1', servicio: 'Corte' }) as unknown as TurnoAgenda
const turnos: Record<number, TurnoAgenda[]> = { [-1]: [turno(-1, 10000)], [-3]: [turno(-3, 15000)] }

const ganancias = (pedirCobros?: () => Promise<never>) => texto(renderToStaticMarkup(createElement(Ganancias, {
  rubro, personas: [lu], roles: rolesDe(rubro), clientes: [], turnosDelDia: (d: number) => turnos[d] ?? [], pagadoHasta: { p1: -6 },
  alcance: 'todo', puedeLiquidar: true, onPagar: () => {}, onPago: () => {}, onAvisar: () => {}, pedirCobros,
})))

describe('Ganancias', () => {
  it('con la API, "Cobrado" ocupa el lugar de "Queda para el negocio" (que sigue en Cómo se reparte)', () => {
    const t = ganancias(vi.fn(() => new Promise<never>(() => {})))
    expect(t).toContain('Cobrado')
    expect(t).toContain('Cargando…')
    expect(t).not.toContain('Queda para el negocio')
    expect(t).toContain('Cómo se reparte')
    // Mientras llega lo de la API, lo facturado es el de la agenda: los turnos de esta semana (del lunes 30/11).
    expect(t).toContain('$25.000')
    expect(t).toContain('Del 30 de noviembre al 5 de diciembre')
  })

  it('en la demo sigue como estaba', () => {
    const t = ganancias()
    expect(t).toContain('Queda para el negocio')
    expect(t).not.toContain('Cobrado')
  })
})
