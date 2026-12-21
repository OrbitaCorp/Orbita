// Las semanas que muestra el selector de días (SemanaDias.tsx). Va con fechas
// AAAA-MM-DD para servirle igual a la reserva y a "Cambiar el horario" del
// enlace del turno, que no usan el calendario de la demo.
import { MESES, MESES_CORTOS, aDias, diaSemana, partes, sumarDias, type ISO } from '@/lib/reservas/fechas'

/** Un día que se puede mirar, con cuánto lugar le queda. */
export interface DiaElegible { iso: ISO; libres: number; cerrado: boolean }

/** Una celda de la semana: sin `dia`, ya pasó o queda más allá de lo que se puede reservar. */
export interface CeldaSemana { iso: ISO; dia?: DiaElegible }

/** Semanas completas, de lunes a domingo, desde la del primer día hasta la del último. */
export function semanasDe(dias: DiaElegible[]): CeldaSemana[][] {
  if (!dias.length) return []
  const porFecha = new Map(dias.map(d => [d.iso, d]))
  const primero = dias[0].iso
  const lunes = sumarDias(primero, -diaSemana(primero))
  const cuantas = Math.floor((aDias(dias[dias.length - 1].iso) - aDias(lunes)) / 7) + 1
  return Array.from({ length: cuantas }, (_, s) => Array.from({ length: 7 }, (_, i) => {
    const iso = sumarDias(lunes, s * 7 + i)
    return { iso, dia: porFecha.get(iso) }
  }))
}

const mayus = (s: string) => s[0].toUpperCase() + s.slice(1)

/** "Diciembre 2026", o "Dic – ene 2027" si la semana cruza de mes. */
export function tituloSemana(semana: CeldaSemana[]): string {
  const a = partes(semana[0].iso)
  const b = partes(semana[semana.length - 1].iso)
  return a.mes === b.mes ? `${mayus(MESES[a.mes - 1])} ${a.anio}` : `${mayus(MESES_CORTOS[a.mes - 1])} – ${MESES_CORTOS[b.mes - 1]} ${b.anio}`
}

/** El día con lugar al que llevan las flechas del teclado, Inicio y Fin (da la vuelta, como un grupo de radios). */
export function diaVecino(dias: DiaElegible[], desde: ISO, tecla: string): ISO | null {
  const paso: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }
  const con = dias.filter(d => d.libres > 0)
  if (!con.length || (!(tecla in paso) && tecla !== 'Home' && tecla !== 'End')) return null
  if (tecla === 'Home') return con[0].iso
  if (tecla === 'End') return con[con.length - 1].iso
  const i = con.findIndex(d => d.iso === desde)
  return i < 0 ? null : con[(i + paso[tecla] + con.length) % con.length].iso
}
