import { describe, expect, it } from 'vitest'
import { diaSemana, sumarDias } from '@/lib/reservas/fechas'
import { AHORA, CLIENTES, HOY, NEGOCIOS_DEMO, type NegocioAlquiler, type Reserva } from '../index'
import type { Persona } from '../fidelidad'
import { BAJA, aQuienOfrecer, conDescuento, enEspera, liberados, mensajeDeHueco, nochesSueltas, paraTodos, paraUno, type Hueco } from '../huecos'
import type { Registro } from '../registros'

const d = (n: number) => sumarDias(HOY, n)
const can: NegocioAlquiler = { ...NEGOCIOS_DEMO.cancha, bloqueos: [] }
const est: NegocioAlquiler = { ...NEGOCIOS_DEMO.estadia, bloqueos: [], calendariosExternos: [] }
let k = 0
const t = (clienteId: string, fecha: string, inicio: number, c: Partial<Reserva> = {}): Reserva => ({ id: `t${k++}`, unidadId: 'u1', clienteId, estado: 'confirmada', creada: d(-60), fecha, inicio, fin: inicio + 60, extras: [], total: 1000, sena: 0, senaPagada: false, saldoPagado: false, ...c })
const e = (clienteId: string, entrada: string, salida: string, c: Partial<Reserva> = {}): Reserva => ({ ...t(clienteId, '', 0), fecha: undefined, inicio: undefined, fin: undefined, unidadId: est.propiedades[0].id, entrada, salida, ...c })
const h: Hueco = { unidadId: 'u1', fecha: d(7), inicio: 1200, fin: 1260, precio: 50000 }
const lista = (rs: Reserva[], regs: Registro[] = [], personas: Persona[] = [], x: Hueco = h, n = can) => aQuienOfrecer(n, rs, CLIENTES, regs, personas, x, HOY)
const reg = (tipo: string, datos: unknown, o: object = {}) => ({ id: `g${k++}`, tipo, estado: 'abierta', version: 1, creado: '', datos, ...o }) as unknown as Registro

describe('qué se liberó', () => {
  it('lo cancelado que sigue vacío y no pasó; lo que ya tomó otro, no; dos veces el mismo, una', () => {
    const c = { estado: 'cancelada' as const }
    expect(liberados(can, [t('k1', d(3), 1200, c), t('k2', d(3), 1200, c), t('k1', d(1), 1200, c)], HOY, AHORA).map(x => x.fecha)).toEqual([d(1), d(3)])
    expect(liberados(can, [t('k1', d(3), 1200, c), t('k2', d(3), 1200)], HOY, AHORA)).toEqual([])
    expect(liberados(can, [t('k1', HOY, AHORA - 60, c), t('k1', d(-1), 1200, c), t('k1', d(60), 1200, c)], HOY, AHORA)).toEqual([])
  })
  it('las noches sueltas son las encerradas entre dos reservas', () => {
    const rs = [e('k1', d(1), d(3)), e('k2', d(5), d(7)), e('k3', d(12), d(14))]
    expect(nochesSueltas(est, rs, HOY).map(x => [x.fecha, x.salida])).toEqual([[d(3), d(5)]])
  })
})

describe('a quién', () => {
  const sabado = (c: string, semanas: number[], hora = 1200) => semanas.map(s => t(c, d(7 - s * 7), hora, { estado: 'completada' }))
  it('primero quien suele venir ese día a esa hora, con el motivo', () => {
    const l = lista([...sabado('k3', [1, 2, 3]), t('k4', d(-1), 600), ...sabado('k5', [1, 2], 600)]).candidatos
    expect(l.slice(0, 3).map(x => [x.cliente.id, x.motivo])).toEqual([['k3', 'Suele venir los sábados a esa hora'], ['k5', 'Suele venir los sábados'], ['k4', 'Ya vino a Cancha 1']])
    expect(diaSemana(h.fecha)).toBe(5)
  })
  it('no están el que lo soltó, quien ya tiene reserva ese día, el frenado ni el que pidió que no', () => {
    const antes = ['k3', 'k4'].map(c => t(c, d(-3), 600))
    const solto = t('k1', h.fecha, 1200, { estado: 'cancelada' })
    const l = lista([...antes, solto, t('k2', h.fecha, 900)], [reg('ficha', { clienteId: 'k3', telefono: '', perdonadas: [], bloqueado: false, sinAvisos: true })], [{ ids: ['k4'], frenado: true } as unknown as Persona], { ...h, de: solto.id })
    expect(l.candidatos.map(x => x.cliente.id).filter(x => ['k1', 'k2', 'k3', 'k4'].includes(x))).toEqual([])
    expect(l.afuera).toEqual({ conReserva: 1, frenados: 1, noQuieren: 1, sinTelefono: 0 })
  })
  it('a quien se le escribió esta semana por otro hueco va último; por este mismo, no cambia', () => {
    const rs = sabado('k3', [1, 2, 3])
    const o = (fecha: string) => reg('oferta', { inicio: 1200, fin: 1260, precio: 1, antes: 1, avisados: [{ clienteId: 'k3', clienteNombre: '', telefono: CLIENTES[2].telefono, el: d(-2) }] }, { recursoId: 'u1', fecha })
    expect(lista(rs, [o(d(2))]).candidatos.at(-1)).toMatchObject({ cliente: { id: 'k3' }, escritoEl: d(-2) })
    expect(lista(rs, [o(h.fecha)]).candidatos[0]).toMatchObject({ cliente: { id: 'k3' } })
  })
  it('en un alojamiento: quien está esas noches no; quien ya se quedó ahí, primero', () => {
    const x: Hueco = { unidadId: est.propiedades[0].id, fecha: d(5), salida: d(8), precio: 1 }
    const l = lista([e('k6', d(-30), d(-27), { estado: 'completada' }), e('k7', d(7), d(9), { unidadId: est.propiedades[1].id })], [], [], x, est)
    expect(l.candidatos[0]).toMatchObject({ cliente: { id: 'k6' }, motivo: `Ya se quedó en ${est.propiedades[0].nombre}` })
    expect(l.afuera.conReserva).toBe(1)
  })
})

describe('quien pidió que le avisen', () => {
  const pide = (x: object, o: object = {}) => reg('espera', { inicio: 1200, fin: 1260, nombre: 'Rocío', telefono: '3757 55-9001', ...x }, { estado: 'esperando', recursoId: 'u1', fecha: h.fecha, ...o })
  it('va primero, aunque sea nuevo; el de otra cancha, después del que pidió esta', () => {
    const l = lista([t('k3', d(0), 1200)], [pide({ nombre: 'Otra', telefono: '3757 55-9002' }, { recursoId: 'u2' }), pide({})]).candidatos
    expect(l.map(x => x.cliente.nombre).slice(0, 3)).toEqual(['Rocío', 'Otra', 'Valentina Gómez'])
    expect(l.map(x => x.motivo).slice(0, 2)).toEqual(['Pidió que le avises si se libera', 'Quería Cancha 2 a esa hora'])
  })
  it('si ya es cliente no sale dos veces, y pesa más que tener otra reserva o haber pedido que no le escriban', () => {
    const tel = CLIENTES[2].telefono
    const l = lista([t('k3', h.fecha, 600)], [pide({ telefono: tel }), reg('ficha', { clienteId: 'k3', telefono: tel, perdonadas: [], bloqueado: false, sinAvisos: true })])
    expect(l.candidatos.filter(x => x.cliente.id === 'k3')).toHaveLength(1)
    expect(l.afuera).toEqual({ conReserva: 0, frenados: 0, noQuieren: 0, sinTelefono: 0 })
  })
  it('otra hora, un pedido viejo o uno cerrado no cuentan', () => {
    const regs = [pide({ inicio: 600, fin: 660 }), pide({}, { estado: 'cerrada' }), pide({}, { fecha: d(-1) })]
    expect(lista([], regs).candidatos).toEqual([])
    expect(enEspera(regs, HOY)).toHaveLength(1)
  })
  it('en un alojamiento alcanza con que se crucen las noches', () => {
    const x: Hueco = { unidadId: est.propiedades[0].id, fecha: d(5), salida: d(8), precio: 1 }
    const p = (fecha: string, salida: string) => pide({ inicio: undefined, fin: undefined, salida }, { recursoId: x.unidadId, fecha })
    expect(lista([], [p(d(7), d(9))], [], x, est).candidatos).toHaveLength(1)
    expect(lista([], [p(d(8), d(9))], [], x, est).candidatos).toHaveLength(0)
  })
})

describe('qué se dice', () => {
  it('el descuento se redondea y se nombra el precio de antes; sin descuento, no', () => {
    expect(conDescuento(51800, 20)).toBe(41400)
    expect(mensajeDeHueco(can, h, 40000, HOY)).toContain('Te lo dejo a *$40.000* en vez de $50.000')
    expect(mensajeDeHueco(can, h, 50000, HOY)).not.toContain('en vez de')
    expect(mensajeDeHueco(can, { ...h, de: 'x' }, 1, HOY)).toMatch(/^Se liberó/)
    expect(mensajeDeHueco(can, h, 1, HOY)).toMatch(/^Tengo libre/)
  })
  it('a cada uno con su nombre y cómo dejar de recibirlos; al grupo, sin nombre', () => {
    expect(paraUno(can, 'Sofía', 'x')).toMatch(/^¡Hola Sofía!/)
    expect(paraUno(can, 'Sofía', 'x')).toContain(BAJA)
    expect(paraTodos(can, 'x')).not.toContain('Sofía')
  })
})
