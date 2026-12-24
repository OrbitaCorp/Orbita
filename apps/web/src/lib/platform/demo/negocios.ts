// ─── Los negocios de la demostración, con la forma que devuelve la API ───────
//
// Cada función de acá arma lo mismo que un endpoint de /platform (los tipos son
// los de lib/platform/api.ts, y el comentario de cada una dice qué endpoint
// copia) a partir de los negocios de ejemplo de ./datos.ts. Todas reciben
// `ahora`: las fechas se calculan al contestar, nunca están escritas.
//
// Los números no se inventan en cada función: salen todos de la misma cuenta
// (`movimientoDelDia`), así el resumen, la lista, la ficha y sus gráficos dicen
// lo mismo. "Últimos 30 días" de la ficha es la suma de los 30 puntos del
// gráfico, y los ingresos del resumen son los cobros que figuran en cada ficha.

import type {
  BusinessDetail, BusinessList, BusinessProductRow, BusinessReviewRow, BusinessRow, BusinessSeriesPoint, GoogleResumen,
  GrowthPoint, ModuloNegocio, Overview, RevenuePoint, SubscriptionListRow,
} from '../api'
import { entero, plano } from './comun'
import { EQUIPO_DE_EJEMPLO, NEGOCIOS_DE_EJEMPLO, type NegocioDeEjemplo, type SuscripcionDeEjemplo } from './datos'

const HORA = 3_600_000
const DIA = 24 * HORA
/** Días entre un cobro de la suscripción y el siguiente. */
const CICLO = 30
/** La API acepta hasta un año en las series; los gráficos piden 7, 30, 90 o 180 días. */
const MAX_DIAS = 366

const hace = (ahora: Date, ms: number): string => new Date(ahora.getTime() - ms).toISOString()
const haceDias = (ahora: Date, dias: number): string => hace(ahora, dias * DIA)
const enDias = (ahora: Date, dias: number): string => hace(ahora, -dias * DIA)
const haceHoras = (ahora: Date, horas: number | null): string | null => (horas === null ? null : hace(ahora, horas * HORA))

const SEMILLA = new Map(NEGOCIOS_DE_EJEMPLO.map((n, i) => [n.id, i + 1]))
const REALES = NEGOCIOS_DE_EJEMPLO.filter((n) => !n.dePrueba)
const DE_PRUEBA = NEGOCIOS_DE_EJEMPLO.filter((n) => n.dePrueba)

export const negocioDeEjemplo = (id: string): NegocioDeEjemplo | undefined => NEGOCIOS_DE_EJEMPLO.find((n) => n.id === id)

// ─── El movimiento de cada día ──────────────────────────────────────────────

// Un número entre 0 y 1 que depende solo de sus tres entradas. No es azar de
// verdad, y por eso sirve: el mismo negocio, el mismo "hace cuántos días" y el
// mismo canal dan siempre lo mismo, en todas las pantallas y en las pruebas.
function azar(semilla: number, dia: number, canal: number): number {
  let h = Math.imul(semilla + 1, 374761393) ^ Math.imul(dia + 1, 668265263) ^ Math.imul(canal + 1, 2246822519)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// Cuántos hubo un día si en promedio hay `tasa`: entre 0,45 y 1,55 veces la
// tasa, que en promedio da la tasa. La parte decimal se resuelve con una moneda
// cargada: 0,4 pedidos por día son un pedido dos días de cada cinco, no cero
// para siempre.
function cuantos(tasa: number, a: number, b: number): number {
  const esperado = tasa * (0.45 + 1.1 * a)
  return Math.floor(esperado) + (b < esperado % 1 ? 1 : 0)
}

type Movimiento = { pedidos: number; ventas: number; clientes: number }
const NADA: Movimiento = { pedidos: 0, ventas: 0, clientes: 0 }

/** Lo que pasó en el negocio hace `haceCuanto` días. */
function movimientoDelDia(n: NegocioDeEjemplo, haceCuanto: number): Movimiento {
  // Antes del alta no existía, en borrador todavía no abrió y pausado dejó de moverse.
  if (haceCuanto > n.creadoHace || n.estado === 'draft' || haceCuanto < (n.ritmo.hasta ?? 0)) return NADA
  const semilla = SEMILLA.get(n.id) ?? 0
  // Turnos, Gimnasio y Alquileres no tienen pedidos: lo que suman son clientes (los que reservan).
  if (n.modulo !== 'TIENDA') return { pedidos: 0, ventas: 0, clientes: cuantos(n.ritmo.clientes, azar(semilla, haceCuanto, 3), azar(semilla, haceCuanto, 4)) }
  const pedidos = cuantos(n.ritmo.pedidos, azar(semilla, haceCuanto, 0), azar(semilla, haceCuanto, 1))
  if (pedidos === 0) return NADA
  const ventas = Math.round((pedidos * n.ritmo.ticket * (0.7 + 0.6 * azar(semilla, haceCuanto, 2))) / 100) * 100
  // No todo el que compra es nuevo: algo más de la mitad.
  const clientes = Math.min(pedidos, cuantos(pedidos * 0.55, 0.5, azar(semilla, haceCuanto, 3)))
  return { pedidos, ventas, clientes }
}

type Totales = Movimiento & { pedidos30: number; ventas30: number; clientes30: number }

// Los totales de un negocio no dependen del día en que se miran (el movimiento
// se cuenta por "hace cuántos días"), así que se suman una sola vez.
const totalesCalculados = new Map<string, Totales>()

function totalesDe(n: NegocioDeEjemplo): Totales {
  const listos = totalesCalculados.get(n.id)
  if (listos) return listos
  const t: Totales = { pedidos: 0, ventas: 0, clientes: 0, pedidos30: 0, ventas30: 0, clientes30: 0 }
  for (let d = 0; d <= n.creadoHace; d++) {
    const m = movimientoDelDia(n, d)
    t.pedidos += m.pedidos
    t.ventas += m.ventas
    t.clientes += m.clientes
    if (d < 30) {
      t.pedidos30 += m.pedidos
      t.ventas30 += m.ventas
      t.clientes30 += m.clientes
    }
  }
  totalesCalculados.set(n.id, t)
  return t
}

// ─── La suscripción ─────────────────────────────────────────────────────────

type Cobro = { hace: number; aprobado: boolean }

/** Los cobros de una suscripción paga, del más nuevo al más viejo: uno cada 30 días desde el primero. */
function cobrosDe(s: Extract<SuscripcionDeEjemplo, { origen: 'PAID' }>): Cobro[] {
  const cobros: Cobro[] = []
  for (let d = s.desdeHace % CICLO; d <= s.desdeHace; d += CICLO) cobros.push({ hace: d, aprobado: cobros.length >= (s.fallidos ?? 0) })
  return cobros
}

type SuscripcionArmada = NonNullable<BusinessDetail['subscription']>

function suscripcionDe(n: NegocioDeEjemplo, ahora: Date): SuscripcionArmada | null {
  const s = n.suscripcion
  if (!s) return null
  if (s.origen === 'COMP') {
    const quien = EQUIPO_DE_EJEMPLO[s.por]
    return {
      status: s.estado,
      plan: 'standard',
      turnosPlan: null,
      turnosAvanzado: false,
      origin: 'COMP',
      amount: 0,
      currency: 'ARS',
      currentPeriodStart: haceDias(ahora, s.cedidaHace),
      currentPeriodEnd: enDias(ahora, s.venceEn),
      grantReason: s.motivo,
      grantedBy: { name: quien.name, email: quien.email },
      payments: [],
    }
  }
  const cobros = cobrosDe(s)
  // El período vigente es el del último cobro que entró: si el de este mes falló, ya está vencido.
  const ultimo = cobros.find((c) => c.aprobado) ?? cobros[cobros.length - 1]
  return {
    status: s.estado,
    plan: 'starter',
    turnosPlan: s.turnos?.plan ?? null,
    turnosAvanzado: s.turnos?.avanzado ?? false,
    origin: 'PAID',
    amount: s.monto,
    currency: 'ARS',
    currentPeriodStart: haceDias(ahora, ultimo.hace),
    currentPeriodEnd: haceDias(ahora, ultimo.hace - CICLO),
    grantReason: null,
    grantedBy: null,
    // La ficha muestra los últimos; la API manda hasta 12.
    payments: cobros.slice(0, 12).map((c, i) => ({
      id: `${n.id}-cobro-${cobros.length - i}`,
      amount: s.monto,
      status: c.aprobado ? 'APPROVED' : 'FAILED',
      periodStart: haceDias(ahora, c.hace),
      periodEnd: haceDias(ahora, c.hace - CICLO),
      paidAt: c.aprobado ? haceDias(ahora, c.hace) : null,
      failedReason: c.aprobado ? null : 'La tarjeta rechazó el cobro',
    })),
  }
}

// ─── GET /platform/overview ─────────────────────────────────────────────────

/** Cuántos hay de cada cosa: {clave: cantidad}, que es como la API manda los repartos. */
function contar<T>(items: T[], clave: (x: T) => string): Record<string, number> {
  const cuenta: Record<string, number> = {}
  for (const x of items) cuenta[clave(x)] = (cuenta[clave(x)] ?? 0) + 1
  return cuenta
}

/** Los de prueba van aparte: no entran en ninguna cifra salvo `test`, igual que en la API. */
export function resumenDePlataforma(ahora: Date): Overview {
  const conSuscripcion = REALES.filter((n) => n.suscripcion)
  const conDominio = REALES.filter((n) => n.dominio)
  return {
    businesses: {
      total: REALES.length,
      active: REALES.filter((n) => n.estado === 'active').length,
      paused: REALES.filter((n) => n.estado === 'paused').length,
      draft: REALES.filter((n) => n.estado === 'draft').length,
      newLast30Days: REALES.filter((n) => n.creadoHace < 30).length,
      test: DE_PRUEBA.length,
      byMode: contar(REALES, (n) => n.modo),
      byIndustry: Object.entries(contar(REALES, (n) => n.rubro))
        .map(([industry, count]) => ({ industry, count }))
        .sort((a, b) => b.count - a.count || a.industry.localeCompare(b.industry, 'es')),
    },
    subscriptions: {
      byStatus: contar(conSuscripcion, (n) => n.suscripcion!.estado),
      byOrigin: contar(conSuscripcion, (n) => n.suscripcion!.origen),
      // Lo que entra por mes: las pagas que están al día.
      mrr: REALES.reduce((suma, n) => suma + (n.suscripcion?.origen === 'PAID' && n.suscripcion.estado === 'ACTIVE' ? n.suscripcion.monto : 0), 0),
      currency: 'ARS',
    },
    domains: {
      subdomainsInUse: REALES.length,
      customBySource: contar(conDominio, (n) => n.dominio!.origen),
      expiringSoon: conDominio.filter((n) => n.dominio!.origen === 'PURCHASED' && n.dominio!.venceEn !== null && n.dominio!.venceEn <= 30).length,
    },
    generatedAt: ahora.toISOString(),
  }
}

// ─── GET /platform/businesses ───────────────────────────────────────────────

function filaDeNegocio(n: NegocioDeEjemplo, ahora: Date): BusinessRow {
  const sub = suscripcionDe(n, ahora)
  const t = totalesDe(n)
  return {
    id: n.id,
    name: n.nombre,
    esPrueba: !!n.dePrueba,
    modulo: n.modulo,
    subdomain: n.subdominio,
    industry: n.rubro,
    mode: n.modo,
    status: n.estado,
    createdAt: haceDias(ahora, n.creadoHace),
    owner: { name: n.propietario.nombre, email: n.propietario.email, lastAccessAt: haceHoras(ahora, n.propietario.ultimoAccesoHaceHoras) },
    subscription: sub ? { status: sub.status, plan: sub.plan, origin: sub.origin, amount: sub.amount, currentPeriodEnd: sub.currentPeriodEnd } : null,
    customDomain: n.dominio?.dominio ?? null,
    counts: { products: n.catalogo.length, orders: t.pedidos, customers: t.clientes },
  }
}

/** Los mismos filtros que la lista de verdad: buscador, tipo (reales o de prueba), módulo, estado, modo y suscripción. */
export function listaDeNegocios(q: URLSearchParams, ahora: Date): BusinessList {
  const tipo = q.get('tipo') ?? 'reales'
  const delTipo = tipo === 'reales' ? REALES : tipo === 'pruebas' ? DE_PRUEBA : NEGOCIOS_DE_EJEMPLO
  const buscado = plano(q.get('search') ?? '').trim()
  const estado = q.get('status')
  const modo = q.get('mode')
  const suscripcion = q.get('subscription')
  const modulo = q.get('modulo')

  const filtrados = delTipo
    .filter((n) => !buscado || [n.nombre, n.subdominio, n.rubro].some((campo) => plano(campo).includes(buscado)))
    .filter((n) => !estado || n.estado === estado)
    .filter((n) => !modo || n.modo === modo)
    .filter((n) => !suscripcion || (suscripcion === 'NONE' ? !n.suscripcion : n.suscripcion?.estado === suscripcion))
    .filter((n) => !modulo || n.modulo === modulo)
    // Los más nuevos primero.
    .sort((a, b) => a.creadoHace - b.creadoHace)

  const page = entero(q.get('page'), 1, 10_000)
  const limit = entero(q.get('limit'), 20, 100)
  const deModulo = (m: ModuloNegocio) => delTipo.filter((n) => n.modulo === m).length
  return {
    data: filtrados.slice((page - 1) * limit, page * limit).map((n) => filaDeNegocio(n, ahora)),
    total: filtrados.length,
    page,
    limit,
    tipos: { reales: REALES.length, pruebas: DE_PRUEBA.length },
    // Dentro del tipo elegido, sin el buscador. POS todavía no existe como módulo.
    modulos: { TIENDA: deModulo('TIENDA'), TURNOS: deModulo('TURNOS'), ALQUILERES: deModulo('ALQUILERES'), GIMNASIO: deModulo('GIMNASIO'), POS: 0 },
  }
}

// ─── GET /platform/businesses/:id ───────────────────────────────────────────

export function fichaDeNegocio(id: string, ahora: Date): BusinessDetail | null {
  const n = negocioDeEjemplo(id)
  if (!n) return null
  const t = totalesDe(n)
  const s = n.suscripcion

  // Lo que hizo el equipo: sus movimientos y, si tiene cortesía, quién se la cedió.
  const actividad: (BusinessDetail['activity'][number] & { hace: number })[] = (n.movimientos ?? []).map((m) => ({
    action: m.accion,
    details: m.detalle ? { ...m.detalle } : null,
    admin: { name: EQUIPO_DE_EJEMPLO[m.por].name, email: EQUIPO_DE_EJEMPLO[m.por].email },
    createdAt: haceDias(ahora, m.hace),
    hace: m.hace,
  }))
  if (s?.origen === 'COMP') {
    actividad.push({
      action: 'grant_comp',
      details: { grantReason: s.motivo, currentPeriodEnd: enDias(ahora, s.venceEn) },
      admin: { name: EQUIPO_DE_EJEMPLO[s.por].name, email: EQUIPO_DE_EJEMPLO[s.por].email },
      createdAt: haceDias(ahora, s.cedidaHace),
      hace: s.cedidaHace,
    })
  }

  return {
    id: n.id,
    name: n.nombre,
    industry: n.rubro,
    subrubros: [...n.subrubros],
    description: n.descripcion,
    subdomain: n.subdominio,
    mode: n.modo,
    status: n.estado,
    hiddenFromSearch: !!n.oculto,
    hiddenFromSearchReason: n.oculto?.motivo ?? null,
    isTest: !!n.dePrueba,
    isDemo: false,
    createdAt: haceDias(ahora, n.creadoHace),
    team: [
      { ...n.propietario, rol: 'owner' },
      ...(n.equipo ?? []),
    ].map((m, i) => ({
      id: `${n.id}-m${i + 1}`,
      name: m.nombre,
      email: m.email,
      role: m.rol,
      status: 'ACTIVE',
      lastAccessAt: haceHoras(ahora, m.ultimoAccesoHaceHoras),
      // Quien nunca entró todavía no confirmó su correo.
      emailVerified: m.ultimoAccesoHaceHoras !== null,
    })),
    branches: [{ id: `${n.id}-s1`, name: 'Casa central', isDefault: true }],
    subscription: suscripcionDe(n, ahora),
    customDomains: n.dominio
      ? [{
          domain: n.dominio.dominio,
          source: n.dominio.origen,
          status: n.dominio.estado,
          sslStatus: n.dominio.ssl,
          dnsVerified: n.dominio.estado === 'ACTIVE',
          expiresAt: n.dominio.venceEn === null ? null : enDias(ahora, n.dominio.venceEn),
          autoRenew: n.dominio.origen === 'PURCHASED',
        }]
      : [],
    metrics: {
      products: n.catalogo.length,
      customers: t.clientes,
      orders: t.pedidos,
      salesAllTime: t.ventas,
      ordersLast30Days: t.pedidos30,
      salesLast30Days: t.ventas30,
    },
    activity: actividad
      .sort((a, b) => a.hace - b.hace)
      .map(({ action, details, admin, createdAt }) => ({ action, details, admin, createdAt })),
  }
}

// ─── Series por día ─────────────────────────────────────────────────────────

/** `?days=` como lo lee la API: 30 si falta o no es un número. */
export const diasPedidos = (q: URLSearchParams): number => entero(q.get('days'), 30, MAX_DIAS)

// La fecha de cada punto es la clave del día en UTC (YYYY-MM-DD), del más viejo
// al de hoy: la misma que arma la API (PlatformService.emptyDayBuckets).
const diaDeHace = (ahora: Date, cuanto: number): string => haceDias(ahora, cuanto).slice(0, 10)

/** GET /platform/businesses/:id/series */
export function serieDeNegocio(id: string, dias: number, ahora: Date): { series: BusinessSeriesPoint[] } | null {
  const n = negocioDeEjemplo(id)
  if (!n) return null
  const series: BusinessSeriesPoint[] = []
  for (let d = dias - 1; d >= 0; d--) {
    const m = movimientoDelDia(n, d)
    series.push({ date: diaDeHace(ahora, d), orders: m.pedidos, sales: m.ventas, newCustomers: m.clientes })
  }
  return { series }
}

/** GET /platform/growth-series: negocios nuevos y suscripciones pagas nuevas, por día. */
export function serieDeAltas(dias: number, ahora: Date): { series: GrowthPoint[] } {
  const series: GrowthPoint[] = []
  for (let d = dias - 1; d >= 0; d--) {
    series.push({
      date: diaDeHace(ahora, d),
      businesses: REALES.filter((n) => n.creadoHace === d).length,
      subscriptions: REALES.filter((n) => n.suscripcion?.origen === 'PAID' && n.suscripcion.desdeHace === d).length,
    })
  }
  return { series }
}

/** GET /platform/revenue-series: los cobros aprobados de las suscripciones, por día. */
export function serieDeIngresos(dias: number, ahora: Date): { series: RevenuePoint[] } {
  const porDia = new Map<number, number>()
  for (const n of REALES) {
    const s = n.suscripcion
    if (s?.origen !== 'PAID') continue
    for (const c of cobrosDe(s)) if (c.aprobado) porDia.set(c.hace, (porDia.get(c.hace) ?? 0) + s.monto)
  }
  const series: RevenuePoint[] = []
  for (let d = dias - 1; d >= 0; d--) series.push({ date: diaDeHace(ahora, d), amount: porDia.get(d) ?? 0 })
  return { series }
}

// ─── GET /platform/subscriptions ────────────────────────────────────────────

export function suscripciones(ahora: Date): SubscriptionListRow[] {
  const filas: SubscriptionListRow[] = []
  for (const n of REALES) {
    const sub = suscripcionDe(n, ahora)
    if (!sub) continue
    filas.push({
      businessId: n.id,
      business: { id: n.id, name: n.nombre, subdomain: n.subdominio },
      status: sub.status,
      origin: sub.origin,
      plan: sub.plan,
      amount: sub.amount,
      currency: sub.currency,
      currentPeriodEnd: sub.currentPeriodEnd,
      grantReason: sub.grantReason,
    })
  }
  return filas
}

// ─── Catálogo y reseñas ─────────────────────────────────────────────────────

/** GET /platform/businesses/:id/products */
export function productosDeNegocio(id: string): { data: BusinessProductRow[] } | null {
  const n = negocioDeEjemplo(id)
  if (!n) return null
  return {
    data: n.catalogo.map((p, i) => ({
      id: `${n.id}-p${i + 1}`,
      name: p.nombre,
      categoryName: p.categoria,
      status: p.estado,
      basePrice: p.precio,
      totalStock: p.stock,
    })),
  }
}

/** GET /platform/businesses/:id/reviews */
export function resenasDeNegocio(id: string, ahora: Date): { data: BusinessReviewRow[] } | null {
  const n = negocioDeEjemplo(id)
  if (!n) return null
  return {
    data: n.resenas
      .map((r, i) => ({ r, i }))
      .sort((a, b) => a.r.hace - b.r.hace)
      .map(({ r, i }) => ({
        id: `${n.id}-r${i + 1}`,
        productName: r.producto,
        customerName: r.cliente,
        text: r.texto,
        status: 'VISIBLE',
        isVerified: true,
        createdAt: haceDias(ahora, r.hace),
      })),
  }
}

// ─── GET /platform/businesses/:id/search-console ────────────────────────────
//
// "Cómo te ve Google" de la ficha. Copia los casos de SearchConsoleService
// (apps/api): con dominio propio sin verificar Google no da datos; una tienda
// sin publicar u oculta de los buscadores no tiene portada indexada; el resto
// trae los 28 días que publica Google, con 2 de demora.

const ORBITA = 'orbita.site'
// Qué parte de los clics se lleva cada búsqueda y cada página, de la primera a la última.
const PESOS = [0.34, 0.15, 0.11, 0.08, 0.06]
const PESOS_DE_PAGINA = [0.52, 0.21, 0.12, 0.08]
const slug = (texto: string): string => plano(texto).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function googleDeNegocio(id: string, ahora: Date): GoogleResumen | null {
  const n = negocioDeEjemplo(id)
  if (!n) return null
  const semilla = SEMILLA.get(n.id) ?? 0
  const dom = n.dominio
  // El sitemap sale solo cuando el sitio está publicado y se puede mostrar en buscadores.
  const seOfrece = n.estado !== 'draft' && !n.oculto
  const base: GoogleResumen = {
    configurado: true,
    aviso: null,
    propiedad: null,
    origen: null,
    dominioPropio: dom
      ? { domain: dom.dominio, estado: dom.google, error: null, sitemapEnviadoAt: dom.google === 'VERIFICADO' ? haceDias(ahora, 20) : null }
      : null,
    sitemapSubdominioAt: seOfrece ? haceDias(ahora, Math.max(1, Math.min(n.creadoHace - 2, 34))) : null,
    periodo: null,
    rendimiento: null,
    consultas: [],
    paginas: [],
    inicio: null,
    errores: [],
  }
  if (dom && dom.google !== 'VERIFICADO') {
    return { ...base, origen: `https://${dom.dominio}`, aviso: 'El dominio propio todavía no está verificado en Search Console: hasta entonces Google no devuelve datos.' }
  }

  const origen = dom ? `https://${dom.dominio}` : `https://${n.subdominio}.${ORBITA}`
  const conDatos: GoogleResumen = {
    ...base,
    propiedad: dom ? `${origen}/` : `sc-domain:${ORBITA}`,
    origen,
    periodo: { desde: diaDeHace(ahora, 29), hasta: diaDeHace(ahora, 2) },
  }
  if (!seOfrece) {
    return {
      ...conDatos,
      // Sin publicar, Google ni la conoce. Publicada pero oculta, la visitó y vio que no tiene que mostrarla.
      inicio: n.estado === 'draft'
        ? { veredicto: null, estado: null, ultimoRastreo: null, canonicalGoogle: null, robots: null }
        : { veredicto: 'NEUTRAL', estado: 'Excluida por una etiqueta «noindex»', ultimoRastreo: haceDias(ahora, 3), canonicalGoogle: null, robots: 'ALLOWED' },
    }
  }

  // Cuánto la buscan va con cuánto se mueve: más pedidos o más clientes nuevos, más clics.
  const t = totalesDe(n)
  const clics = Math.round(35 + 55 * azar(semilla, 0, 9) + t.pedidos30 * 2.2 + (n.modulo === 'TIENDA' ? 0 : t.clientes30 * 1.6))
  const impresiones = Math.round(clics * (14 + 10 * azar(semilla, 1, 9)))
  const publicados = n.catalogo.filter((p) => p.estado === 'PUBLISHED')
  // Lo que escribe la gente en Google: el nombre del negocio y después lo que vende o lo que hace.
  const buscadas = [
    n.nombre.toLowerCase(),
    ...(n.modulo === 'TIENDA' ? publicados.slice(0, 4).map((p) => p.nombre.toLowerCase()) : []),
    ...(n.seBusca ? [`${n.seBusca} ${n.modulo === 'TURNOS' ? 'con turno' : 'precios'}`, `${n.seBusca} cerca`] : []),
  ].slice(0, PESOS.length)
  const categorias = [...new Set(publicados.map((p) => p.categoria).filter((c): c is string => !!c))].slice(0, 2)
  const paginas = ['/', ...(n.modulo === 'TIENDA' ? ['/catalogo', ...categorias.map((c) => `/catalogo/${slug(c)}`)] : [])]

  return {
    ...conDatos,
    rendimiento: { clics, impresiones, ctr: clics / impresiones, posicion: Math.round((6 + 9 * azar(semilla, 2, 9)) * 10) / 10 },
    consultas: buscadas.map((consulta, i) => {
      const suyos = Math.max(1, Math.round(clics * PESOS[i]))
      return {
        consulta,
        clics: suyos,
        // Por su nombre aparece primera y casi todos entran; por lo que vende compite con el resto.
        impresiones: Math.round(suyos * (i === 0 ? 2.4 : 16 + 12 * azar(semilla, i, 10))),
        posicion: i === 0 ? 1.2 : Math.round((4 + 14 * azar(semilla, i, 11)) * 10) / 10,
      }
    }),
    paginas: paginas.map((ruta, i) => {
      const suyos = Math.max(1, Math.round(clics * PESOS_DE_PAGINA[i]))
      return { url: `${origen}${ruta}`, clics: suyos, impresiones: Math.round(suyos * (11 + 8 * azar(semilla, i, 12))) }
    }),
    inicio: { veredicto: 'PASS', estado: 'Enviada e indexada', ultimoRastreo: haceDias(ahora, 1 + Math.floor(4 * azar(semilla, 3, 9))), canonicalGoogle: `${origen}/`, robots: 'ALLOWED' },
  }
}
