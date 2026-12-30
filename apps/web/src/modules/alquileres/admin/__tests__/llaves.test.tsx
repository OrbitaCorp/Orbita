import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { HOY, NEGOCIOS_DEMO, type Bloqueo, type Cliente, type NegocioAlquiler, type Propiedad, type Reserva } from '../../datos'
import { sumarDias } from '@/lib/reservas/fechas'
import type { Registro } from '../../datos/registros'
import { diaDe } from '../diaDeHoy'
import { fraseDelDia, llavesDe, movimientosDe, rato, siglaDeUnidad } from '../llaves'
import Hoy from '../Hoy'
import { buscarClientes } from '../facil'
import { atajosDe, opcionesPara, salidaDeAtajo } from '../NuevaEstadia'

vi.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: () => Promise.resolve(true) }) }))

const ayer = sumarDias(HOY, -2), pronto = sumarDias(HOY, 3)
const prop = (id: string): Propiedad => ({ ...NEGOCIOS_DEMO.estadia.propiedades[0], id, nombre: `Cabaña ${id}`, modalidad: 'noche', checkIn: 900, checkOut: 600 })
const neg = (n: number): NegocioAlquiler => ({ ...NEGOCIOS_DEMO.estadia, propiedades: Array.from({ length: n }, (_, i) => prop(`${i + 1}`)), bloqueos: [] })
const r = (id: string, unidadId: string, entrada: string, salida: string, c: Partial<Reserva> = {}): Reserva => ({ id, unidadId, clienteId: id, estado: 'confirmada', creada: ayer, entrada, salida, extras: [], total: 1000, sena: 0, senaPagada: false, saldoPagado: true, pagado: 1000, ...c })
const llave = (reservaId: string, estado: 'entregada' | 'devuelta'): Registro => ({ id: `l${reservaId}`, tipo: 'llave', estado, reservaId, version: 1, creado: '', datos: {} }) as unknown as Registro
const clientes: Cliente[] = ['ana', 'beto', 'cata', 'd', 'e', 'f'].map(id => ({ id, nombre: `${id[0].toUpperCase()}${id.slice(1)} Paz`, telefono: '3757 55-0101' }))
const cli = (x: Reserva) => clientes.find(c => c.id === x.clienteId)
const estados = (n: NegocioAlquiler, rs: Reserva[], regs: Registro[] = []) => llavesDe(n, diaDe(rs, HOY), regs, HOY).map(l => l.estado)

describe('lo escrito en el llavero', () => {
  it('el número y la letra si hay; si no, las dos primeras letras del nombre propio', () => {
    expect(['Depto 2.º A', 'Cabaña Arrayán', 'Parcela 12', 'Habitación doble', 'Casa', 'Cabaña 3', 'La Casa del Lago'].map(siglaDeUnidad)).toEqual(['2A', 'AR', '12', 'DO', 'CA', '3', 'LA'])
  })
})

describe('dónde está cada llave', () => {
  it('libre, afuera, por entregar y por volver', () => {
    expect(estados(neg(4), [r('ana', '2', ayer, pronto), r('beto', '3', HOY, pronto), r('cata', '4', ayer, HOY)])).toEqual(['libre', 'afuera', 'entregar', 'volver'])
  })
  it('al marcar que llegó o que se fue, cambia; en un recambio, primero vuelve y después se entrega', () => {
    const rs = [r('cata', '1', ayer, HOY), r('beto', '1', HOY, pronto)]
    expect(estados(neg(1), rs)).toEqual(['volver'])
    expect(estados(neg(1), rs, [llave('cata', 'devuelta')])).toEqual(['entregar'])
    expect(estados(neg(1), rs, [llave('cata', 'devuelta'), llave('beto', 'entregada')])).toEqual(['afuera'])
    expect(estados(neg(1), [{ ...rs[0], estado: 'completada' }])).toEqual(['libre'])
  })
  it('lo de Airbnb está afuera; un cierre, cerrada; el que se libera hoy ya no cuenta', () => {
    const b = (c: Partial<Bloqueo>): Bloqueo => ({ id: 'b', unidadId: '1', desde: ayer, hasta: pronto, motivo: '', origen: 'ical', ...c })
    expect(estados({ ...neg(1), bloqueos: [b({})] }, [])).toEqual(['afuera'])
    expect(estados({ ...neg(1), bloqueos: [b({ origen: 'dueno' })] }, [])).toEqual(['cerrada'])
    expect(estados({ ...neg(1), bloqueos: [b({ hasta: HOY })] }, [])).toEqual(['libre'])
  })
})

describe('lo de hoy, en orden', () => {
  const rs = [r('beto', '1', HOY, pronto, { pagado: 400 }), r('cata', '1', ayer, HOY), r('ana', '2', ayer, HOY)]
  const movs = (regs: Registro[] = []) => movimientosDe(neg(2), diaDe(rs, HOY), regs, 640)
  it('primero quien se va, después quien llega; solo la salida se vence; lo hecho al final', () => {
    expect(movs().map(m => [m.r.id, m.vencido, m.falta])).toEqual([['cata', true, 0], ['ana', true, 0], ['beto', false, 600]])
    expect(movs([llave('cata', 'devuelta')]).map(m => m.r.id)).toEqual(['ana', 'beto', 'cata'])
  })
  it('la frase cuenta lo que falta', () => {
    expect(fraseDelDia([], cli)).toBe('Hoy no entra ni sale nadie')
    expect(fraseDelDia(movs(), cli)).toBe('Se van 2 y llega Beto')
    expect(fraseDelDia(movs([llave('cata', 'devuelta')]), cli)).toBe('Se va Ana y llega Beto')
    expect(fraseDelDia(movs(['cata', 'ana', 'beto'].map(x => llave(x, x === 'beto' ? 'entregada' : 'devuelta'))), cli)).toMatch(/^Listo/)
    expect(fraseDelDia(movs().slice(2), () => ({ id: 'x', nombre: 'Familia Ortiz', telefono: '' }))).toBe('Llega Familia Ortiz')
  })
  it('el rato', () => expect([40, 120, 130, 0].map(rato)).toEqual(['40 min', '2 h', '2 h 10 min', '0 min']))
})

describe('la pantalla', () => {
  const nada = async () => null
  const dibujar = (n: NegocioAlquiler, rs: Reserva[], conLlaves = true, conLimpieza = false) => renderToStaticMarkup(<Hoy conLimpieza={conLimpieza} negocio={n} reservas={rs} clientes={clientes} reservaAbierta={null} onAbrirReserva={() => {}} onCambiar={nada} onVerCalendario={() => {}} onReservar={nada} onCargar={() => {}} llaves={conLlaves ? { registros: [], crear: nada, cambiar: nada, borrar: nada } : undefined} />)
  it('con cero movimientos sigue mostrando cada llave', () => {
    const h = dibujar(neg(3), [])
    expect(h).toContain('Hoy no entra ni sale nadie')
    expect(h.match(/class="alh-puesto"/g)).toHaveLength(3)
    expect(h).not.toContain('Falta cobrar')
  })
  it('con más de cuatro unidades el tablero se achica, cuenta cada cosa y pliega las tarjetas', () => {
    const rs = ['ana', 'beto', 'cata', 'd', 'e', 'f'].map((id, i) => r(id, `${i + 1}`, i < 3 ? HOY : ayer, i < 3 ? pronto : HOY, { pagado: 500 }))
    const h = dibujar(neg(10), rs)
    expect(h).toContain('data-compacto="true"')
    expect(h).toContain('<b>3</b>se van')
    expect(h).toContain('<b>4</b>libres')
    expect(h.match(/data-plegada="true"/g)).toHaveLength(5)
    expect(h.match(/class="alh-mov"/g)).toHaveLength(6)
    expect(h).toContain('Se van 3 y llegan 3')
    expect(dibujar(neg(30), rs).match(/class="alh-puesto"/g)).toHaveLength(15)
    expect(dibujar(neg(30), rs)).toContain('Ver las 30')
    expect(dibujar(neg(4), [])).not.toContain('alh-cuenta"')
  })
  it('si la API todavía no guarda las llaves, no ofrece marcarlas pero sí cobrar', () => {
    const h = dibujar(neg(1), [r('ana', '1', HOY, pronto, { pagado: 400 })], false)
    expect(h).not.toContain('Ya llegó')
    expect(h).toContain('Cobrar <b>$600</b>')
  })
  it('con Limpieza prendida, lo que se desocupó pide limpieza antes de la llegada; con gente adentro, todavía no', () => {
    const rs = [r('cata', '1', ayer, HOY, { estado: 'completada' }), r('beto', '1', HOY, pronto)]
    const h = dibujar(neg(1), rs, true, true)
    expect(h.indexOf('Ya está limpia')).toBeGreaterThan(0)
    expect(h.indexOf('Ya está limpia')).toBeLessThan(h.indexOf('Ya llegó'))
    expect(dibujar(neg(1), [{ ...rs[0], estado: 'confirmada' }, rs[1]], true, true)).not.toContain('Ya está limpia')
    expect(dibujar(neg(1), rs)).not.toContain('Ya está limpia')
  })
})

describe('cargar una estadía', () => {
  it('ofrece primero las libres de la más barata, y dice por qué no las otras', () => {
    const n = neg(4)
    n.propiedades = n.propiedades.map((p, i) => ({ ...p, huespedes: i === 2 ? 1 : 4, tarifa: { precioNoche: [300, 200, 100, 400][i] * 100, temporadas: [], finDeSemanaPct: 0, limpieza: 0, minNoches: 1 } }))
    const o = opcionesPara(n, [r('ana', '4', HOY, pronto)], HOY, sumarDias(HOY, 2), 2)
    expect(o.map(x => [x.p.id, x.motivo])).toEqual([['2', null], ['1', null], ['3', 'Entran hasta 1'], ['4', 'Ocupada esos días']])
    expect(o[0].total).toBe(40000)
  })
  it('los atajos van de viernes a domingo, también si hoy ya es finde', () => {
    expect(atajosDe('2026-11-18').map(a => [a.label, a.entrada, a.salida])).toEqual([['Esta noche', '2026-11-18', '2026-11-19'], ['Este finde', '2026-11-20', '2026-11-22'], ['El otro finde', '2026-11-27', '2026-11-29']])
    expect(atajosDe('2026-11-20')[1].entrada).toBe('2026-11-20')
    expect(atajosDe('2026-11-21')[1]).toEqual({ label: 'Finde que viene', entrada: '2026-11-27', salida: '2026-11-29' })
    expect(atajosDe('2026-11-22')[1].entrada).toBe('2026-11-27')
  })
  it('si lo libre pide más noches, el atajo ofrece esas; sin nada libre, no hay', () => {
    const a = { entrada: '2026-11-14', salida: '2026-11-15' }
    const tomada = [{ entrada: '2026-11-14', salida: '2026-11-16' }]
    expect(salidaDeAtajo(a, [{ minNoches: 1, ocupadas: tomada }, { minNoches: 2, ocupadas: [] }])).toBe('2026-11-16')
    expect(salidaDeAtajo(a, [{ minNoches: 1, ocupadas: [] }, { minNoches: 2, ocupadas: [] }])).toBe('2026-11-15')
    expect(salidaDeAtajo(a, [{ minNoches: 1, ocupadas: tomada }])).toBeNull()
  })
  it('busca por nombre sin acentos y por teléfono', () => {
    const l: Cliente[] = [{ id: '1', nombre: 'Sofía Ramírez', telefono: '3757 55-1101' }, { id: '2', nombre: 'Juan', telefono: '3757 55-1102' }]
    expect(buscarClientes(l, 'sofia').map(c => c.id)).toEqual(['1'])
    expect(buscarClientes(l, '551102').map(c => c.id)).toEqual(['2'])
    expect(buscarClientes(l, '')).toEqual([])
  })
})
