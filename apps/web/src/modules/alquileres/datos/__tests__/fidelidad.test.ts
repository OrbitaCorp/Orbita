import { describe, expect, it } from 'vitest'
import { AHORA, CLIENTES, HOY, type Cliente, type NegocioAlquiler, type Reserva } from '../index'
import { negocioDeEjemplo, registrosDeEjemplo, reservasDeEjemplo } from '../ejemplos'
import { faltasDe, fidelidadDe, frenadoPorTelefono, leerFaltas, leerFidelidad, personaDe, personasDe, rebajaDe, unirVisitas, usosDelPremio, visitasDe, type Visita } from '../fidelidad'
import type { DatosDe, Registro } from '../registros'
import { configDeCambio, pasosDeCambio } from '../origen/escribir'
import { reservaDeApi } from '../origen/mapear'
import { cambioDePrecio, dondeUsarlo, mensajeDeFidelidad } from '../../admin/modulos/Fidelidad'

const n: NegocioAlquiler = { ...negocioDeEjemplo('canchas'), fidelidad: { cada: 3, cuenta: 'reservas', premio: 'gratis', pct: 50, meses: 12 }, faltas: { tope: 2, meses: 6 } }
const v = (id: string, c: Partial<Visita> = {}): Visita => ({ id, clienteId: 'a', nombre: 'Ana', telefono: '3757 55-0101', fecha: '2026-10-01', noches: 0, que: 'vino', ...c })
const r = (id: string, c: Partial<Reserva> = {}): Reserva => ({ id, unidadId: 'u1', clienteId: 'a', estado: 'confirmada', creada: HOY, fecha: '2026-11-20', inicio: 1200, fin: 1260, extras: [], total: 20000, sena: 0, senaPagada: false, saldoPagado: false, pagado: 0, ...c })
const premio = (reservaId: string, usos: DatosDe['premio']['usos']): Registro => ({ id: `p${reservaId}`, tipo: 'premio', estado: 'usado', reservaId, version: 1, creado: '', datos: { clienteId: 'a', clienteNombre: 'Ana', descuento: 1, usos } }) as unknown as Registro
const ficha = (d: Partial<DatosDe['ficha']>): Registro => ({ id: 'f', tipo: 'ficha', estado: 'activa', version: 1, creado: '', datos: { clienteId: 'a', clienteNombre: 'Ana', telefono: '', bloqueado: false, perdonadas: [], ...d } }) as unknown as Registro
const ana = (vs: Visita[], regs: Registro[] = [], rs: Reserva[] = [], neg = n) => personaDe(personasDe(neg, vs, regs, rs, HOY), 'a')!

describe('qué cuenta como visita', () => {
  it('la que ya terminó; ni la que viene, ni la cancelada, ni la que no vino', () => {
    const que = (c: Partial<Reserva>) => visitasDe([r('x', c)], [], HOY, 640)[0].que
    expect(que({ estado: 'completada', fecha: '2026-11-01' })).toBe('vino')
    expect(que({ fecha: '2026-11-01' })).toBe('vino')
    expect(que({ fecha: HOY, fin: 640 })).toBe('vino')
    expect(que({ fecha: HOY, fin: 700 })).toBe('nada')
    expect(que({})).toBe('nada')
    expect(que({ estado: 'cancelada', fecha: '2026-11-01' })).toBe('nada')
    expect(que({ estado: 'pendiente', fecha: '2026-11-01' })).toBe('nada')
    expect(que({ estado: 'cancelada', noVino: true, fecha: '2026-11-01' })).toBe('falto')
  })
  it('lo que el panel tiene al día manda sobre el historial', () => {
    expect(unirVisitas([v('1'), v('2')], [v('1', { que: 'falto' })]).map(x => [x.id, x.que])).toEqual([['1', 'falto'], ['2', 'vino']])
  })
})

describe('los premios', () => {
  it('cada tres visitas uno, sin contar las que ya vencieron', () => {
    expect(ana([v('1'), v('2')])).toMatchObject({ junto: 2, premios: 0, lleva: 2 })
    expect(ana([v('1'), v('2'), v('3'), v('4')])).toMatchObject({ premios: 1, lleva: 1 })
    expect(ana([v('1'), v('2'), v('3', { fecha: '2025-10-01' })])).toMatchObject({ premios: 0, junto: 2 })
  })
  it('usar uno gasta sus visitas; la reserva del premio no suma; si se cancela, vuelven', () => {
    const vs = ['1', '2', '3', '4', 'x'].map(id => v(id))
    const usos = usosDelPremio(ana(vs).saldo, 3)
    expect(usos).toHaveLength(3)
    expect(ana(vs, [premio('x', ['1', '2', '3'].map(reservaId => ({ reservaId, cantidad: 1 })))])).toMatchObject({ junto: 1, premios: 0 })
    const p = [premio('x', ['1', '2', '3'].map(reservaId => ({ reservaId, cantidad: 1 })))]
    const sinX = vs.filter(y => y.id !== 'x')
    expect(ana(sinX, p, [r('x', { estado: 'cancelada' })])).toMatchObject({ premios: 1 })
    // El que no vino a usar su premio, lo perdió.
    expect(ana(sinX, p, [r('x', { estado: 'cancelada', noVino: true })])).toMatchObject({ premios: 0, junto: 1 })
  })
  it('por noches, una estadía larga puede alcanzar para dos y se gasta de a partes', () => {
    const e = { ...n, fidelidad: { ...n.fidelidad!, cuenta: 'noches' as const, cada: 5 } }
    const p = ana([v('1', { noches: 7 }), v('2', { noches: 4, fecha: '2026-10-05' })], [], [], e)
    expect(p).toMatchObject({ junto: 11, premios: 2, lleva: 1 })
    expect(usosDelPremio(p.saldo, 5)).toEqual([{ reservaId: '1', cantidad: 5 }])
    expect(ana([v('1', { noches: 7 })], [premio('z', [{ reservaId: '1', cantidad: 5 }])], [], e)).toMatchObject({ junto: 2 })
    expect(usosDelPremio([{ reservaId: '1', cantidad: 2 }], 5)).toEqual([])
  })
  it('la misma persona con dos fichas y el teléfono escrito distinto junta todo', () => {
    expect(ana([v('1'), v('2', { clienteId: 'b', telefono: '+54 9 3757 550101' }), v('3', { clienteId: 'b', telefono: '' })])).toMatchObject({ junto: 3 })
    expect(personasDe(n, [v('1', { telefono: '' }), v('2', { clienteId: 'b', telefono: '' })], [], [], HOY)).toHaveLength(2)
  })
})

describe('cuánto baja la reserva', () => {
  const g = fidelidadDe(n)
  it('un turno de dos, sin los extras; nunca más de lo que falta pagar', () => {
    const n2 = { ...n, duracionMin: 60, extras: [{ id: 'luz', nombre: 'Luz', precio: 4000 }] }
    expect(rebajaDe(g, n2, r('x', { fin: 1320, total: 44000, extras: ['luz'] }))).toBe(20000)
    expect(rebajaDe(g, n2, r('x', { pagado: 15000 }))).toBe(5000)
    expect(rebajaDe({ ...g, premio: 'descuento', pct: 25 }, n2, r('x'))).toBe(5000)
  })
  it('una noche de tres, sin la limpieza', () => {
    const e = negocioDeEjemplo('cabana')
    const p = e.propiedades[0]
    expect(rebajaDe(g, e, r('x', { unidadId: p.id, fecha: undefined, entrada: '2026-11-20', salida: '2026-11-23', total: 90000 + p.tarifa.limpieza }))).toBe(30000)
  })
  it('gratis del todo queda confirmada; lo ya pagado no cambia', () => {
    expect(cambioDePrecio(r('x', { estado: 'pendiente', sena: 10000 }), 0)).toMatchObject({ total: 0, sena: 0, estado: 'confirmada', saldoPagado: true, pagado: 0 })
    expect(cambioDePrecio(r('x', { estado: 'pendiente', sena: 10000 }), 10000)).toMatchObject({ sena: 5000, senaPagada: false })
    expect(cambioDePrecio(r('x', { estado: 'pendiente', sena: 10000 }), 10000).estado).toBeUndefined()
    expect(cambioDePrecio(r('x', { sena: 10000, senaPagada: true, pagado: undefined }), 10000)).toMatchObject({ pagado: 10000, saldoPagado: true })
  })
  it('se ofrece solo en las suyas por venir, sin otro premio y con algo por pagar', () => {
    const p = ana([v('1')])
    expect(dondeUsarlo(p, [r('ok'), r('con'), r('ajena', { clienteId: 'z' }), r('vieja', { fecha: '2026-11-01' }), r('paga', { pagado: 20000 })], new Set(['con'])).map(x => x.id)).toEqual(['ok'])
  })
  it('el mensaje dice lo que tiene o lo que le falta', () => {
    expect(mensajeDeFidelidad(n, g, { nombre: 'Ana Paz', premios: 1, lleva: 0 })).toContain('tenés un turno gratis')
    expect(mensajeDeFidelidad(n, g, { nombre: 'Ana Paz', premios: 0, lleva: 2 })).toContain('con 1 más')
  })
})

describe('las faltas', () => {
  const f = (id: string, c: Partial<Visita> = {}) => v(id, { que: 'falto', ...c })
  it('frena recién al llegar al tope; las viejas y las perdonadas no pesan', () => {
    expect(ana([f('1')])).toMatchObject({ frenado: false })
    expect(ana([f('1'), f('2')])).toMatchObject({ frenado: true, bloqueado: false })
    expect(ana([f('1'), f('2', { fecha: '2026-01-01' })])).toMatchObject({ frenado: false })
    expect(ana([f('1'), f('2')], [ficha({ perdonadas: ['1'] })])).toMatchObject({ frenado: false })
    expect(ana([f('1'), f('2')], [], [], { ...n, faltas: { tope: 0, meses: 6 } })).toMatchObject({ frenado: false })
    expect(ana([v('1')], [ficha({ bloqueado: true })])).toMatchObject({ frenado: true, bloqueado: true })
  })
  it('en el sitio se reconoce por el teléfono', () => {
    const ps = personasDe(n, [f('1'), f('2'), v('3', { clienteId: 'b', telefono: '3757 11-1111' })], [], [], HOY)
    expect(frenadoPorTelefono(ps, '+54 9 3757 55 0101')).toBe(true)
    expect(frenadoPorTelefono(ps, '3757 111111')).toBe(false)
    expect(frenadoPorTelefono(ps, '')).toBe(false)
  })
})

describe('con la API', () => {
  it('la regla se guarda entera sin pisar lo demás, y vuelve igual', () => {
    const actual = { negocio: n, datos: { alquileres: { modulos: { faltas: true } }, otra: 1 } }
    const c = configDeCambio({ faltas: { tope: 4, meses: 12 }, fidelidad: n.fidelidad }, actual)
    expect(c?.datos).toEqual({ alquileres: { modulos: { faltas: true }, faltas: { tope: 4, meses: 12 }, fidelidad: n.fidelidad }, otra: 1 })
    expect(leerFaltas({ tope: 4, meses: 12 })).toEqual({ tope: 4, meses: 12 })
    expect(leerFidelidad(n.fidelidad)).toEqual(n.fidelidad)
    expect(leerFaltas(undefined)).toBeUndefined()
    expect(leerFidelidad({ cada: 1, pct: 500 })).toMatchObject({ cada: 10, pct: 50 })
    expect(faltasDe({})).toEqual({ tope: 3, meses: 6 })
  })
  it('no vino va por su ruta; el premio de un turno cambia solo el precio, y confirma si no queda nada por pagar', () => {
    const a = { estado: 'PENDIENTE' as const, precio: 20000, sena: 10000, pagado: 0, fecha: '2026-11-20', inicioMinutos: 1200 }
    expect(pasosDeCambio({ ...a, estado: 'CONFIRMADA' }, { estado: 'cancelada', noVino: true })).toEqual([{ tipo: 'ausente' }])
    expect(pasosDeCambio(a, cambioDePrecio(r('x', { estado: 'pendiente', sena: 10000 }), 0))).toEqual([{ tipo: 'mover', cambio: { fecha: '2026-11-20', inicioMinutos: 1200, precio: 0, fueraDeHorario: true } }, { tipo: 'confirmar' }])
  })
  it('la ausente llega como cancelada que no vino', () => {
    const api = { id: '1', codigo: 'A', origen: 'PANEL', recursoId: 'u1', clienteId: 'a', clienteNombre: 'Ana', clienteTelefono: '', clienteEmail: null, estado: 'AUSENTE', creadaEn: '2026-11-01T12:00:00Z', fecha: '2026-11-02', inicioMinutos: 600, finMinutos: 660, inicio: '', fin: '2026-11-02T14:00:00Z', precio: 1, sena: 0, pagado: 0, extras: null, datos: null, notas: null, notaInterna: null, retenidaHasta: null, servicioId: null, pagoMetodo: null }
    expect(reservaDeApi(api as unknown as Parameters<typeof reservaDeApi>[0], 'cancha')).toMatchObject({ estado: 'cancelada', noVino: true })
  })
})

describe('la demo', () => {
  const de = (rubro: string) => { const x = negocioDeEjemplo(rubro), rs = reservasDeEjemplo(rubro); return personasDe(x, visitasDe(rs, CLIENTES as Cliente[], HOY, AHORA), registrosDeEjemplo(rubro), rs, HOY) }
  it('en canchas hay quien tiene premio, quien junta, uno con faltas y uno frenado', () => {
    const p = de('canchas')
    const conPremio = p.filter(x => x.premios > 0).length
    expect(conPremio).toBeGreaterThan(0)
    expect(conPremio).toBeLessThan(5)
    expect(p.filter(x => x.frenado).map(x => x.id)).toEqual(['k4'])
    expect(personaDe(p, 'k2')?.faltas).toHaveLength(2)
  })
  it('en los alojamientos, alguien que vuelve tiene premio y una reserva donde usarlo', () => {
    for (const rubro of ['cabana', 'casa', 'depto']) {
      const p = de(rubro).filter(x => x.premios > 0)
      expect(p.length, rubro).toBeGreaterThan(0)
      expect(dondeUsarlo(p[0], reservasDeEjemplo(rubro), new Set()).length, rubro).toBeGreaterThan(0)
    }
  })
})
