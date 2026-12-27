import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { diaSemana, sumarDias } from '@/lib/reservas/fechas'
import { CLIENTES, HOY, NEGOCIOS_DEMO, type Bloqueo, type NegocioAlquiler, type Propiedad, type Reserva } from '../../datos'
import { RegistrarPago } from '../CambiosReserva'
import CalendarioEstadia from '../CalendarioEstadia'
import { Detalle } from '../Ficha'
import { canalExterno, huecosDe, libresEnLaSemana, primerDia, sabanasDe } from '../soga'

vi.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: () => Promise.resolve(true) }) }))
const d = (n: number) => sumarDias(HOY, n)
const prop = (id: string): Propiedad => ({ ...NEGOCIOS_DEMO.estadia.propiedades[0], id, nombre: `Cabaña ${id}`, modalidad: 'noche' })
const n = (k: number, bloqueos: Bloqueo[] = []): NegocioAlquiler => ({ ...NEGOCIOS_DEMO.estadia, calendariosExternos: [], propiedades: Array.from({ length: k }, (_, i) => prop(`${i + 1}`)), bloqueos })
const r = (id: string, unidadId: string, entrada: string, salida: string, c: Partial<Reserva> = {}): Reserva => ({ id, unidadId, clienteId: 'k1', estado: 'confirmada', creada: d(-9), entrada, salida, extras: [], total: 100000, sena: 30000, senaPagada: true, saldoPagado: false, pagado: 30000, ...c })
const nada = async () => null

describe('los huecos de una soga', () => {
  it('desde hoy, entre una estadía y la otra, sin huecos donde se tocan o se pisan', () => {
    const h = huecosDe([{ desde: d(-3), hasta: d(2) }, { desde: d(5), hasta: d(7) }, { desde: d(7), hasta: d(9) }, { desde: d(8), hasta: d(10) }, { desde: d(-9), hasta: HOY }], HOY, d(12))
    expect(h).toEqual([{ desde: d(2), hasta: d(5), noches: 3 }, { desde: d(10), hasta: d(12), noches: 2 }])
    expect(huecosDe([], HOY, d(4))).toEqual([{ desde: HOY, hasta: d(4), noches: 4 }])
    expect(huecosDe([{ desde: d(-1), hasta: d(30) }], HOY, d(4))).toEqual([])
  })
  it('las noches libres de la semana suman todas las unidades y cortan a los siete días', () => {
    const x = n(2)
    expect(libresEnLaSemana(x, [], HOY)).toBe(14)
    expect(libresEnLaSemana(x, sabanasDe(x, [r('a', '1', d(-1), d(3)), r('b', '2', HOY, d(20))], CLIENTES), HOY)).toBe(4)
  })
  it('se mira desde un lunes, con más de un mes para atrás', () => {
    expect(diaSemana(primerDia(HOY))).toBe(0)
    expect(primerDia(HOY) <= d(-35)).toBe(true)
  })
})

describe('qué se cuelga', () => {
  const b = (c: Partial<Bloqueo>): Bloqueo => ({ id: 'b', unidadId: '1', desde: HOY, hasta: d(2), motivo: 'Pintura', origen: 'dueno', ...c })
  it('cada cosa con su tono; las canceladas no', () => {
    const x = n(1, [b({}), b({ id: 'c', origen: 'ical', motivo: 'Airbnb · Cabaña 1' }), b({ id: 'e', origen: 'ical', externoTipo: 'CERRADO', motivo: 'Airbnb' })])
    const s = sabanasDe(x, [r('ok', '1', HOY, d(2)), r('sena', '1', d(3), d(4), { estado: 'pendiente' }), r('fue', '1', d(-4), d(-2)), r('no', '1', HOY, d(2), { estado: 'cancelada' })], CLIENTES)
    expect(s.map(y => [y.id, y.tono])).toEqual([['ok', 'reserva'], ['sena', 'pendiente'], ['fue', 'pasada'], ['b', 'bloqueo'], ['c', 'externo'], ['e', 'cerrado']])
    expect(canalExterno(x, b({ motivo: 'Booking · Norte' }))).toBe('Booking')
  })
  it('la pantalla dibuja una soga por unidad, con treinta también, y el botón de señas solo si hay', () => {
    const dibujar = (x: NegocioAlquiler, rs: Reserva[]) => renderToStaticMarkup(<CalendarioEstadia negocio={x} reservas={rs} clientes={CLIENTES} onAbrir={() => {}} onAbrirBloqueo={() => {}} onNueva={() => {}} onBloquear={() => {}} onCargar={() => {}} mesDe={() => null} />)
    const h = dibujar(n(30), [r('s', '1', d(3), d(5), { estado: 'pendiente', pagado: 0 })])
    expect(h.match(/class="sog-fila"/g)).toHaveLength(30)
    expect(h).toContain('1 seña por cobrar: $30.000')
    expect(dibujar(n(1), [])).not.toContain('sog-senas"')
    expect(dibujar(n(1), [r('t', '1', HOY, d(9))])).toContain('Esta semana está completa')
  })
})

describe('la ficha', () => {
  const ficha = (x: Reserva) => renderToStaticMarkup(<Detalle negocio={n(1)} reservas={[x]} reserva={x} cliente={CLIENTES[0]} onCerrar={() => {}} onCambiar={nada} />)
  it('un solo botón abajo: la seña si falta, "Ya se fue" el día que se van, y ninguno si no toca nada', () => {
    expect(ficha(r('1', '1', d(4), d(6), { estado: 'pendiente', senaPagada: false, pagado: 0 }))).toContain('Cobrar la seña de $30.000')
    expect(ficha(r('1', '1', d(-3), HOY))).toContain('Ya se fue')
    expect(ficha(r('1', '1', d(4), d(6)))).not.toContain('rv-modal-pie')
    // En curso y con noches por delante: irse antes es una opción, no lo principal.
    expect(ficha(r('1', '1', d(-1), d(3)))).toContain('Se fue antes')
  })
  it('una cancelada no se cobra ni se cambia', () => {
    const h = ficha(r('1', '1', d(4), d(6), { estado: 'cancelada' }))
    expect(h).toContain('Había pagado')
    expect(h).not.toContain('>Cobrar</button>')
    expect(h).not.toContain('Cambiar fechas')
  })
})

describe('cobrar', () => {
  const cobrar = (x: Reserva) => renderToStaticMarkup(<RegistrarPago reserva={x} quien="Ana" onCerrar={() => {}} onCambiar={nada} />)
  it('en una pendiente propone la seña; en una confirmada, todo lo que falta', () => {
    expect(cobrar(r('1', '1', d(4), d(6), { estado: 'pendiente', senaPagada: false, pagado: 0 }))).toContain('Cobré $30.000')
    expect(cobrar(r('1', '1', d(4), d(6)))).toContain('Cobré $70.000')
  })
})
