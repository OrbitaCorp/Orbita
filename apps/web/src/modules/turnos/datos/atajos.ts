// Los atajos de la agenda: qué pasa al soltar un turno en una columna de "Por estado", y cuáles se
// pueden resolver juntos. Son las mismas reglas que en el detalle del turno y en la API
// (reservas/dominio/estados.ts): de atendido, ausente o cancelado no se vuelve.
import type { EstadoTurno } from '../datos'
import { AHORA } from '../horario'
import type { TurnoAgenda } from './agenda'
import { columnaDe, enOrdenDeDias, type ColumnaEstado } from './dia'

/** Dónde se puede soltar: una columna, o los dos lugares que aparecen al arrastrar. */
export type Zona = ColumnaEstado | 'ausente' | 'cancelado'
/** `estado`: al que pasaría. null = ahí no va, y `texto` dice por qué (vacío si es su propio lugar). */
export interface Caida { zona: Zona; estado: EstadoTurno | null; texto: string }

export const empezo = (t: TurnoAgenda) => (t.dia ?? 0) < 0 || ((t.dia ?? 0) === 0 && t.inicio <= AHORA)
const termino = (t: TurnoAgenda) => (t.dia ?? 0) < 0 || ((t.dia ?? 0) === 0 && t.inicio + t.duracion <= AHORA)

export function alSoltarEn(t: TurnoAgenda, zona: Zona): Caida {
  const no = (texto: string): Caida => ({ zona, estado: null, texto })
  if (columnaDe(t.estado) === zona) return no('')
  if (zona === 'cancelado') return { zona, estado: 'cancelado', texto: 'Cancelar el turno' }
  if (zona === 'falta') return no('Ya está confirmado')
  if (zona === 'ahora') return no('Se llena sola, con la hora')
  if (zona === 'confirmado') return t.estado === 'pendiente' ? { zona, estado: 'confirmado', texto: 'Confirmar' } : no('Ya empezó')
  if (t.estado === 'pendiente') return no('Primero hay que confirmarlo')
  if (!empezo(t)) return no('Todavía no es la hora')
  return zona === 'listo' ? { zona, estado: 'completado', texto: 'Atendido' } : { zona, estado: 'ausente', texto: 'No vino' }
}

/** Hasta cuántos se resuelven de una vez: la API corta si le llegan demasiados pedidos por minuto. */
export const JUNTOS = 50
/** Los que esperan confirmación y todavía no pasaron. */
export const paraConfirmar = (turnos: TurnoAgenda[]) => enOrdenDeDias(turnos.filter(t => t.estado === 'pendiente' && !empezo(t))).slice(0, JUNTOS)
/** Los confirmados que ya terminaron y nadie marcó. */
export const paraAtender = (turnos: TurnoAgenda[]) => enOrdenDeDias(turnos.filter(t => (t.estado === 'confirmado' || t.estado === 'en-curso') && termino(t))).slice(0, JUNTOS)
