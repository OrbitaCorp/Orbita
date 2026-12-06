// Ganancias en un negocio real (09/12): lo cobrado del período sale de la API; la demo sigue igual.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rubroPorKey } from '../../datos'
import { fijarReloj } from '../../horario'
import type { TurnoAgenda } from '../../datos/agenda'
import { rolesDe, type Persona } from '../../datos/equipo'
import Ganancias, { PagosHechos } from '../Ganancias'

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

const ganancias = (pedirCobros?: () => Promise<never>, extra: Record<string, unknown> = {}) => texto(renderToStaticMarkup(createElement(Ganancias, {
  rubro, personas: [lu], roles: rolesDe(rubro), clientes: [], turnosDelDia: (d: number) => turnos[d] ?? [], pagadoHasta: { p1: -6 },
  alcance: 'todo', puedeLiquidar: true, onPagar: () => {}, onPago: () => {}, onAvisar: () => {}, pedirCobros, ...extra,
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

describe('los pagos registrados en la liquidación', () => {
  const pagos = [
    { id: 'b', personaId: 'p1', monto: 18000, hasta: '2026-12-05' },
    { id: 'a', personaId: 'p1', monto: 21000, hasta: '2026-11-29' },
  ]
  const lista = (onDeshacer?: (id: string) => void, alquila = false) => renderToStaticMarkup(createElement(PagosHechos, { pagos, alquila, propio: false, onDeshacer }))

  it('lista cada pago con hasta cuándo dejó al día, y solo el último se deshace', () => {
    const h = lista(() => {})
    const t = texto(h)
    expect(t).toContain('Pagos registrados 2')
    expect(t).toContain('Al día hasta el sábado 5 de diciembre $18.000')
    expect(t).toContain('Al día hasta el domingo 29 de noviembre $21.000')
    expect(h.match(/Deshacer el pago/g)).toHaveLength(1)
    expect(h).toContain('Deshacer el pago de $18.000')
  })

  it('quien no puede liquidar los ve sin deshacer; un alquiler dice cobros', () => {
    expect(lista()).not.toContain('Deshacer')
    expect(texto(lista(() => {}, true))).toContain('Cobros del alquiler')
  })
})
