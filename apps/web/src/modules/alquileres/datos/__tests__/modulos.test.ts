import { describe, expect, it } from 'vitest'
import { HOY, RUBROS_ALQUILERES, palabrasDe, type NegocioAlquiler } from '../index'
import { MODULOS_ORDEN, leerModulos, modulosOfrecidos, modulosPrendidos } from '../modulos'
import { negocioDeEjemplo, registrosDeEjemplo, reservasDeEjemplo } from '../ejemplos'
import { ESTADOS, UNICO_POR, cuotasDe, equiposLibres, fechasDeSerie, proximoAumento, type DatosDe, type Registro } from '../registros'
import { armarSerie } from '../series'
import { configDeCambio } from '../origen/escribir'
import { negocioDeApi } from '../origen/mapear'
import { resolverRuta, seccionesDelRubro } from '../../admin/navegacion'

const ids = (rubro: string, modulos?: NegocioAlquiler['modulos']) => modulosPrendidos({ rubro, modulos }).map(m => m.id)

describe('los módulos de cada subrubro', () => {
  it('los veinte tienen los suyos, sin repetir y sin ofrecer dos veces el mismo', () => {
    for (const r of RUBROS_ALQUILERES) {
      const o = modulosOfrecidos(r.key).map(m => m.id)
      expect(o.length, r.key).toBeGreaterThan(1)
      expect(new Set(o).size, r.key).toBe(o.length)
      expect(ids(r.key).length, r.key).toBeGreaterThan(0)
    }
  })
  it('todos los módulos los usa alguien de fábrica, salvo Fidelidad y Faltas, que siempre los decide el dueño', () => {
    const usados = new Set(RUBROS_ALQUILERES.flatMap(r => ids(r.key)))
    expect([...MODULOS_ORDEN].filter(m => !usados.has(m))).toEqual(['fidelidad', 'faltas'])
  })
  it('el dueño apaga uno de fábrica y prende uno opcional; lo que no es de su rubro no aparece aunque esté guardado', () => {
    expect(ids('canchas', { lluvia: false, gastos: true, contratos: true })).toEqual(['fijos', 'huecos', 'jugadores', 'consumos', 'gastos'])
  })
  it('de lo guardado lee solo interruptores de módulos que existen', () => {
    expect(leerModulos({ lluvia: false, otro: true, gastos: 'si' })).toEqual({ lluvia: false })
    expect(leerModulos(null)).toEqual({})
  })
})

describe('la barra lateral de cada subrubro', () => {
  const nav = (rubro: string, real = false, con = true) => { const n = negocioDeEjemplo(rubro); return seccionesDelRubro(n, palabrasDe(n), real, con).map(s => s.id) }
  it('no repite secciones y la primera pantalla existe, en los veinte', () => {
    for (const r of RUBROS_ALQUILERES) for (const real of [false, true]) {
      const n = negocioDeEjemplo(r.key)
      const s = seccionesDelRubro(n, palabrasDe(n), real)
      expect(new Set(s.map(x => x.id)).size, r.key).toBe(s.length)
      expect(s.map(x => x.id)).toContain(resolverRuta({}, r.tipo, real, s).vista)
    }
  })
  it('por mes abre en los contratos y no muestra agenda ni temporadas', () => {
    const n = negocioDeEjemplo('cochera')
    expect(resolverRuta({}, 'estadia', false, seccionesDelRubro(n)).vista).toBe('contratos')
    expect(nav('cochera')).not.toEqual(expect.arrayContaining(['reservas']))
    expect(nav('cochera')).not.toEqual(expect.arrayContaining(['temporadas']))
  })
  it('dos subrubros del mismo modo no son iguales', () => {
    expect(nav('canchas')).not.toEqual(nav('boxes'))
    expect(nav('casa')).not.toEqual(nav('hostel'))
  })
  it('si la API todavía no tiene los módulos, queda el panel de siempre', () => {
    expect(nav('canchas', true, false)).not.toContain('modulos')
    expect(nav('canchas', true, false)).not.toContain('fijos')
  })
})

describe('los ejemplos', () => {
  it('cada registro tiene un estado válido, y sus reservas y unidades existen', () => {
    for (const r of RUBROS_ALQUILERES) {
      const n = negocioDeEjemplo(r.key)
      expect(n.rubro).toBe(r.key)
      const unidades = new Set([...n.unidades, ...n.salones, ...n.propiedades].map(u => u.id))
      const reservas = new Set(reservasDeEjemplo(r.key).map(x => x.id))
      const unicos = new Set<string>()
      for (const x of registrosDeEjemplo(r.key)) {
        expect(ESTADOS[x.tipo] as readonly string[], `${r.key} ${x.tipo}`).toContain(x.estado)
        if (x.recursoId) expect(unidades, `${r.key} ${x.tipo}`).toContain(x.recursoId)
        if (x.reservaId) expect(reservas, `${r.key} ${x.tipo}`).toContain(x.reservaId)
        const u = UNICO_POR[x.tipo]
        if (u) { const c = `${x.tipo}:${u === 'reserva' ? x.reservaId : x.recursoId}:${u === 'recurso-fecha' ? x.fecha : ''}`; expect(unicos).not.toContain(c); unicos.add(c) }
      }
    }
  })
  it('cada módulo que un subrubro trae prendido y guarda algo tiene un ejemplo para mirar', () => {
    const DE: Record<string, string> = { contratos: 'contrato', presupuestos: 'presupuesto', fijos: 'serie', jugadores: 'jugadores', entradas: 'entrada', hoja: 'hoja', equipos: 'equipo', consumos: 'producto', packs: 'pack', cuotas: 'plan', entrega: 'entrega', limpieza: 'limpieza', huespedes: 'huesped', guia: 'guia', gastos: 'gasto', arreglos: 'arreglo' }
    for (const r of RUBROS_ALQUILERES) {
      const tipos = new Set(registrosDeEjemplo(r.key).map(x => x.tipo as string))
      for (const m of ids(r.key)) if (DE[m]) expect(tipos, `${r.key} · ${m}`).toContain(DE[m])
    }
  })
})

describe('turnos fijos', () => {
  it('son ocho semanas del mismo día, sin fechas anteriores a hoy ni posteriores al fin', () => {
    const f = fechasDeSerie({ dia: 1, desde: '2026-01-01' }, HOY)
    expect(f).toHaveLength(8)
    expect(f[0]).toBe('2026-11-17')
    expect(fechasDeSerie({ dia: 1, desde: '2026-12-01', hasta: '2026-12-10' }, HOY)).toEqual(['2026-12-01', '2026-12-08'])
  })
  it('reserva las fechas libres y dice por qué no las otras', () => {
    const n: NegocioAlquiler = { ...negocioDeEjemplo('canchas'), bloqueos: [{ id: 'b', unidadId: 'u1', desde: '2026-11-24', hasta: '2026-11-25', motivo: 'x', origen: 'dueno' }] }
    const s = { recursoId: 'u1', clienteNombre: 'A', telefono: '', dia: 1, inicio: 600, fin: 660, desde: HOY, precio: 1000 }
    const a = armarSerie(n, [], s, 'k', HOY, 's')
    expect(a.reservas).toHaveLength(7)
    expect(a.reservas.every(r => r.total === 1000 && r.pagado === 0)).toBe(true)
    expect(a.turnos[1]).toEqual({ fecha: '2026-11-24', motivo: 'Ese horario ya está tomado.' })
    expect(armarSerie(n, a.reservas, s, 'k', HOY, 't').reservas).toHaveLength(0)
  })
})

describe('las cuotas de un contrato', () => {
  const c: DatosDe['contrato'] = { inquilino: 'A', telefono: '', inicio: '2026-09-15', diaPago: 10, precios: [{ desde: '2026-09', monto: 100 }, { desde: '2026-11', monto: 130 }], cadaMeses: 2, indice: 'IPC', deposito: 0, pagos: [{ id: '1', periodo: '2026-09', monto: 100, metodo: 'EFECTIVO', fecha: '2026-09-15' }, { id: '2', periodo: '2026-10', monto: 40, metodo: 'EFECTIVO', fecha: '2026-10-09' }] }
  it('una por mes, con el precio de cada mes; la primera no vence antes de entrar', () => {
    expect(cuotasDe(c, '2026-11-05').map(q => [q.periodo, q.vence, q.monto, q.falta, q.estado])).toEqual([
      ['2026-09', '2026-09-15', 100, 0, 'pagada'], ['2026-10', '2026-10-10', 100, 60, 'vencida'], ['2026-11', '2026-11-10', 130, 130, 'pendiente'],
    ])
  })
  it('no sigue después de terminar, y calcula el próximo aumento cruzando el año', () => {
    expect(cuotasDe({ ...c, terminadoEl: '2026-10-20' }, '2027-02-01', '2027-02').map(q => q.periodo)).toEqual(['2026-09', '2026-10'])
    expect(proximoAumento(c)).toBe('2027-01')
    expect(proximoAumento({ ...c, cadaMeses: 0 })).toBeNull()
  })
})

describe('equipos', () => {
  const reg = (id: string, tipo: string, estado: string, datos: unknown, reservaId?: string) => ({ id, tipo, estado, datos, reservaId, version: 1, creado: '' }) as unknown as Registro
  const r = (id: string, inicio: number, estado = 'confirmada') => ({ id, fecha: HOY, inicio, fin: inicio + 60, estado })
  const rs = [r('a', 600), r('b', 630), r('c', 700), r('d', 600, 'cancelada')]
  it('descuenta los de otra reserva a la misma hora; no los de otra hora, los devueltos ni los de una cancelada', () => {
    const l = [reg('e', 'equipo', 'activo', { nombre: 'x', cantidad: 3, precio: 0 }), reg('1', 'uso', 'pedido', { equipoId: 'e', cantidad: 1 }, 'b'), reg('2', 'uso', 'pedido', { equipoId: 'e', cantidad: 1 }, 'c'), reg('3', 'uso', 'pedido', { equipoId: 'e', cantidad: 1 }, 'd')]
    expect(equiposLibres(l, rs, 'e', rs[0])).toBe(2)
    expect(equiposLibres([...l, reg('4', 'uso', 'roto', { equipoId: 'e', cantidad: 1 }, 'c')], rs, 'e', rs[0])).toBe(1)
  })
})

describe('los módulos elegidos van y vuelven de la config', () => {
  it('se guardan sin pisar lo demás y se leen igual', () => {
    const n = negocioDeEjemplo('cabana')
    const c = configDeCambio({ modulos: { arreglos: true, guia: false } }, { negocio: n, datos: { publico: { alias: 'a' }, alquileres: { extras: [] } } })
    expect(c?.datos).toEqual({ publico: { alias: 'a' }, alquileres: { extras: [], modulos: { arreglos: true, guia: false } } })
    const vuelta = negocioDeApi({ tipo: 'estadia', rubro: 'cabana', recursos: [], servicios: [], bloqueos: [], negocio: { nombre: 'x', slug: 'x', descripcion: '' }, config: { horario: {}, senaPorcentaje: 0, cancelacionHastaHoras: 24, senaReembolsable: true, datos: c?.datos } } as unknown as Parameters<typeof negocioDeApi>[0])
    expect(vuelta.modulos).toEqual({ arreglos: true, guia: false })
  })
})
