// Membresías por mes de Turnos (Avanzado → Membresías): la persona paga una vez por mes y los turnos que entran en su
// plan le salen incluidos. Las reglas las aplica la API (apps/api/src/reservas/dominio/membresias-turnos.ts, que es la
// fuente); acá está la lectura de lo guardado, con los mismos límites, y las palabras con que se muestra.
import type { PlanMembresia, Renglon, SituacionMembresia, UsoMembresia } from '@/lib/reservasApi/turnos'
import type { RubroTurnos } from './index'
import type { ServicioBase } from './agenda'

export type { PlanMembresia, Renglon }

export interface ConfigMembresias {
  activa: boolean
  planes: PlanMembresia[]
  /** Días después del vencimiento en los que todavía le vale. */
  gracia: number
  /** Cuántos días antes se avisa. */
  avisoDias: number
  enElSitio: boolean
  /** Cómo se paga, en palabras del negocio. */
  comoPagar: string
  /** Con Mercado Pago conectado, ofrecer también pagarla ahí. Nunca es obligatorio. */
  online: boolean
  /** Sobre qué se calcula la comisión de quien atiende un turno incluido. */
  comision: 'lista' | 'nada'
}

export const MEMBRESIAS_DE_FABRICA: ConfigMembresias = { activa: false, planes: [], gracia: 3, avisoDias: 3, enElSitio: true, comoPagar: '', online: true, comision: 'lista' }

/** Los mismos límites que acepta la API. */
export const LIMITES_MEMBRESIAS = {
  planes: 12, renglones: 8, cantidad: [0, 99], precio: [0, 10_000_000], descuento: [0, 100], gracia: [0, 15], avisoDias: [1, 15], meses: [1, 12], nombre: 60, beneficios: 200, comoPagar: 200,
} as const

/** No va con una consulta médica, un tratamiento dental ni una terapia: se ofrece donde se vuelve seguido por lo mismo. */
const SALUD_CON_MEMBRESIA = ['kinesio', 'podologia', 'nutricion', 'medicina-alternativa']
export const ofreceMembresias = (r: { key: string; familia: string }) => (r.familia !== 'salud' || SALUD_CON_MEMBRESIA.includes(r.key)) && r.key !== 'tatuajes'

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
const entero = (v: unknown, [min, max]: readonly [number, number], def: number) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : def)
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const ids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 60))].slice(0, 200) : [])

function leerPlan(x: unknown): PlanMembresia | null {
  const p = obj(x)
  const nombre = texto(p?.nombre, LIMITES_MEMBRESIAS.nombre)
  if (!p || typeof p.id !== 'string' || !p.id || p.id.length > 60 || !nombre) return null
  const incluye: Renglon[] = []
  for (const r of Array.isArray(p.incluye) ? p.incluye : []) {
    const o = obj(r)
    if (!o || typeof o.id !== 'string' || !o.id || o.id.length > 60 || incluye.some(y => y.id === o.id) || incluye.length >= LIMITES_MEMBRESIAS.renglones) continue
    incluye.push({ id: o.id, servicios: ids(o.servicios), cantidad: entero(o.cantidad, LIMITES_MEMBRESIAS.cantidad, 1) })
  }
  const descuento = entero(p.descuento, LIMITES_MEMBRESIAS.descuento, 0)
  if (!incluye.length && !descuento) return null
  const dias = Array.isArray(p.dias) ? [...new Set(p.dias.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : []
  const desde = entero(p.desde, [0, 1439], -1)
  const hasta = entero(p.hasta, [1, 1440], -1)
  const conHora = desde >= 0 && hasta > desde
  const recursos = ids(p.recursos)
  return {
    id: p.id, nombre, incluye, descuento,
    precio: typeof p.precio === 'number' && Number.isFinite(p.precio) && p.precio >= 0 && p.precio <= LIMITES_MEMBRESIAS.precio[1] ? Math.round(p.precio * 100) / 100 : 0,
    dias: dias.length && dias.length < 7 ? dias : null,
    desde: conHora ? desde : null, hasta: conHora ? hasta : null,
    recursos: recursos.length ? recursos : null,
    seJuntan: p.seJuntan === true,
    beneficios: texto(p.beneficios, LIMITES_MEMBRESIAS.beneficios),
    activo: p.activo !== false,
  }
}

/** Lo guardado, campo por campo: lo que no tiene forma vale lo de fábrica. */
export function leerMembresias(guardado: unknown): ConfigMembresias {
  const m = obj(guardado) ?? {}
  const d = MEMBRESIAS_DE_FABRICA
  const planes: PlanMembresia[] = []
  for (const x of Array.isArray(m.planes) ? m.planes : []) {
    const p = leerPlan(x)
    if (p && !planes.some(y => y.id === p.id) && planes.length < LIMITES_MEMBRESIAS.planes) planes.push(p)
  }
  return {
    activa: m.activa === true, planes,
    gracia: entero(m.gracia, LIMITES_MEMBRESIAS.gracia, d.gracia),
    avisoDias: entero(m.avisoDias, LIMITES_MEMBRESIAS.avisoDias, d.avisoDias),
    enElSitio: m.enElSitio !== false,
    comoPagar: texto(m.comoPagar, LIMITES_MEMBRESIAS.comoPagar),
    online: m.online !== false,
    comision: m.comision === 'nada' ? 'nada' : 'lista',
  }
}

// ─── Armar un plan ───────────────────────────────────────────────────────────

let vuelta = 0
/** Un id corto: `crypto.randomUUID` no existe en un subdominio por http (desarrollo). */
export const idNuevo = () => `m${Date.now().toString(36)}${(vuelta++).toString(36)}`

/** Con qué arranca un plan: cuatro turnos del servicio más común, un poco más barato que pagarlos sueltos. */
export function planNuevo(rubro: RubroTurnos, servicios: Pick<ServicioBase, 'id' | 'nombre' | 'precio'>[], nombre: string): PlanMembresia {
  const base = servicios.find(s => s.precio > 0)
  const precio = base?.precio ?? rubro.servicios.find(s => s.precio > 0)?.precio ?? 10000
  return {
    id: idNuevo(), nombre, precio: Math.round(precio * 4 * 0.85 / 1000) * 1000, incluye: [{ id: idNuevo(), servicios: base ? [base.id] : [], cantidad: 4 }],
    dias: null, desde: null, hasta: null, recursos: null, seJuntan: false, descuento: 0, beneficios: '', activo: true,
  }
}

/** Qué le falta para poder guardarse, o null. */
export function faltaEn(p: PlanMembresia): string | null {
  if (!p.nombre.trim()) return 'A un plan le falta el nombre.'
  if (!p.precio) return `Falta el precio de “${p.nombre}”.`
  if (!p.incluye.length && !p.descuento) return `“${p.nombre}” no incluye nada: sumale un servicio o un descuento.`
  if (p.dias && !p.dias.length) return `Elegí qué días vale “${p.nombre}”.`
  if (p.recursos && !p.recursos.length) return `Elegí con quién vale “${p.nombre}”.`
  if (p.desde !== null && p.hasta !== null && p.hasta <= p.desde) return `En “${p.nombre}”, la hora de fin tiene que ser después de la de inicio.`
  return null
}

// ─── Con palabras ────────────────────────────────────────────────────────────

const lista = (l: string[], y = 'y') => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} ${y} ${l[l.length - 1]}`)
type ConNombre = { id: string; nombre: string }
const hora = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** De qué es un renglón: "Corte", "Corte o Barba", "Cualquier servicio". Uno borrado no se nombra. */
export function deQueEs(servicios: string[], todos: ConNombre[]): string {
  if (!servicios.length) return 'Cualquier servicio'
  return lista(servicios.map(id => todos.find(s => s.id === id)?.nombre).filter((n): n is string => !!n), 'o') || 'Un servicio que ya no está'
}
export const vecesTxt = (n: number) => (n === 0 ? 'sin límite' : `${n} por mes`)

const DIAS = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados']
/** Lo que además hay que saber del plan, un dato por renglón. */
export function letraChica(p: Pick<PlanMembresia, 'dias' | 'desde' | 'hasta' | 'recursos' | 'seJuntan' | 'descuento' | 'beneficios'>, recursos: ConNombre[]): string[] {
  const seguidos = p.dias && p.dias.length > 2 && p.dias[0] > 0 && p.dias.every((d, i) => i === 0 || d === p.dias![i - 1] + 1)
  const dias = !p.dias?.length ? '' : seguidos ? `de ${DIAS[p.dias[0]]} a ${DIAS[p.dias[p.dias.length - 1]]}` : `los ${lista([...p.dias].sort((a, b) => (a || 7) - (b || 7)).map(d => DIAS[d]))}`
  const horas = p.desde !== null && p.hasta !== null ? `de ${hora(p.desde)} a ${hora(p.hasta)}` : ''
  const con = p.recursos?.length ? lista(p.recursos.map(id => recursos.find(r => r.id === id)?.nombre).filter((n): n is string => !!n), 'o') : ''
  return [
    dias || horas ? `Vale ${[dias, horas].filter(Boolean).join(', ')}` : '',
    con ? `Con ${con}` : '',
    p.seJuntan ? 'Lo que no usás pasa al mes siguiente' : '',
    p.descuento ? `${p.descuento}% menos en lo demás` : '',
    p.beneficios,
  ].filter(Boolean)
}

/** "Te quedan 2", para quien la tiene (o "Le quedan 2", en el panel). */
export const quedanTxt = (u: Pick<UsoMembresia, 'quedan'>, a: 'Te' | 'Le' = 'Te') =>
  u.quedan === null ? 'Sin límite' : u.quedan === 0 ? 'Ya no quedan este mes' : `${a} ${u.quedan === 1 ? 'queda' : 'quedan'} ${u.quedan}`

export const SITUACION_TXT: Record<SituacionMembresia, string> = {
  SIN_PAGAR: 'Falta el primer pago', AL_DIA: 'Al día', POR_VENCER: 'Por vencer', EN_GRACIA: 'Venció, todavía le vale', VENCIDA: 'Vencida', PAUSADA: 'En pausa', CANCELADA: 'Dada de baja',
}
/** Las que hay que mirar: van primero en la lista. */
const ORDEN: SituacionMembresia[] = ['VENCIDA', 'EN_GRACIA', 'POR_VENCER', 'SIN_PAGAR', 'AL_DIA', 'PAUSADA', 'CANCELADA']
export const porUrgencia = <T extends { situacion: SituacionMembresia; hasta: string | null }>(l: T[]) =>
  [...l].sort((a, b) => ORDEN.indexOf(a.situacion) - ORDEN.indexOf(b.situacion) || (a.hasta ?? '').localeCompare(b.hasta ?? ''))
export const pideCobro = (s: SituacionMembresia) => s === 'VENCIDA' || s === 'EN_GRACIA' || s === 'POR_VENCER' || s === 'SIN_PAGAR'

export const MEDIOS_DE_PAGO = [
  { id: 'transferencia', label: 'Transferencia' }, { id: 'efectivo', label: 'Efectivo' }, { id: 'mercadopago', label: 'Mercado Pago' }, { id: 'tarjeta', label: 'Tarjeta' }, { id: 'otro', label: 'Otro' },
] as const
export type MedioDePago = (typeof MEDIOS_DE_PAGO)[number]['id']
export const medioTxt = (m: string) => MEDIOS_DE_PAGO.find(x => x.id === m)?.label ?? 'Otro'

/** 2027-01-27 → «27/1», con el año si no es el de hoy. */
export function diaCorto(iso: string, hoy = new Date()): string {
  const [a, m, d] = iso.split('-').map(Number)
  return `${d}/${m}${a === hoy.getFullYear() ? '' : `/${String(a).slice(-2)}`}`
}
