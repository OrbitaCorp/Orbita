// Cómo viene el día de cada agenda, para las otras formas de ver la Agenda (tablero, libreta y
// por estado): quién está ahora, quién sigue, qué ratos quedan libres y en qué columna va cada turno.
import { DIAS_CORTOS, esSalud, horaTxt, type EstadoTurno, type RubroTurnos } from '../datos'
import { AHORA, type Tramo } from '../horario'
import { SLOT, fechaDe, indiceDia, lunesDe, type TurnoAgenda } from './agenda'

const porHora = (a: TurnoAgenda, b: TurnoAgenda) => a.inicio - b.inicio
export const enOrden = (turnos: TurnoAgenda[]) => [...turnos].sort(porHora)
/** De varios días: por día y, en cada uno, por hora. */
export const enOrdenDeDias = (turnos: TurnoAgenda[]) => [...turnos].sort((a, b) => (a.dia ?? 0) - (b.dia ?? 0) || porHora(a, b))

/** "Lun 22", o "Hoy": el día donde hay poco lugar. */
export const diaTxt = (dia: number) => (dia === 0 ? 'Hoy' : `${DIAS_CORTOS[indiceDia(dia)]} ${fechaDe(dia).getDate()}`)

/** Los días de un mes, separados por semana (de lunes a domingo). */
export function porSemana(dias: number[]): number[][] {
  const out: number[][] = []
  for (const d of dias) {
    const ultima = out[out.length - 1]
    if (ultima && lunesDe(ultima[0]) === lunesDe(d)) ultima.push(d)
    else out.push([d])
  }
  return out
}

/** Las dos hojas de la libreta. Con un solo día, una. */
export function mitades<T>(lista: T[]): T[][] {
  const medio = Math.ceil(lista.length / 2)
  return [lista.slice(0, medio), lista.slice(medio)].filter(h => h.length > 0)
}

/** "Ana, Beto y 6 más". */
export function nombresTxt(nombres: string[], cuantos = 3): string {
  const mas = nombres.length - cuantos
  if (mas > 0) return `${nombres.slice(0, cuantos).join(', ')} y ${mas} más`
  return nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}` : nombres[0] ?? ''
}

/** Los de una agenda: el que está pasando y el que viene. Fuera de hoy no hay "ahora", y el que viene es el primero. */
export function ahoraYDespues(turnos: TurnoAgenda[], recursoId: string, dia: number): { ahora: TurnoAgenda | null; sigue: TurnoAgenda | null } {
  const suyos = enOrden(turnos.filter(t => t.recursoId === recursoId && t.estado !== 'cancelado' && t.estado !== 'ausente'))
  if (dia !== 0) return { ahora: null, sigue: dia > 0 ? suyos[0] ?? null : null }
  return {
    ahora: suyos.find(t => t.estado === 'en-curso') ?? null,
    sigue: suyos.find(t => t.inicio > AHORA && t.estado !== 'completado') ?? null,
  }
}

/** Cómo se nombra a alguien del equipo donde hay poco lugar: "Lucas", "Dra. Ana". Un espacio va con su nombre entero. */
export function nombreCorto(nombre: string, esPersona: boolean): string {
  if (!esPersona) return nombre
  const partes = nombre.trim().split(/\s+/)
  return partes[0].endsWith('.') ? partes.slice(0, 2).join(' ') : partes[0]
}

/** Los ratos sin turno de una agenda, de media hora para arriba y (hoy) de ahora en adelante. */
export function ratosLibres(turnos: TurnoAgenda[], tramos: Tramo[], recursoId: string, dia: number): Tramo[] {
  if (dia < 0) return []
  const ocupados = enOrden(turnos.filter(t => t.recursoId === recursoId && t.estado !== 'cancelado'))
  const out: Tramo[] = []
  for (const [abre, cierra] of tramos) {
    let desde = dia === 0 ? Math.max(abre, Math.ceil(AHORA / 15) * 15) : abre
    for (const t of [...ocupados, { inicio: cierra, duracion: 0 }]) {
      const hasta = Math.min(t.inicio, cierra)
      if (hasta - desde >= SLOT) out.push([desde, hasta])
      desde = Math.max(desde, t.inicio + t.duracion)
    }
  }
  return out
}

/** "de 12:30 a 15:00 y de 17:00 a 18:00": los dos primeros, y si hay más, cuántos. */
export function ratosTxt(ratos: Tramo[]): string {
  const [a, b] = ratos.slice(0, 2).map(([x, y]) => `de ${horaTxt(x)} a ${horaTxt(y)}`)
  if (!a) return ''
  const mas = ratos.length - 2
  return mas > 0 ? `${a}, ${b} y ${mas} más` : b ? `${a} y ${b}` : a
}

export type ColumnaEstado = 'falta' | 'confirmado' | 'ahora' | 'listo'

/** En qué columna de "Por estado" va un turno. Los cancelados no van en ninguna. */
export function columnaDe(estado: EstadoTurno): ColumnaEstado | null {
  switch (estado) {
    case 'pendiente': return 'falta'
    case 'confirmado': return 'confirmado'
    case 'en-curso': return 'ahora'
    case 'completado': case 'ausente': return 'listo'
    case 'cancelado': return null
  }
}

/**
 * Lo que se puede hacer con un turno de un toque. A "en curso" se llega solo, con la hora; y antes de
 * que empiece no se marca atendido (en su detalle tampoco se puede).
 */
export function pasoSiguiente(t: TurnoAgenda): { estado: EstadoTurno; label: string } | null {
  if (t.estado === 'pendiente') return { estado: 'confirmado', label: 'Confirmar' }
  const dia = t.dia ?? 0
  const empezo = dia < 0 || (dia === 0 && t.inicio <= AHORA)
  return (t.estado === 'confirmado' || t.estado === 'en-curso') && empezo ? { estado: 'completado', label: 'Atendido' } : null
}

/** Cómo se dice que alguien está siendo atendido, según el rubro. */
export function enCursoTxt(r: RubroTurnos): string {
  if (r.key === 'barberia' || r.key === 'peluqueria') return 'En el sillón'
  if (esSalud(r)) return 'En consulta'
  return r.modo === 'recurso' ? 'En uso' : 'Atendiendo'
}
