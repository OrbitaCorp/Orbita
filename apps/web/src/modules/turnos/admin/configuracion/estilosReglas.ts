// Reglas de reserva: los tres estilos ya armados y cómo se dice cada valor. Un estilo cambia solo lo
// que muestra su tarjeta (seña, plazo para cancelar o cambiar, tolerancia y confirmación); lo demás
// queda como estaba. Si lo que hay no coincide con ninguno, el negocio trabaja "A tu manera".
import { duracionTxt } from '@/modules/turnos/datos'
import type { PoliticaReserva } from '@/modules/turnos/datos/negocio'

export interface Reglas {
  minAnt: number; maxAnt: number; buffer: number; grilla: number; confirmacion: 'auto' | 'manual'; elegirRecurso: boolean; cualquiera: boolean
  sena: boolean; senaTipo: 'pct' | 'fijo'; senaPct: number; senaFijo: string
  reprogramar: boolean; reproHoras: number; reproMax: number; limite: number; espera: boolean; esperaMin: number; ausentes: boolean
  obraSocial: boolean; dni: boolean; motivo: boolean
}

export type EstiloId = 'flexible' | 'equilibrado' | 'firme'
export interface Estilo { id: EstiloId; nombre: string; bajada: string; /** 0 = sin seña. */ senaPct: number; plazo: number; tolerancia: number; confirmacion: Reglas['confirmacion'] }

export const ESTILOS: Estilo[] = [
  { id: 'flexible', nombre: 'Flexible', bajada: 'Que reserven sin vueltas', senaPct: 0, plazo: 0, tolerancia: 15, confirmacion: 'auto' },
  { id: 'equilibrado', nombre: 'Equilibrado', bajada: 'Cuidás tu tiempo y el de ellos', senaPct: 30, plazo: 12, tolerancia: 10, confirmacion: 'auto' },
  { id: 'firme', nombre: 'Firme', bajada: 'Si te faltan seguido', senaPct: 50, plazo: 24, tolerancia: 5, confirmacion: 'manual' },
]

/** Lo que toca un estilo: sirve para aplicarlo y para volver a lo propio. */
export type DeEstilo = Pick<Reglas, 'sena' | 'senaTipo' | 'senaPct' | 'senaFijo' | 'reprogramar' | 'reproHoras' | 'confirmacion'> & Pick<PoliticaReserva, 'cancelaHasta' | 'tolerancia'>

export const loDelEstilo = (v: Reglas, p: PoliticaReserva): DeEstilo => ({
  sena: v.sena, senaTipo: v.senaTipo, senaPct: v.senaPct, senaFijo: v.senaFijo, reprogramar: v.reprogramar, reproHoras: v.reproHoras, confirmacion: v.confirmacion,
  cancelaHasta: p.cancelaHasta, tolerancia: p.tolerancia,
})

export const aplicarEstilo = (e: Estilo, actual: DeEstilo): DeEstilo => ({
  ...actual, sena: e.senaPct > 0, ...(e.senaPct > 0 ? { senaTipo: 'pct' as const, senaPct: e.senaPct } : {}),
  reprogramar: true, reproHoras: e.plazo, cancelaHasta: e.plazo, tolerancia: e.tolerancia, confirmacion: e.confirmacion,
})

/** El estilo con el que coincide lo que hay, o null si es propio. */
export const estiloDe = (x: DeEstilo): EstiloId | null => ESTILOS.find(e => {
  const con = aplicarEstilo(e, x)
  return (Object.keys(con) as (keyof DeEstilo)[]).every(k => con[k] === x[k])
})?.id ?? null

// ─── Cómo se dice ────────────────────────────────────────────────────────────

const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

export function tiempoTxt(min: number): string {
  if (min >= 1440 && min % 1440 === 0) return cuantos(min / 1440, 'día', 'días')
  if (min >= 60 && min % 60 === 0) return cuantos(min / 60, 'hora', 'horas')
  return duracionTxt(min)
}
export function diasTxt(d: number): string {
  if (d === 7 || d === 14) return cuantos(d / 7, 'semana', 'semanas')
  if (d >= 60 && d <= 360 && d % 30 === 0) return `${d / 30} meses`
  return d === 365 ? '1 año' : cuantos(d, 'día', 'días')
}
/** 0 es hasta último momento. Un día va en horas: es como se dice un plazo. */
export const plazoAntes = (h: number) => (h <= 0 ? 'Hasta último momento' : h >= 48 && h % 24 === 0 ? `${h / 24} días antes` : `${cuantos(h, 'hora', 'horas')} antes`)
export const plazoHasta = (h: number) => (h <= 0 ? plazoAntes(h) : `Hasta ${plazoAntes(h)}`)
export const esperaTxt = (min: number) => (min > 0 ? `Los esperás ${min} min` : 'No los esperás')
export const senaTxt = (x: Pick<Reglas, 'sena' | 'senaTipo' | 'senaPct' | 'senaFijo'>) =>
  (!x.sena ? 'No pedís' : x.senaTipo === 'pct' ? `${x.senaPct}%` : `$${(Number(x.senaFijo) || 0).toLocaleString('es-AR')}`)
export const confirmaTxt = (c: Reglas['confirmacion']) => (c === 'auto' ? 'Confirmado al instante' : 'Lo confirmás vos')

// ─── Un valor propio ─────────────────────────────────────────────────────────

/** La unidad más grande en la que el valor da justo (90 minutos se escribe en minutos; 120, en horas). */
export const unidadDe = (valor: number, unidades: number[]): number =>
  [...unidades].sort((a, b) => b - a).find(u => valor >= u && valor % u === 0) ?? Math.min(...unidades)

/** Lo que se escribió, en la unidad de la regla y dentro de sus topes. null si no hay un número. */
export function valorEscrito(texto: string, unidad: number, min: number, max: number): number | null {
  const limpio = texto.replace(/\D/g, '')
  return limpio ? Math.min(max, Math.max(min, Number(limpio) * unidad)) : null
}
