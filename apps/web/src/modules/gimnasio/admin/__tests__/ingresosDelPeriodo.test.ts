// Las cuentas de Ingresos (admin/ingresosDelPeriodo.ts). Con la API no se inventa nada:
// cada venta es un plan o un lugar que la API conoce, con su precio y su día
// de Argentina. En la demo, la historia de ejemplo de cada socio, como antes.
// Y la ocupación, sin los días sin clases ni las clases que todavía no
// terminaron.
import { describe, expect, it } from 'vitest'
import { negocioDe, rubroPorKey, type Inscripcion, type NegocioGym, type PlanDeSocio, type Socio } from '../../datos'
import { diaDeCreada, ocupacionEntre, ventasEntre, ventasPorPlan } from '../ingresosDelPeriodo'

const negocio: NegocioGym = negocioDe(rubroPorKey('crossfit'))
const pack = negocio.planes.find(p => p.tipo === 'pack')!
const suelta = negocio.planes.find(p => p.tipo === 'suelta')!

const plan = (over: Partial<PlanDeSocio> = {}): PlanDeSocio => ({ id: 's1', planId: pack.id, tipo: 'pack', nombre: 'Pack de 8 WODs', precio: 64000, desde: '2026-11-10', hasta: '2027-02-08', clases: 8, restantes: 5, porSemana: null, ...over })
/** Un alumno como lo arma el origen de la API: con la lista de sus planes. */
const alumno = (planes: PlanDeSocio[], over: Partial<Socio> = {}): Socio => ({ id: 'ficha-1', nombre: 'Ana Sosa', telefono: '3757 55-0202', planId: planes[0]?.planId ?? null, desde: planes[0]?.desde ?? null, vence: planes[0]?.hasta ?? null, clasesRestantes: null, probo: true, alta: '2026-03-01', planes, ...over })
const lugar = (over: Partial<Inscripcion> = {}): Inscripcion => ({ id: 'r1', claseId: negocio.clases[0].id, fecha: '2026-11-16', socioId: 'ficha-1', estado: 'reservada', creada: '2026-11-15T13:00:00.000Z', planId: suelta.id, pago: 'aparte', precio: 10000, ...over })

describe('Ingresos con la API: nada se inventa', () => {
  it('cada plan que trae la API es una venta, con su precio de cuando se asignó y el día en que arranca; nada se proyecta para atrás', () => {
    // Alumna desde marzo con un pack de noviembre: con las cuentas de la demo se inventaban renovaciones hasta marzo.
    const renovacion = plan({ id: 's2', planId: 'membresia-x', tipo: 'membresia', nombre: '3 veces por semana', precio: 68000, desde: '2026-12-10', hasta: '2027-01-09', clases: null, restantes: null, porSemana: 3 })
    const ana = alumno([plan(), renovacion])
    expect(ventasEntre(negocio, [ana], [], '2026-09-01', '2026-11-30')).toEqual([{ fecha: '2026-11-10', monto: 64000, planId: pack.id, nombre: 'Pack de 8 WODs' }])
    // La renovación que arranca en diciembre cuenta en diciembre.
    expect(ventasEntre(negocio, [ana], [], '2026-12-01', '2026-12-31').map(v => v.monto)).toEqual([68000])
  })

  it('con el precio del plan del alumno, aunque después se cambie o se quite de Planes y precios', () => {
    const sinElPack = { ...negocio, planes: negocio.planes.filter(p => p.id !== pack.id) }
    const ventas = ventasEntre(sinElPack, [alumno([plan({ precio: 50000 })])], [], '2026-11-01', '2026-11-30')
    expect(ventas.map(v => v.monto)).toEqual([50000])
    // Y en "Por plan" aparece con su nombre, aunque el plan ya no esté.
    expect(ventasPorPlan(sinElPack, ventas).find(f => f.id === pack.id)).toMatchObject({ nombre: 'Pack de 8 WODs', valor: 50000 })
  })

  it('lo cobrado aparte cuenta con el precio de su reserva y el día de Argentina en que se reservó', () => {
    const ventas = ventasEntre(negocio, [], [
      lugar(),
      // 01:30 UTC del 1/12 son las 22:30 del 30/11 en Argentina: es de noviembre (comparado como texto, se perdía).
      lugar({ id: 'r2', creada: '2026-12-01T01:30:00.000Z', precio: 20000 }),
      // Lo que no se sabe que se cobró no cuenta: sin precio, cancelado, en espera, pagado con el plan o sin definir.
      lugar({ id: 'r3', precio: 0 }), lugar({ id: 'r4', estado: 'cancelada' }), lugar({ id: 'r5', estado: 'espera' }), lugar({ id: 'r6', pago: 'plan' }), lugar({ id: 'r7', pago: null }),
    ], '2026-11-01', '2026-11-30')
    expect(ventas.map(v => [v.fecha, v.monto])).toEqual([['2026-11-15', 10000], ['2026-11-30', 20000]])
    expect(diaDeCreada('2026-11-30T03:00:00.000Z')).toBe('2026-11-30')
    expect(diaDeCreada('2026-11-14')).toBe('2026-11-14')
  })
})

describe('Ingresos en la demo', () => {
  it('sigue armando la historia de ejemplo: el plan de ahora y una renovación por vigencia desde el alta, y la suelta por sus lugares', () => {
    const membresia = negocio.planes.find(p => p.tipo === 'membresia')!
    const leo: Socio = { id: 's', nombre: 'Leo', telefono: '1', planId: membresia.id, desde: '2026-11-01', vence: '2026-12-01', clasesRestantes: null, probo: true, alta: '2026-09-01' }
    const ventas = ventasEntre(negocio, [leo], [{ id: 'i', claseId: 'k0', fecha: '2026-11-10', socioId: 's', estado: 'asistio', creada: '2026-11-09', planId: suelta.id, cantidad: 2 }], '2026-09-01', '2026-11-30')
    expect(ventas.filter(v => v.planId === membresia.id).map(v => v.fecha)).toEqual(['2026-11-01', '2026-10-02', '2026-09-02'])
    expect(ventas.find(v => v.planId === suelta.id)).toMatchObject({ fecha: '2026-11-09', monto: suelta.precio * 2 })
  })
})

describe('Ocupación', () => {
  it('no cuenta los días sin clases ni las clases de hoy que todavía no terminaron', () => {
    const c = { id: 'k', actividadId: negocio.actividades[0].id, dia: 0, inicio: 600, profeId: '', sala: 'Box', cupo: 10 }
    const n: NegocioGym = { ...negocio, clases: [c], bloqueos: [{ id: 'b', desde: '2026-11-23', hasta: '2026-11-24', motivo: 'Feriado', origen: 'dueno' }] }
    const llena = (fecha: string): Inscripcion[] => Array.from({ length: 10 }, (_, k) => ({ id: `${fecha}-${k}`, claseId: 'k', fecha, socioId: `s${k}`, estado: 'asistio', creada: fecha, planId: null }))
    // El lunes 16 se llenó; el 23 es feriado (no cuenta); el 30 es hoy y la clase de las 10 todavía no terminó.
    const ins = llena('2026-11-16')
    expect(ocupacionEntre(n, ins, '2026-11-16', '2026-11-30', '2026-11-01', '2026-11-30', 600).total).toBe(1)
    // A las 11:30 la de las 10 (dura 60) ya terminó: cuenta, vacía.
    expect(ocupacionEntre(n, ins, '2026-11-16', '2026-11-30', '2026-11-01', '2026-11-30', 690).total).toBe(0.5)
  })
})
