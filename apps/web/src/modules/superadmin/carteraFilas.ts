// Lo que la cartera dice de cada negocio y cómo se filtra, sin dibujar nada (eso está en Cartera.tsx). Los datos llegan
// de GET /platform/cartera ya resueltos por la API (apps/api/src/platform/cartera.ts): acá se ponen en palabras.

import type { ArmadoDeNegocio, FilaDeCartera, ModuloNegocio } from '@/lib/platform/api'

// ── Los filtros: las preguntas que se le hacen a la cartera ─────────────────

export type FiltroDeCartera = 'todos' | 'pagan' | 'renovaron' | 'no_renovaron' | 'prueba' | 'cortesia' | 'a_medio_armar'

/** En el orden en que se muestran. */
export const FILTROS_DE_CARTERA: { id: FiltroDeCartera; texto: string }[] = [
  { id: 'todos', texto: 'Todos' },
  { id: 'pagan', texto: 'Pagan' },
  { id: 'renovaron', texto: 'Renovaron' },
  { id: 'no_renovaron', texto: 'No renovaron' },
  { id: 'prueba', texto: 'En prueba' },
  { id: 'cortesia', texto: 'Cortesía' },
  { id: 'a_medio_armar', texto: 'A medio armar' },
]

/** Qué mira cada filtro, para quien se lo pregunte (va al pie de la lista). */
export const QUE_MIRA: Record<FiltroDeCartera, string> = {
  todos: 'Los negocios reales: sin los de prueba del equipo ni la demo.',
  pagan: 'Pagan su plan y están al día.',
  renovaron: 'Pagan y ya les entró más de un cobro: renovaron al menos una vez.',
  no_renovaron: 'Se les terminó el período (pago, prueba o cortesía) y no siguieron: tienen el pago vencido, están suspendidos o se dieron de baja.',
  prueba: 'Están usando la prueba gratis y todavía no les tocó pagar.',
  cortesia: 'Tienen el plan sin cargo, cedido por el equipo.',
  a_medio_armar: 'Crearon el negocio y no lo terminaron: no cargaron nada o no lo publicaron.',
}

/** Las etapas del armado en las que el negocio todavía no está listo para vender. */
const SIN_TERMINAR: ArmadoDeNegocio[] = ['bienvenida', 'sin_productos', 'sin_publicar']

export function entraEn(f: FilaDeCartera, filtro: FiltroDeCartera): boolean {
  const p = f.pago
  const alDia = p?.estado === 'al_dia'
  switch (filtro) {
    case 'todos': return true
    case 'pagan': return alDia && p?.tipo === 'paga'
    case 'renovaron': return alDia && p?.tipo === 'paga' && p.pagos >= 2
    case 'no_renovaron': return !!p && !alDia
    case 'prueba': return alDia && p?.tipo === 'prueba'
    case 'cortesia': return alDia && p?.tipo === 'cortesia'
    case 'a_medio_armar': return SIN_TERMINAR.includes(f.armado)
  }
}

/** Cuántos negocios entran en cada filtro. */
export function cuentasDe(filas: FilaDeCartera[]): Record<FiltroDeCartera, number> {
  const cuentas = Object.fromEntries(FILTROS_DE_CARTERA.map((x) => [x.id, 0])) as Record<FiltroDeCartera, number>
  for (const f of filas) for (const { id } of FILTROS_DE_CARTERA) if (entraEn(f, id)) cuentas[id]++
  return cuentas
}

const sinAcentos = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Por nombre, rubro, dirección web o dueño/a, sin distinguir mayúsculas ni acentos. */
export function coincide(f: FilaDeCartera, busqueda: string): boolean {
  const q = sinAcentos(busqueda.trim())
  if (!q) return true
  return [f.name, f.industry, ...f.subrubros, NOMBRE_DE_MODULO[f.modulo], f.store.subdomain, ...f.store.customDomains, f.owner?.name ?? '', f.owner?.email ?? '']
    .some((t) => sinAcentos(t).includes(q))
}

// ── En palabras ─────────────────────────────────────────────────────────────

export const NOMBRE_DE_MODULO: Record<ModuloNegocio, string> = { TIENDA: 'Tienda', TURNOS: 'Turnos', ALQUILERES: 'Alquileres', GIMNASIO: 'Gimnasio', POS: 'POS' }

/** Los que venden productos. En los demás hay una agenda y reservas. */
const vendeProductos = (m: ModuloNegocio) => m === 'TIENDA' || m === 'POS'

/** Cómo se llama lo que carga cada uno. */
const LO_QUE_CARGA: Record<ModuloNegocio, [uno: string, varios: string]> = {
  TIENDA: ['producto', 'productos'],
  POS: ['producto', 'productos'],
  TURNOS: ['agenda', 'agendas'],
  ALQUILERES: ['espacio', 'espacios'],
  GIMNASIO: ['clase', 'clases'],
}

const veces = (n: number) => (n === 1 ? '1 vez' : `${n} veces`)
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' })

// Los mismos nombres que usa el resto del panel (ui.tsx, PLAN_LABELS) y los de Turnos (planes-turnos.ts en la API).
const PLANES: Record<string, string> = {
  starter: 'Inicial', standard: 'Estándar',
  mensual: 'Mensual', mensualAvanzado: 'Mensual con Avanzado',
  semestral: 'Semestral', semestralAvanzado: 'Semestral con Avanzado',
  anual: 'Anual', anualAvanzado: 'Anual con Avanzado',
}
const PLANES_DE_TURNOS: Record<string, string> = { independiente: 'Independiente', equipo: 'Equipo', centro: 'Centro' }

/** El plan que tiene: el que contrató, o que está en la prueba gratis o con una cortesía. */
export function planDe(f: FilaDeCartera): string {
  if (!f.pago || !f.plan) return 'Sin plan'
  if (f.pago.tipo === 'prueba') return 'Prueba gratis'
  if (f.pago.tipo === 'cortesia') return 'Cortesía'
  const { clave, turnos, turnosAvanzado } = f.plan
  if (f.modulo === 'TURNOS' && turnos) return `Turnos ${PLANES_DE_TURNOS[turnos] ?? turnos}${turnosAvanzado ? ' con Avanzado' : ''}`
  return PLANES[clave] ?? clave
}

export interface PagoEnPalabras {
  /** Cómo está: «Paga», «Suspendida», «Se dio de baja»… En una prueba o una cortesía al día, hasta cuándo llega. */
  estado: string
  /** Lo que completa el estado: si renovó, qué pasó. */
  detalle: string
  /** Hay algo para mirar: ámbar si todavía se puede resolver, rojo si ya se cortó. */
  tono: 'amber' | 'red' | null
}

export function pagoDe(f: FilaDeCartera): PagoEnPalabras {
  const p = f.pago
  if (!p) return { estado: 'Sin plan', detalle: '', tono: null }
  const renovaciones = Math.max(0, p.pagos - 1)
  if (p.estado === 'al_dia') {
    // El plan ya dice «Prueba gratis» o «Cortesía»: acá falta hasta cuándo.
    if (p.tipo !== 'paga') return { estado: `Hasta el ${fecha(p.hasta)}`, detalle: '', tono: null }
    return {
      estado: 'Paga',
      detalle: renovaciones > 0 ? `renovó ${veces(renovaciones)}` : p.vinoDePrueba ? 'venía de la prueba gratis' : 'primer período',
      tono: null,
    }
  }
  if (p.estado === 'vencido') {
    return { estado: 'Pago vencido', detalle: p.tipo === 'prueba' ? 'terminó la prueba' : p.tipo === 'cortesia' ? 'terminó la cortesía' : 'todavía no renovó', tono: 'amber' }
  }
  if (p.estado === 'suspendida') {
    const queHizo = p.tipo === 'prueba' ? 'no pagó al terminar la prueba'
      : p.tipo === 'cortesia' ? 'no siguió al terminar la cortesía'
        : renovaciones > 0 ? `renovó ${veces(renovaciones)} y dejó de pagar`
          : p.pagos === 1 ? 'pagó una vez y no renovó' : 'no renovó'
    return { estado: 'Suspendida', detalle: queHizo, tono: 'red' }
  }
  return { estado: 'Se dio de baja', detalle: p.pagos > 0 ? `pagó ${veces(p.pagos)}` : p.tipo === 'prueba' ? 'estaba en la prueba gratis' : p.tipo === 'cortesia' ? 'tenía una cortesía' : '', tono: 'red' }
}

export interface ArmadoEnPalabras {
  texto: string
  /** Quedó a medio armar o dejó de entrar: es para mirar. */
  ojo: boolean
}

export function armadoDe(f: FilaDeCartera): ArmadoEnPalabras {
  const tienda = vendeProductos(f.modulo)
  switch (f.armado) {
    case 'bienvenida': return { texto: 'Recién creada', ojo: false }
    case 'sin_productos': return { texto: `Sin ${LO_QUE_CARGA[f.modulo][1]}`, ojo: true }
    case 'sin_publicar': return { texto: 'Sin publicar', ojo: true }
    case 'se_enfrio': return { texto: 'Dejó de entrar', ojo: true }
    case 'sin_ventas': return { texto: tienda ? 'Sin ventas todavía' : 'Sin reservas todavía', ojo: false }
    case 'vendiendo': return { texto: tienda ? 'Vendiendo' : 'Con reservas', ojo: false }
  }
}

/** «Entró ayer», «Entró hace 12 días», «Nunca entró»: cuándo fue la última vez que su dueño/a abrió el panel. */
export function ultimoIngreso(iso: string | null, ahora: Date): string {
  if (!iso) return 'Nunca entró al panel'
  const dias = Math.floor((ahora.getTime() - new Date(iso).getTime()) / 86_400_000)
  if (dias <= 0) return 'Entró hoy'
  if (dias === 1) return 'Entró ayer'
  if (dias < 60) return `Entró hace ${dias} días`
  return `Entró hace ${Math.floor(dias / 30)} meses`
}

/** «37 productos», «4 agendas»: lo que tiene cargado, con su nombre. */
export function cargadoDe(f: FilaDeCartera): string {
  const [uno, varios] = LO_QUE_CARGA[f.modulo]
  return `${f.cargado.toLocaleString('es-AR')}\u00a0${f.cargado === 1 ? uno : varios}`
}

/** Si lo lleva una sola persona o un equipo. */
export const equipoDe = (f: FilaDeCartera): string => (f.equipo <= 1 ? 'Una persona' : `Equipo de ${f.equipo}`)

/** Cómo vende: con carrito y cobro, solo mostrando el catálogo, o tomando reservas. */
export function ventaDe(f: FilaDeCartera): { modo: string; local: string | null } {
  return {
    modo: !vendeProductos(f.modulo) ? 'Reservas online' : f.mode === 'SHOWCASE' ? 'Vidriera' : 'Tienda online',
    local: f.localFisico === null ? null : f.localFisico ? 'Con local' : 'Sin local',
  }
}

// ── El contacto ─────────────────────────────────────────────────────────────

const sinArroba = (v: string) => v.replace(/^@/, '')
const esUrl = (v: string) => /^https?:\/\//i.test(v)

export interface CanalDeContacto { nombre: string; texto: string; url: string; principal?: boolean }

/** Por dónde escribirle al negocio: lo que cargó en su tienda, en el orden en que conviene probar. */
export function canalesDe(c: FilaDeCartera['contact']): CanalDeContacto[] {
  const wa = c.whatsapp?.replace(/\D/g, '')
  return [
    wa && { nombre: 'WhatsApp', texto: c.whatsapp!, url: `https://wa.me/${wa}`, principal: true },
    c.instagram && { nombre: 'Instagram', texto: esUrl(c.instagram) ? c.instagram : `@${sinArroba(c.instagram)}`, url: esUrl(c.instagram) ? c.instagram : `https://www.instagram.com/${sinArroba(c.instagram)}` },
    c.email && { nombre: 'Email', texto: c.email, url: `mailto:${c.email}` },
    c.tiktok && { nombre: 'TikTok', texto: esUrl(c.tiktok) ? c.tiktok : `@${sinArroba(c.tiktok)}`, url: esUrl(c.tiktok) ? c.tiktok : `https://www.tiktok.com/@${sinArroba(c.tiktok)}` },
    c.facebook && { nombre: 'Facebook', texto: c.facebook, url: esUrl(c.facebook) ? c.facebook : `https://www.facebook.com/${c.facebook}` },
  ].filter((x): x is CanalDeContacto => !!x)
}
