// Clientes de un negocio real (10/12): la lista y la ficha con todo lo que tuvo cada uno, no solo
// los dos meses de la agenda.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rubroPorKey, type Cliente } from '../../datos'
import { fijarReloj } from '../../horario'
import type { TurnoAgenda } from '../../datos/agenda'
import Clientes, { fechaDelHistorial } from '../Clientes'

vi.mock('next/router', () => ({ useRouter: () => ({ query: {} }) }))

const rubro = rubroPorKey('barberia')
const texto = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
beforeEach(() => fijarReloj({ hoy: '2026-12-05', minutos: 11 * 60 }))
afterEach(() => fijarReloj(null))

const ana: Cliente = { id: 'tel:1122334455', nombre: 'Ana Paz', telefono: '11 2233-4455', visitas: 14, ultima: '28/11/26', gastado: 182000 }
const turno = (id: string, dia: number, estado: TurnoAgenda['estado']): TurnoAgenda =>
  ({ id, recursoId: 'r1', clienteId: ana.id, servicio: 'Corte', inicio: 600, duracion: 30, precio: 13000, estado, dia }) as unknown as TurnoAgenda
// Uno de la agenda (hace una semana) y dos de antes: uno de agosto y uno del año pasado.
const historial = [turno('t1', -7, 'completado'), turno('t2', -120, 'ausente'), turno('t3', -400, 'completado')]

const ficha = (deSiempre: boolean, verNumeros = true, extra: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(Clientes, {
  rubro, clientes: [ana], selId: ana.id, onSel: () => {}, proximo: () => null, proximos: new Map(), historial: () => historial,
  deSiempre: () => deSiempre, abrible: (t: TurnoAgenda) => (t.dia ?? 0) >= -62,
  onAbrirTurno: () => {}, onAgregar: async () => null, onAgendar: () => {}, onWhatsApp: () => {},
  verContacto: true, verNumeros, puedeAgendar: true, soloLosSuyos: false, ...extra,
}))

describe('la ficha de un cliente', () => {
  it('lista sus turnos de siempre y su última visita', () => {
    const t = texto(ficha(true))
    expect(t).toContain('Última visita 28/11/26')
    expect(t).toContain('Visitas 14')
    expect(t).toContain('Gastado')
    expect(t).toContain('Ausencias 1')
    expect(t).toContain('3 turnos')
    expect(t).not.toContain('en dos meses')
    // Los de otro año llevan el año.
    expect(t).toContain('28/11 Corte')
    expect(t).toContain('31/10/25')
  })

  it('un turno de antes de la agenda se ve pero no se abre', () => {
    const h = ficha(true)
    expect(h.match(/aria-label="Ver el turno del/g)).toHaveLength(1)
    expect(h).toContain('Ver el turno del 28/11, Corte')
  })

  it('sin la API dice que son los de dos meses; sin ver los números, igual ve la última visita', () => {
    expect(texto(ficha(false))).toContain('3 turnos en dos meses')
    const t = texto(ficha(true, false))
    expect(t).toContain('Última visita 28/11/26')
    expect(t).not.toContain('Gastado')
  })

  it('las fechas del historial', () => {
    expect(fechaDelHistorial(-7)).toBe('28/11')
    expect(fechaDelHistorial(-400)).toBe('31/10/25')
  })
})

describe('unir fichas', () => {
  const unidas = () => [{ clave: 'tel:1199998888', nombre: 'Ana P.', telefono: '11 9999-8888' }]

  it('la ficha muestra las unidas, con separar, y ofrece unir otra', () => {
    const h = ficha(true, true, { unidas, onUnir: () => {}, onSeparar: () => {} })
    const t = texto(h)
    expect(t).toContain('Ficha unida Ana P. 11 9999-8888')
    expect(h).toContain('Separar la ficha de Ana P.')
    expect(t).toContain('Unir con otra ficha')
  })

  it('sin permiso (o en la demo) no hay unir ni separar', () => {
    const t = texto(ficha(true, true, { unidas }))
    expect(t).toContain('Ficha unida')
    expect(t).not.toContain('Separar')
    expect(texto(ficha(true))).not.toContain('Unir con otra ficha')
  })
})
