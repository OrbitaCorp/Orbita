// El tablero de llaves de Hoy: dónde está la llave de cada unidad, qué falta
// que pase y en qué orden. Puro, para probarlo sin pantalla.
//
// La llave está colgada (libre), la tiene un huésped (afuera), se va hoy
// (entregar), vuelve hoy (volver) o ya volvió y falta limpiar (limpiar). "Ya llegó" y "Ya se fue" se anotan en un
// registro `llave` de la reserva; si nadie los toca, mañana el tablero sale
// bien igual, porque se arma con las fechas.
import type { ISO } from '@/lib/reservas/fechas'
import { pagadoDe, type Cliente, type NegocioAlquiler, type Propiedad, type Reserva } from '../datos'
import { deReserva, type Registro } from '../datos/registros'
import type { DiaDelAlojamiento } from './diaDeHoy'

export type EstadoDeLlave = 'libre' | 'afuera' | 'entregar' | 'volver' | 'limpiar' | 'cerrada'
export interface Llave {
  p: Propiedad
  /** Qué llavero le toca (su lugar en la lista): el mismo dibujo en toda la pantalla. */
  forma: number
  sigla: string
  estado: EstadoDeLlave
  /** De quién se habla: quien la tiene, quien la viene a buscar o quien la devuelve. */
  r?: Reserva
  /** Hasta cuándo no está, si no es de una reserva de acá (Airbnb, un cierre). */
  hasta?: ISO
  airbnb?: boolean
  /** Si está alquilada por mes: a quién. */
  inquilino?: string
}
export interface Movimiento { r: Reserva; p?: Propiedad; que: 'llega' | 'seVa'; hora: number; hecho: boolean; vencido: boolean; recambio: boolean; falta: number }

const GENERICAS = /^(la|el|los|las|de|del|caba[ñn]a|casa|depto|departamento|habitaci[oó]n|parcela|quinta|cuarto|suite|loft|domo|d[uú]plex|glamping|sal[oó]n|sala|box|consultorio|cabina)$/i
/** Lo que va escrito en el llavero: "2A" para "Depto 2.º A", "AR" para "Cabaña Arrayán". */
export function siglaDeUnidad(nombre: string): string {
  const palabras = nombre.replace(/[.º°ª,·()-]/g, ' ').split(/\s+/).filter(Boolean)
  const propias = palabras.filter(w => !GENERICAS.test(w))
  const lista = propias.length ? propias : palabras
  const n = lista.findIndex(w => /\d/.test(w))
  if (n >= 0) { const num = lista[n].replace(/\D/g, '').slice(0, 3); const letra = lista.slice(n + 1).find(w => w.length === 1); return `${num}${letra ?? ''}`.toUpperCase() }
  return (lista[0] ?? '?').slice(0, 2).toUpperCase()
}

/** El nombre sin la palabra que se repite en todas: "Arrayán" por "Cabaña Arrayán". Si no queda nada, entero. */
export const nombreCorto = (nombre: string) => nombre.split(/\s+/).filter(w => !GENERICAS.test(w)).join(' ') || nombre

const llaveDe = (registros: Registro[], r: Reserva) => deReserva(registros, 'llave', r.id)[0]
export const yaLlego = (registros: Registro[], r: Reserva) => !!llaveDe(registros, r)
export const yaSeFue = (registros: Registro[], r: Reserva) => r.estado === 'completada' || llaveDe(registros, r)?.estado === 'devuelta'

export function llavesDe(n: Pick<NegocioAlquiler, 'propiedades' | 'bloqueos'>, d: DiaDelAlojamiento, registros: Registro[], hoy: ISO, sucias: Set<string> = new Set()): Llave[] {
  return n.propiedades.map((p, forma) => {
    const base = { p, forma, sigla: siglaDeUnidad(p.nombre) }
    const de = (l: Reserva[]) => l.find(r => r.unidadId === p.id)
    const sale = de(d.seVan), llega = de(d.llegan), esta = de(d.estan)
    if (sale && !yaSeFue(registros, sale)) return { ...base, estado: 'volver', r: sale }
    // Ya se fueron y falta limpiar: eso va antes que la llegada, que no puede entrar así.
    if (sucias.has(p.id) && !(llega && yaLlego(registros, llega))) return { ...base, estado: 'limpiar', r: llega }
    if (llega) return { ...base, estado: yaLlego(registros, llega) ? 'afuera' : 'entregar', r: llega }
    if (esta) return { ...base, estado: 'afuera', r: esta }
    const b = n.bloqueos.find(x => x.unidadId === p.id && x.desde <= hoy && x.hasta > hoy)
    if (b?.inquilino) return { ...base, estado: 'afuera', hasta: b.hasta, inquilino: b.inquilino }
    if (b) { const airbnb = b.origen === 'ical' && b.externoTipo !== 'CERRADO'; return { ...base, estado: airbnb ? 'afuera' : 'cerrada', hasta: b.hasta, airbnb } }
    return { ...base, estado: 'libre' }
  })
}

/** Lo de hoy en el orden en que hay que atenderlo: lo que falta por hora (primero quien se va), y al final lo hecho. */
export function movimientosDe(n: Pick<NegocioAlquiler, 'propiedades'>, d: DiaDelAlojamiento, registros: Registro[], ahora: number): Movimiento[] {
  const uno = (r: Reserva, que: Movimiento['que']): Movimiento => {
    const p = n.propiedades.find(x => x.id === r.unidadId)
    const hora = que === 'llega' ? p?.checkIn ?? 15 * 60 : p?.checkOut ?? 10 * 60
    const hecho = que === 'llega' ? yaLlego(registros, r) : yaSeFue(registros, r)
    // Quien llega puede llegar cuando quiera desde esa hora: eso no se vence. Quien se va, sí.
    return { r, p, que, hora, hecho, vencido: que === 'seVa' && !hecho && ahora > hora, recambio: d.recambios.has(r.unidadId), falta: Math.max(0, r.total - pagadoDe(r)) }
  }
  return [...d.seVan.map(r => uno(r, 'seVa')), ...d.llegan.map(r => uno(r, 'llega'))]
    .sort((a, b) => Number(a.hecho) - Number(b.hecho) || a.hora - b.hora || Number(a.que === 'llega') - Number(b.que === 'llega'))
}

/** Cómo nombrar a alguien en poco lugar: "Sofía", pero "Familia Ortiz" entero ("Se va Familia" no dice nada). */
export const nombreDePila = (nombre: string) => (/^(familia|flia|grupo|los|las)\b/i.test(nombre) ? nombre : nombre.split(' ')[0])
/** El día en una frase: lo que falta que pase. */
export function fraseDelDia(movs: Movimiento[], cliente: (r: Reserva) => Cliente | undefined): string {
  const faltan = movs.filter(m => !m.hecho)
  if (!movs.length) return 'Hoy no entra ni sale nadie'
  if (!faltan.length) return 'Listo por hoy: ya están todos'
  const van = faltan.filter(m => m.que === 'seVa'), llegan = faltan.filter(m => m.que === 'llega')
  const quien = (m: Movimiento) => nombreDePila(cliente(m.r)?.nombre ?? 'alguien')
  const partes = [
    van.length === 1 ? `se va ${quien(van[0])}` : van.length ? `se van ${van.length}` : '',
    llegan.length === 1 ? `llega ${quien(llegan[0])}` : llegan.length ? `llegan ${llegan.length}` : '',
  ].filter(Boolean).join(' y ')
  return partes.charAt(0).toUpperCase() + partes.slice(1)
}

/** "40 min", "2 h", "2 h 10 min". */
export const rato = (min: number) => { const h = Math.floor(min / 60), m = min % 60; return [h ? `${h} h` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' ') }
