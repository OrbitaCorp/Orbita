// Cómo se agrupan los clientes en su lista: los que vienen hoy, los que hace rato que no
// aparecen (a esos conviene escribirles) y los demás.
import type { Cliente } from '../datos'
import { fechaDe, sinAcentos, type TurnoAgenda } from './agenda'

/** Con cuántos días sin venir, y sin turno dado, alguien está "hace rato que no viene". */
export const DIAS_SIN_VENIR = 30

/** Hace cuántos días fue la última visita, que viene escrita "15/09" (este año) u "15/09/25". null si nunca vino. */
export function diasSinVenir(ultima: string): number | null {
  const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}))?$/.exec(ultima.trim())
  if (!m) return null
  const hoy = fechaDe(0)
  const fecha = new Date(m[3] ? 2000 + Number(m[3]) : hoy.getFullYear(), Number(m[2]) - 1, Number(m[1]))
  return Math.round((hoy.getTime() - fecha.getTime()) / 86_400_000)
}

export type GrupoCliente = 'hoy' | 'lejos' | 'demas'

export function grupoDe(c: Cliente, proximo: TurnoAgenda | undefined): GrupoCliente {
  if (proximo) return (proximo.dia ?? 0) === 0 ? 'hoy' : 'demas'
  return (diasSinVenir(c.ultima) ?? 0) > DIAS_SIN_VENIR ? 'lejos' : 'demas'
}

export function agruparClientes(lista: Cliente[], proximos: ReadonlyMap<string, TurnoAgenda>): { id: GrupoCliente; titulo: string; lista: Cliente[] }[] {
  const de = (id: GrupoCliente) => lista.filter(c => grupoDe(c, proximos.get(c.id)) === id)
  // Los de hoy, por hora: es el orden en que van a ir llegando.
  const hoy = de('hoy').sort((a, b) => (proximos.get(a.id)?.inicio ?? 0) - (proximos.get(b.id)?.inicio ?? 0))
  return [
    { id: 'hoy' as const, titulo: 'Vienen hoy', lista: hoy },
    { id: 'lejos' as const, titulo: 'Hace más de un mes que no vienen', lista: de('lejos') },
    { id: 'demas' as const, titulo: 'Los demás', lista: de('demas') },
  ].filter(g => g.lista.length > 0)
}

/** Por orden alfabético, con la letra solo en el primero de cada una. */
export function porLetra(lista: Cliente[]): { c: Cliente; letra: string }[] {
  const orden = [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const letras = orden.map(c => sinAcentos(c.nombre.trim()).charAt(0).toUpperCase())
  return orden.map((c, i) => ({ c, letra: i > 0 && letras[i - 1] === letras[i] ? '' : letras[i] }))
}
