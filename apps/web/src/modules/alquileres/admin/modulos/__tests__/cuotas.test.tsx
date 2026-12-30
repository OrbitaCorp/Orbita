// El plan de pagos: que las cuotas sumen exacto, que lo pagado no se toque y que lo vencido vaya primero.
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { deTipo } from '../../../datos/registros'
import Cuotas, { armarCuotas, cobrarCuota, faltaDe, mesesHasta, faltaDelPlan, marcarPagada, mensajeCuota, motivoDelPlan, porCobrar, rearmarCuotas, sumaDe, type CuotaPlan } from '../Cuotas'
import { HOY, props, sumarDiasDePrueba } from './hojaPrueba'

const q = (id: string, vence: string, monto: number, pagada = false): CuotaPlan => ({ id, vence, monto, pagada })

describe('armar', () => {
  it('suma exacto lo que falta, con lo que no se reparte en la última', () => {
    const c = armarCuotas(100000, 3, '2027-01-31', 0)
    expect(c.map(x => x.monto)).toEqual([33333, 33333, 33334])
    expect(c.map(x => x.vence)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31'])
    for (const [f, n] of [[1, 5], [1645000, 7], [1000.55, 3], [99999, 36]] as const) expect(sumaDe(armarCuotas(f, n, HOY, 15))).toBe(f)
    expect(armarCuotas(100, 2, '2026-11-14', 15).map(x => x.vence)).toEqual(['2026-11-14', '2026-11-29'])
    expect(armarCuotas(0, 3, HOY, 0)).toEqual([])
  })
  it('rearmar no toca lo pagado y conserva las fechas', () => {
    const antes = [q('a', '2026-10-01', 500, true), q('b', '2026-12-01', 500), q('c', '2027-01-01', 500)]
    const d = rearmarCuotas(antes, 1200, HOY)
    expect(d[0]).toBe(antes[0])
    expect(d.slice(1).map(x => [x.vence, x.monto])).toEqual([['2026-12-01', 600], ['2027-01-01', 600]])
    expect(faltaDelPlan(d)).toBe(1200)
    expect(rearmarCuotas(antes, 0, HOY)).toEqual([antes[0]])
    expect(rearmarCuotas([antes[0]], 300, HOY)[1]).toMatchObject({ vence: HOY, monto: 300 })
  })
  it('no deja guardar cuotas que no suman, sin monto o sin fecha', () => {
    expect(motivoDelPlan([q('a', HOY, 100)], 100)).toBeNull()
    expect(motivoDelPlan([], 0)).toBeNull()
    expect(motivoDelPlan([q('a', HOY, 90)], 100)).toMatch('faltan $10.')
    expect(motivoDelPlan([q('a', HOY, 110)], 100)).toMatch('sobran $10.')
    expect(motivoDelPlan([q('a', '', 100)], 100)).toMatch('fecha')
    expect(motivoDelPlan([q('a', HOY, 100), q('b', HOY, 0)], 100)).toMatch('monto')
  })
})

describe('cobrar', () => {
  const p = props('salon-eventos', 'cuotas')
  const planes = deTipo(p.registros, 'plan')
  const r = p.reservas.find(x => x.id === planes[0].reservaId)!
  it('marca una sola, y una pagada no cambia', () => {
    const m = marcarPagada([q('a', HOY, 1), q('b', HOY, 2)], 'b', 'EFECTIVO', HOY)
    expect(m).toEqual([q('a', HOY, 1), { ...q('b', HOY, 2), pagada: true, metodo: 'EFECTIVO', pagadaEl: HOY }])
    expect(marcarPagada(m, 'b', 'TARJETA', '2027-01-01')).toEqual(m)
  })
  it('si la marca falla, reintentar no vuelve a cobrar', async () => {
    const x = porCobrar([{ ...planes[0], datos: { cuotas: [q('a', HOY, 1000)] } }], [r])[0]
    let ya: 'EFECTIVO' | undefined
    const pagar = vi.fn(async () => null), marcar = vi.fn<() => Promise<string | null>>().mockResolvedValueOnce('Sin conexión.').mockResolvedValue(null)
    const pasos = { pagar, marcar, pagada: () => { ya = 'EFECTIVO' }, marcada: () => { ya = undefined } }
    expect(await cobrarCuota(x, 'EFECTIVO', ya, pasos)).toMatch('El pago ya quedó en la reserva')
    // El pago ya bajó el saldo: aunque falte menos que la cuota, se marca igual, y con el medio con que pagó.
    expect(await cobrarCuota({ ...x, r: { ...r, pagado: r.total } }, 'TARJETA', ya, pasos)).toBeNull()
    expect(pagar).toHaveBeenCalledTimes(1)
    expect(marcar).toHaveBeenLastCalledWith('EFECTIVO')
  })
  it('si el pago no entra, no se marca; y no cobra más de lo que falta', async () => {
    const x = porCobrar([{ ...planes[0], datos: { cuotas: [q('a', HOY, 1000)] } }], [r])[0]
    const nada = vi.fn(async () => null), pasos = { pagar: async () => 'No se pudo.', marcar: nada, pagada: () => {}, marcada: () => {} }
    expect(await cobrarCuota(x, 'EFECTIVO', undefined, pasos)).toBe('No se pudo.')
    expect(await cobrarCuota({ ...x, r: { ...r, pagado: r.total - 500 } }, 'EFECTIVO', undefined, { ...pasos, pagar: nada })).toMatch('Rearmá el plan')
    expect(nada).not.toHaveBeenCalled()
  })
  it('las vencidas van primero y las de una cancelada no se cobran', () => {
    const plan = { ...planes[0], datos: { cuotas: [q('lejos', '2027-03-01', 1), q('vencida', '2026-10-01', 1), q('paga', '2026-09-01', 1, true)] } }
    expect(porCobrar([plan], [r]).map(x => [x.q.id, x.numero, x.de])).toEqual([['vencida', 2, 3], ['lejos', 1, 3]])
    expect(porCobrar([plan], [{ ...r, estado: 'cancelada' }])).toEqual([])
  })
  it('el mensaje dice cuál, cuánto y si venció', () => {
    const x = porCobrar(planes, [r])[0]
    expect(mensajeCuota(p.negocio, x, 'Ana Ruiz', HOY)).toMatch(/^Hola Ana, .*cuota 2 de 3.*vence el mar 17 nov/)
    expect(mensajeCuota(p.negocio, { ...x, q: { ...x.q, vence: '2026-11-01' } }, 'Ana Ruiz', HOY)).toContain('venció el')
  })
  it('avisa cuando el saldo de la reserva y el plan no coinciden, y solo entonces', () => {
    const con = (cuotas: CuotaPlan[]) => renderToStaticMarkup(<Cuotas {...p} registros={[{ ...planes[0], datos: { cuotas } }]} />)
    expect(con([q('a', sumarDiasDePrueba(5), faltaDe(r) + 10)])).toContain('Rearmar las que faltan')
    expect(con([q('a', sumarDiasDePrueba(-5), faltaDe(r))])).not.toContain('Rearmar')
    expect(con([q('a', sumarDiasDePrueba(-5), faltaDe(r))])).toContain('Vencida')
  })
  it('desde una reserva sin plan ofrece armarlo', () => {
    const otra = p.reservas.find(x => x.id !== r.id && x.estado === 'confirmada' && x.fecha! > HOY && faltaDe(x) > 0)!
    expect(renderToStaticMarkup(<Cuotas {...p} reservaInicial={otra.id} />)).toContain('no tiene plan')
  })
})

it('las cuotas que propone terminan antes del día', () => {
  expect(mesesHasta('2027-03-01', '2026-11-14')).toBe(3)
  expect(mesesHasta('2026-12-20', '2026-11-14')).toBe(2)
  expect(mesesHasta('2026-11-14', '2026-11-14')).toBe(1)
})
