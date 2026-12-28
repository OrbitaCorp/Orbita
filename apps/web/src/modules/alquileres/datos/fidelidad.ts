// Las cuentas de los módulos Fidelidad (un premio cada tantas visitas) y Faltas
// (quién reservó y no vino). Puro: las dos salen de las mismas visitas, y acá se
// decide quién es la misma persona. El freno de Faltas al reservar lo aplica el
// servidor con la misma cuenta (apps/api/src/reservas/dominio/faltas-alquileres.ts):
// si cambia una, cambia la otra.
import { diasEntre, sumarMeses, type ISO } from '@/lib/reservas/fechas'
import { fechaDeReserva, pagadoDe, type Cliente, type NegocioAlquiler, type Reserva } from './index'
import { deTipo, type DatosDe, type Registro } from './registros'

export interface ReglaDeFidelidad {
  /** Cada cuántas visitas (o noches) hay un premio. */
  cada: number
  cuenta: 'reservas' | 'noches'
  /** `gratis`: un turno o una noche. `descuento`: un porcentaje de toda la reserva. */
  premio: 'gratis' | 'descuento'
  pct: number
  /** Cuántos meses vale una visita para juntar. */
  meses: number
}
export interface ReglaDeFaltas {
  /** Con cuántas faltas ya no reserva por el sitio. 0 = nunca. */
  tope: number
  /** Cuántos meses pesa una falta. */
  meses: number
}
/** La memoria máxima: es lo que guarda la consulta de visitas de la API. */
export const MESES_MAX = 24
export const FALTAS_DE_FABRICA: ReglaDeFaltas = { tope: 3, meses: 6 }
export const fidelidadDe = (n: Pick<NegocioAlquiler, 'tipo' | 'fidelidad'>): ReglaDeFidelidad => n.fidelidad ?? { cada: n.tipo === 'estadia' ? 5 : 10, cuenta: 'reservas', premio: 'gratis', pct: 50, meses: 12 }
export const faltasDe = (n: Pick<NegocioAlquiler, 'faltas'>): ReglaDeFaltas => n.faltas ?? FALTAS_DE_FABRICA

const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
const entero = (v: unknown, min: number, max: number, si: number) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : si)
/** Lo guardado en la config; undefined si el dueño nunca la tocó. */
export function leerFidelidad(v: unknown): ReglaDeFidelidad | undefined {
  const o = obj(v)
  return o ? { cada: entero(o.cada, 2, 100, 10), cuenta: o.cuenta === 'noches' ? 'noches' : 'reservas', premio: o.premio === 'descuento' ? 'descuento' : 'gratis', pct: entero(o.pct, 1, 100, 50), meses: entero(o.meses, 1, MESES_MAX, 12) } : undefined
}
export function leerFaltas(v: unknown): ReglaDeFaltas | undefined {
  const o = obj(v)
  return o ? { tope: entero(o.tope, 0, 20, FALTAS_DE_FABRICA.tope), meses: entero(o.meses, 1, MESES_MAX, FALTAS_DE_FABRICA.meses) } : undefined
}

// ─── Quién vino y quién faltó ────────────────────────────────────────────────
export interface Visita { id: string; clienteId: string; nombre: string; telefono: string; fecha: ISO; noches: number; que: 'vino' | 'falto' | 'nada' }

/** Las reservas del panel como visitas. Vino: la que ya terminó y no se canceló. Una por venir no cuenta todavía. */
export function visitasDe(reservas: Reserva[], clientes: Cliente[], hoy: ISO, ahora: number): Visita[] {
  const porId = new Map(clientes.map(c => [c.id, c]))
  return reservas.map(r => {
    const c = porId.get(r.clienteId)
    const fin = r.salida ?? r.fecha ?? ''
    const termino = r.estado === 'completada' || (r.estado === 'confirmada' && (fin < hoy || (fin === hoy && (r.salida ? true : (r.fin ?? 0) <= ahora))))
    return { id: r.id, clienteId: r.clienteId, nombre: c?.nombre ?? '—', telefono: c?.telefono ?? '', fecha: fechaDeReserva(r), noches: r.entrada && r.salida ? diasEntre(r.entrada, r.salida) : 0, que: r.noVino ? 'falto' : termino ? 'vino' : 'nada' }
  })
}
/** Lo de antes (que el panel no carga) con lo que el panel tiene al día, que manda. */
export const unirVisitas = (historial: Visita[], actuales: Visita[]): Visita[] => [...new Map([...historial, ...actuales].map(v => [v.id, v])).values()]

/** Los últimos diez números: "3757 55-0101" y "+54 9 3757 550101" son el mismo. null si es muy corto para comparar. */
export function telefonoComparable(t: string): string | null {
  const n = t.replace(/\D/g, '')
  return n.length >= 8 ? n.slice(-10) : null
}

export interface Persona {
  /** Su cliente más reciente. */
  id: string
  /** Todas las fichas de cliente con su teléfono. */
  ids: string[]
  nombre: string
  telefono: string
  /** Las faltas que pesan: dentro de los meses de la regla y sin perdonar. La más nueva primero. */
  faltas: Visita[]
  fichas: Registro<'ficha'>[]
  /** Lo bloqueó el dueño. */
  bloqueado: boolean
  /** No puede reservar por el sitio: bloqueado, o llegó al tope de faltas. */
  frenado: boolean
  /** Lo que juntó y no gastó, en visitas o noches. */
  junto: number
  /** Cuántos premios tiene listos, y cuánto lleva para el siguiente. */
  premios: number
  lleva: number
  /** De qué visitas sale lo juntado, la más vieja primero. */
  saldo: { reservaId: string; cantidad: number }[]
}

/** Si el premio se gastó de verdad: el de una reserva cancelada vuelve; el de quien no vino, se perdió. */
export const premioEnPie = (p: Registro<'premio'>, reservas: Reserva[]) => { const r = reservas.find(x => x.id === p.reservaId); return !r || r.estado !== 'cancelada' || !!r.noVino }

/** Todas las personas que alguna vez reservaron, con lo que juntaron y lo que faltaron. */
export function personasDe(n: Pick<NegocioAlquiler, 'tipo' | 'fidelidad' | 'faltas'>, visitas: Visita[], registros: Registro[], reservas: Reserva[], hoy: ISO): Persona[] {
  const fid = fidelidadDe(n), fal = faltasDe(n)
  const premios = deTipo(registros, 'premio').filter(p => premioEnPie(p, reservas))
  const gastado = new Map<string, number>()
  for (const p of premios) for (const u of p.datos.usos) gastado.set(u.reservaId, (gastado.get(u.reservaId) ?? 0) + u.cantidad)
  const conPremio = new Set(premios.map(p => p.reservaId))
  const fichas = deTipo(registros, 'ficha')
  const valeDesde = sumarMeses(hoy, -fid.meses), pesaDesde = sumarMeses(hoy, -fal.meses)

  const grupos: Visita[][] = []
  const porClave = new Map<string, Visita[]>()
  for (const v of [...visitas].sort((a, b) => b.fecha.localeCompare(a.fecha) || a.id.localeCompare(b.id))) {
    const tel = telefonoComparable(v.telefono)
    const claves = [`c:${v.clienteId}`, ...(tel ? [`t:${tel}`] : [])]
    let g = claves.map(k => porClave.get(k)).find(Boolean)
    if (!g) { g = []; grupos.push(g) }
    g.push(v)
    for (const k of claves) if (!porClave.has(k)) porClave.set(k, g)
  }
  return grupos.map(suyas => {
    const ids = [...new Set(suyas.map(v => v.clienteId))]
    const tel = telefonoComparable(suyas[0].telefono)
    const susFichas = fichas.filter(f => ids.includes(f.datos.clienteId) || (tel !== null && telefonoComparable(f.datos.telefono) === tel))
    const perdonadas = new Set(susFichas.flatMap(f => f.datos.perdonadas))
    const faltas = suyas.filter(v => v.que === 'falto' && v.fecha >= pesaDesde && !perdonadas.has(v.id))
    const bloqueado = susFichas.some(f => f.datos.bloqueado)
    const saldo = suyas.filter(v => v.que === 'vino' && v.fecha >= valeDesde && !conPremio.has(v.id))
      .map(v => ({ reservaId: v.id, cantidad: (fid.cuenta === 'noches' ? v.noches : 1) - (gastado.get(v.id) ?? 0) })).filter(x => x.cantidad > 0).reverse()
    const junto = saldo.reduce((s, x) => s + x.cantidad, 0)
    return {
      id: suyas[0].clienteId, ids, nombre: suyas[0].nombre, telefono: suyas[0].telefono, faltas, fichas: susFichas, bloqueado,
      frenado: bloqueado || (fal.tope > 0 && faltas.length >= fal.tope), junto, premios: Math.floor(junto / fid.cada), lleva: junto % fid.cada, saldo,
    }
  })
}
export const personaDe = (personas: Persona[], clienteId: string) => personas.find(p => p.ids.includes(clienteId))
/** Quien reserva por el sitio, por su teléfono: si está frenado. */
export const frenadoPorTelefono = (personas: Persona[], telefono: string) => { const t = telefonoComparable(telefono); return t !== null && personas.some(p => p.frenado && telefonoComparable(p.telefono) === t) }
export const MENSAJE_FRENADO = 'No pudimos tomar tu reserva por internet: escribile al negocio y lo coordinan.'

// ─── El premio ───────────────────────────────────────────────────────────────
/** Con qué visitas se paga un premio: las más viejas primero, que son las que antes se vencen. */
export function usosDelPremio(saldo: Persona['saldo'], cada: number): DatosDe['premio']['usos'] {
  const usos: DatosDe['premio']['usos'] = []
  let falta = cada
  for (const x of saldo) {
    if (falta === 0) break
    const cantidad = Math.min(falta, x.cantidad)
    usos.push({ reservaId: x.reservaId, cantidad })
    falta -= cantidad
  }
  return falta === 0 ? usos : []
}

/** Cuánto baja esa reserva: el valor de un turno o de una noche (sin extras ni limpieza), o el porcentaje del total. */
export function valorDelPremio(regla: ReglaDeFidelidad, n: Pick<NegocioAlquiler, 'extras' | 'propiedades' | 'duracionMin'>, r: Reserva): number {
  if (regla.premio === 'descuento') return Math.round((r.total * regla.pct) / 100)
  const aparte = r.entrada ? n.propiedades.find(p => p.id === r.unidadId)?.tarifa.limpieza ?? 0 : n.extras.filter(e => r.extras.includes(e.id)).reduce((s, e) => s + e.precio, 0)
  const partes = r.entrada && r.salida ? diasEntre(r.entrada, r.salida) : ((r.fin ?? 0) - (r.inicio ?? 0)) / (n.duracionMin || 60)
  return Math.round(Math.max(0, r.total - aparte) / Math.max(1, partes))
}
/** Lo que se descuenta de verdad: nunca más de lo que falta pagar (con una seña ya puesta, el premio puede no entrar entero). */
export const rebajaDe = (regla: ReglaDeFidelidad, n: Parameters<typeof valorDelPremio>[1], r: Reserva): number => Math.min(Math.max(0, r.total - pagadoDe(r)), valorDelPremio(regla, n, r))

export const premioTxt = (regla: ReglaDeFidelidad, tipo: NegocioAlquiler['tipo']) => (regla.premio === 'descuento' ? `${regla.pct}% de descuento` : tipo === 'estadia' ? 'una noche gratis' : 'un turno gratis')
export const unidadesTxt = (regla: ReglaDeFidelidad, k: number) => (regla.cuenta === 'noches' ? (k === 1 ? '1 noche' : `${k} noches`) : k === 1 ? '1 visita' : `${k} visitas`)
