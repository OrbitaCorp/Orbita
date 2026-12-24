// La plata que no sale de un turno: lo que gasta el negocio, los adelantos que le dio a alguien del equipo y lo que cada
// uno gasta de su bolsillo. Con la API viven en su tabla (apps/api/src/reservas/reservas-movimientos.service.ts, que
// además decide quién ve y anota cada cosa); en la demo, en memoria.
//
// Los adelantos se descuentan de la próxima liquidación: el pago guarda cuáles descontó (`PagoEquipo.adelantos`), así uno
// que no entró entero queda para la siguiente y deshacer el pago los devuelve.
import { diasEntre } from '@/lib/reservas/fechas'
import type { TurnoAgenda } from './agenda'
import { aPagar, hoyISO, liquidarEntre, type Liquidacion, type PagoEquipo, type Persona } from './equipo'

export type TipoMovimiento = 'GASTO_NEGOCIO' | 'GASTO_PROPIO' | 'ADELANTO'
export interface Movimiento { id: string; tipo: TipoMovimiento; personaId: string | null; fecha: string; concepto: string; monto: number }
export type MovimientoNuevo = Omit<Movimiento, 'id'>

/** De dónde salen y dónde se guardan. Los días se cuentan desde hoy. */
export interface FuenteMovimientos {
  listar(desde: number, hasta: number): Promise<Movimiento[]>
  crear(m: MovimientoNuevo): Promise<Movimiento>
  borrar(id: string): Promise<void>
}

/** Los conceptos de todos los días, para no escribirlos cada vez. */
export const CONCEPTOS: Record<TipoMovimiento, string[]> = {
  GASTO_NEGOCIO: ['Alquiler', 'Insumos', 'Luz', 'Internet', 'Publicidad', 'Limpieza'],
  GASTO_PROPIO: ['Herramientas', 'Insumos', 'Transporte', 'Cursos', 'Monotributo'],
  ADELANTO: ['Adelanto'],
}

const redondo = (n: number) => Math.round(n * 100) / 100
export const sumaDe = (ms: Pick<Movimiento, 'monto'>[]) => redondo(ms.reduce((s, m) => s + m.monto, 0))

/** Los de una clase en un período (días contados desde hoy) y, si se pide, de una persona. */
export function movimientosEntre(ms: Movimiento[], tipo: TipoMovimiento, desde: number, hasta: number, personaId?: string): Movimiento[] {
  const hoy = hoyISO()
  return ms.filter(m => {
    const d = diasEntre(hoy, m.fecha)
    return m.tipo === tipo && d >= desde && d <= hasta && (personaId === undefined || m.personaId === personaId)
  })
}

export interface Pendiente {
  /** Lo que se generó desde el último pago hasta hoy. */
  l: Liquidacion
  /** Los adelantos que todavía no descontó ningún pago. */
  adelantos: Movimiento[]
  adelantado: number
  /** Lo que falta pagarle, con los adelantos descontados. Nunca menos de cero: lo que sobra queda para la próxima. */
  neto: number
}

/**
 * Lo que se le debe a alguien HOY: del último pago en adelante, sin importar qué período se esté mirando (un pago deja al
 * día hasta hoy, así que tiene que cubrir todo lo anterior). Los turnos que se atendieron el mismo día del pago, pero
 * después de registrarlo, también entran: el pago guarda cuáles había cubierto.
 */
export function pendienteDe(persona: Persona, hastaPago: number, pagos: PagoEquipo[], movimientos: Movimiento[], turnosDelDia: (dia: number) => TurnoAgenda[]): Pendiente {
  const hoy = hoyISO()
  let l = liquidarEntre(persona, hastaPago + 1, 0, turnosDelDia)
  const delDia = pagos.filter(p => p.personaId === persona.id && p.turnos && diasEntre(hoy, p.hasta) === hastaPago)
  if (delDia.length && persona.recursoId) {
    const cubiertos = new Set(delDia.flatMap(p => p.turnos ?? []))
    const despues = liquidarEntre({ ...persona, pago: sinFijo(persona.pago) }, hastaPago, hastaPago, d => turnosDelDia(d).filter(t => !cubiertos.has(t.id)))
    if (despues.turnos) l = juntar(l, despues, hastaPago)
  }
  const descontados = new Set(pagos.flatMap(p => p.adelantos ?? []))
  const adelantos = persona.pago && persona.pago.forma !== 'alquiler'
    ? movimientos.filter(m => m.tipo === 'ADELANTO' && m.personaId === persona.id && !descontados.has(m.id)) : []
  const adelantado = sumaDe(adelantos)
  return { l, adelantos, adelantado, neto: Math.max(0, redondo(aPagar(persona, l) - adelantado)) }
}

/** El sueldo y el alquiler de ese día ya los cubrió el pago: de los turnos de después cuenta solo la comisión. */
const sinFijo = (p: Persona['pago']): Persona['pago'] => (p ? { ...p, sueldo: 0, alquiler: 0 } : p)

const juntar = (a: Liquidacion, b: Liquidacion, desde: number): Liquidacion => ({
  desde: Math.min(desde, a.desde), hasta: Math.max(a.hasta, b.hasta), turnos: a.turnos + b.turnos, facturado: a.facturado + b.facturado,
  comision: a.comision + b.comision, fijo: a.fijo + b.fijo, alquiler: a.alquiler + b.alquiler,
  paraLaPersona: a.paraLaPersona + b.paraLaPersona, paraElNegocio: a.paraElNegocio + b.paraElNegocio, renglones: [...a.renglones, ...b.renglones],
})

/** Los turnos de hoy que cubre un pago registrado ahora: los que se atiendan después quedan para la próxima. */
export const cubiertosHoy = (persona: Persona, turnosDelDia: (dia: number) => TurnoAgenda[]): string[] =>
  turnosDelDia(0).filter(t => t.recursoId === persona.recursoId && t.estado === 'completado').map(t => t.id)
