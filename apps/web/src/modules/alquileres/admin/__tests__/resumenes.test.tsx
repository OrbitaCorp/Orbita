import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { sumarDias } from '@/lib/reservas/fechas'
import { CLIENTES, HOY, NEGOCIOS_DEMO, type Bloqueo, type NegocioAlquiler, type Reserva } from '../../datos'
import { estadisticasDeEstadia, nochesConGente } from '../../datos/estadisticas'
import Clientes from '../Clientes'
import { diasFlojos } from '../Estadisticas'
import { cuandoSeLlena } from '../Ingresos'
import { cuantoMas } from '../resumen'

vi.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: () => Promise.resolve(true) }) }))
const d = (n: number) => sumarDias(HOY, n)
const est: NegocioAlquiler = { ...NEGOCIOS_DEMO.estadia, propiedades: NEGOCIOS_DEMO.estadia.propiedades.slice(0, 2), bloqueos: [], calendariosExternos: [], ingresosExternos: [] }
const [A, B] = est.propiedades.map(p => p.id)
let k = 0
const base = (c: Partial<Reserva>): Reserva => ({ id: `r${k++}`, unidadId: A, clienteId: 'k1', estado: 'completada', creada: d(-300), extras: [], total: 1000, sena: 0, senaPagada: false, saldoPagado: true, pagado: 1000, ...c })
const est1 = (cl: string, a: number, z: number, c: Partial<Reserva> = {}) => base({ clienteId: cl, entrada: d(a), salida: d(z), ...c })

describe('lo alquilado por mes en Estadísticas', () => {
  const mes: Bloqueo = { id: 'c', unidadId: B, desde: '2026-10-20', hasta: '2036-01-01', motivo: '', origen: 'dueno', inquilino: 'Brenda', porMes: [{ desde: '2026-10', monto: 300000 }, { desde: '2026-11', monto: 600000 }] }
  it('son noches ocupadas, con su precio del mes repartido, y no cuentan como estadías', () => {
    // Del 1 al 14 de noviembre: 14 noches a 600.000 / 30.
    const e = estadisticasDeEstadia({ ...est, bloqueos: [mes] }, [], '2026-11-01', '2026-11-30', HOY)
    expect(e.porMes).toEqual({ ingresos: 280000, noches: 14 })
    expect([e.ingresos, e.nochesOcupadas, e.nochesDisponibles, e.estadiaPromedio]).toEqual([280000, 14, 28, null])
    expect(e.porVenir).toEqual({ ingresos: 320000, noches: 16 })
    expect(e.porPropiedad.find(p => p.unidadId === B)).toMatchObject({ ocupacion: 1, ingresos: 280000 })
  })
  it('la fachada prende esas noches; un bloqueo del dueño, no', () => {
    const n = nochesConGente({ ...est, bloqueos: [mes, { ...mes, id: 'x', unidadId: A, inquilino: undefined }] }, [est1('k1', 0, 2)], d(-1), d(2))
    expect(n.map(x => x.ocupadas)).toEqual([[B], [A, B], [A, B], [B]])
  })
})

describe('la conclusión en palabras', () => {
  it('no da porcentajes que no dicen nada', () => {
    expect([cuantoMas(22.4), cuantoMas(-8), cuantoMas(2327)]).toEqual(['22% más', '8% menos', 'mucho más'])
  })
  it('nombra los días flojos sólo si se nota', () => {
    const mesDe = (con: (i: number) => boolean) => Array.from({ length: 28 }, (_, i) => ({ fecha: sumarDias('2026-11-02', i), ocupadas: con(i % 7) ? ['a'] : [] }))
    expect(diasFlojos(mesDe(i => i > 1), 1)).toBe('lunes y martes')
    expect(diasFlojos(mesDe(() => true), 1)).toBe('')
  })
  it('cuándo se llena una cancha: junta las franjas vacías de al lado', () => {
    const n: NegocioAlquiler = { ...NEGOCIOS_DEMO.cancha, unidades: NEGOCIOS_DEMO.cancha.unidades.slice(0, 1) }
    const rs = Array.from({ length: 14 }, (_, i) => base({ entrada: undefined, fecha: d(-i), inicio: 1080, fin: 1260 }))
    const c = cuandoSeLlena(n, rs, d(-13), HOY)
    expect(c.filas.find(f => f.desde === 1080)!.partes.every(x => x === 1)).toBe(true)
    expect(c.flojo).toMatch(/^todos los días, de 9 a 18$/)
  })
})

describe('el libro de visitas', () => {
  const html = (rs: Reserva[]) => renderToStaticMarkup(<Clientes negocio={est} reservas={rs} clientes={CLIENTES} abierto={null} onAbrir={() => {}} onAbrirReserva={() => {}} />)
  it('primero quien está; quien venía y dejó de venir tiene su grupo', () => {
    const h = html([est1('k1', -400, -398), est1('k1', -300, -298), est1('k2', -1, 3, { estado: 'confirmada' }), est1('k3', 9, 11, { estado: 'confirmada' })])
    expect(h.indexOf('Juan Pérez')).toBeLessThan(h.indexOf('Valentina Gómez'))
    expect(h.indexOf('Valentina Gómez')).toBeLessThan(h.indexOf('Sofía Ramírez'))
    expect(h).toContain('Hace rato que no vienen')
    expect(h).toContain('Viene por primera vez')
  })
  it('una sola visita vieja no es alguien que dejó de venir', () => {
    expect(html([est1('k1', -400, -398)])).not.toContain('Hace rato que no vienen')
  })
})
