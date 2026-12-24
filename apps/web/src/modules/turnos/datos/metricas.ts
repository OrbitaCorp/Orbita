// Los números de una persona (o de todo el negocio) en un período: cuánto atendió, cuánto deja cada turno, qué parte de
// su horario estuvo tomada, quiénes faltaron, cuántos clientes son nuevos, qué se pide más y qué día factura más. Salen
// de los turnos que ya tiene el panel: es la misma cuenta en la demo y en un negocio real.
import { DIAS } from '@/modules/turnos/datos'
import { minutosAbiertos, type Tramo } from '@/modules/turnos/horario'
import { fechaDe, indiceDia, lunesDe, type TurnoAgenda } from './agenda'
import { rangoDe, type Periodo } from './equipo'

export interface Metricas {
  atendidos: number
  facturado: number
  /** Lo que deja cada turno atendido, en promedio. */
  promedio: number
  /** 0 a 1: el tiempo con turnos sobre el horario de atención de los días que ya pasaron (y hoy). null: no atendió ningún día. */
  ocupacion: number | null
  ausentes: number
  /** 0 a 1, sobre los que tenían que venir (atendidos y ausentes). */
  tasaAusencias: number
  cancelados: number
  clientes: number
  /** Los que se atendieron por primera vez en este período. */
  nuevos: number
  /** Los que ya habían venido, o vinieron más de una vez. */
  vuelven: number
  servicios: { nombre: string; cantidad: number; total: number }[]
  dias: { dia: number; turnos: number; facturado: number }[]
  /** El día de la semana en el que más factura, en promedio por día trabajado. */
  mejorDia: string | null
}

interface Datos {
  /** De qué agendas; null son todas. */
  recursos: string[] | null
  turnosDelDia: (dia: number) => TurnoAgenda[]
  jornada: (recursoId: string, dia: number) => Tramo[]
  todas: string[]
  /** Cuántas veces vino cada cliente, de siempre. */
  visitas: (clienteId: string) => number
}

export function metricasDe({ recursos, turnosDelDia, jornada, todas, visitas }: Datos, [desde, hasta]: [number, number]): Metricas {
  const agendas = recursos ?? todas
  const suyos = (d: number) => turnosDelDia(d).filter(t => agendas.includes(t.recursoId))
  const servicios = new Map<string, { nombre: string; cantidad: number; total: number }>()
  const veces = new Map<string, number>()
  const porSemana = Array.from({ length: 7 }, () => ({ facturado: 0, dias: 0 }))
  const dias: Metricas['dias'] = []
  let atendidos = 0, facturado = 0, ausentes = 0, cancelados = 0, tomado = 0, abierto = 0
  for (let d = desde; d <= Math.min(hasta, 0); d++) {
    let delDia = 0, turnos = 0
    for (const t of suyos(d)) {
      if (t.estado === 'cancelado') { cancelados++; continue }
      tomado += t.duracion
      if (t.estado === 'ausente') ausentes++
      if (t.estado !== 'completado') continue
      turnos++
      delDia += t.precio
      veces.set(t.clienteId, (veces.get(t.clienteId) ?? 0) + 1)
      const s = servicios.get(t.servicio) ?? { nombre: t.servicio, cantidad: 0, total: 0 }
      servicios.set(t.servicio, { ...s, cantidad: s.cantidad + 1, total: s.total + t.precio })
    }
    for (const id of agendas) abierto += minutosAbiertos(jornada(id, d))
    atendidos += turnos
    facturado += delDia
    dias.push({ dia: d, turnos, facturado: delDia })
    if (turnos) { const i = indiceDia(d); porSemana[i].facturado += delDia; porSemana[i].dias++ }
  }
  // Lo que vino después del período (mirando el mes pasado) no cuenta como visita de antes.
  const despues = new Map<string, number>()
  for (let d = hasta + 1; d <= 0; d++) for (const t of turnosDelDia(d)) if (t.estado === 'completado') despues.set(t.clienteId, (despues.get(t.clienteId) ?? 0) + 1)
  let vuelven = 0
  for (const [id, n] of veces) if (n > 1 || visitas(id) - n - (despues.get(id) ?? 0) > 0) vuelven++
  const promedios = porSemana.map(x => (x.dias ? x.facturado / x.dias : 0))
  const mejor = promedios.indexOf(Math.max(...promedios))
  return {
    atendidos, facturado, promedio: atendidos ? Math.round(facturado / atendidos) : 0,
    ocupacion: abierto ? Math.min(1, tomado / abierto) : null,
    ausentes, tasaAusencias: atendidos + ausentes ? ausentes / (atendidos + ausentes) : 0, cancelados,
    clientes: veces.size, vuelven, nuevos: veces.size - vuelven,
    servicios: [...servicios.values()].sort((a, b) => b.cantidad - a.cantidad || b.total - a.total),
    dias,
    // Con uno o dos días trabajados no hay con qué comparar.
    mejorDia: porSemana.filter(x => x.dias).length >= 3 && promedios[mejor] > 0 ? DIAS[mejor] : null,
  }
}

/**
 * Contra qué se compara cada período: la misma cantidad de días del anterior, para no medir media semana contra una entera.
 * null cuando el panel no tiene esos turnos (el mes anterior al pasado).
 */
export function rangoPrevio(p: Periodo): { rango: [number, number]; vs: string } | null {
  switch (p) {
    case 'hoy': return { rango: [-7, -7], vs: 'el mismo día de la semana pasada' }
    case 'semana': return { rango: [lunesDe(0) - 7, -7], vs: 'la semana pasada, hasta el mismo día' }
    case 'mes': {
      const [desde, hasta] = rangoDe('anterior')
      return { rango: [desde, Math.min(hasta, desde + fechaDe(0).getDate() - 1)], vs: 'el mes pasado, hasta el mismo día' }
    }
    case 'anterior': return null
  }
}

/** La variación en %, para el chip del indicador. Sin dato de antes no hay chip. */
export const variacion = (ahora: number, antes: number | undefined) => (antes ? Math.round(((ahora - antes) / antes) * 1000) / 10 : undefined)
