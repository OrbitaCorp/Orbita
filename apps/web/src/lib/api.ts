// (Fase 1 - Alex) Traigo el "fetch con sesion" que armaron los chicos para el
// login: se encarga solo de mandar el token y de renovarlo cuando se vence.
// Lo usan mis funciones del panel que estan al final de este archivo.
import { origenDeLaVisita } from '@/lib/analytics/origenVisita'
import { authedFetch } from '@/lib/auth/authClient'
import type { MetricasResumen, MetricasFiltros } from '@/modules/ventas/panel/descuentos/types'
import type { GrupoTurnos, PlanTurnos, PreciosTurnos, ResultadosAvanzado } from '@/modules/turnos/datos/planes'

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'

// ─── Sesión de onboarding (localStorage) ───────────────────────────────────
// No hay todavía un manejo de sesión global en el frontend — esto es
// deliberadamente mínimo: guarda lo que el wizard de onboarding necesita para
// seguir autenticado entre pasos/recargas mientras el negocio sigue en
// borrador (isActive: false). Ver PENDIENTES.md.

const TOKEN_KEY = 'orbita_onboarding_token'
const BUSINESS_ID_KEY = 'orbita_onboarding_business_id'
const BRANCH_ID_KEY = 'orbita_onboarding_branch_id'

export function getOnboardingSession() {
  if (typeof window === 'undefined') return null
  const token = localStorage.getItem(TOKEN_KEY)
  const businessId = localStorage.getItem(BUSINESS_ID_KEY)
  const branchId = localStorage.getItem(BRANCH_ID_KEY)
  if (!token || !businessId || !branchId) return null
  return { token, businessId, branchId }
}

export function setOnboardingSession(session: { token: string; businessId: string; branchId: string }) {
  localStorage.setItem(TOKEN_KEY, session.token)
  localStorage.setItem(BUSINESS_ID_KEY, session.businessId)
  localStorage.setItem(BRANCH_ID_KEY, session.branchId)
}

export function clearOnboardingSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(BUSINESS_ID_KEY)
  localStorage.removeItem(BRANCH_ID_KEY)
}

// ─── Fetch wrapper ──────────────────────────────────────────────────────────

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const ERROR_DEL_SERVIDOR = 'Hubo un problema en el servidor. Probá de nuevo en un rato.'
const DEMASIADOS_PEDIDOS = 'Hubo demasiados pedidos seguidos. Esperá un minuto y probá de nuevo.'

// Texto de error para mostrar en pantalla. El `message` de la API es siempre
// uno nuestro (HttpException controlada); un error NO controlado del servidor
// llega sin message — { error: 'INTERNAL_ERROR' } — y el panel mostraba ese
// código tal cual. Ante un 5xx sin mensaje propio, uno genérico (auditoría
// interna 10/09, ítem web.panel.shared).
export function mensajeDeError(status: number, body: unknown): string {
  const b = (body ?? {}) as { message?: unknown; error?: unknown }
  const m = b.message ?? (status >= 500 ? undefined : b.error)
  // El límite de pedidos de la API contesta "ThrottlerException: Too Many Requests", y el panel lo
  // mostraba tal cual (QA de Turnos del 06/12). Un 429 con mensaje propio (el tope diario de fotos,
  // por ejemplo) se respeta.
  if (status === 429 && (typeof m !== 'string' || !m || /ThrottlerException|Too Many Requests/i.test(m))) return DEMASIADOS_PEDIDOS
  if (Array.isArray(m)) return m.join(', ')
  if (typeof m === 'string' && m) return m
  return status >= 500 ? ERROR_DEL_SERVIDOR : `Error ${status}`
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const session = getOnboardingSession()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  }
  if (session?.token) headers['Authorization'] = `Bearer ${session.token}`

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers })
  const isJson = res.headers.get('content-type')?.includes('application/json')
  const body = isJson ? await res.json().catch(() => null) : null

  if (!res.ok) {
    const message = mensajeDeError(res.status, body)
    throw new ApiError(res.status, Array.isArray(message) ? message.join(', ') : message)
  }
  return body as T
}

// ─── Onboarding ─────────────────────────────────────────────────────────────

export type Subrubro = { key: string; icon: string; label: string; descripcion: string; tipo: string }
export type Rubro = { key: string; icon: string; label: string; descripcion: string; categoria: string; disponible: boolean; subrubros: Subrubro[] }
export type Categoria = { key: string; label: string; icon: string }

export function getRubrosCatalog() {
  return request<{ categorias: Categoria[]; rubros: Rubro[] }>('/onboarding/rubros')
}

export async function checkSubdomain(subdomain: string) {
  return request<{ available: boolean; reason?: string }>(
    `/onboarding/check-subdomain?subdomain=${encodeURIComponent(subdomain)}`,
  )
}

export async function checkEmail(email: string) {
  // cuentaExistente: ya tiene un espacio en Órbita y este se le puede sumar con su contraseña de siempre.
  return request<{ available: boolean; reason?: string; cuentaExistente?: boolean }>(
    `/onboarding/check-email?email=${encodeURIComponent(email)}`,
  )
}

/** ¿Es la contraseña de la cuenta que ya tiene ese email? Para sumarle otro espacio desde el alta. */
export async function esLaClaveDeSuCuenta(email: string, password: string) {
  return (await request<{ valida: boolean }>('/auth/cuenta-existente', { method: 'POST', body: JSON.stringify({ email, password }) })).valida
}

// Multipart — no puede pasar por request() porque el navegador necesita
// setear el Content-Type con el boundary correcto, no application/json.
export async function uploadLogo(file: Blob, filename: string) {
  const session = getOnboardingSession()
  const form = new FormData()
  form.append('file', file, filename)
  const res = await fetch(`${API_BASE}/business/storefront-config/logo`, {
    method: 'POST',
    headers: session?.token ? { Authorization: `Bearer ${session.token}` } : {},
    body: form,
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const message = mensajeDeError(res.status, body)
    throw new ApiError(res.status, Array.isArray(message) ? message.join(', ') : message)
  }
  return body as { logoUrl: string }
}

// El logo se guarda en el wizard como data-URI (preview local) — hay que
// convertirlo a Blob recién al subirlo, cuando el pago se aprueba.
export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',')
  const mime = header.match(/data:(.*);base64/)?.[1] ?? 'image/png'
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

export type RegisterBusinessInput = {
  ownerName: string
  email: string
  password: string
  businessName: string
}

export type RegisterBusinessResult = {
  token: string
  business: { id: string; name: string; subdomain: string; mode: string; isActive: boolean }
  branch: { id: string; name: string }
  member: { id: string; name: string; email: string }
}

export function registerBusiness(input: RegisterBusinessInput) {
  return request<RegisterBusinessResult>('/onboarding/register-business', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

// Datos acumulados client-side durante todo el wizard (sin auth todavía — la
// cuenta recién se crea en el último paso). Ver PENDIENTES.md: se decidió no
// pedir cuenta al entrar al onboarding, solo al terminarlo.
export type WizardData = {
  rubro: string
  subrubros: string[]
  nombre: string
  descripcion: string
  telefono: string
  subdominio: string
  modoVenta: 'ecommerce' | 'vidriera' | ''
  direccion: string
  latLng: [number, number]
  operatesPhysical: boolean
  operatesOnline: boolean
  // Credenciales del dueño (paso "Tu cuenta") — NO se crea la cuenta acá.
  // Se retienen client-side hasta que el pago se aprueba en plan.tsx. La
  // contraseña se excluye deliberadamente de la persistencia en localStorage
  // (ver useOnboardingStore.ts, partialize) para no dejarla en texto plano
  // en el navegador más tiempo del necesario.
  ownerName: string
  ownerEmail: string
  ownerPassword: string
  // Preview local del logo (data-URI) — igual que la contraseña, se excluye
  // de la persistencia en localStorage (puede pesar varios MB en base64).
  // Se sube recién si el pago se aprueba, ver plan.tsx.
  logoDataUrl: string
  // Solo el alta de Turnos (rubro "turnos"): la agenda con la que nace el
  // negocio. La API la siembra al crearlo (ver altaTurnos.ts).
  turnos?: AltaTurnos
  // Solo el alta de Traslados (rubro "turismo"): con qué abre su página (ver altaTraslados.ts).
  traslados?: AltaTraslados
}

/** Lo que el alta de Traslados le deja a la API: ver modules/onboarding/alta/altaTraslados.ts. Las fotos son data URL achicadas. */
export interface AltaTraslados {
  destinos: { nombre: string; precio: number; foto?: string }[]
  vehiculos: { nombre: string; pasajeros: number; valijas: number; aire: boolean; foto?: string }[]
  plantilla?: string
  fotoPortada?: string
}

/** Lo que el alta de Turnos le deja a la API: ver modules/onboarding/alta/altaTurnos.ts. */
export interface AltaTurnos {
  rubro: string
  /** Como ReservaConfig.horario: { "0".."6": [[desde, hasta]] } en minutos, 0 = domingo. */
  horario: Record<string, [number, number][]>
  senaPorcentaje: number
  agenda: { tipo: 'PROFESIONAL' | 'ESPACIO'; nombre: string; rol: string; color: string }
  servicios: { nombre: string; duracionMinutos: number; precio: number }[]
  /** Cuántos atienden, como el plan que le corresponde (paso de servicios). En el último paso, pages/onboarding/plan.tsx pone el elegido. */
  plan?: PlanTurnos
  /** Si va a sumar el Avanzado cuando termine la prueba. Lo pone pages/onboarding/plan.tsx. */
  avanzado?: boolean
}

// Crea la cuenta + el negocio recién cuando el pago se aprobó, y de
// inmediato guarda todo lo acumulado durante el wizard (subrubros, negocio,
// ubicación, pagos, equipo) usando el token recién emitido. Si el usuario
// nunca paga, nada de esto se llama — no queda ningún registro en la base
// (ver PENDIENTES.md: "retener los datos hasta que el usuario pague").
// Si algún paso de guardado falla después de crear la cuenta, no se
// revierte — el usuario ya tiene sesión y puede reintentar desde el panel
// (el negocio real ya existe, ver `GET /business`).
export async function completeOnboarding(
  account: RegisterBusinessInput,
  wizard: WizardData,
): Promise<RegisterBusinessResult> {
  const result = await registerBusiness(account)
  setOnboardingSession({ token: result.token, businessId: result.business.id, branchId: result.branch.id })

  // Traslados siempre es por consulta y su dirección es la ciudad base, igual que en el alta paga (confirmAndCreate).
  const traslados = wizard.rubro === 'turismo'
  const tareas: Promise<unknown>[] = [
    updateOnboardingBusiness({
      industry: wizard.rubro,
      subrubros: wizard.subrubros,
      description: wizard.descripcion,
      subdomain: wizard.subdominio || undefined,
      ...(traslados ? { mode: 'SHOWCASE' as const } : wizard.modoVenta ? { mode: wizard.modoVenta === 'vidriera' ? 'SHOWCASE' : 'FULL' } : {}),
      operatesPhysical: wizard.operatesPhysical,
      operatesOnline: wizard.operatesOnline,
    }),
    updateBusinessConfig({
      // El contacto público arranca con el mismo email de la cuenta del
      // dueño (no se pide dos veces en el wizard) — se puede cambiar
      // después desde configuración si el negocio quiere uno distinto.
      email: account.email,
      whatsapp: wizard.telefono || undefined,
      // Métodos de pago: ya no se preguntan en el alta (el paso se sacó del
      // wizard) — mandan los defaults del backend (MP/efectivo/transferencia
      // activos) y el dueño los ajusta en Configuración → Pagos.
    }),
  ]
  if (wizard.operatesPhysical) {
    tareas.push(updateBranch(result.branch.id, {
      address: wizard.direccion || undefined,
      latitude: wizard.latLng[0],
      longitude: wizard.latLng[1],
    }))
  } else if (traslados && wizard.direccion) {
    tareas.push(updateBranch(result.branch.id, { address: wizard.direccion }))
  }
  await Promise.all(tareas)
  // Turnos: la agenda del alta, igual que la siembra el alta paga (confirmAndCreate).
  if (wizard.rubro === 'turnos' && wizard.turnos) {
    await request('/onboarding/turnos', { method: 'POST', body: JSON.stringify(wizard.turnos) })
  }
  if (wizard.rubro === 'pos') await request('/onboarding/pos', { method: 'POST', body: JSON.stringify({ subrubros: wizard.subrubros }) })
  // Traslados: su página, con los destinos y la flota del alta (este atajo no guarda las fotos).
  if (traslados && wizard.traslados) {
    await request('/onboarding/traslados', { method: 'POST', body: JSON.stringify(wizard.traslados) })
  }

  return result
}

export type UpdateOnboardingBusinessInput = Partial<{
  name: string
  industry: string
  description: string
  subdomain: string
  mode: 'FULL' | 'SHOWCASE'
  subrubros: string[]
  teamSize: string
  operatesPhysical: boolean
  operatesOnline: boolean
}>

export function updateOnboardingBusiness(input: UpdateOnboardingBusinessInput) {
  return request('/onboarding/business', { method: 'PUT', body: JSON.stringify(input) })
}

export function getBusiness() {
  return request<{
    id: string; name: string; industry: string; description: string | null
    subdomain: string; mode: string; isActive: boolean; isPaused: boolean
    subrubros: string[]; teamSize: string | null
    operatesPhysical: boolean; operatesOnline: boolean
  }>('/business')
}

export type UpdateBranchInput = Partial<{
  name: string
  address: string
  latitude: number
  longitude: number
  isActive: boolean
}>

export function updateBranch(branchId: string, input: UpdateBranchInput) {
  return request(`/branches/${branchId}`, { method: 'PUT', body: JSON.stringify(input) })
}

export type CheckoutPhoneMode = 'REQUIRED' | 'OPTIONAL' | 'HIDDEN'

export type UpdateBusinessConfigInput = Partial<{
  whatsapp: string
  email: string
  acceptsMercadopago: boolean
  acceptsCash: boolean
  acceptsTransfer: boolean
  acceptsCard: boolean
  acceptsPickup: boolean
  acceptsCoordinateLater: boolean
  transferAlias: string
  transferCbu: string
  transferHolder: string
  transferBank: string
  pickupPaymentMethods: string[]
  // % de descuento por pagar en efectivo (ej: 10 = 10%) — ya existía en el
  // backend/DTO/checkout, faltaba exponerlo acá para poder configurarlo.
  cashDiscountPercent: number
  // RBT-692 — mismo criterio, generalizado a Mercado Pago y "Transferencia"
  // (acceptsTransfer, hoy "Coordinar por WhatsApp" — ver ConfigGeneral.tsx).
  mercadopagoDiscountPercent: number
  transferDiscountPercent: number
  // RBT-691 — alícuota de IVA del negocio (21 / 10.5 / 0), aplicada a todos
  // sus productos. Lista cerrada, no un número libre.
  ivaRate: number
  // Oculta la leyenda de IVA por completo en checkout/detalle, sin perder la
  // alícuota cargada en `ivaRate` (queda guardada por si se reactiva).
  ivaDisabled: boolean
  // (Fase 1 — Config, Alex) Le agrego los campos que la pantalla de Configuración
  // necesita (horario, envíos, redes). Solo suma campos: no cambia nada de lo que ya había.
  scheduleText: string
  // CUIT (con o sin guiones) y razón social para los legales de la tienda; vacío = borrar.
  cuit: string
  legalName: string
  freeShippingFrom: number
  shippingPolicy: string
  // Cartelito "Envíos" de la ficha de producto (ej: "24-72 hs") — antes era
  // un texto fijo en ProductoDetalle.tsx.
  shippingEstimateText: string
  enabledCarriers: string[]
  // Costo de envío por transportista — sin costo general de respaldo, un
  // transportista sin costo acá no calcula envío. Parcial, solo los que el
  // negocio cargó.
  carrierShippingCosts: Record<string, number>
  returnsEnabled: boolean
  returnsCreditNoteEnabled: boolean
  returnsMpRefundEnabled: boolean
  // Cartelito "Cambios" de la ficha de producto (ej: "30 días gratis") —
  // mismo criterio que shippingEstimateText de arriba.
  returnsWindowText: string
  cancellationsEnabled: boolean
  cancellationsCreditNoteEnabled: boolean
  cancellationsMpRefundEnabled: boolean
  instagram: string
  tiktok: string
  facebook: string
  checkoutPhoneMode: CheckoutPhoneMode
}>

export function updateBusinessConfig(input: UpdateBusinessConfigInput) {
  return request('/business/config', { method: 'PUT', body: JSON.stringify(input) })
}

export function getBusinessConfig() {
  return request<{
    whatsapp: string | null; email: string | null; scheduleText: string | null
    cuit: string | null; legalName: string | null
    acceptsMercadopago: boolean; acceptsCash: boolean; acceptsTransfer: boolean
    acceptsCard: boolean; acceptsPickup: boolean; acceptsCoordinateLater: boolean; transferAlias: string | null
    transferCbu: string | null; transferHolder: string | null; transferBank: string | null
    pickupPaymentMethods: string[]
    // Ojo: los montos de plata llegan del backend como texto, no como número.
    freeShippingFrom: string | number | null
    shippingPolicy: string | null
    shippingEstimateText: string | null
    enabledCarriers: string[]
    carrierShippingCosts: Record<string, number>
    returnsEnabled: boolean; returnsCreditNoteEnabled: boolean; returnsMpRefundEnabled: boolean
    returnsWindowText: string | null
    cancellationsEnabled: boolean; cancellationsCreditNoteEnabled: boolean; cancellationsMpRefundEnabled: boolean
    instagram: string | null; tiktok: string | null; facebook: string | null
    checkoutPhoneMode?: CheckoutPhoneMode
  }>('/business/config')
}

export function publishBusiness() {
  return request<{ url: string; published: boolean }>('/business/publish', { method: 'POST' })
}

// ─── Suscripción a Órbita (cobro del plan al dueño) ─────────────────────────
// Es el cobro NEGOCIO → ÓRBITA, no los pagos de los clientes al negocio.
//
// Nada de esto usa la sesión de onboarding: todavía no existe ninguna cuenta
// en este punto del wizard. Los datos viajan tal cual al backend, que los
// guarda en una tabla temporal (PendingSignup) hasta que MP confirme el
// pago — recién ahí se crea Business/Member de verdad (ver
// SubscriptionsService.confirmAndCreate en el backend). Si el pago nunca se
// confirma, no queda ningún rastro en la base más que esa fila temporal, que
// expira sola.

export type PlanKey = 'mensual' | 'semestral' | 'anual' | 'mensualAvanzado' | 'semestralAvanzado' | 'anualAvanzado'

// Lo que se ofrece hoy en el alta: los precios de lista por mes y, si Órbita
// tiene prendida una campaña pública de precio congelado, su precio, cuántos
// meses dura y cuántos lugares quedan. La campaña se administra desde el
// superadmin: la landing y el wizard muestran lo que diga esto, sin montos
// escritos a mano.
export interface OfertaCampania {
  name: string
  priceBase: number
  priceAdvanced: number
  months: number
  maxSlots: number | null
  slotsLeft: number | null
  endsAt: string | null
}
export interface OfertaPublica {
  currency: string
  list: { base: number; avanzado: number }
  // Los seis planes con su precio de lista vigente (se editan desde el
  // superadmin) y cada cuántos meses se cobran.
  plans: Record<PlanKey, { amount: number; months: number }>
  /** Turnos: por mes, según el grupo del rubro y el plan (se editan en Superadmin → Precios). */
  turnos?: PreciosTurnos
  campaign: OfertaCampania | null
}
export function getOfertaPublica() {
  return request<OfertaPublica>('/subscription/offer')
}

// Pide el link de MercadoPago donde el dueño paga su primer mes, mandando
// junto los datos de la cuenta + todo lo completado en el wizard. `plan` es
// la tarjeta elegida: define cuánto se cobra acá y qué plan se activa después
// con débito automático, desde el panel (ver activatePlan más abajo).
export function startPendingCheckout(
  account: RegisterBusinessInput,
  wizard: WizardData,
  plan: PlanKey,
  discountCode?: string,
  /** Empezar con los días gratis, sin pagar ni dar una tarjeta (`plan` queda para cuando termine la prueba). */
  prueba = false,
) {
  // Si aceptó las estadísticas: es para el aviso que le llega al equipo.
  const origen = origenDeLaVisita()
  return request<{ preapprovalId: string; initPoint: string; free: boolean }>('/subscription/checkout', {
    method: 'POST',
    body: JSON.stringify({
      account,
      plan,
      ...(discountCode ? { discountCode } : {}),
      ...(prueba ? { prueba: true } : {}),
      wizard: {
        rubro: wizard.rubro,
        subrubros: wizard.subrubros,
        descripcion: wizard.descripcion,
        telefono: wizard.telefono,
        subdominio: wizard.subdominio,
        modoVenta: wizard.modoVenta,
        direccion: wizard.direccion,
        latitude: wizard.latLng[0],
        longitude: wizard.latLng[1],
        operatesPhysical: wizard.operatesPhysical,
        operatesOnline: wizard.operatesOnline,
        // pagos/transferAlias/teamSize ya no se piden en el wizard: el DTO los
        // tiene opcionales y el backend aplica sus defaults al crear la config.
        logoDataUrl: wizard.logoDataUrl || undefined,
        ...(wizard.rubro === 'turnos' && wizard.turnos ? { turnos: wizard.turnos } : {}),
        ...(wizard.rubro === 'turismo' && wizard.traslados ? { traslados: wizard.traslados } : {}),
        ...(origen ? { origen } : {}),
      },
    }),
  })
}

// Previsualiza un código de descuento antes de mandar al dueño a pagar, para
// mostrarle el precio con descuento en vez de que se entere en MercadoPago.
// `plan` (rediseño "Base"/"Base + Avanzado"): cada tarjeta de alta tiene su
// propio monto, así que el código se calcula contra la que
// esté eligiendo el usuario en ese momento — sin esto, se previsualizaría
// siempre contra la tier base aunque el usuario haya elegido Avanzado.
// `frozenMonths` viene con valor cuando el código es el de una campaña privada
// de precio congelado: `amountFinal` se paga por mes durante esos meses.
export function previewDiscountCode(code: string, plan: PlanKey) {
  return request<{ code: string; percentOff: number; amountBase: number; amountFinal: number; currency: string; frozenMonths?: number | null }>(
    `/subscription/discount/${encodeURIComponent(code)}?plan=${encodeURIComponent(plan)}`,
  )
}

// ─── Panel: Configuración general (Fase 1 — Alex) ───────────────────────────
// Estas funciones son las que usa la pantalla Configuración del panel para leer
// y guardar los datos de verdad del negocio.
//
// Usan la sesión REAL del login (la que armaron los chicos), no la del wizard de
// registro que está más arriba — esa queda solo para el wizard. Cuando estén
// andando los subdominios capaz haya que ajustar cómo se conectan al backend;
// lo dejé anotado en PENDIENTES.md.

// Códigos de error parseables que el backend manda en vez de un mensaje ya
// armado (mismo patrón que ADDON_REQUIRED:<tipo>, ver AddonGuard) — acá se
// traducen UNA sola vez, en el único choke point de todas las llamadas del
// panel, para no tener que repetir el mapeo en cada módulo que podría
// intentar guardar algo con la tienda suspendida.
const MENSAJE_SUBSCRIPTION_SUSPENDED =
  'Tu tienda está pausada por falta de pago — el panel está en modo solo lectura. Activá tu plan en Configuración → Suscripción para volver a editar.'
const MENSAJE_SUBSCRIPTION_CANCELLED =
  'Tu tienda está dada de baja — el panel está en modo solo lectura. Reactivala en Configuración para volver a editar.'

// Ayudante que usan todas las funciones de abajo: hace el pedido al backend con
// la sesión puesta y, si algo falla, arma el error con el mensaje para la pantalla.
async function panelRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await authedFetch(`${API_BASE}${path}`, options)
  const isJson = res.headers.get('content-type')?.includes('application/json')
  const body = isJson ? await res.json().catch(() => null) : null
  if (!res.ok) {
    // Los dos códigos del modo solo lectura se traducen ANTES del mensaje
    // genérico: vienen crudos del backend y mensajeDeError() no los conoce.
    const crudo = body?.message ?? body?.error
    if (crudo === 'SUBSCRIPTION_SUSPENDED') {
      throw new ApiError(res.status, MENSAJE_SUBSCRIPTION_SUSPENDED)
    }
    if (crudo === 'SUBSCRIPTION_CANCELLED') {
      throw new ApiError(res.status, MENSAJE_SUBSCRIPTION_CANCELLED)
    }
    const message = mensajeDeError(res.status, body)
    throw new ApiError(res.status, Array.isArray(message) ? message.join(', ') : message)
  }
  return body as T
}

export function panelGetBusiness() {
  return panelRequest<{
    id: string; name: string; industry: string; description: string | null
    subdomain: string; mode: string; isActive: boolean; isPaused: boolean
    subrubros: string[]; teamSize: string | null
    operatesPhysical: boolean; operatesOnline: boolean
    // Cancelación voluntaria (RBT — ciclo de vida de suscripciones, 2026-09).
    cancelledAt: string | null; scheduledDeletionAt: string | null
  }>('/business')
}

// ── Cancelación voluntaria + ventana de 60 días ─────────────────────────
export function panelCancelBusiness() {
  return panelRequest<{ scheduledDeletionAt: string }>('/subscription/cancel', { method: 'POST' })
}

export function panelReactivateFromCancellation() {
  return panelRequest<void>('/subscription/reactivate-from-cancellation', { method: 'POST' })
}

// ── Tutorial de primeros pasos (Checklist del panel) ──────────────────────
// El shape lo define apps/web/src/modules/ventas/panel/tutoriales/estado.ts;
// null = el negocio nunca lo tocó = arrancar desde cero.
export type TutorialRemoto = {
  variante: string; fase: 'activo' | 'terminado'; paso: number
  hechas: string[]; minimizado: boolean; seccionesVistas: string[]
  // Etapa de la Checklist (1 | 2). Opcional: lo guardado antes de la segunda
  // etapa no lo tiene (ver resolverAlAbrir en estado.ts).
  etapa?: 1 | 2
}

export function panelGetTutorial() {
  // `cumplidas`: ids de tareas que la API deduce como hechas de verdad
  // (hay productos, MP conectado, tienda publicada...). El panel las tilda solo.
  return panelRequest<{ tutorial: TutorialRemoto | null; cumplidas: string[] }>('/business/tutorial')
}

// «Ver tutorial» → Video: los tutoriales con link de YouTube y en qué pantallas del panel se ofrecen (los mismos para
// todas las tiendas; se cargan por el conector de Claude, ver apps/api/src/marketing/videos/tutoriales.service.ts).
export type VideoTutorialRemoto = { titulo: string; youtubeId: string; pantallas: string[] }
export function panelGetVideosTutorial() {
  return panelRequest<{ videos: VideoTutorialRemoto[] }>('/business/tutoriales-video')
}

export function panelSetTutorial(tutorial: TutorialRemoto) {
  return panelRequest<{ tutorial: TutorialRemoto }>('/business/tutorial', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tutorial }),
  })
}

export function panelGetBusinessConfig() {
  return panelRequest<{
    whatsapp: string | null; email: string | null; scheduleText: string | null
    cuit: string | null; legalName: string | null
    acceptsMercadopago: boolean; acceptsCash: boolean; acceptsTransfer: boolean
    acceptsCard: boolean; acceptsPickup: boolean; acceptsCoordinateLater: boolean; transferAlias: string | null
    transferCbu: string | null; transferHolder: string | null; transferBank: string | null
    pickupPaymentMethods: string[]
    cashDiscountPercent: string | number | null
    // RBT-692 — mismo criterio, generalizado a Mercado Pago y "Transferencia".
    mercadopagoDiscountPercent: string | number | null
    transferDiscountPercent: string | number | null
    // RBT-691 — nunca null (default 21 en el backend).
    ivaRate: string | number
    ivaDisabled: boolean
    // Ojo: los montos de plata llegan del backend como texto, no como número.
    freeShippingFrom: string | number | null
    shippingPolicy: string | null
    shippingEstimateText: string | null
    enabledCarriers: string[]
    carrierShippingCosts: Record<string, number>
    returnsEnabled: boolean; returnsCreditNoteEnabled: boolean; returnsMpRefundEnabled: boolean
    returnsWindowText: string | null
    cancellationsEnabled: boolean; cancellationsCreditNoteEnabled: boolean; cancellationsMpRefundEnabled: boolean
    instagram: string | null; tiktok: string | null; facebook: string | null
    checkoutPhoneMode?: CheckoutPhoneMode
  }>('/business/config')
}

export function panelUpdateBusinessConfig(input: UpdateBusinessConfigInput) {
  return panelRequest('/business/config', { method: 'PUT', body: JSON.stringify(input) })
}

// Paquete "Avanzado" (add-on aparte de la suscripción) — el panel lo usa
// para decidir si el módulo "Avanzado" y la pestaña "Suscripción" muestran
// el contenido real o un overlay de upgrade. El gate real de cada endpoint
// vive en el backend (AddonGuard); esto es solo lectura de estado para la UI.
// `flashSaleEnabled` es el interruptor de "Oferta relámpago" de la tarjeta
// de Avanzado: con él en false, Descuentos no ofrece ese tipo.
export function panelGetAddons() {
  return panelRequest<{ advanced: boolean; advancedExpiresAt: string | null; flashSaleEnabled: boolean }>('/business/addons')
}

// Fase 2.1 — Juegos con premio (paquete "Avanzado"). Solo configuración
// todavía: la mecánica jugable en la tienda es Fase 2.2. `type` es un string
// libre (mismo criterio que BusinessAddon) — 'HOOP' (Encestar) es hoy la
// única mecánica real.
export type ApiGame = {
  id: string
  type: string
  name: string | null
  isActive: boolean
  percentPerWin: number
  maxPercent: number
  timeLimitSeconds: number
  // Cuántos tiros en total (acierte o falle cada uno) — campo propio,
  // desacoplado del cálculo de %. Antes se derivaba de maxPercent/
  // percentPerWin y además un solo fallo terminaba todo (bug reportado
  // 2026-08-28: "el juego solo te da un intento").
  maxAttempts: number
  // Temática y forma de aparecer. null = el dibujo original, en ventana al centro.
  theme: string | null
  presentation: string | null
  // Se incrementa cada vez que se reactiva (inactivo → activo) o se le
  // carga una vigencia distinta — así el storefront trata un relanzamiento
  // como campaña nueva de cara al visitante (ver campaignVersion en
  // schema.prisma).
  campaignVersion: number
  // Vigencia opcional ("desde"/"hasta", ISO) — null en ambos = sin límite
  // de fechas, el juego se maneja solo con isActive. Fuera de la ventana,
  // el juego se comporta como inactivo en la tienda aunque isActive siga
  // en true (vence solo, sin que el dueño tenga que apagarlo a mano).
  startDate: string | null
  endDate: string | null
}

export function panelGetGames() {
  return panelRequest<ApiGame[]>('/games')
}

export function panelUpsertGame(type: string, input: { name?: string; isActive: boolean; percentPerWin: number; maxPercent: number; timeLimitSeconds?: number; maxAttempts?: number; startDate?: string; endDate?: string; theme?: string; presentation?: string }) {
  return panelRequest<ApiGame>(`/games/${type}`, { method: 'PUT', body: JSON.stringify(input) })
}

// Reporte de ganadores de un juego — quién ganó, si ya reclamó el premio
// (código real ya creado) o todavía no.
export type ApiGameWinner = {
  id: string
  fecha: string
  cliente: string | null
  email: string | null
  hits: number
  discountPercent: number | null
  status: 'WON' | 'CLAIMED'
  code: string | null
}
export function panelGetGameWinners(type: string) {
  return panelRequest<ApiGameWinner[]>(`/games/${type}/winners`)
}

// Métricas del reporte — "cuánta gente jugó, cuánta no". `abandonaron` son
// sesiones que arrancaron (GameSession creada) pero nunca se terminaron —
// NO incluye a quien vio el modal y lo cerró sin jugar (eso es 100% del
// navegador del visitante, nunca llega al backend).
export type ApiGameMetrics = {
  totalSesiones: number
  jugaron: number
  abandonaron: number
  ganaron: number
  perdieron: number
  reclamaron: number
}
export function panelGetGameMetrics(type: string) {
  return panelRequest<ApiGameMetrics>(`/games/${type}/metrics`)
}

// Botón "mostrar de nuevo a quienes lo cerraron" — relanza SOLO la campaña
// (campaignVersion), sin tocar ninguna otra config del juego.
export function panelRelanzarGame(type: string) {
  return panelRequest<ApiGame>(`/games/${type}/relanzar`, { method: 'PATCH' })
}

// ─── Panel: Modal de anuncios (paquete "Avanzado") ──────────────────────────
// Hermana más simple de Games — un solo modal por negocio, sin mecánica.
// Todo texto libre a propósito (RBT-675): es un anuncio, no algo que el
// checkout ejecute — no se ata a ningún Discount/Cupón real.
export type ApiPromoModal = {
  id: string
  title: string
  message: string | null
  badge: string | null
  code: string | null
  ctaText: string | null
  ctaLink: string | null
  format: string | null
  design: string | null
  imageUrl: string | null
  isActive: boolean
  // Mismo mecanismo que ApiGame.campaignVersion — se incrementa al
  // reactivar, cargar vigencia nueva, o con "Relanzar".
  campaignVersion: number
  startDate: string | null
  endDate: string | null
}

export function panelGetPromoModal() {
  return panelRequest<ApiPromoModal | null>('/promo-modal')
}

export function panelUpsertPromoModal(input: { title: string; message?: string; badge?: string; code?: string; ctaText?: string; ctaLink?: string; isActive: boolean; startDate?: string; endDate?: string; format?: string; design?: string; imageUrl?: string | null }) {
  return panelRequest<ApiPromoModal>('/promo-modal', { method: 'PUT', body: JSON.stringify(input) })
}

// Botón "mostrar de nuevo a quienes lo cerraron" — relanza SOLO la campaña.
export function panelRelanzarPromoModal() {
  return panelRequest<ApiPromoModal>('/promo-modal/relanzar', { method: 'PATCH' })
}

// ─── Panel: 2x1 y 3x2 (paquete "Avanzado", RBT-675) ─────────────────────────
// A diferencia de Modales de anuncios, esto SÍ crea/gestiona Discounts reales
// (BUY_X_PAY_Y) — ver TwoForOneService en el backend. Un negocio puede tener
// VARIAS promos a la vez (2026-09-04 — antes era una sola), de ahí el CRUD
// completo en vez de un solo get/upsert. `alcance` usa los valores del
// backend (PRODUCT/CATEGORY) — el mapeo a los valores en español que usa el
// resto del panel (`producto`/`categoria`, ver AlcanceDescuento en
// descuentos/types) vive en TwoForOneConfig.tsx.
export type ApiTwoForOnePromo = {
  id: string
  isActive: boolean
  llevaCantidad: number
  pagaCantidad: number
  alcance: 'PRODUCT' | 'CATEGORY'
  productIds: string[]
  categoryIds: string[]
}

export type TwoForOneInput = {
  isActive: boolean
  llevaCantidad: number
  pagaCantidad: number
  alcance: 'PRODUCT' | 'CATEGORY'
  productIds?: string[]
  categoryIds?: string[]
}

export function panelListTwoForOne() {
  return panelRequest<ApiTwoForOnePromo[]>('/two-for-one')
}

export function panelCreateTwoForOne(input: TwoForOneInput) {
  return panelRequest<ApiTwoForOnePromo>('/two-for-one', { method: 'POST', body: JSON.stringify(input) })
}

export function panelUpdateTwoForOne(id: string, input: TwoForOneInput) {
  return panelRequest<ApiTwoForOnePromo>(`/two-for-one/${id}`, { method: 'PUT', body: JSON.stringify(input) })
}

// Toggle inline del listado — prende/apaga sin tocar el resto de la config.
export function panelToggleTwoForOne(id: string) {
  return panelRequest<ApiTwoForOnePromo>(`/two-for-one/${id}/toggle`, { method: 'PATCH' })
}

export function panelDeleteTwoForOne(id: string) {
  return panelRequest<{ ok: true }>(`/two-for-one/${id}`, { method: 'DELETE' })
}

// ─── Panel: Prueba social (paquete "Avanzado") ──────────────────────────────
// A diferencia de Modales de anuncios, acá NO hay texto libre: el contenido
// de cada notificación sale siempre de un pedido real de la tienda (nunca se
// inventa una venta) — la única config real es prender/apagar y de qué lado
// aparece. `preview` trae los mismos eventos que vería el storefront, pero
// visibles aunque el toggle todavía esté apagado.
export type ApiSocialProofConfig = { id: string; isActive: boolean; position: 'BOTTOM_LEFT' | 'BOTTOM_RIGHT' }
export type ApiSocialProofEvent = { id: string; firstName: string; lastInitial: string; productName: string; occurredAt: string }

export function panelGetSocialProof() {
  return panelRequest<ApiSocialProofConfig | null>('/social-proof')
}

export function panelUpsertSocialProof(input: { isActive: boolean; position: 'BOTTOM_LEFT' | 'BOTTOM_RIGHT' }) {
  return panelRequest<ApiSocialProofConfig>('/social-proof', { method: 'PUT', body: JSON.stringify(input) })
}

export function panelPreviewSocialProof() {
  return panelRequest<ApiSocialProofEvent[]>('/social-proof/preview')
}

// Píxel de Meta de la tienda (Difusión → Anuncios, paquete Avanzado). Ver apps/api/src/meta-pixel.
export type ApiMetaPixel = {
  tieneAvanzado: boolean
  pixelId: string | null
  conClave: boolean
  claveProbadaAt: string | null
  ultimoEventoEnMeta: string | null
  compras: { avisadas30Dias: number; ultimaAvisadaAt: string | null; ultimoError: { mensaje: string; at: string } | null }
}

export function panelGetMetaPixel() {
  return panelRequest<ApiMetaPixel>('/meta-pixel')
}

export function panelGuardarMetaPixel(pixelId: string) {
  return panelRequest<ApiMetaPixel>('/meta-pixel', { method: 'PUT', body: JSON.stringify({ pixelId }) })
}

export function panelQuitarMetaPixel() {
  return panelRequest<ApiMetaPixel>('/meta-pixel', { method: 'DELETE' })
}

export function panelGuardarClaveMeta(clave: string) {
  return panelRequest<ApiMetaPixel>('/meta-pixel/clave', { method: 'PUT', body: JSON.stringify({ clave }) })
}

export function panelQuitarClaveMeta() {
  return panelRequest<ApiMetaPixel>('/meta-pixel/clave', { method: 'DELETE' })
}

// "Oferta relámpago" (paquete Avanzado, RBT-675). La oferta en sí es un tipo
// del formulario de Descuentos (un descuento con `countdown: true`, ver
// ApiUpsertDiscountInput más abajo). Acá solo el interruptor de la tarjeta de
// Avanzado y "quién la tiene hoy". El endpoint público para la tienda sigue
// en lib/storefront/api.ts.
export type ApiCountdownSettings = {
  enabled: boolean
  // `programada`: todavía no llegó su fecha de inicio (ocupa el lugar, pero
  // la tienda no la muestra hasta entonces).
  actual: { discountId: string; name: string; startDate: string; endDate: string | null; isActive: boolean; programada: boolean } | null
  // La oferta de `actual` ocupa el lugar (activa y sin vencer, programada o
  // corriendo). Con esto en true el interruptor no se puede apagar (la API
  // devuelve 400) y no se puede crear otra.
  vigente: boolean
  // Diseño de la oferta en la portada; queda guardado entre una oferta y otra.
  format?: string | null
  design?: string | null
}

export function panelGetCountdownSettings() {
  return panelRequest<ApiCountdownSettings>('/countdown/settings')
}

export function panelSetCountdownEnabled(enabled: boolean) {
  return panelRequest<ApiCountdownSettings>('/countdown/settings', {
    method: 'PUT',
    body: JSON.stringify({ enabled }),
  })
}


// ─── Panel: Suscripción (plan actual del negocio) ───────────────────────────
// El endpoint YA existía para la facturación mensual (subscriptions.service.ts,
// getForBusiness) — acá solo se consume para mostrar el estado en la pestaña
// nueva de Configuración, no se crea nada del lado del backend para esto.
export type ApiSubscription = {
  id: string
  origin: 'PAID' | 'COMP' | string
  status: string
  plan: string
  // Plan pedido desde Configuración → Suscripción, todavía no aplicado (rige
  // recién en la próxima renovación) — null si no hay ningún cambio pendiente.
  nextPlan: string | null
  // false mientras se cursa el primer período pago del alta (o el período
  // anterior a un cambio de plan): todavía no hay ninguna preapproval real
  // cobrando `plan`. El panel usa esto para ofrecer "activar mi plan" en vez
  // de mostrarlo como si ya estuviera facturando.
  planActive: boolean
  amount: number
  currency: string
  currentPeriodStart: string | null
  currentPeriodEnd: string | null
  gracePeriodDays: number
  grantReason: string | null
  // Precio congelado de una campaña: cuánto paga por mes y cuántos cobros a
  // ese precio le quedan. null si no tiene.
  frozen?: { amount: number; chargesLeft: number; amountBase?: number; amountAdvanced?: number } | null
  // Solo en un negocio de Turnos: su plan, el grupo de su rubro, lo que sale su plan y cada uno de los tres, por mes.
  turnos?: PlanDeTurnosDelNegocio | null
}

export type PlanDeTurnosDelNegocio = {
  plan: PlanTurnos
  grupo: GrupoTurnos
  amount: number
  precios: Record<PlanTurnos, number>
  /** Si contrató el Avanzado (en Centro viene incluido) y cuánto suma por mes. Ausentes con una API anterior. */
  avanzado?: boolean
  precioAvanzado?: number
  /** Lo que suma en cada plan: en Independiente sale menos que en Equipo. */
  preciosAvanzado?: Record<PlanTurnos, number>
  /** Si hoy lo puede usar: contratado, por ser Centro o por estar en la prueba. */
  avanzadoVigente?: boolean
  /** El que rige hoy: en la prueba (y en una cortesía) es Centro, aunque haya elegido otro. */
  vigente?: PlanTurnos | null
  /** Agendas activas y cuentas del equipo (además del dueño), contra lo que incluye cada plan. */
  uso?: { agendas: number; cuentas: number }
  cuentasPorPlan?: Record<PlanTurnos, number>
}

export function panelGetSubscription() {
  return panelRequest<ApiSubscription>('/subscription')
}

export interface ApiSubscriptionPayment {
  id: string
  amount: number
  status: 'APPROVED' | 'FAILED' | 'PENDING'
  periodStart: string
  periodEnd: string
  paidAt: string | null
  failedReason: string | null
  mpPaymentId: string | null
}

// Sumado 10/09 (hallazgo MEDIA "comprobante-fijo"): el comprobante de pago del
// wizard de onboarding necesita el pago real, no datos inventados en el
// cliente — ver pages/onboarding/pago-comprobante.tsx.
export function panelGetSubscriptionPayments(limit = 1) {
  return panelRequest<{ data: ApiSubscriptionPayment[]; total: number; page: number; limit: number }>(
    `/subscription/payments?limit=${limit}`,
  )
}

// Arma el link de MP para activar el plan elegido — solo funciona una vez que
// `currentPeriodEnd` ya pasó (backend lo vuelve a validar igual). Redirigir a
// `initPoint` para que el dueño autorice.
//
// `discountCode` (opcional): un código de descuento de plataforma. Vale SOLO para
// el primer cobro; desde el segundo la suscripción vuelve al precio de lista.
export function panelActivatePlan(discountCode?: string) {
  return panelRequest<{ initPoint: string; plan: PlanKey }>('/subscription/activate-plan', {
    method: 'POST',
    ...(discountCode ? { body: JSON.stringify({ discountCode }) } : {}),
  })
}

// Previsualiza un código contra el precio de lista del plan que le toca activar
// a este negocio, para mostrar cuánto va a pagar ANTES de mandarlo a Mercado
// Pago. Mismo cálculo que hace el backend al activar.
export function panelPreviewActivationDiscount(code: string) {
  return panelRequest<{ code: string; percentOff: number; amountBase: number; amountFinal: number; currency: string }>(
    `/subscription/activation-discount/${encodeURIComponent(code)}`,
  )
}

// Cambia el plan elegido. Si todavía se está cursando el beneficio de
// bienvenida se aplica directo; si ya hay un plan activo, queda anotado para
// la próxima renovación (`effectiveFrom`) — ver SubscriptionsService.changePlan.
export function panelChangePlan(plan: PlanKey) {
  return panelRequest<{ appliesNow: boolean; plan: PlanKey; effectiveFrom: string | null }>('/subscription/plan', {
    method: 'PATCH',
    body: JSON.stringify({ plan }),
  })
}

// Cambia el plan de un negocio de Turnos. Con el débito ya autorizado, el monto nuevo rige desde el próximo cobro
// (`desdeElProximoCobro`); si no, queda como el plan que se activa al pagar. `avanzado` suma o saca el Avanzado de Turnos;
// sin mandarlo queda como estaba.
export function panelCambiarPlanDeTurnos(plan: PlanTurnos, avanzado?: boolean) {
  // `aviso`: lo que ya tiene no entra en ese plan (solo en la prueba; pagando, la API no deja bajar).
  return panelRequest<{ plan: PlanTurnos; avanzado: boolean; amount: number; desdeElProximoCobro: boolean; aviso: string | null }>('/subscription/turnos-plan', {
    method: 'PATCH',
    body: JSON.stringify({ plan, ...(avanzado === undefined ? {} : { avanzado }) }),
  })
}

/** Lo que hizo el Avanzado de Turnos en el período en curso. null si el negocio no es de Turnos. */
export function panelGetResultadosDelAvanzado() {
  return panelRequest<ResultadosAvanzado | null>('/subscription/turnos-resultados')
}

// Confirma la activación del plan después de volver de MercadoPago (ver
// pages/onboarding/plan-activado.tsx). Público del lado del backend — no hace
// falta sesión, el negocio se identifica por el external_reference que
// activatePlan le puso a la preapproval.
export function confirmPlanActivation(mpPreapprovalId: string) {
  return request<{ activated: boolean; status?: string; plan?: PlanKey; subdomain?: string; businessId?: string }>(
    '/subscription/confirm-plan-activation',
    { method: 'POST', body: JSON.stringify({ mpPreapprovalId }) },
  )
}

// Página /activar/{token} de una prueba gratis creada por WhatsApp (docs/producto/ALTA-POR-WHATSAPP.md, Etapa 2):
// sin sesión. El token lo firma la API (SubscriptionsService.linkDeActivacion) y lo llevan los mails de vencimiento.
export type ActivacionDePrueba = {
  negocio: string
  subdominio: string | null
  /** Un negocio de Traslados: se habla de su página, no de su tienda. Ausente con una API anterior. */
  traslados?: boolean
  // false: una tienda que no está en prueba (desde el 14/12 el link sirve para todas). Ausente con una API anterior.
  esPrueba?: boolean
  vence: string
  pausada: boolean
  activo: boolean
  puedeActivar: boolean
  desde: string
  planElegido: 'base' | 'avanzado'
  precios: { base: number; avanzado: number }
  campania: { base: number; avanzado: number; meses: number } | null
  // Un negocio de Turnos: elige entre sus tres planes (y no ve los de la tienda). null en una tienda.
  turnos?: {
    plan: PlanTurnos; grupo: GrupoTurnos; precios: Record<PlanTurnos, number>
    /** Si se queda con el Avanzado, cuánto suma y qué le hizo hasta ahora. Ausentes con una API anterior. */
    avanzado?: boolean; precioAvanzado?: number; preciosAvanzado?: Record<PlanTurnos, number>; resultados?: ResultadosAvanzado | null
  } | null
}

export function getActivacionDePrueba(token: string) {
  return request<ActivacionDePrueba>(`/subscription/activar/${encodeURIComponent(token)}`)
}

/** initPoint null = todavía no se puede pagar: solo quedó guardado el plan elegido. */
export function activarPrueba(token: string, plan: 'base' | 'avanzado' | PlanTurnos, conAvanzado?: boolean) {
  return request<{ initPoint: string | null; plan: string }>(`/subscription/activar/${encodeURIComponent(token)}`, {
    method: 'POST',
    body: JSON.stringify({ plan, ...(conAvanzado === undefined ? {} : { conAvanzado }) }),
  })
}

// ─── Panel: Dominios propios (Configuración → Dominios) ─────────────────────
// LINKED = el negocio ya es dueño del dominio, solo lo apunta a Órbita (real,
// habla con la API de Vercel del lado del backend). PURCHASED = comprar un
// dominio nuevo — TAMBIÉN real: Vercel es su propio registrador
// (/v1/registrar/domains/...), se cobra por Mercado Pago (token de
// plataforma, con margen) antes de comprar de verdad — ver
// domain-purchase.service.ts del lado del backend.
export type ApiDomain = {
  id: string
  domain: string
  source: 'PURCHASED' | 'LINKED'
  status: 'PENDING' | 'VERIFYING' | 'ACTIVE' | 'SUSPENDED' | 'EXPIRED'
  dnsVerified: boolean
  sslStatus: 'PROVISIONING' | 'ACTIVE' | 'FAILED'
  expiresAt: string | null
  autoRenew: boolean
  createdAt: string
}

export type ApiDnsRecord = { type: string; domain: string; value: string; reason?: string }

export function panelListDomains() {
  return panelRequest<ApiDomain[]>('/domains')
}

export function panelLinkDomain(domain: string) {
  return panelRequest<ApiDomain>('/domains/link', { method: 'POST', body: JSON.stringify({ domain }) })
}

export function panelGetDnsInstructions(id: string) {
  return panelRequest<{ domain: string; verified: boolean; records: ApiDnsRecord[] }>(`/domains/${id}/dns-instructions`)
}

export function panelVerifyDomainDns(id: string) {
  return panelRequest<ApiDomain>(`/domains/${id}/verify-dns`, { method: 'POST' })
}

export function panelGetDomainSslStatus(id: string) {
  return panelRequest<ApiDomain>(`/domains/${id}/ssl-status`)
}

export function panelRemoveDomain(id: string) {
  return panelRequest<{ ok: boolean }>(`/domains/${id}`, { method: 'DELETE' })
}

// Búsqueda en vivo — no cobra ni compra nada, solo consulta a Vercel. Un
// nombre sin TLD ("lenteslindos") devuelve variantes (.com/.store/.shop/
// .online/.net/.org — el usuario no tiene por qué saber qué TLDs existen,
// mismo criterio que las plataformas de venta de dominios); un dominio
// completo con TLD ("lenteslindos.io") devuelve solo ese, tal cual.
export type ApiDomainSearchResult = { domain: string; tld: string; available: boolean; priceVercel: number | null; priceCharged: number | null }
export function panelSearchDomainPurchase(query: string) {
  return panelRequest<ApiDomainSearchResult[]>('/domains/purchase/search', { method: 'POST', body: JSON.stringify({ query }) })
}

// WHOIS — titular del dominio ante el registrador (Vercel).
export type DomainPurchaseContact = {
  firstName: string; lastName: string; email: string; phone: string
  address1: string; city: string; state: string; zip: string; country: string
}

export function panelCheckoutDomainPurchase(domain: string, contact: DomainPurchaseContact, returnUrl: string) {
  return panelRequest<{ orderId: string; initPoint?: string }>('/domains/purchase/checkout', {
    method: 'POST',
    body: JSON.stringify({ domain, contact, returnUrl }),
  })
}

export type ApiDomainPurchaseOrder = {
  id: string
  domain: string
  priceCharged: number
  status: 'PENDING_PAYMENT' | 'PAID' | 'COMPLETED' | 'FAILED'
  failReason: string | null
  customDomainId: string | null
}
export function panelGetDomainPurchaseOrder(orderId: string) {
  return panelRequest<ApiDomainPurchaseOrder>(`/domains/purchase/${orderId}`)
}

// ─── Panel: Soporte (Configuración → Soporte) ────────────────────────────────
// Consultas al equipo de Órbita con historial: cada consulta es un hilo de
// mensajes (del miembro y del equipo) que el panel lista, abre y responde. A
// quién y cómo se avisa por mail lo decide el backend (support.service.ts);
// acá no se asume ninguna casilla concreta.
export type SupportCategory = 'DOMINIO' | 'FACTURACION' | 'TECNICO' | 'CUENTA' | 'OTRO'
export type SupportRequestStatus = 'OPEN' | 'ANSWERED' | 'CLOSED'
export type SupportAttachment = { url: string; name: string; size?: number; type?: string }
export type SupportMessage = {
  id: string
  author: 'MEMBER' | 'ADMIN'
  authorName: string
  // Cargo del admin que firma (CEO, CTO...); null si no cargó uno.
  authorTitle: string | null
  body: string
  attachments: SupportAttachment[]
  createdAt: string
}
export type SupportRequestRow = {
  id: string
  number: number
  category: SupportCategory
  subject: string
  status: SupportRequestStatus
  createdAt: string
  lastMessageAt: string
  messagesCount: number
  member: { id: string; name: string }
  lastMessage: { author: 'MEMBER' | 'ADMIN'; excerpt: string; createdAt: string } | null
}
export type SupportRequestDetail = SupportRequestRow & { contactPhone: string | null; messages: SupportMessage[] }

// Sube una captura ANTES de crear la consulta o la respuesta: el mensaje viaja
// después con las URLs que devuelve esto. Multipart, como el resto de las
// subidas del panel (panelUploadStorefrontImage). Solo imágenes, ≤10MB.
export async function panelUploadSupportAttachment(file: Blob, filename: string) {
  const form = new FormData()
  form.append('file', file, filename)
  const res = await authedFetch(`${API_BASE}/support/attachments`, { method: 'POST', body: form })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const message = mensajeDeError(res.status, body)
    throw new ApiError(res.status, Array.isArray(message) ? message.join(', ') : message)
  }
  return body as SupportAttachment
}

// Crea la consulta (primer mensaje del hilo). Devuelve el detalle completo
// para que la pantalla muestre el número asignado sin volver a pedirlo.
export function panelSendSupportRequest(input: {
  category: SupportCategory
  subject: string
  message: string
  contactPhone?: string
  attachments?: SupportAttachment[]
}) {
  return panelRequest<SupportRequestDetail>('/support', { method: 'POST', body: JSON.stringify(input) })
}

// Todas las consultas del negocio (no solo las del miembro logueado), de la
// más reciente a la más vieja por última actividad.
export function panelListSupportRequests() {
  return panelRequest<{ data: SupportRequestRow[] }>('/support')
}

export function panelGetSupportRequest(id: string) {
  return panelRequest<SupportRequestDetail>(`/support/${id}`)
}

// Responde en el hilo. Si la consulta estaba respondida o cerrada, el backend
// la vuelve a abrir: por eso devuelve el detalle entero y no solo el mensaje.
export function panelReplySupportRequest(id: string, input: { message: string; attachments?: SupportAttachment[] }) {
  return panelRequest<SupportRequestDetail>(`/support/${id}/messages`, { method: 'POST', body: JSON.stringify(input) })
}

// "¿Te sirvió?" al pie de cada tema del manual. Un voto por tema y miembro:
// mandar de nuevo pisa el anterior, por eso el GET devuelve solo el estado.
export function panelSendManualFeedback(input: { chapterId: string; helpful: boolean; comment?: string }) {
  return panelRequest<{ ok: true }>('/support/manual-feedback', { method: 'POST', body: JSON.stringify(input) })
}

export function panelGetManualFeedback() {
  return panelRequest<{ data: { chapterId: string; helpful: boolean }[] }>('/support/manual-feedback')
}

export async function sendPublicSupportRequest(input: {
  name: string; email: string; category: SupportCategory
  subject: string; message: string; website?: string
}) {
  const res = await fetch(`${API_BASE}/support/public`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({ message: 'Error' }))
    throw new ApiError(res.status, body.message ?? 'Error')
  }
  // number: el correlativo de la consulta guardada ("Consulta #12"). No viene
  // cuando el campo trampa descartó el envío en silencio.
  return (await res.json()) as { ok: true; number?: number }
}

// Dirección del punto de retiro — vive en la sucursal (Branch), no en
// BusinessConfig (que es donde vive el resto de "Retiro en local"). Antes
// solo se cargaba una vez, durante el wizard de onboarding, y si el
// negocio no operaba físicamente en ese momento (o dejó el campo vacío)
// no había forma de cargarla después — ConfigGeneral.tsx la expone acá.
export type PanelBranch = {
  id: string; name: string; address: string | null
  latitude: number | string | null; longitude: number | string | null
  isDefault: boolean; isActive: boolean
}

export function panelListBranches() {
  return panelRequest<PanelBranch[]>('/branches')
}

export function panelUpdateBranch(branchId: string, input: Partial<{ name: string; address: string; latitude: number; longitude: number; isActive: boolean }>) {
  return panelRequest<PanelBranch>(`/branches/${branchId}`, { method: 'PUT', body: JSON.stringify(input) })
}

export type UpdateBusinessInput = Partial<{
  name: string
  industry: string
  description: string
}>

// Guarda los datos básicos del negocio (nombre, rubro, descripción).
export function updateBusiness(input: UpdateBusinessInput) {
  return panelRequest<{ id: string; name: string; industry: string; description: string | null }>(
    '/business',
    { method: 'PUT', body: JSON.stringify(input) },
  )
}

// Pausa o reactiva la tienda. Solo el dueño puede hacerlo.
export function pauseBusiness(paused: boolean) {
  return panelRequest<{ isPaused: boolean }>('/business/pause', {
    method: 'POST',
    body: JSON.stringify({ paused }),
  })
}

// ─── Panel: Mercado Pago (OAuth Connect) ────────────────────────────────────
// El negocio conecta SU PROPIA cuenta de MP — la plata de sus ventas entra
// directo a él, Órbita nunca la toca. Ver mercadopago.service.ts (backend).

export function panelGetMercadopagoStatus() {
  return panelRequest<{ connected: boolean; mpUserId: string | null; mpUserName: string | null; scopes: string[] }>('/mercadopago/status')
}

// Devuelve la URL de autorización de MP — se navega ahí con una redirección
// de página completa (no un fetch), el consent real pasa en el dominio de MP.
export function panelGetMercadopagoConnectUrl() {
  return panelRequest<{ authUrl: string }>('/mercadopago/oauth/connect')
}

export function panelDisconnectMercadopago() {
  return panelRequest<{ ok: boolean }>('/mercadopago/oauth/disconnect', { method: 'POST' })
}

// ─── Panel: Apariencia del storefront ───────────────────────────────────────
// Lo que usa Apariencia.tsx para leer/guardar lo que después se refleja en la
// tienda real (ver StorefrontService.getConfig en el backend, que es quien
// realmente sirve estos datos al storefront público).

export type ApiHeroSlide = {
  id: string; titulo: string; subtitulo: string; img: string | null; cta: string; ctaLink?: string
  imageStyle?: string; imagePosition?: string; imageOverlay?: string; bgPattern?: string; bgPatternScope?: string; bgColor?: string
  textAlign?: string; textVertical?: string
}
export type ApiHeaderLink = { id: string; label: string; on: boolean }
export type ApiStatsBarItem = { id: string; value: string; label: string }
// Marca de la tira del home. Sin `logoUrl` (o vacío) se dibuja el nombre en
// tipografía, no un hueco — por eso es opcional, igual que en el DTO del
// backend (ver brand-item.dto.ts en apps/api).
export type ApiBrandItem = { id: string; name: string; logoUrl?: string }
export type ApiVideoItem = { id: string; url: string; title?: string; text?: string; ctaText?: string; ctaLink?: string; posterUrl?: string }

export type ApiAppearanceConfig = {
  storeName: string | null
  tagline: string | null
  logoUrl: string | null
  faviconUrl: string | null
  colorPrimary: string | null
  colorSecondary: string | null
  colorAccent: string | null
  colorBackground: string | null
  colorMode: 'light' | 'dark' | 'system'
  fontFamily: string | null
  fontFamilyBody: string | null
  fontScale: string | number | null
  headerLayout: string | null
  gridLayout: string | null
  // Estilo de la sección "Comprá por categoría" del home — null = 'pills'
  // (el de siempre). Ver CATEGORY_LAYOUTS en apariencia.mock.ts.
  categoryLayout: string | null
  // Categorías elegidas a mano para índice/mosaico/tarjetas — [] = automático
  // (ver resolverCategorias() en Inicio.tsx). Ids de Category.
  categoryIds: string[]
  // Plantilla de Home activa (Avanzado → Plantillas) — null = home clásico.
  // "vidriera" es la única real hoy. Mientras no sea null, Apariencia.tsx se
  // bloquea (edita lo mismo desde PlantillasConfig.tsx en su lugar).
  homeTemplate: string | null
  // Contenido propio de la plantilla activa (el cupón de Vidriera, el ícono
  // de marca opcional de Escaparate). Se edita desde la pantalla de la
  // plantilla (Avanzado → Plantillas), no desde Configuración → Apariencia:
  // es parte de esa plantilla, no de la tienda.
  homeTemplateData: {
    cupon?: { titulo: string; bajada: string; codigo: string } | null
    mostrarIconoLogo?: boolean
    // Las secciones propias de la plantilla activa, por sección y campo — ver
    // plantillas/secciones.ts, que es donde cada plantilla declara cuáles
    // tiene. Lo que no esté acá cae al texto con el que se diseñó.
    secciones?: Record<string, Record<string, string>>
    maxNuevosIngresos?: number | null
  } | null
  // Json? nullable en el schema — un negocio que nunca guardó slides/links
  // los trae en null, no un array vacío.
  heroSlides: ApiHeroSlide[] | null
  headerLinks: ApiHeaderLink[] | null
  showReviews: boolean
  showNewBadge: boolean
  showWhatsapp: boolean
  showLowStock: boolean
  showOfferBadge: boolean
  showSearch: boolean
  showCategoriesSection: boolean
  showFooter: boolean
  showSocialFooter: boolean
  showAnnouncementBar: boolean
  announcementScroll: boolean
  showStatsBar: boolean
  // Banner de imagen a pantalla completa en medio del home, con efecto
  // parallax (fondo fijo mientras el resto de la página se desplaza) —
  // ver Apariencia.tsx § "Banner con efecto parallax".
  showParallaxBanner: boolean
  // Tira de marcas con las que trabaja el negocio (gris, a color al pasar el
  // mouse) — ver Apariencia.tsx § "Marcas con las que trabajás".
  showBrands: boolean
  // Sección de video del home (YouTube, Vimeo, o el archivo directo) — ver
  // Apariencia.tsx § "Video en tu tienda".
  showVideo: boolean
  shippingText: string | null
  whatsappText: string | null
  // Diseño del banner de WhatsApp del home — null = 'clasico' (el de
  // siempre). Ver WHATSAPP_LAYOUTS en apariencia.mock.ts. Opcional: misma
  // ventana de deploy que videoLayout.
  whatsappLayout?: 'clasico' | 'minimal' | 'franja' | 'bento' | null
  statsBar: ApiStatsBarItem[] | null
  parallaxImageUrl: string | null
  parallaxTitle: string | null
  parallaxSubtitle: string | null
  parallaxCtaText: string | null
  parallaxCtaLink: string | null
  brandsTitle: string | null
  brands: ApiBrandItem[] | null
  videoTitle: string | null
  videoSubtitle: string | null
  videoUrl: string | null
  // Opcionales por la ventana de deploy (la API sale a mano, después).
  videoLayout?: 'cine' | 'alternado' | 'reels' | 'lista' | null
  videos?: ApiVideoItem[] | null
  showFeaturedSection?: boolean
  showNewArrivalsSection?: boolean
  showRecommendedSection?: boolean
  showBestSellersSection?: boolean
}

export type UpdateAppearanceInput = Partial<Omit<ApiAppearanceConfig, 'colorMode'>> & {
  colorMode?: 'light' | 'dark' | 'system'
}

export function panelGetAppearance() {
  return panelRequest<ApiAppearanceConfig>('/business/storefront-config')
}

export function panelUpdateAppearance(input: UpdateAppearanceInput) {
  return panelRequest<ApiAppearanceConfig>('/business/storefront-config', {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

// Enganche real de plantilla de Home — separado del PUT general de arriba
// porque es un cambio de MODO (qué layout dibuja el storefront), no una
// edición de contenido. `null` vuelve al home clásico.
export function panelSetHomeTemplate(template: string | null) {
  return panelRequest<ApiAppearanceConfig>('/business/storefront-config/home-template', {
    method: 'POST',
    body: JSON.stringify({ template }),
  })
}

export function panelSetTurismoTemplate(template: string) {
  return panelRequest<ApiAppearanceConfig>('/business/storefront-config/turismo-template', {
    method: 'POST',
    body: JSON.stringify({ template }),
  })
}

// ─── El blog de un sitio de Traslados ───────────────────────────────────────

export interface ApiNotaDatos {
  title: string
  excerpt: string
  /** Texto plano: nunca HTML. */
  sections: { titulo: string; texto: string }[]
  imageUrl: string | null
  /** El destino del que habla. */
  productId: string | null
  status: 'DRAFT' | 'PUBLISHED'
}

export interface ApiNota extends ApiNotaDatos {
  id: string
  slug: string
  /** La primera vez que se publicó: sigue aunque después se oculte. */
  publishedAt: string | null
  updatedAt: string
}

export function panelListarNotas() {
  return panelRequest<ApiNota[]>('/blog')
}

export function panelCrearNota(datos: ApiNotaDatos) {
  return panelRequest<ApiNota>('/blog', { method: 'POST', body: JSON.stringify(datos) })
}

export function panelEditarNota(id: string, datos: ApiNotaDatos) {
  return panelRequest<ApiNota>(`/blog/${id}`, { method: 'PUT', body: JSON.stringify(datos) })
}

export function panelBorrarNota(id: string) {
  return panelRequest<{ deleted: true }>(`/blog/${id}`, { method: 'DELETE' })
}

/** Orbi escribe una nota y la devuelve sin guardarla. */
export function panelBorradorNota(datos: { tema: string; productId?: string }) {
  return panelRequest<Pick<ApiNotaDatos, 'title' | 'excerpt' | 'sections'>>('/blog/borrador', { method: 'POST', body: JSON.stringify(datos) })
}

// ─── Contactos desde el sitio de Traslados (apps/api/src/contactos) ─────────

export interface ApiResumenContactos {
  dias: number
  total: number
  totalAnterior: number
  llamadas: number
  whatsapp: number
  deAnuncios: number
  visitas: number
  lugares: { id: string; nombre: string; contactos: number }[]
}

export interface ApiConversionGoogle { conversionId: string; label: string }

export function panelResumenContactos() {
  return panelRequest<ApiResumenContactos>('/contactos')
}

export function panelConversionGoogle() {
  return panelRequest<{ conversion: ApiConversionGoogle | null }>('/contactos/google')
}

export function panelGuardarConversionGoogle(codigo: string) {
  return panelRequest<{ conversion: ApiConversionGoogle | null }>('/contactos/google', { method: 'PUT', body: JSON.stringify({ codigo }) })
}

export function panelQuitarConversionGoogle() {
  return panelRequest<{ conversion: ApiConversionGoogle | null }>('/contactos/google', { method: 'DELETE' })
}

// ─── La página de Traslados en otros idiomas (src/idiomas en la API) ────────

export interface ApiIdiomas {
  /** Tiene el plan Avanzado. */
  disponible: boolean
  idiomas: ('en' | 'pt')[]
  /** Cuántos textos quedan en español, entre todos los idiomas prendidos. */
  faltan: number
}

export function panelIdiomas() {
  return panelRequest<ApiIdiomas>('/idiomas')
}

export function panelElegirIdiomas(idiomas: ('en' | 'pt')[]) {
  return panelRequest<ApiIdiomas>('/idiomas', { method: 'PUT', body: JSON.stringify({ idiomas }) })
}

/** Traduce lo que falte y espera a que esté. */
export function panelIdiomasAlDia() {
  return panelRequest<ApiIdiomas>('/idiomas/al-dia', { method: 'POST' })
}

// ─── Google Ads de Traslados (src/google-ads en la API) ─────────────────────

export interface ApiEstadoGoogleAds {
  /** Está en el paquete Avanzado. */
  disponible: boolean
  /** Órbita ya tiene el permiso de Google. */
  configurado: boolean
  conectado: boolean
  /** null = conectado, pero falta elegir con qué cuenta anuncia. */
  cuenta: { customerId: string; nombre: string | null; moneda: string } | null
}

export interface ApiCuentaGoogleAds { customerId: string; nombre: string; moneda: string; dePrueba: boolean }

/** Gasto, vistas, clics y contactos son de los últimos 30 días. */
export interface ApiAnuncioGoogle {
  id: string
  productId: string
  destino: string
  publicado: boolean
  estado: 'prendido' | 'pausado'
  aviso: string | null
  presupuestoDiario: number
  gasto: number
  clics: number
  vistas: number
  contactos: number
}

export interface ApiBorradorAnuncio { titulos: string[]; descripciones: string[]; palabras: string[]; url: string; ciudad: string | null }

export function panelEstadoGoogleAds() {
  return panelRequest<ApiEstadoGoogleAds>('/google-ads')
}

export function panelConectarGoogleAds() {
  return panelRequest<{ authUrl: string }>('/google-ads/conectar')
}

export function panelTerminarGoogleAds(code: string, state: string) {
  return panelRequest<ApiEstadoGoogleAds>('/google-ads/conectar', { method: 'POST', body: JSON.stringify({ code, state }) })
}

export function panelDesconectarGoogleAds() {
  return panelRequest<{ pausados: boolean }>('/google-ads', { method: 'DELETE' })
}

export function panelCuentasGoogleAds() {
  return panelRequest<ApiCuentaGoogleAds[]>('/google-ads/cuentas')
}

export function panelElegirCuentaGoogleAds(customerId: string) {
  return panelRequest<ApiEstadoGoogleAds>('/google-ads/cuenta', { method: 'PUT', body: JSON.stringify({ customerId }) })
}

export function panelLugaresGoogle(q: string) {
  return panelRequest<{ id: string; nombre: string }[]>(`/google-ads/lugares?q=${encodeURIComponent(q)}`)
}

export function panelAnunciosGoogle() {
  return panelRequest<{ dias: number; moneda: string; anuncios: ApiAnuncioGoogle[] }>('/google-ads/anuncios')
}

export function panelBorradorAnuncioGoogle(productId: string) {
  return panelRequest<ApiBorradorAnuncio>('/google-ads/borrador', { method: 'POST', body: JSON.stringify({ productId }) })
}

export function panelCrearAnuncioGoogle(datos: {
  id: string; productId: string; titulos: string[]; descripciones: string[]; palabras: string[]; lugares: string[]; presupuestoDiario: number
}) {
  return panelRequest<{ id: string }>('/google-ads/anuncios', { method: 'POST', body: JSON.stringify(datos) })
}

export function panelCambiarAnuncioGoogle(id: string, cambio: { estado?: 'prendido' | 'pausado'; presupuestoDiario?: number }) {
  return panelRequest<{ ok: true }>(`/google-ads/anuncios/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(cambio) })
}

// ─── Testimonios públicos de pasajeros (Turismo y rubros sin órdenes) ───────

export type ApiTestimonialStatus = 'PENDING' | 'APPROVED' | 'HIDDEN'

export interface ApiTestimonial {
  id: string
  businessId: string
  authorName: string
  authorOrigin: string | null
  serviceName: string | null
  rating: number
  text: string
  status: ApiTestimonialStatus
  createdAt: string
  updatedAt: string
}

export interface ApiTestimonialListResponse {
  items: ApiTestimonial[]
  counts: { PENDING: number; APPROVED: number; HIDDEN: number }
}

export function panelListTestimonials(status?: ApiTestimonialStatus) {
  const qs = status ? `?status=${status}` : ''
  return panelRequest<ApiTestimonialListResponse>(`/testimonials${qs}`)
}

export function panelCreateTestimonial(input: {
  authorName: string
  authorOrigin?: string
  serviceName?: string
  rating: number
  text: string
  status?: ApiTestimonialStatus
}) {
  return panelRequest<ApiTestimonial>('/testimonials', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function panelUpdateTestimonialStatus(id: string, status: ApiTestimonialStatus) {
  return panelRequest<ApiTestimonial>(`/testimonials/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

export function panelDeleteTestimonial(id: string) {
  return panelRequest<{ deleted: boolean }>(`/testimonials/${id}`, {
    method: 'DELETE',
  })
}

// Genérico: favicon e imágenes de los slides del hero. El logo sigue usando
// uploadLogo() (arriba) porque además escribe storefrontConfig.logoUrl solo.
// removeBackground: solo lo usa el editor de slides — corre el modelo local
// de quitar-fondo (BackgroundRemovalService) antes de convertir a webp.
export async function panelUploadStorefrontImage(
  file: Blob,
  filename: string,
  opts: { removeBackground?: boolean } = {},
) {
  const form = new FormData()
  form.append('file', file, filename)
  if (opts.removeBackground) form.append('removeBackground', 'true')
  const res = await authedFetch(`${API_BASE}/business/storefront-config/upload-image`, { method: 'POST', body: form })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const message = mensajeDeError(res.status, body)
    throw new ApiError(res.status, Array.isArray(message) ? message.join(', ') : message)
  }
  return body as { url: string }
}

// Alternativa a pegar un link en la sección de video de Apariencia — sube el
// ARCHIVO, sin reencodear (ver businesses.service.ts#uploadStorefrontVideo).
// La URL que devuelve se guarda en el mismo campo `videoUrl` que el link:
// parseVideoEmbed ya la reconoce como "archivo directo" por la extensión.
// Se mantiene por compatibilidad con pestañas viejas ya abiertas — el flujo
// nuevo es panelPresignStorefrontVideo, ver más abajo.
export async function panelUploadStorefrontVideo(file: Blob, filename: string) {
  const form = new FormData()
  form.append('file', file, filename)
  const res = await authedFetch(`${API_BASE}/business/storefront-config/upload-video`, { method: 'POST', body: form })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const message = mensajeDeError(res.status, body)
    throw new ApiError(res.status, Array.isArray(message) ? message.join(', ') : message)
  }
  return body as { url: string }
}

// Subida directa a R2 desde el navegador (ver R2Service.presignUpload y
// businessesService.presignStorefrontVideo en el backend): en vez de mandar
// el archivo a este backend, que lo buffer­iza entero en memoria antes de
// tocarlo (de ahí el tope de 40 MB, ver MAX_VIDEO_BYTES en
// subida-video.ts), pide una URL firmada y hace el PUT directo contra R2 —
// el archivo nunca pasa por acá, así que el límite real pasa a ser el que
// pone VideoUploader.tsx (`maxMB`), no la memoria de Cloud Run.
// `onProgress` (0-100) viene de xhr.upload.onprogress — es la razón de ser
// del XMLHttpRequest acá en vez de fetch(), que no expone progreso de subida
// para el body saliente (solo de la respuesta que baja). Para un archivo de
// hasta 500MB sin esto el uploader se queda mostrando "Subiendo…" fijo un
// buen rato, como colgado, aunque vaya perfecto (ver VideoUploader.tsx).
async function subirVideoDirectoAR2(file: Blob, presignPath: string, onProgress?: (pct: number) => void): Promise<string> {
  const { uploadUrl, publicUrl } = await panelRequest<{ uploadUrl: string; publicUrl: string }>(presignPath, {
    method: 'POST',
    body: JSON.stringify({ mimetype: file.type }),
  })
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', uploadUrl)
    xhr.setRequestHeader('Content-Type', file.type)
    xhr.upload.onprogress = e => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve()
      else reject(new ApiError(xhr.status, 'No se pudo subir el video: probá de nuevo en un rato'))
    }
    xhr.onerror = () => reject(new ApiError(0, 'No se pudo subir el video: probá de nuevo en un rato'))
    xhr.send(file)
  })
  return publicUrl
}

export function panelPresignStorefrontVideo(file: Blob, onProgress?: (pct: number) => void) {
  return subirVideoDirectoAR2(file, '/business/storefront-config/video-upload-url', onProgress)
}

// Cambia el modo de la tienda: completa (con carrito) o solo catálogo. Solo el
// dueño. El backend no deja pasar a solo catálogo con pedidos online sin terminar.
export function changeBusinessMode(mode: 'FULL' | 'SHOWCASE') {
  return panelRequest<{ mode: string }>('/business/mode', {
    method: 'POST',
    body: JSON.stringify({ mode }),
  })
}

// ─── Panel: Equipo → Roles (Fase 1 — tarea 5, Alex) ─────────────────────────
// Con estas funciones la pestaña Roles crea, edita y borra roles de verdad en la
// base. Miembros sigue con datos de muestra: esa parte es de una fase más adelante.

export type ApiPermission = { id: string; group: string; code: string; label: string }
export type ApiRole = {
  id: string; name: string; description: string | null; color: string | null
  isDefault: boolean; permissions: string[]; memberCount: number
  // Avisos por email que recibe este rol (claves de evento). null = todos.
  notificationEvents: string[] | null
}
export type UpsertRoleInput = { name: string; description?: string; color?: string; permissions: string[]; notificationEvents?: string[] | null }

export function getRoles() { return panelRequest<ApiRole[]>('/roles') }
export function getPermissionsCatalog() { return panelRequest<ApiPermission[]>('/permissions') }
export function createRole(input: UpsertRoleInput) {
  return panelRequest<ApiRole>('/roles', { method: 'POST', body: JSON.stringify(input) })
}
export function updateRole(id: string, input: UpsertRoleInput) {
  return panelRequest<ApiRole>(`/roles/${id}`, { method: 'PUT', body: JSON.stringify(input) })
}
export function deleteRole(id: string) {
  return panelRequest<{ ok: boolean }>(`/roles/${id}`, { method: 'DELETE' })
}


// ─── Panel: Pedidos (Fase 2 — Alex) ─────────────────────────────────────────
// Las pantallas de pedidos del panel usan estas funciones: la lista con
// filtros, el detalle y el cambio de estado. Mismo mecanismo que Configuración:
// la sesión real del panel.

export type ApiOrderStatus =
  | 'PENDING' | 'CONFIRMED' | 'PREPARING' | 'SHIPPED' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED'

export type ApiOrderSummary = {
  id: string
  orderNumber: number
  channel: 'POS' | 'ONLINE'
  // Quién cargó el pedido: MANUAL (panel) o STOREFRONT (tienda). Es lo que
  // muestran las columnas "Canal" de las listas como Manual/Tienda.
  origin: 'MANUAL' | 'STOREFRONT'
  status: ApiOrderStatus
  customerId: string | null
  customerName: string | null
  customerEmail: string | null
  total: number
  itemCount: number
  items: { productName: string; quantity: number; unitPrice: number }[]
  createdAt: string
  // Resumen liviano para el badge de devolución en la lista — el detalle
  // completo vive en getOrder(id).returns / GET /returns.
  devolucionPendiente: boolean
  devolucionAprobada: boolean
  // Mismo criterio para una cancelación PEDIDA POR EL CLIENTE (no la que el
  // negocio dispara a mano desde el panel) que sigue sin resolver — el
  // detalle completo vive en getCancellations() / GET /cancellations.
  cancelacionPendiente: boolean
  // Qué pidió el cliente al solicitar esa cancelación — null si no hay
  // ninguna pendiente. Deja avisar en la lista, sin abrir el pedido, si el
  // negocio tiene que coordinar un reembolso por Mercado Pago o emitir una
  // nota de crédito al aprobarla.
  cancelacionMetodo: 'CREDIT_NOTE' | 'REFUND' | null
  // Pedido online con retiro en el local: sin "En preparación" ni "Enviado",
  // y "Entregado" se llama "Retirado". Opcional: el export no lo trae.
  retiro?: boolean
}

export type ApiOrdersPage = {
  data: ApiOrderSummary[]
  total: number
  page: number
  limit: number
  // Cuántos pedidos hay en cada estado (para los contadores de las pestañas).
  counts: Partial<Record<ApiOrderStatus, number>>
}

export type ApiOrderDetail = {
  id: string
  orderNumber: number
  fiscalNumber: string | null
  channel: 'POS' | 'ONLINE'
  origin: 'MANUAL' | 'STOREFRONT'
  status: ApiOrderStatus
  customerId: string | null
  customer: { id: string; firstName: string; lastName: string | null; email: string | null; avatarUrl: string | null } | null
  subtotal: number
  discountTotal: number
  total: number
  notes: string | null
  createdAt: string
  items: {
    id: string; variantId: string; productName: string; variantLabel: string | null
    imgUrl: string | null
    quantity: number; unitPrice: number; editedPrice: number | null
    discountAmount: number; isConcept: boolean; notes: string | null
  }[]
  payments: { id: string; method: string; status: string; amount: number; mpFeeAmount: number | null }[]
  onlineOrderDetails?: {
    buyerName: string; buyerEmail: string; buyerPhone: string | null
    carrier: ApiCarrier | null; carrierDeliveryMode: 'DOMICILIO' | 'SUCURSAL' | null
    tracking: string | null; shippingCost: number | null
    shippingMethod: 'DELIVERY' | 'PICKUP' | null
    shippingStreet: string | null; shippingFloor: string | null; shippingDepto: string | null
    shippingReferencia: string | null; shippingProvincia: string | null
    shippingCity: string | null; shippingZip: string | null
  } | null
  statusHistory: { status: ApiOrderStatus; createdAt: string }[]
  // Resumen liviano — el detalle completo de cada devolución (cliente,
  // motivo, método) vive en Postventa (getReturns); acá solo lo que hace
  // falta para avisar "este pedido tiene una devolución en curso".
  returns: { id: string; status: ApiReturnStatus; quantity: number; amount: number; orderItemId: string | null; createdAt: string; refundMethod: 'CREDIT_NOTE' | 'REFUND' }[]
  // Cancelación pedida por el cliente (CONFIRMED/PREPARING) esperando que el
  // negocio la acepte o rechace — ver Seguimiento.tsx/PedidoDetalle.tsx.
  cancellationRequests: { id: string; status: ApiCancellationStatus; reason: string; refundMethod: ApiRefundMethod | null; refundStatus: ApiRefundApiStatus | null; createdAt: string }[]
}

// Transportista del envío — lista cerrada (ver UpdateOrderShippingDto en el
// backend): el storefront la usa para armar el link correcto al buscador de
// cada correo (ver TRACKING_LINKS en Seguimiento.tsx).
export type ApiCarrier = 'CORREO_ARGENTINO' | 'OCA' | 'ANDREANI' | 'VIA_CARGO' | 'DELIVERY_APP' | 'OTRO'

export function getOrders(params: {
  status?: ApiOrderStatus
  channel?: 'POS' | 'ONLINE'
  origin?: 'MANUAL' | 'STOREFRONT'
  search?: string
  from?: string
  to?: string
  page?: number
  limit?: number
  // (Postventa) true = solo pedidos con unidades por devolver (el backend
  // filtra por entregado/completado y descarta los ya devueltos enteros).
  returnable?: boolean
} = {}) {
  const q = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  })
  const qs = q.toString()
  return panelRequest<ApiOrdersPage>(`/orders${qs ? `?${qs}` : ''}`)
}

// Exportar la lista con los filtros de la pantalla: endpoint propio que pide
// orders.export y deja registro de quién la bajó (auditoría interna 10/09,
// ítem `web.panel.pedidos`). Antes se armaba bajando GET /orders página por
// página, que solo pide orders.view.
export function exportOrders(params: Omit<NonNullable<Parameters<typeof getOrders>[0]>, 'page' | 'limit' | 'returnable'> = {}) {
  const q = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  })
  const qs = q.toString()
  return panelRequest<{ data: ApiOrderSummary[]; total: number; truncado: boolean }>(`/orders/export${qs ? `?${qs}` : ''}`)
}

export function getOrder(id: string) {
  return panelRequest<ApiOrderDetail>(`/orders/${id}`)
}

// (Fase 3 — Ale) Email individual al cliente del pedido: asunto y cuerpo
// libres, sale con el layout de marca y queda registrado en la actividad.
export function sendOrderEmail(id: string, subject: string, body: string) {
  return panelRequest<{ sent: boolean; to: string }>(`/orders/${id}/email`, {
    method: 'POST',
    body: JSON.stringify({ subject, body }),
  })
}


// ─── Panel: Devoluciones y notas de crédito (Fase 3 — Ale) ──────────────────
// El circuito completo: la devolución nace desde el wizard del panel, al
// aprobarla el backend reingresa el stock, emite la nota de crédito (si esa
// fue la resolución) y avisa por email. La nota después se aplica como pago.

export type ApiReturnStatus = 'PENDING' | 'IN_PROCESS' | 'APPROVED' | 'REJECTED'
export type ApiRefundMethod = 'CREDIT_NOTE' | 'REFUND'

export type ApiReturn = {
  id: string
  orderId: string
  orderNumber: number
  orderItemId: string | null
  quantity: number
  amount: number
  reason: string
  status: ApiReturnStatus
  refundMethod: ApiRefundMethod
  createdAt: string
  customerName: string | null
  customerEmail: string | null
  productName: string | null
}

export type ApiReturnsPage = {
  data: ApiReturn[]
  total: number
  page: number
  limit: number
  counts: Partial<Record<ApiReturnStatus, number>>
}

export function getReturns(params: { status?: ApiReturnStatus; page?: number; limit?: number } = {}) {
  const q = new URLSearchParams()
  Object.entries(params as Record<string, unknown>).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  })
  const qs = q.toString()
  return panelRequest<ApiReturnsPage>(`/returns${qs ? `?${qs}` : ''}`)
}

export function createReturn(input: {
  orderId: string
  orderItemId?: string
  quantity: number
  amount: number
  reason: string
  refundMethod: ApiRefundMethod
}) {
  return panelRequest<ApiReturn>('/returns', { method: 'POST', body: JSON.stringify(input) })
}

export function updateReturn(id: string, input: { status?: ApiReturnStatus; refundMethod?: ApiRefundMethod; rejectionMessage?: string }) {
  return panelRequest<ApiReturn>(`/returns/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
}

export type ApiCreditNote = {
  id: string
  orderId: string
  orderNumber: number
  returnId: string | null
  customerId: string | null
  customerName: string | null
  customerEmail: string | null
  amount: number
  type: 'BALANCE' | 'REFUND'
  status: 'ISSUED' | 'APPLIED' | 'CANCELLED'
  expiresAt: string | null
  createdAt: string
  // Si se gastó sola en un checkout del storefront (no a mano con el botón
  // "Aplicar"), acá queda el pedido nuevo donde el cliente la canjeó.
  redeemedInOrderId: string | null
  redeemedInOrderNumber: number | null
}

export type ApiCreditNotesPage = {
  data: ApiCreditNote[]
  total: number
  page: number
  limit: number
  metrics: { totalEmitido: number; activas: number; porVencer: number; aplicadas: number }
}

export function getCreditNotes(params: { status?: 'ISSUED' | 'APPLIED' | 'CANCELLED'; page?: number; limit?: number } = {}) {
  const q = new URLSearchParams()
  Object.entries(params as Record<string, unknown>).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  })
  const qs = q.toString()
  return panelRequest<ApiCreditNotesPage>(`/credit-notes${qs ? `?${qs}` : ''}`)
}

export function createCreditNote(input: {
  orderId: string
  returnId?: string
  customerId?: string
  amount: number
  type: 'BALANCE' | 'REFUND'
}) {
  return panelRequest<ApiCreditNote>('/credit-notes', { method: 'POST', body: JSON.stringify(input) })
}

export function cancelCreditNote(id: string) {
  return panelRequest<ApiCreditNote>(`/credit-notes/${id}/cancel`, { method: 'PATCH' })
}

export function reactivateCreditNote(id: string) {
  return panelRequest<ApiCreditNote>(`/credit-notes/${id}/reactivate`, { method: 'PATCH' })
}

// ─── Panel: Cancelaciones (Postventa) ────────────────────────────────────────
// Cancelación PEDIDA por el cliente sobre un pedido que ya no se autocancela
// solo (CONFIRMED/PREPARING) — el negocio la acepta o rechaza desde acá. Al
// aceptar, si se pagó con Mercado Pago, el backend intenta el reembolso real
// por API (ver refundStatus).
export type ApiCancellationStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export type ApiRefundApiStatus = 'NONE' | 'REFUNDED' | 'FAILED'

export type ApiCancellationRequest = {
  id: string
  orderId: string
  orderNumber: number
  reason: string
  status: ApiCancellationStatus
  // Qué pidió el cliente al solicitar la cancelación — null en solicitudes
  // de antes de que existiera este campo.
  refundMethod: ApiRefundMethod | null
  refundStatus: ApiRefundApiStatus | null
  createdAt: string
  customerName: string | null
  customerEmail: string | null
}

export type ApiCancellationsPage = {
  data: ApiCancellationRequest[]
  total: number
  page: number
  limit: number
  counts: Partial<Record<ApiCancellationStatus, number>>
}

export function getCancellations(params: { status?: ApiCancellationStatus; page?: number; limit?: number } = {}) {
  const q = new URLSearchParams()
  Object.entries(params as Record<string, unknown>).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  })
  const qs = q.toString()
  return panelRequest<ApiCancellationsPage>(`/cancellations${qs ? `?${qs}` : ''}`)
}

export function approveCancellation(id: string) {
  return panelRequest<ApiCancellationRequest>(`/cancellations/${id}/approve`, { method: 'PATCH' })
}

export function rejectCancellation(id: string, rejectionMessage?: string) {
  return panelRequest<ApiCancellationRequest>(`/cancellations/${id}/reject`, {
    method: 'PATCH',
    body: JSON.stringify({ rejectionMessage }),
  })
}

/** "Eliminar" un pedido del listado: lo oculta, no lo borra de la base (ver OrdersController.eliminar). */
export function deleteOrder(id: string) {
  return panelRequest<{ ok: boolean }>(`/orders/${id}`, { method: 'DELETE' })
}
export function updateOrderStatus(id: string, status: ApiOrderStatus) {
  return panelRequest<ApiOrderDetail>(`/orders/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

// Transportista + código de seguimiento — independiente del estado (se puede
// cargar antes o después de marcar "Enviado", ver PedidoDetalle.tsx). Mandar
// '' en cualquiera de los dos lo borra (el backend lo guarda como null).
export function updateOrderShipping(id: string, input: { carrier?: ApiCarrier | ''; tracking?: string }) {
  return panelRequest<ApiOrderDetail>(`/orders/${id}/shipping`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}


// ─── Panel: Clientes (Fase 2 — Alex) ────────────────────────────────────────
// La pantalla de clientes usa estas funciones: la lista con sus números
// (pedidos, gastado, ticket, última compra — los calcula el backend mirando
// los pedidos reales) y el detalle con los pedidos del cliente.

export type ApiCustomer = {
  id: string
  firstName: string
  lastName: string | null
  email: string | null
  phone: string | null
  hasAccount: boolean
  orderCount: number
  totalSpent: number
  avgTicket: number
  lastOrderAt: string | null
  createdAt: string
}

export type ApiCustomersPage = { data: ApiCustomer[]; total: number; page: number; limit: number }

export type ApiCustomerDetail = ApiCustomer & {
  orders: {
    id: string; orderNumber: number; channel: 'POS' | 'ONLINE'
    status: ApiOrderStatus; total: number; itemCount: number; createdAt: string
    // Código de seguimiento del envío, si el negocio lo cargó (null si no).
    tracking: string | null
    // Qué compró (para la pestaña Pedidos y la Actividad del perfil).
    items?: { productName: string; variantLabel: string | null; quantity: number }[]
  }[]
  addresses: {
    id: string; alias: string | null; street: string; floor: string | null
    city: string; zip: string | null; isDefault: boolean
  }[]
  // Los últimos emails que se le mandaron (alimentan la pestaña Actividad).
  emails: {
    id: string; subject: string; template: string | null
    status: 'SENT' | 'FAILED' | 'SIMULATED'; createdAt: string
  }[]
}

export function getCustomers(params: { search?: string; page?: number; limit?: number } = {}) {
  const q = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  })
  const qs = q.toString()
  return panelRequest<ApiCustomersPage>(`/customers${qs ? `?${qs}` : ''}`)
}

// Exportar la lista (con la búsqueda actual): endpoint propio que deja
// registro de quién la bajó (auditoría interna 10/09, ítem `api.customers`).
export function exportCustomers(search?: string) {
  const qs = search ? `?${new URLSearchParams({ search }).toString()}` : ''
  return panelRequest<{ data: ApiCustomer[]; total: number }>(`/customers/export${qs}`)
}

export function getCustomer(id: string) {
  return panelRequest<ApiCustomerDetail>(`/customers/${id}`)
}


// ─── Panel: catálogo liviano + alta de pedido (Fase 2, tarjeta 4 — Alex) ────
// Lo mínimo que necesita la pantalla "Nuevo pedido": buscar productos del
// catálogo real (con su stock), elegir la variante, y crear el pedido.

export type ApiProductListItem = {
  id: string
  name: string
  basePrice: number
  totalStock: number
  variantCount: number
  primaryImageUrl: string | null
  status: string
}

export function panelGetProducts(params: { search?: string; categoryId?: string; status?: ProductStatusFilter; page?: number; limit?: number } = {}) {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v))
  })
  const query = qs.toString()
  return panelRequest<{ data: ApiProductListItem[]; total: number; page: number; limit: number }>(`/products${query ? `?${query}` : ''}`)
}

export type ApiProductDetail = {
  id: string
  name: string
  basePrice: number
  // `variantLabel` no viene del backend hoy (queda por compatibilidad);
  // la etiqueta real de la variante se arma con `optionValues` (talle, color…).
  variants: { id: string; price: number; variantLabel?: string | null; optionValues?: { value: string }[] }[]
}

export function panelGetProduct(id: string) {
  return panelRequest<ApiProductDetail>(`/products/${id}`)
}

export type CreateOrderInput = {
  // Modalidad: 'POS' es la venta presencial (se cobró y entregó en el
  // mostrador: nace completada, descuenta stock y registra el cobro al
  // crearse; exige paymentMethod); 'ONLINE' es el pedido con ciclo de
  // estados, que nace pendiente como los de la tienda. Default ONLINE.
  channel?: 'POS' | 'ONLINE'
  // Cómo se cobró (presencial) o cómo va a pagar (online, opcional: queda un
  // pago pendiente que se aprueba al confirmar el pedido).
  paymentMethod?: 'CASH' | 'TRANSFER' | 'DEBIT_CARD' | 'CREDIT_CARD'
  // Venta presencial cobrada con más de un medio (mitad efectivo, mitad
  // transferencia): un renglón por medio, tienen que sumar el total.
  payments?: { method: 'CASH' | 'TRANSFER' | 'DEBIT_CARD' | 'CREDIT_CARD'; amount: number }[]
  // Avisarle al comprador por email que el pedido quedó cargado, si tiene uno.
  notifyCustomer?: boolean
  customerId?: string
  // Venta a un comprador sin registrar: el nombre es lo único obligatorio.
  // El email queda opcional (Fase 3 — Ale, 31/07): no todas las ventas
  // anónimas necesitan uno. Si el pedido va a un cliente YA registrado
  // (customerId), el backend igual exige que ESE cliente tenga email cargado.
  buyer?: { name: string; email?: string; phone?: string }
  // "Solo registrar la venta": sin customerId ni buyer. Queda a nombre de
  // "Consumidor final" y no crea ficha en Clientes.
  sinComprador?: boolean
  items: { variantId: string; quantity: number; notes?: string }[]
  notes?: string
  shippingCost?: number
}

// Qué descuentos automáticos (y cupón, si se manda) aplican a un carrito, con
// el MISMO motor que después usa el alta del pedido — así el total que muestra
// el ticket de "Nuevo pedido" es el que el backend va a cobrar de verdad
// (antes el ticket sumaba precios de lista y con una oferta activa el total
// no coincidía). Los precios salen de la base, nunca del request.
export type ApiCartEvaluation = {
  subtotal: number
  discountTotal: number
  total: number
  itemDiscounts: { variantId: string; discountId: string; discountName: string; amount: number }[]
  // Descuento sobre el total de la compra (alcance "ticket"), si hay uno vigente.
  ticketDiscount: { discountId: string; discountName: string; amount: number; type: 'PERCENT_TICKET' | 'AMOUNT_TICKET'; value: number } | null
}

export function panelEvaluateCart(items: { variantId: string; quantity: number }[], customerId?: string) {
  return panelRequest<ApiCartEvaluation>('/discounts/evaluate', {
    method: 'POST',
    body: JSON.stringify({ items, ...(customerId ? { customerId } : {}) }),
  })
}

// Crea un pedido desde el panel (venta presencial u online, ver
// CreateOrderInput). Si falta stock, el backend lo rechaza con el detalle de
// qué producto no alcanza.
export function createOrder(input: CreateOrderInput) {
  return panelRequest<ApiOrderDetail>('/orders', {
    method: 'POST',
    body: JSON.stringify({ channel: 'ONLINE', ...input }),
  })
}


// Comprobante del pedido: devuelve la dirección para verlo y, si le paso un
// email, se lo manda al cliente con el detalle de la compra.
export function receiptOrder(id: string, email?: string) {
  return panelRequest<{ url: string; sent: boolean }>(`/orders/${id}/receipt`, {
    method: 'POST',
    body: JSON.stringify(email ? { email } : {}),
  })
}


// Email individual o masivo a clientes. El asunto y el cuerpo admiten
// variables por persona: {nombre}, {email}, {total_gastado}, {ultima_compra}.
export function sendCustomersEmail(customerIds: string[], subject: string, body: string) {
  return panelRequest<{ sent: number }>('/customers/email', {
    method: 'POST',
    body: JSON.stringify({ customerIds, subject, body }),
  })
}


// ─── Panel: catálogo de productos (RBT-301 a RBT-305) ───────────────────────
// Lo que usa el módulo Productos del panel. `panelGetProducts`/`panelGetProduct`
// de más arriba se comparten con la pantalla de alta de pedidos: no cambiar su
// forma sin revisar ese uso.

export type ProductStatus = 'PUBLISHED' | 'DRAFT'

export type ApiProductRow = {
  id: string
  name: string
  description: string | null
  categoryId: string | null
  categoryName: string | null
  basePrice: number
  comparePrice: number | null
  cost: number | null
  status: ProductStatus
  isFeatured: boolean
  totalStock: number
  /** false = ninguna variante tiene el stock cargado (vidriera o "por pedido"): el panel muestra "—" y no lo cuenta como "sin stock". */
  showStock?: boolean
  /** "Se hace por pedido": sin stock, se muestra en la tienda y solo se consulta por WhatsApp. */
  byOrder?: boolean
  variantCount: number
  primaryImageUrl: string | null
  // Todas las fotos del producto, la que se ve por default primero — para el
  // carrusel de la vista en grilla. Puede venir vacío si no tiene ninguna.
  images: string[]
  createdAt: string
}

// OUT_OF_STOCK no es un estado del producto en la base: el backend lo traduce
// a "todas las variantes sin stock". Se ofrece como filtro porque es como lo
// piensa el dueño.
export type ProductStatusFilter = ProductStatus | 'OUT_OF_STOCK'

export type ProductListFilters = {
  search?: string
  categoryId?: string
  status?: ProductStatusFilter
  page?: number
  limit?: number
}

export function panelListProducts(filters: ProductListFilters = {}) {
  const qs = new URLSearchParams()
  if (filters.search) qs.set('search', filters.search)
  if (filters.categoryId) qs.set('categoryId', filters.categoryId)
  if (filters.status) qs.set('status', filters.status)
  if (filters.page) qs.set('page', String(filters.page))
  if (filters.limit) qs.set('limit', String(filters.limit))
  const query = qs.toString()
  return panelRequest<{ data: ApiProductRow[]; total: number; page: number; limit: number }>(
    `/products${query ? `?${query}` : ''}`,
  )
}

export function panelReorderProducts(categoryId: string, productIds: string[]) {
  return panelRequest<{ ok: boolean }>('/products/reorder', {
    method: 'PATCH',
    body: JSON.stringify({ categoryId, productIds }),
  })
}

// Métricas del encabezado. `valorInventario` = costo cargado × stock, solo de
// los productos que tienen costo; `sinCostoCargado` cuenta los que tienen stock
// pero no costo (no se suman).
export type ApiProductStats = {
  total: number
  publicados: number
  borradores: number
  sinStock: number
  valorInventario: number
  sinCostoCargado?: number
  // Ganancia que dejaría vender todo el stock actual a los precios de hoy:
  // (precio − costo) × unidades, de los productos con costo. Opcionales porque
  // un backend sin desplegar todavía no los manda.
  gananciaEstimada?: number
  margenEstimadoPct?: number | null
}

// Opciones de variante (Color, Talle…) y valores (Crudo, XL…) que el negocio ya
// usó en sus productos, del más al menos usado — para ofrecerlos al cargar uno nuevo.
export type ApiVariantHistory = { name: string; isVisual: boolean; values: string[] }

export function panelGetVariantHistory() {
  return panelRequest<ApiVariantHistory[]>('/products/variant-history')
}

export function panelGetProductStats() {
  return panelRequest<ApiProductStats>('/products/stats')
}

// Detalle completo: es lo que precarga el wizard cuando se edita.
export type ApiProductFull = {
  id: string
  name: string
  description: string | null
  categoryId: string | null
  basePrice: number
  comparePrice: number | null
  cost: number | null
  status: ProductStatus
  isFeatured: boolean
  // "Fondo con IA" premium: flat (plano) usa Gemini, volume (con volumen)
  // usa Workers AI — ver ImageStudioService.generatePremiumBackground().
  photoType: 'flat' | 'volume'
  /** "Se hace por pedido": sin stock, se muestra en la tienda y solo se consulta por WhatsApp. */
  byOrder?: boolean
  // Ficha técnica opcional ("RAM" -> "16GB") — [] = el producto no tiene,
  // el detalle del storefront no muestra la tabla de "Características".
  specs: { label: string; value: string }[]
  // Un link (YouTube/Vimeo/archivo) o el resultado de subirlo — mismo campo
  // que StorefrontConfig.videoUrl (ver parseVideoEmbed en storefront/utils.ts).
  videoUrl: string | null
  // Contenido de la ficha — se edita aparte (panelUpdateProductContent).
  contentBlocks?: ApiProductContentBlock[]
  tags: { id: string; name: string }[]
  options: { id: string; name: string; position: number; isVisual: boolean; values: { id: string; value: string; position: number }[] }[]
  variants: {
    id: string
    sku: string | null
    price: number
    comparePrice: number | null
    /** Costo propio de la variante; null = usa el del producto. */
    cost?: number | null
    isDefault: boolean
    isActive: boolean
    /** false = el negocio (vidriera) dejó el stock en blanco: no se muestra en la tienda. */
    showStock?: boolean
    optionValues: { optionValueId: string; value: string }[]
    stock: { branchId: string; quantity: number; stockMin: number }[]
  }[]
  images: { id: string; url: string; position: number; isPrimary: boolean; optionValueId: string | null; hasAiBackground: boolean; backgroundRemoved: boolean }[]
}

export function panelGetProductFull(id: string) {
  return panelRequest<ApiProductFull>(`/products/${id}`)
}

// El orden de `options` importa: cada variante lista sus `optionValues` en la
// misma posición (["M","Negro"] ↔ [Talle, Color]).
export type UpsertProductInput = {
  name: string
  description?: string
  categoryId?: string
  basePrice: number
  comparePrice?: number
  cost?: number
  status?: ProductStatus
  photoType?: 'flat' | 'volume'
  // "Se hace por pedido" (sin stock, solo consulta por WhatsApp). Omitido en una edición = no cambia.
  byOrder?: boolean
  tagIds?: string[]
  specs?: { label: string; value: string }[]
  videoUrl?: string
  options?: { name: string; values: string[]; isVisual?: boolean }[]
  variants: {
    id?: string
    sku?: string
    price: number
    comparePrice?: number
    // Costo propio (un talle que se repuso a otro precio). null = usa el del producto; omitido al editar = no cambia.
    cost?: number | null
    optionValues: string[]
    // En alta es el stock inicial; al editar una variante que ya existe, es el
    // stock al que tiene que quedar (el backend registra el ajuste).
    initialStock?: number
    stockMin?: number
    // false = esta combinación no se ofrece (se conserva igual, no se borra).
    isActive?: boolean
    // Solo en una vidriera: false = el stock quedó en blanco y la tienda no lo muestra (sin initialStock).
    showStock?: boolean
  }[]
}

export function panelCreateProduct(input: UpsertProductInput) {
  return panelRequest<ApiProductFull>('/products', { method: 'POST', body: JSON.stringify(input) })
}

export type AiAssistInput = {
  name: string
  existingDescription?: string
}

// Opción de variante que Orbi sugiere para ESTE producto (ej. Almacenamiento con
// 128 GB / 256 GB…). `usual` son los valores más habituales entre `values`.
export type AiVariantOption = { name: string; values: string[]; usual: string[] }

export type AiAssistResult = {
  description: string
  suggestedCategoryId: string | null
  suggestedTags: string[]
  suggestedSpecs: { label: string; value: string }[]
}

export function panelAiAssist(input: AiAssistInput) {
  return panelRequest<AiAssistResult>('/products/ai-assist', { method: 'POST', body: JSON.stringify(input) })
}

// Opciones de variante para ESTE producto, en un pedido corto aparte del asistente
// de texto (no genera descripción, categoría ni ficha).
export function panelAiVariants(input: { name: string; description?: string }) {
  return panelRequest<{ suggestedVariants: AiVariantOption[] }>('/products/ai-variants', { method: 'POST', body: JSON.stringify(input) })
}

export type AiScanProductResult = {
  name: string
  description: string
  suggestedCategoryId: string | null
  suggestedTags: string[]
  suggestedSpecs: { label: string; value: string }[]
  suggestedVariants?: AiVariantOption[]
  detectedBrand?: string
  detectedModel?: string
  detectedColor?: string
  imageSearchQuery?: string
}

export type SuggestedProductImage = {
  url: string
  title: string
  sourceUrl?: string
  domain?: string
  provider: 'serper' | 'tavily' | 'duckduckgo'
  /** Miniatura de Google: carga rápido y no depende del sitio de origen. Solo con Serper. */
  thumbnailUrl?: string
  width?: number
  height?: number
}

export async function panelAiScanProduct(file: Blob, filename = 'scan.jpg'): Promise<AiScanProductResult> {
  const form = new FormData()
  form.append('file', file, filename)

  let ultimoError: unknown = null
  for (let intento = 0; intento < 2; intento++) {
    try {
      const res = await authedFetch(`${API_BASE}/products/ai-scan`, { method: 'POST', body: form })
      const body = await res.json().catch(() => null)
      if (!res.ok) {
        // Si el backend devuelve un error transitorio de servidor (500, 502, 503, 504),
        // reintentamos automáticamente una vez tras 1.2 segundos sin alertar al usuario innecesariamente
        if (intento === 0 && res.status >= 500) {
          await new Promise(r => setTimeout(r, 1200))
          continue
        }
        throw new ApiError(res.status, mensajeDeError(res.status, body))
      }
      return body as AiScanProductResult
    } catch (err) {
      ultimoError = err
      if (intento === 0 && !(err instanceof ApiError && err.status < 500)) {
        await new Promise(r => setTimeout(r, 1200))
        continue
      }
      throw err
    }
  }
  throw ultimoError
}

export function panelGetSuggestedImages(query: string, model?: string, brand?: string, color?: string) {
  return panelRequest<SuggestedProductImage[]>('/products/suggested-images', {
    method: 'POST',
    body: JSON.stringify({ query, model, brand, color }),
  })
}

// Importar Excel → paso Fotos. La búsqueda la arma el servidor con el nombre,
// la categoría y el rubro del producto ya importado (con `optionValueId`, para
// las fotos de ese color). Responde 429 al llegar al tope diario del negocio.
export function panelGetWebImageSuggestions(productId: string, optionValueId?: string) {
  return panelRequest<SuggestedProductImage[]>(`/products/${productId}/web-image-suggestions`, {
    method: 'POST',
    body: JSON.stringify(optionValueId ? { optionValueId } : {}),
  })
}

// Guarda una foto sugerida: el servidor la baja y la sube a nuestro storage
// como cualquier otra foto del producto (la URL externa no queda en ningún lado).
export function panelAddProductImageFromWeb(
  productId: string,
  input: { url: string; isPrimary?: boolean; optionValueId?: string },
) {
  return panelRequest<ApiProductImage>(`/products/${productId}/images/from-web`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function panelProxyImage(url: string) {
  return panelRequest<{ dataUrl: string; mimeType: string; size: number }>('/products/proxy-image', {
    method: 'POST',
    body: JSON.stringify({ url }),
  })
}

export function panelUpdateProduct(id: string, input: UpsertProductInput) {
  return panelRequest<ApiProductFull>(`/products/${id}`, { method: 'PUT', body: JSON.stringify(input) })
}

// ─── Actualizar precios con Excel ───────────────────────────────────────────
// Una fila por variante activa (ver precios-lote.service.ts). El código es el
// id de la variante: es lo que el Excel trae de vuelta para saber qué cambiar.
export interface FilaPrecioExcel {
  variantId: string
  nombre: string
  variante: string
  sku: string | null
  categoria: string | null
  precio: number
  stock: number
  estado: 'PUBLISHED' | 'DRAFT' | 'OUT_OF_STOCK'
}
export interface CambioDePrecioExcel {
  variantId: string
  productId: string
  nombre: string
  variante: string
  antes: number
  despues: number
}
export interface ResultadoPreciosExcel {
  cambios: CambioDePrecioExcel[]
  sinCambios: number
  noEncontradas: string[]
  aplicado: boolean
}

export function panelGetFilasPrecios(filters: Pick<ProductListFilters, 'search' | 'categoryId' | 'status'> = {}) {
  const qs = new URLSearchParams()
  if (filters.search) qs.set('search', filters.search)
  if (filters.categoryId) qs.set('categoryId', filters.categoryId)
  if (filters.status) qs.set('status', filters.status)
  const query = qs.toString()
  return panelRequest<FilaPrecioExcel[]>(`/products/precios-lote${query ? `?${query}` : ''}`)
}

/** Con `simular` no guarda nada: devuelve qué cambiaría, para el resumen. */
export function panelActualizarPrecios(items: { variantId: string; price: number }[], simular: boolean) {
  return panelRequest<ResultadoPreciosExcel>('/products/precios-lote', {
    method: 'POST',
    body: JSON.stringify({ items, simular }),
  })
}

// Baja lógica: el producto desaparece del panel pero los pedidos históricos
// que lo referencian siguen intactos.
export function panelDeleteProduct(id: string) {
  return panelRequest<{ ok: boolean }>(`/products/${id}`, { method: 'DELETE' })
}

// La copia nace como borrador y con stock en 0.
export function panelDuplicateProduct(id: string) {
  return panelRequest<ApiProductFull>(`/products/${id}/duplicate`, { method: 'POST' })
}

// Contenido de la ficha (videos alternados con texto, debajo de
// Características) — su propio endpoint, fuera del wizard de alta, para que
// crear un producto no se alargue (ver ContenidoFichaModal.tsx).
export type ApiProductContentBlock = { id: string; url: string; eyebrow?: string; title?: string; text?: string; ctaText?: string }
export function panelUpdateProductContent(id: string, blocks: ApiProductContentBlock[]) {
  return panelRequest<{ contentBlocks: ApiProductContentBlock[] }>(`/products/${id}/content`, {
    method: 'PUT',
    body: JSON.stringify({ blocks }),
  })
}

// Estrella de "destacado" en la grilla/tabla — no está en el wizard de
// creación a propósito (ver ProductsService.update() en el backend).
export function panelToggleProductFeatured(id: string, isFeatured: boolean) {
  return panelRequest<{ ok: boolean }>(`/products/${id}/featured`, {
    method: 'PATCH',
    body: JSON.stringify({ isFeatured }),
  })
}

// Cambio rápido de estado (Borrador <-> Publicado) desde la card/fila del catálogo
export function panelUpdateProductStatus(id: string, status: 'PUBLISHED' | 'DRAFT') {
  return panelRequest<{ ok: boolean; status: 'PUBLISHED' | 'DRAFT' }>(`/products/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}

// ── Imágenes ────────────────────────────────────────────────────────────────
// Multipart: no puede pasar por panelRequest() porque el navegador tiene que
// poner el Content-Type con su boundary. Mismo patrón que uploadLogo().
//
// `optionValueId` asocia la imagen a un valor de opción (ej. el color "Negro"),
// así la galería cambia cuando el cliente elige ese color en la tienda.
export type ApiProductImage = {
  id: string
  url: string
  position: number
  isPrimary: boolean
  optionValueId: string | null
  // Compuesta por "Fondo con IA" (ver EstudioFondoModal) — el storefront la
  // muestra con object-fit:cover en vez de contain, ver ProdImage/Thumb.tsx.
  hasAiBackground: boolean
  // El sistema le quitó el fondo ("Quitar fondo"); el panel muestra "Sin fondo"
  // al editar y puede volver a la foto original, ver panelSetProductImageBackground.
  backgroundRemoved: boolean
}

export async function panelUploadProductImage(
  productId: string,
  file: Blob,
  filename: string,
  opts: { isPrimary?: boolean; optionValueId?: string; removeBackground?: boolean; hasAiBackground?: boolean } = {},
) {
  const form = new FormData()
  form.append('file', file, filename)
  if (opts.isPrimary) form.append('isPrimary', 'true')
  if (opts.optionValueId) form.append('optionValueId', opts.optionValueId)
  // Paquete "Avanzado" — el backend rechaza esto (ADDON_REQUIRED:ADVANCED) si
  // el negocio no tiene el add-on activo, ver products.service.ts#addImage.
  if (opts.removeBackground) form.append('removeBackground', 'true')
  if (opts.hasAiBackground) form.append('hasAiBackground', 'true')

  const res = await authedFetch(`${API_BASE}/products/${productId}/images`, { method: 'POST', body: form })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const message = mensajeDeError(res.status, body)
    throw new ApiError(res.status, Array.isArray(message) ? message.join(', ') : message)
  }
  return body as ApiProductImage
}

// ── Estudio de imágenes con IA (paquete "Avanzado") — fondos para fotos de
// producto. No toca el catálogo: opera sobre el archivo ANTES de subirlo
// (reemplaza el File pendiente en el estado del wizard), el upload real
// sigue siendo panelUploadProductImage de arriba, como si el vendedor
// hubiera elegido esa foto ya con el fondo puesto.
// previewUrl null: el estilo "sin_fondo" (no compone nada, ver
// ImageStudioController.listBackgroundStyles) — el panel le da un
// tratamiento visual propio (checkerboard) en vez de un <img>.
export type ApiBackgroundStyle = { key: string; label: string; previewUrl: string | null }

// Pide sesión de member (como cualquier otra ruta del panel) pero NO el
// add-on Avanzado — es catálogo estático, no gasta nada, y el panel lo
// necesita para poder mostrarlo como upsell aunque el negocio todavía no
// tenga el paquete.
export function panelListBackgroundStyles(opts: { photoType?: 'flat' | 'volume' } = {}) {
  const params = new URLSearchParams()
  if (opts.photoType) params.set('photoType', opts.photoType)
  const qs = params.toString()
  return panelRequest<ApiBackgroundStyle[]>(`/image-studio/background-styles${qs ? `?${qs}` : ''}`)
}

export type ApiImageStudioResult = { base64: string; mimeType: string; advertencia?: string }

// `{ file, filename }` para una foto pendiente (recién elegida, todavía no
// subida) o `{ imageUrl }` para una YA GUARDADA de un producto en edición —
// el backend la baja server-side (resolverImagenPorUrl, con chequeo de que
// sea de nuestro propio storage) para no pegarle a CORS del storage desde
// el navegador.
export async function panelGenerateProductBackground(
  origen: { file: Blob; filename: string } | { imageUrl: string },
  opts: { estilo?: string; descripcion?: string; photoType?: 'flat' | 'volume' } = {},
) {
  const form = new FormData()
  if ('imageUrl' in origen) {
    form.append('imageUrl', origen.imageUrl)
  } else {
    form.append('file', origen.file, origen.filename)
  }
  if (opts.estilo) form.append('estilo', opts.estilo)
  if (opts.descripcion) form.append('descripcion', opts.descripcion)
  if (opts.photoType) form.append('photoType', opts.photoType)

  const res = await authedFetch(`${API_BASE}/image-studio/background`, { method: 'POST', body: form })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    // ADDON_REQUIRED:ADVANCED puede llegar acá (mismo formato que el resto
    // de AddonGuard) pero no debería pasar en uso normal: el botón que
    // dispara esto ya está gateado por el mismo `avanzado` que "Quitar
    // fondo" en ProductoNuevo.tsx — mensajeDeError NO lo traduce, devuelve
    // el string crudo tal cual.
    const message = mensajeDeError(res.status, body)
    throw new ApiError(res.status, Array.isArray(message) ? message.join(', ') : message)
  }
  return body as ApiImageStudioResult
}

// Alternativa a pegar un link en el video del producto (mismo criterio que
// panelUploadStorefrontVideo, arriba) — no pide productId: puede subirse
// ANTES de crear el producto (misma etapa del wizard que las fotos), la URL
// resultante recién se manda al crear/actualizar, junto con el resto del form.
// Se mantiene por compatibilidad con pestañas viejas ya abiertas — el flujo
// nuevo es panelPresignProductVideo, ver más abajo.
export async function panelUploadProductVideo(file: Blob, filename: string) {
  const form = new FormData()
  form.append('file', file, filename)
  const res = await authedFetch(`${API_BASE}/products/upload-video`, { method: 'POST', body: form })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const message = mensajeDeError(res.status, body)
    throw new ApiError(res.status, Array.isArray(message) ? message.join(', ') : message)
  }
  return body as { url: string }
}

// Subida directa a R2 desde el navegador — ver el comentario de
// subirVideoDirectoAR2/panelPresignStorefrontVideo más arriba, mismo
// mecanismo, acá con el endpoint de catálogo.
export function panelPresignProductVideo(file: Blob, onProgress?: (pct: number) => void) {
  return subirVideoDirectoAR2(file, '/products/video-upload-url', onProgress)
}

export function panelDeleteProductImage(productId: string, imageId: string) {
  return panelRequest<{ ok: boolean }>(`/products/${productId}/images/${imageId}`, { method: 'DELETE' })
}

// Quita (true) o devuelve (false) el fondo de una foto YA guardada — mismo
// registro para fotos principales y de variantes. Necesita el paquete Avanzado.
export function panelSetProductImageBackground(productId: string, imageId: string, removeBackground: boolean) {
  return panelRequest<{ id: string; url: string; backgroundRemoved: boolean }>(
    `/products/${productId}/images/${imageId}/background`,
    { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ removeBackground }) },
  )
}

// Rota 90° en sentido horario una foto ya guardada.
export function panelRotateProductImage(productId: string, imageId: string) {
  return panelRequest<{ id: string; url: string }>(
    `/products/${productId}/images/${imageId}/rotate`,
    { method: 'POST' },
  )
}

export function panelReorderProductImages(
  productId: string,
  items: { id: string; position: number }[],
  primaryId?: string,
) {
  return panelRequest<{ ok: boolean }>(`/products/${productId}/images/reorder`, {
    method: 'PATCH',
    body: JSON.stringify({ items, ...(primaryId ? { primaryId } : {}) }),
  })
}

// ── Categorías (RBT-305) ────────────────────────────────────────────────────
// Sin `flat` devuelve el árbol armado (cada nodo con sus `children`); con
// `flat=true`, la lista plana que necesitan los selects.

export type ApiCategory = {
  id: string
  name: string
  slug: string
  icon: string | null
  color: string | null
  imageUrl: string | null
  parentId: string | null
  isActive: boolean
  position: number
  productCount: number
}

export type ApiCategoryNode = ApiCategory & { children: ApiCategoryNode[] }

export function panelGetCategoryTree() {
  return panelRequest<ApiCategoryNode[]>('/categories')
}

export function panelGetCategoriesFlat() {
  return panelRequest<ApiCategory[]>('/categories?flat=true')
}

export type UpsertCategoryInput = {
  name: string
  slug?: string
  icon?: string
  color?: string
  // null explícito = sacar la imagen (vuelve a icono+color); undefined = no
  // tocar el campo.
  imageUrl?: string | null
  parentId?: string | null
  isActive?: boolean
}

export function panelCreateCategory(input: UpsertCategoryInput) {
  return panelRequest<ApiCategory>('/categories', { method: 'POST', body: JSON.stringify(input) })
}

export function panelUpdateCategory(id: string, input: UpsertCategoryInput) {
  return panelRequest<ApiCategory>(`/categories/${id}`, { method: 'PUT', body: JSON.stringify(input) })
}

// El backend responde 422 si la categoría todavía tiene productos o
// subcategorías colgando — ese mensaje se muestra tal cual al usuario.
export function panelDeleteCategory(id: string) {
  return panelRequest<{ ok: boolean }>(`/categories/${id}`, { method: 'DELETE' })
}

// ── Etiquetas ───────────────────────────────────────────────────────────────
// Vienen ordenadas por uso (las más usadas primero) para poder ofrecerlas como
// sugerencia en el wizard y no volver a tipearlas.

export type ApiTag = { id: string; name: string; createdAt: string; usageCount: number }

export function panelGetTags() {
  return panelRequest<ApiTag[]>('/tags')
}

export function panelCreateTag(name: string) {
  return panelRequest<ApiTag>('/tags', { method: 'POST', body: JSON.stringify({ name }) })
}

// ── Reporte de productos ────────────────────────────────────────────────────

export type ApiProductsReport = {
  periodoDias: number
  resumen: {
    productosVendidos: number; unidadesVendidas: number; importeVendido: number; variantesConVenta: number
    // Ganancia estimada. Todo opcional: un backend sin desplegar no lo manda.
    gananciaVendida?: number                 // ingresos − costo de lo vendido, solo productos con costo
    margenVendidoPct?: number | null
    importeSinCosto?: number                 // lo vendido de productos sin costo (queda fuera de la ganancia)
    gananciaInventario?: number              // (precio − costo) × stock actual
    margenInventarioPct?: number | null
    productosSinCosto?: number               // con stock pero sin costo cargado
  }
  masVendidos: { id: string; name: string; categoryName: string | null; primaryImageUrl: string | null; unidades: number; importe: number; ganancia?: number | null }[]
  sinRotacion: { id: string; name: string; categoryName: string | null; primaryImageUrl: string | null; stock: number }[]
  stockCritico: {
    productId: string; productName: string; variantId: string; sku: string | null
    variantLabel: string | null; primaryImageUrl: string | null; cantidad: number; stockMin: number
  }[]
  porCategoria: { id: string; name: string; productos: number; valor: number }[]
}

export function panelGetProductsReport(days?: number) {
  return panelRequest<ApiProductsReport>(`/reports/products${days ? `?days=${days}` : ''}`)
}

// ── Reporte de ventas (historial de pedidos) ────────────────────────────────
// Los KPIs que encabezan el historial: el mes en curso, el mes pasado y la
// variacion entre ambos (en %, salvo la tasa de cancelacion que va en puntos).

export type ApiSalesReportResumen = {
  ventas: number
  pedidos: number
  ticketPromedio: number
  tasaCancelacion: number
}

export type ApiSalesReport = {
  mes: string
  actual: ApiSalesReportResumen
  anterior: ApiSalesReportResumen
  deltas: ApiSalesReportResumen
}

export function panelGetSalesReport() {
  return panelRequest<ApiSalesReport>('/reports/sales')
}

// ── Dashboard (Fase 4 — Ale) ────────────────────────────────────────────────
// Todo lo que muestra la pantalla de inicio en una sola respuesta: KPIs del
// período elegido con sus deltas, alertas accionables, la serie de la semana,
// los rankings del Top y la actividad reciente.

export type ApiDashboardReport = {
  desde: string
  hasta: string
  kpis: {
    ventas: number
    // Ganancia del período: ingresos de productos con costo cargado − su costo − devoluciones
    // aprobadas (puede ser negativa). `gananciaCoberturaPct` es qué parte de los ingresos de
    // productos tiene costo cargado (0–100); null si no hubo ventas de productos.
    ganancias?: number
    gananciaCoberturaPct?: number | null
    pedidos: number
    ticketPromedio: number
    clientesNuevos: number
    pedidosPendientes: number
    comisionMp: number
    visitas?: number
    visitasTotal?: number
    visitasSubdominio?: number
    visitasDominio?: number
    visitasTotalSubdominio?: number
    visitasTotalDominio?: number
    deltas: { ventas: number; ganancias?: number; pedidos: number; ticketPromedio: number; clientesNuevos: number; comisionMp: number; visitas?: number }
  }
  alertas: {
    stockCritico: number
    pagosPorConfirmar: number
    pedidosPendientes: number
    pedidosSinAtender: number
  }
  serieSemana: { labels: string[]; valores: number[]; totalAnterior: number }
  top: {
    productos: { id: string; name: string; img?: string | null; unidades: number; importe: number }[]
    categorias: { label: string; value: number }[]
    canal: { label: string; value: number }[]
  }
  actividad: {
    id: string
    orderNumber: number
    customerName: string | null
    total: number
    status: ApiOrderStatus
    createdAt: string
    // Resumen de qué compró ("1× Remera Oversize · 2× Gorra"), pre-armado.
    productos?: string
  }[]
}

// from/to en formato YYYY-MM-DD (inclusive). Sin parámetros = hoy.
export function panelGetDashboardReport(from?: string, to?: string) {
  const q = new URLSearchParams()
  if (from) q.set('from', from)
  if (to) q.set('to', to)
  const qs = q.toString()
  return panelRequest<ApiDashboardReport>(`/reports/dashboard${qs ? `?${qs}` : ''}`)
}

// ── Dashboard avanzado ──────────────────────────────────────────────────────
// Las métricas del desplegable "Métricas avanzadas" del inicio. Se piden recién
// al abrirlo (GET /reports/dashboard/advanced). Cada métrica viene para el
// período elegido (`actual`) y el anterior de igual largo (`anterior`). Los
// porcentajes son `null` cuando no hay base para calcularlos (ej: conversión sin
// visitas, margen sin ningún producto con costo cargado) — no se muestra un 0.

export type ApiMetricasPeriodo = {
  pedidos: number
  cancelados: number
  tasaCancelacionPct: number | null
  ventas: number
  /** Ingreso neto de productos (con todos los descuentos aplicados), sin envío. */
  ingresos: number
  costo: number
  /** Ingresos − costo, solo de lo que tiene costo cargado. Estimación. */
  ganancia: number
  margenPct: number | null
  /** % de los ingresos que entra en la ganancia (el resto no tiene costo cargado). */
  coberturaCostoPct: number | null
  unidades: number
  unidadesPorPedido: number
  descuentos: number
  visitas: number
  conversionPct: number | null
  devuelto: number
  tasaDevolucionPct: number | null
  compradores: number
  recurrentes: number
  recurrentesPct: number | null
}

export type ApiDashboardAvanzado = {
  desde: string
  hasta: string
  actual: ApiMetricasPeriodo
  anterior: ApiMetricasPeriodo
  clientes: { compradores: number; recurrentes: number; nuevos: number; sinRegistrar: number }
  porFranja: { granularidad: 'hora' | 'dia' | 'semana'; labels: string[]; ventas: number[]; ganancia: number[] }
  /** Pedidos por hora del día (24 posiciones, hora de Argentina). */
  porHora: number[]
  /** Pedidos por día de la semana, 0 = domingo … 6 = sábado. */
  porDiaSemana: number[]
  porCategoria: { label: string; ingresos: number; ganancia: number | null; margenPct: number | null }[]
  inventario: { valorCosto: number; valorVenta: number; gananciaPotencial: number; margenPct: number | null; sinCosto: number }
}

export function panelGetDashboardAvanzado(from?: string, to?: string) {
  const q = new URLSearchParams()
  if (from) q.set('from', from)
  if (to) q.set('to', to)
  const qs = q.toString()
  return panelRequest<ApiDashboardAvanzado>(`/reports/dashboard/advanced${qs ? `?${qs}` : ''}`)
}

// Cómo encuentran a la tienda en Google (GET /reports/dashboard/google): lo que muestra la sección
// "Cómo te encuentran en Google" de las métricas avanzadas. `ctr` es una fracción (0,035 = 3,5 %).
export type ApiGoogleTotales = { clics: number; impresiones: number; ctr: number; posicion: number }
export type ApiDashboardGoogle =
  | { disponible: false; motivo: 'conectando' | 'no_disponible' }
  | {
      disponible: true
      periodo: { desde: string; hasta: string }
      rendimiento: ApiGoogleTotales | null
      anterior: ApiGoogleTotales | null
      consultas: { consulta: string; clics: number; impresiones: number; posicion: number }[]
      paginas: { ruta: string; clics: number; impresiones: number }[]
      portadaEnGoogle: boolean | null
    }

export function panelGetDashboardGoogle(from?: string, to?: string) {
  const q = new URLSearchParams()
  if (from) q.set('from', from)
  if (to) q.set('to', to)
  const qs = q.toString()
  return panelRequest<ApiDashboardGoogle>(`/reports/dashboard/google${qs ? `?${qs}` : ''}`)
}

// ── Reporte de pagos (RBT-619) ───────────────────────────────────────────────
// Ingresos por medio de pago — posible desde que cada pedido deja un Payment
// real sin importar el medio (antes solo Mercado Pago/nota de crédito).
export type ApiPaymentsReport = {
  desde: string
  hasta: string
  porMedio: { method: string; monto: number; comision: number; cantidad: number }[]
  total: number
}

export function panelGetPaymentsReport(from?: string, to?: string) {
  const q = new URLSearchParams()
  if (from) q.set('from', from)
  if (to) q.set('to', to)
  const qs = q.toString()
  return panelRequest<ApiPaymentsReport>(`/reports/payments${qs ? `?${qs}` : ''}`)
}

// ── Reporte de clientes (Fase 4 — Ale) ──────────────────────────────────────
// El segmento lo calcula el backend al leer (vip / recurrente / nuevo /
// inactivo) — no existe un campo guardado en la base.

export type ApiSegmento = 'vip' | 'recurrente' | 'nuevo' | 'inactivo'

export type ApiCustomersReportRow = {
  id: string
  nombre: string
  pedidos: number
  gastado: number
  ultimaCompra: string | null
  creadoEl: string
  segmento: ApiSegmento
}

export type ApiCustomersReport = {
  metricas: {
    activos: number
    nuevosMes: number
    deltaNuevosMes: number
    recurrentesPct: number
    ltvPromedio: number
    totalClientes: number
  }
  nuevosPorSemana: { label: string; value: number }[]
  segmentacion: { segmento: ApiSegmento; cantidad: number }[]
  topClientes: ApiCustomersReportRow[]
  clientes: ApiCustomersReportRow[]
}

export function panelGetCustomersReport() {
  return panelRequest<ApiCustomersReport>('/reports/customers')
}

// ── Búsqueda global del panel (Fase 4 — Ale) ────────────────────────────────
// Un solo pedido que busca en pedidos, clientes, productos y descuentos.
// Cada grupo llega vacío si el miembro no tiene permiso para ver esa sección.

export type ApiSearchResults = {
  query: string
  pedidos: { id: string; orderNumber: number; customerName: string | null; total: number; status: ApiOrderStatus; createdAt: string }[]
  clientes: { id: string; nombre: string; email: string | null; phone: string | null }[]
  productos: { id: string; name: string; basePrice: number; status: string; imageUrl: string | null }[]
  descuentos: { id: string; name: string; code: string | null; isActive: boolean; esCupon: boolean }[]
}

export function panelSearch(q: string) {
  return panelRequest<ApiSearchResults>(`/search?q=${encodeURIComponent(q)}`)
}

// ── Equipo: miembros (Fase 4 — Ale) ─────────────────────────────────────────
// La pestaña Miembros de Configuración → Equipo, ahora contra la base real.
// Invitar genera la contraseña temporal en el backend (que además la manda
// por email) y la devuelve para poder copiarla del panel.

export type ApiMember = {
  id: string
  name: string
  email: string
  role: { id: string; name: string }
  status: 'ACTIVE' | 'PENDING'
  hasTempPassword: boolean
  lastAccessAt: string | null
}

export function getMembers() {
  return panelRequest<ApiMember[]>('/members')
}

// ── Registro de actividad (audit_logs) ──────────────────────────────────────
// Hallazgo `auditoria-sin-pantalla` de la auditoría interna: desde el 10/09
// las acciones sensibles del panel quedan en audit_logs y GET /audit-logs ya
// responde con el permiso config.audit.view, pero el dueño no tenía dónde
// verlas. La pantalla es Configuración → Registro de actividad.
//
// Solo lectura: el backend no expone ningún endpoint para editar ni borrar el
// registro, a propósito (ver audit.controller.ts).

export type ApiAuditAction = 'CREATE' | 'UPDATE' | 'ACTIVATE' | 'DEACTIVATE' | 'DELETE'

export type ApiAuditLog = {
  id: string
  entityType: string
  entityId: string
  action: ApiAuditAction
  memberId: string | null
  memberName: string | null
  changes: { field: string; before?: unknown; after?: unknown }[] | null
  createdAt: string
}

export type ApiAuditLogsPage = { data: ApiAuditLog[]; total: number; page: number; limit: number }

export type AuditLogsFiltros = {
  entityType?: string
  memberId?: string
  /** ISO 8601. El backend compara contra created_at. */
  from?: string
  to?: string
  page?: number
  limit?: number
}

export function panelListAuditLogs(filtros: AuditLogsFiltros = {}) {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(filtros)) {
    if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  }
  const qs = q.toString()
  return panelRequest<ApiAuditLogsPage>(`/audit-logs${qs ? `?${qs}` : ''}`)
}

export function inviteMember(input: { name: string; email: string; roleId: string }) {
  return panelRequest<{ id: string; name: string; email: string; status: string; hasTempPassword: boolean; tempPassword: string; emailSent?: boolean }>(
    '/members/invite',
    { method: 'POST', body: JSON.stringify(input) },
  )
}

export function updateMember(id: string, input: { name?: string; roleId?: string }) {
  return panelRequest<ApiMember>(`/members/${id}`, { method: 'PUT', body: JSON.stringify(input) })
}

export function removeMember(id: string) {
  return panelRequest<{ ok: boolean }>(`/members/${id}`, { method: 'DELETE' })
}

// Devuelve la contraseña temporal nueva para copiar; con sendEmail también
// se la manda al miembro por correo.
export function resetMemberPassword(id: string, sendEmail: boolean) {
  return panelRequest<{ tempPassword: string; emailSent: boolean }>(`/members/${id}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ sendEmail }),
  })
}

// ── Preferencias de notificaciones (Fase 4 — Ale) ───────────────────────────
// La matriz evento × canal que consume el motor de notificaciones de Alan.

// WhatsApp se sacó como canal (19/08): nunca llegaba de verdad (el despacho
// del backend era un stub). La clave queda opcional solo para leer matrices
// guardadas de antes; el panel no la muestra ni la manda.
// `whatsapp_orbi`: solo en `nuevo_pedido` y solo se guarda en false (el dueño apagó los pedidos por WhatsApp).
export type ApiNotificationChannels = { panel: boolean; email: boolean; whatsapp?: boolean; whatsapp_orbi?: boolean }
export type ApiNotificationMatrix = Record<string, ApiNotificationChannels>

export function panelGetNotificationConfig() {
  return panelRequest<{ matrix: ApiNotificationMatrix }>('/business/notification-config')
}

export function panelUpdateNotificationConfig(matrix: ApiNotificationMatrix) {
  return panelRequest<{ matrix: ApiNotificationMatrix }>('/business/notification-config', {
    method: 'PUT',
    body: JSON.stringify({ matrix }),
  })
}

// ── Descuentos (RBT-613/614) ────────────────────────────────────────────────
// Solo cubre `code = null` (descuentos, no cupones — RBT-615/616 no tiene
// backend todavía). Los 3 tipos avanzados (BUY_X_PAY_Y/BUY_X_GET_Z/VOLUME) no
// existen del lado del backend: `type`/`scope`/`application` solo listan los
// valores que el backend realmente acepta.

export type ApiDiscountType = 'PERCENT_PRODUCT' | 'AMOUNT_PRODUCT' | 'PERCENT_TICKET' | 'AMOUNT_TICKET'
export type ApiDiscountScope = 'PRODUCT' | 'CATEGORY' | 'TICKET'
export type ApiDiscountApplication = 'AUTOMATIC' | 'MANUAL'
// 'agotado' lo deriva el backend para el badge, pero NO es un valor válido del
// filtro `status` (ver find-discounts-query.dto.ts) — por eso no está en
// DiscountListFilters.status abajo.
export type ApiDiscountEstado = 'activo' | 'inactivo' | 'programado' | 'expirado' | 'agotado'

export type ApiDiscountRow = {
  id: string
  name: string
  type: ApiDiscountType
  value: number
  scope: ApiDiscountScope
  application: ApiDiscountApplication
  alcanceResumen: string
  startDate: string
  endDate: string | null
  recurrente: boolean
  maxUsesTotal: number | null
  usesConsumed: number
  isActive: boolean
  estado: ApiDiscountEstado
  // Es la "Oferta relámpago" (paquete Avanzado, RBT-675): reloj en la portada
  // hasta `endDate`. Una sola por negocio. El panel la lee como tipo propio.
  countdown: boolean
  createdAt: string
}

export type ApiDiscountDetail = ApiDiscountRow & {
  productLevel: 'padre' | 'variante' | null
  minQuantity: number | null
  minAmount: number | null
  activeDays: number[]
  startTime: string | null
  endTime: string | null
  maxUsesPerCustomer: number | null
  priority: number
  productIds: string[]
  categoryIds: string[]
  createdBy: string
  /** Nombre de quien lo creó (null si esa cuenta ya no existe, o con una API anterior). */
  createdByName?: string | null
  updatedAt: string
  linkActive: boolean
}

export type ApiUpsertDiscountInput = {
  name: string
  type: ApiDiscountType
  value: number
  scope: ApiDiscountScope
  productLevel?: 'padre' | 'variante'
  minQuantity?: number
  minAmount?: number
  application?: ApiDiscountApplication
  startDate: string
  endDate?: string
  activeDays?: number[]
  startTime?: string
  endTime?: string
  maxUsesTotal?: number
  maxUsesPerCustomer?: number
  priority?: number
  productIds?: string[]
  categoryIds?: string[]
  linkActive?: boolean
  // Oferta relámpago: true la prende en este descuento (y se la saca al que la
  // tenía); false la apaga si era de este; ausente = no tocar lo que estaba.
  countdown?: boolean
  countdownFormat?: string
  countdownDesign?: string
}

export type DiscountListFilters = {
  status?: Exclude<ApiDiscountEstado, 'agotado'>
  type?: ApiDiscountType
  // Solo la oferta relámpago (el filtro "Tipo" del panel para ese tipo).
  countdown?: boolean
  search?: string
  page?: number
  limit?: number
}

export function panelListDiscounts(filters: DiscountListFilters = {}) {
  const qs = new URLSearchParams()
  if (filters.status) qs.set('status', filters.status)
  if (filters.type) qs.set('type', filters.type)
  if (filters.countdown) qs.set('countdown', 'true')
  if (filters.search) qs.set('search', filters.search)
  if (filters.page) qs.set('page', String(filters.page))
  if (filters.limit) qs.set('limit', String(filters.limit))
  const query = qs.toString()
  return panelRequest<{ data: ApiDiscountRow[]; total: number; page: number; limit: number }>(
    `/discounts${query ? `?${query}` : ''}`,
  )
}

export function panelGetDiscount(id: string) {
  return panelRequest<ApiDiscountDetail>(`/discounts/${id}`)
}

export function panelCreateDiscount(input: ApiUpsertDiscountInput) {
  return panelRequest<ApiDiscountDetail>('/discounts', { method: 'POST', body: JSON.stringify(input) })
}

export function panelUpdateDiscount(id: string, input: ApiUpsertDiscountInput) {
  return panelRequest<ApiDiscountDetail>(`/discounts/${id}`, { method: 'PUT', body: JSON.stringify(input) })
}

// El backend invierte isActive tal cual está en ese momento (no recibe un
// valor destino) — el switch del panel ya refleja el estado actual, así que
// clickearlo siempre significa "lo contrario de lo que se ve".
export function panelToggleDiscount(id: string) {
  return panelRequest<ApiDiscountDetail>(`/discounts/${id}/toggle`, { method: 'PATCH' })
}

export function panelDeleteDiscount(id: string) {
  return panelRequest<{ ok: boolean }>(`/discounts/${id}`, { method: 'DELETE' })
}

// ── Cupones (RBT-615) ───────────────────────────────────────────────────────
// Cupones = filas de discounts con code≠null. Mismo patrón que descuentos, con
// los campos propios de cupón (code, isPrivate, maxUsesPerCustomer, link).

export type ApiCouponType = 'PERCENT_PRODUCT' | 'AMOUNT_PRODUCT' | 'PERCENT_TICKET' | 'AMOUNT_TICKET'
export type ApiCouponScope = 'PRODUCT' | 'CATEGORY' | 'TICKET'
// 'agotado' lo deriva el backend para el badge, pero NO es filtrable (ver el
// DTO del backend) — por eso queda afuera de CouponListFilters.status.
export type ApiCouponEstado = 'activo' | 'inactivo' | 'programado' | 'expirado' | 'agotado'

export type ApiCouponRow = {
  id: string
  code: string
  name: string
  type: ApiCouponType
  value: number
  scope: ApiCouponScope
  alcanceResumen: string
  startDate: string
  endDate: string | null
  maxUsesTotal: number | null
  maxUsesPerCustomer: number | null
  usesConsumed: number
  isPrivate: boolean
  isActive: boolean
  estado: ApiCouponEstado
  linkActive: boolean
  createdAt: string
}

export type ApiCouponDetail = ApiCouponRow & {
  productLevel: 'padre' | 'variante' | null
  minAmount: number | null
  linkRedirect: string | null
  productIds: string[]
  categoryIds: string[]
  createdBy: string
  updatedAt: string
}

export type ApiUpsertCouponInput = {
  code: string
  name: string
  type: ApiCouponType
  value: number
  scope: ApiCouponScope
  productLevel?: 'padre' | 'variante'
  minAmount?: number
  maxUsesTotal?: number
  maxUsesPerCustomer?: number
  isPrivate?: boolean
  startDate: string
  endDate?: string
  linkActive?: boolean
  linkRedirect?: string
  productIds?: string[]
  categoryIds?: string[]
}

export type CouponListFilters = {
  status?: Exclude<ApiCouponEstado, 'agotado'>
  type?: ApiCouponType
  search?: string
  page?: number
  limit?: number
}

export function panelListCoupons(filters: CouponListFilters = {}) {
  const qs = new URLSearchParams()
  if (filters.status) qs.set('status', filters.status)
  if (filters.type) qs.set('type', filters.type)
  if (filters.search) qs.set('search', filters.search)
  if (filters.page) qs.set('page', String(filters.page))
  if (filters.limit) qs.set('limit', String(filters.limit))
  const query = qs.toString()
  return panelRequest<{ data: ApiCouponRow[]; total: number; page: number; limit: number }>(
    `/coupons${query ? `?${query}` : ''}`,
  )
}

export function panelGetCoupon(id: string) {
  return panelRequest<ApiCouponDetail>(`/coupons/${id}`)
}

export function panelCreateCoupon(input: ApiUpsertCouponInput) {
  return panelRequest<ApiCouponDetail>('/coupons', { method: 'POST', body: JSON.stringify(input) })
}

export function panelUpdateCoupon(id: string, input: ApiUpsertCouponInput) {
  return panelRequest<ApiCouponDetail>(`/coupons/${id}`, { method: 'PUT', body: JSON.stringify(input) })
}

// Igual que descuentos: el backend invierte isActive tal cual está.
export function panelToggleCoupon(id: string) {
  return panelRequest<ApiCouponDetail>(`/coupons/${id}/toggle`, { method: 'PATCH' })
}

export function panelDeleteCoupon(id: string) {
  return panelRequest<{ ok: boolean }>(`/coupons/${id}`, { method: 'DELETE' })
}

// Envío libre del link de un cupón exclusivo — a diferencia de
// sendCustomersEmail() (POST /customers/email), NO exige que `to` sea un
// cliente registrado. Puede ser cualquier dirección. El asunto y el cuerpo los
// arma el servidor a partir del cupón (auditoría interna 10/09): el panel ya
// no manda HTML.
export function sendCouponLinkEmail(couponId: string, to: string, nombreDestino?: string) {
  return panelRequest<{ sent: boolean }>('/coupons/link-email', {
    method: 'POST',
    body: JSON.stringify({ couponId, to, ...(nombreDestino ? { nombreDestino } : {}) }),
  })
}

// ── Métricas de descuentos/cupones ──────────────────────────────────────────
// El backend devuelve exactamente el shape `MetricasResumen` del front (mismas
// keys), así que no hace falta adaptador. Datos reales desde que el checkout
// del storefront escribe DiscountRedemption al confirmar una venta con
// descuento/cupón (RBT-616).
export function panelGetMetrics(filtros: Partial<MetricasFiltros> = {}) {
  const qs = new URLSearchParams()
  if (filtros.rango) qs.set('rango', filtros.rango)
  if (filtros.canal && filtros.canal !== 'todos') qs.set('canal', filtros.canal)
  if (filtros.tipo && filtros.tipo !== 'todos') qs.set('tipo', filtros.tipo)
  if (filtros.fechaDesde) qs.set('fechaDesde', filtros.fechaDesde)
  if (filtros.fechaHasta) qs.set('fechaHasta', filtros.fechaHasta)
  const query = qs.toString()
  return panelRequest<MetricasResumen>(`/discounts/metrics${query ? `?${query}` : ''}`)
}

// ─── Storefront: cuenta del cliente (/me/*) — RBT-628/629/630/631 ────────────
// Mismo transporte que el panel (authedFetch: Bearer en memoria + slug del host,
// con refresh automático). Todo scopeado al customerId del token por el backend.

export type MeProfile = {
  id: string; firstName: string; lastName: string | null; email: string | null
  phone: string | null; birthDate: string | null
  avatarUrl: string | null; emailVerified: boolean
}
export type MeAddress = {
  id: string; alias: string | null; street: string; floor: string | null
  depto: string | null; referencia: string | null; provincia: string | null
  city: string; zip: string | null; isDefault: boolean
}
export type MeAddressInput = {
  alias?: string; street: string; floor?: string; depto?: string; referencia?: string
  provincia?: string; city: string; zip?: string; isDefault?: boolean
}
export type MeOrderRow = {
  id: string; orderNumber: number; status: string
  subtotal: number; discountTotal: number; total: number; itemCount: number; createdAt: string
  // Resumen liviano para el badge de "Mis pedidos" — el detalle completo de
  // cada devolución vive en meGetOrder(id).returns.
  devolucionAprobada: boolean
  notaCreditoMonto: number
}
export type MeOrdersResponse = { data: MeOrderRow[]; resumen: { cantidadPedidos: number; totalGastado: number } }
export type MeSession = {
  id: string; deviceInfo: { userAgent: string | null; ip: string | null } | null
  createdAt: string; expiresAt: string; isCurrent: boolean
}

// Datos personales (RBT-630)
export function meGetProfile() { return panelRequest<MeProfile>('/me') }
// currentPassword: obligatoria solo si el email cambia (auditoría interna 10/09).
export function meUpdateProfile(input: Partial<Pick<MeProfile, 'firstName' | 'lastName' | 'email' | 'phone' | 'birthDate'>> & { currentPassword?: string }) {
  return panelRequest<MeProfile>('/me', { method: 'PATCH', body: JSON.stringify(input) })
}
export function meChangePassword(input: { currentPassword: string; newPassword: string }) {
  return panelRequest<{ message: string }>('/me/change-password', { method: 'POST', body: JSON.stringify(input) })
}
export async function meUploadAvatar(file: File): Promise<{ avatarUrl: string | null }> {
  const fd = new FormData()
  fd.append('file', file)
  const res = await authedFetch(`${API_BASE}/me/avatar`, { method: 'POST', body: fd })
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, mensajeDeError(res.status, body))
  return body as { avatarUrl: string | null }
}

// Direcciones (RBT-629)
export function meListAddresses() { return panelRequest<MeAddress[]>('/me/addresses') }
export function meCreateAddress(input: MeAddressInput) { return panelRequest<MeAddress>('/me/addresses', { method: 'POST', body: JSON.stringify(input) }) }
export function meUpdateAddress(id: string, input: MeAddressInput) { return panelRequest<MeAddress>(`/me/addresses/${id}`, { method: 'PUT', body: JSON.stringify(input) }) }
export function meDeleteAddress(id: string) { return panelRequest<{ ok: boolean }>(`/me/addresses/${id}`, { method: 'DELETE' }) }

// Mis pedidos (RBT-628)
export function meListOrders() { return panelRequest<MeOrdersResponse>('/me/orders') }
export type MeOrderDetail = {
  id: string; orderNumber: number; status: string; createdAt: string
  subtotal: number; discountTotal: number; total: number; notes: string | null
  // RBT-691 — snapshot de la alícuota vigente al crear el pedido; null en
  // pedidos anteriores a esta feature (el comprobante no muestra la línea).
  ivaRatePercent: number | null
  items: { id: string; productName: string; variantLabel: string | null; imgUrl: string | null; quantity: number; unitPrice: number }[]
  onlineOrderDetails: {
    buyerName: string; buyerEmail: string | null; buyerPhone: string | null
    carrier: ApiCarrier | null; carrierDeliveryMode: 'DOMICILIO' | 'SUCURSAL' | null
    tracking: string | null; shippingAddressId: string | null
    shippingAddress: MeAddress | null
    // Envío a domicilio vs. retiro en local + la dirección en texto plano
    // (snapshot del pedido — ver Comprobante/PedidoDetalle del panel). Puede
    // venir de una Address guardada (copiada acá al confirmar) o tipeada a
    // mano por un invitado — de cualquier forma, siempre está acá.
    shippingMethod: 'DELIVERY' | 'PICKUP' | null
    shippingStreet: string | null; shippingFloor: string | null; shippingDepto: string | null
    shippingReferencia: string | null; shippingProvincia: string | null
    shippingCity: string | null; shippingZip: string | null
    shippingCost: number | null
  } | null
  // Línea de tiempo real: un renglón por cada cambio de estado (el primero
  // siempre es PENDING, al crearse el pedido). El admin la mueve a mano
  // desde el panel — esto NO es tracking logístico, es el estado del pedido.
  statusHistory: { status: string; createdAt: string }[]
  // Para saber si un pedido PENDING se confirma solo (Mercado Pago, vía
  // webhook) o requiere que el negocio lo confirme a mano (efectivo/
  // transferencia/retiro) — ver Confirmacion.tsx.
  payments: { method: string; status: string }[]
  // Para no dejar "Iniciar devolución" como si nada hubiera pasado después
  // de que el cliente ya mandó una — ver Seguimiento.tsx.
  returns: { id: string; status: ApiReturnStatus; quantity: number; amount: number; orderItemId: string | null; createdAt: string; refundMethod: 'CREDIT_NOTE' | 'REFUND' }[]
  // Cancelación pedida por el cliente (CONFIRMED/PREPARING) esperando que el
  // negocio la acepte o rechace — ver Seguimiento.tsx/PedidoDetalle.tsx.
  cancellationRequests: { id: string; status: ApiCancellationStatus; reason: string; refundMethod: ApiRefundMethod | null; refundStatus: ApiRefundApiStatus | null; createdAt: string }[]
}
export function meGetOrder(id: string) { return panelRequest<MeOrderDetail>(`/me/orders/${id}`) }
// `refundMethod` solo aplica si el pedido pasa a ser una SOLICITUD
// (CONFIRMED/PREPARING) — opcional: si el negocio solo tiene un método
// habilitado, el backend lo completa solo (ver CancellationsService).
export function meCancelOrder(id: string, reason?: string, refundMethod?: ApiRefundMethod) {
  return panelRequest<MeOrderDetail>(`/me/orders/${id}/cancel`, { method: 'PATCH', body: JSON.stringify({ reason, refundMethod }) })
}
export type MeReturnInput = { orderItemId: string; quantity: number; reason: string; refundMethod?: ApiRefundMethod }
export function meCreateReturn(orderId: string, input: MeReturnInput) {
  return panelRequest<{ id: string; status: string }>(`/me/orders/${orderId}/return`, { method: 'POST', body: JSON.stringify(input) })
}

// ── Reseñas (cliente logueado) ───────────────────────────────────────────────
// El listado público de reseñas de un producto vive en lib/storefront/api.ts
// (sin auth, @Public()) — esto es solo la parte que necesita sesión: saber si
// PUEDO reseñar y mandar la reseña.
export type ReviewEligibility = { eligible: boolean; orderId: string | null }
export function reviewEligibility(productId: string) {
  return panelRequest<ReviewEligibility>(`/reviews/eligibility?productId=${encodeURIComponent(productId)}`)
}
export type CreateReviewInput = { productId: string; orderId: string; text: string }
export type ProductReview = { id: string; productId: string; text: string; isVerified: boolean; createdAt: string; customerName: string }
export function createReview(input: CreateReviewInput) {
  return panelRequest<ProductReview>('/reviews', { method: 'POST', body: JSON.stringify(input) })
}

// ── Moderación de reseñas (panel — dueño/equipo) ─────────────────────────────
// Se entra por el producto, no por una bandeja general (hallazgo
// `resenas-sin-moderacion-panel`): una reseña se entiende leyendo el producto
// al que le pegan. A diferencia del listado público, este trae las ocultas con
// su motivo y el nombre completo del cliente, para poder contestarle.
export type ResenaPanel = {
  id: string
  text: string
  status: 'VISIBLE' | 'HIDDEN'
  hiddenReason: string | null
  isVerified: boolean
  createdAt: string
  orderNumber: number
  customerName: string
  customerEmail: string
}
export type ResenasDeProducto = {
  producto: { id: string; name: string }
  total: number
  ocultas: number
  resenas: ResenaPanel[]
}
export function panelResenasDeProducto(productId: string) {
  return panelRequest<ResenasDeProducto>(`/reviews/producto/${productId}`)
}
export function panelOcultarResena(id: string, hiddenReason: string) {
  return panelRequest<{ ok: true }>(`/reviews/${id}/hide`, { method: 'PATCH', body: JSON.stringify({ hiddenReason }) })
}
export function panelMostrarResena(id: string) {
  return panelRequest<{ ok: true }>(`/reviews/${id}/show`, { method: 'PATCH' })
}

// ── Checkout real del storefront (RBT-617/618/619) ──────────────────────────
// A diferencia del resto de lib/storefront/api.ts (sin auth, rutas @Public()),
// esto SÍ necesita el token del cliente logueado — por eso vive acá, con el
// mismo panelRequest/authedFetch que ya usa el resto de /me/*.
// Dirección tipeada a mano (invitados sin cuenta, o un cliente que prefiere
// no guardarla) — mismo shape que MeAddressInput menos alias/isDefault, que
// no aplican acá (no crea una fila de Address, es un snapshot del pedido).
export type CheckoutShippingAddress = {
  street: string; floor?: string; depto?: string; referencia?: string
  provincia: string; city: string; zip: string
}
export type CheckoutInput = {
  items: { variantId: string; quantity: number }[]
  // Según BusinessConfig.checkoutPhoneMode ('REQUIRED' | 'OPTIONAL' | 'HIDDEN').
  buyer: { name: string; email: string; phone?: string }
  // Envío a domicilio vs. retiro en el local — independiente del método de
  // pago (antes 'PICKUP' era un valor de paymentMethod).
  shippingMethod: 'DELIVERY' | 'PICKUP'
  // Con DELIVERY, exactamente una de las dos: shippingAddressId (dirección
  // guardada, cliente con sesión) o shippingAddress (tipeada a mano).
  shippingAddressId?: string
  shippingAddress?: CheckoutShippingAddress
  // Con qué transportista prefiere el cliente que se coordine el envío —
  // obligatorio con DELIVERY (el backend lo exige), no aplica con PICKUP.
  // Todavía no hay cotización real: el costo se sigue coordinando aparte por
  // WhatsApp, esto es solo la preferencia.
  carrier?: ApiCarrier
  // Con el transportista ya elegido: a domicilio o retira en una sucursal DE
  // ESE TRANSPORTISTA — no confundir con `shippingMethod` de arriba (retiro
  // en el local de la tienda vs. que le llegue a algún lado). Obligatorio
  // junto con `carrier` cuando shippingMethod es DELIVERY.
  carrierDeliveryMode?: 'DOMICILIO' | 'SUCURSAL'
  // 'PICKUP' ya no es un método de pago. Con envío a domicilio, además,
  // 'CASH' no está disponible (el backend lo rechaza igual, pero el
  // frontend ya no lo ofrece). Opcional: si las notas de crédito cubren el
  // total, no hace falta ningún otro método (el backend lo exige solo si
  // queda algo por pagar — ver storefront.controller.ts checkout()).
  // 'COORDINATE_LATER': el cliente no elige ningún dato de pago acá — solo
  // confirma el pedido, y el negocio se comunica después para coordinarlo.
  // 'DEBIT_CARD'/'CREDIT_CARD': posnet físico al retirar — solo con
  // shippingMethod 'PICKUP' y si el negocio los habilitó en
  // pickupPaymentMethods (ver StorefrontConfigResponse.payment).
  paymentMethod?: 'CASH' | 'TRANSFER' | 'MERCADOPAGO' | 'COORDINATE_LATER' | 'DEBIT_CARD' | 'CREDIT_CARD'
  couponCode?: string
  // Notas de crédito del cliente logueado a aplicar — se pueden combinar
  // varias (se suman) y con un cupón. Requiere sesión: un invitado nunca
  // tiene ninguna.
  creditNoteIds?: string[]
  // Píxel de Meta del dueño (lib/analytics/pixelTienda.ts → datosParaElCheckout): solo si la tienda tiene uno.
  meta?: { publicidad: boolean; fbp?: string; fbc?: string; url?: string }
}
export type CheckoutOrder = {
  id: string; orderNumber: number; status: string
  subtotal: number; discountTotal: number; total: number
  notes: string | null; createdAt: string
}
export function checkoutStorefront(slug: string, input: CheckoutInput) {
  return panelRequest<CheckoutOrder>(`/storefront/${slug}/checkout`, { method: 'POST', body: JSON.stringify(input) })
}

// "Mis notas de crédito" — solo las que el cliente puede gastar hoy
// (emitidas y sin vencer), ordenadas por vencimiento ascendente. Las usa
// el selector de "aplicar saldo" del checkout (CheckoutPago.tsx).
export type MeCreditNote = { id: string; amount: number; expiresAt: string | null; createdAt: string }
export function meGetCreditNotes() {
  return panelRequest<{ data: MeCreditNote[]; total: number }>('/me/credit-notes')
}

// Fase 8: preferencia de pago de Mercado Pago para un pedido ya creado
// (PENDING). Se llama justo después de checkoutStorefront() cuando el
// método elegido es MERCADOPAGO -- separado en dos pasos porque así lo
// define CONTRATO_API.md (POST /mercadopago/orders es su propio endpoint).
export function crearPreferenciaMercadopago(orderId: string) {
  return panelRequest<{ mpOrderId: string; initPoint?: string }>('/mercadopago/orders', {
    method: 'POST', body: JSON.stringify({ orderId }),
  })
}

// Dispara la misma confirmación que hace el webhook real de MP, pero de una
// — la URL a la que MP redirige al comprador ya trae `payment_id` en la
// query, así que no hace falta esperar pasivamente a que el webhook async
// llegue (puede tardar más de un minuto). Lo usa Confirmacion.tsx apenas
// vuelve de pagar. Idempotente: llamarlo de más no rompe nada. La respuesta
// no se usa (Confirmacion.tsx sigue leyendo el estado con meGetOrder/
// getOrderTracking, mismo camino que ya tenía) — solo importa que la
// llamada resuelva antes del primer sondeo.
export function syncMercadopagoPayment(orderId: string, mpPaymentId: string) {
  return panelRequest<unknown>(`/mercadopago/orders/${orderId}/sync-payment`, {
    method: 'POST', body: JSON.stringify({ mpPaymentId }),
  })
}

// ── Mi perfil (panel — dueño/equipo, RBT-646) ────────────────────────────────
// No confundir con meGetProfile/meUpdateProfile de arriba: esas son del
// CLIENTE del storefront (RBT-630), esto es del member/dueño del panel.
export type MemberProfile = {
  id: string; name: string; email: string; emailVerified: boolean
  // Hasta cuándo tiene para verificar el email. null = nada pendiente (ya lo
  // verificó, o es una cuenta anterior a la verificación).
  emailVerifyDueAt: string | null
  role: string; themePreference: 'LIGHT' | 'DARK' | 'SYSTEM'
}
export function panelGetProfile() { return panelRequest<MemberProfile>('/member-profile') }
// currentPassword: obligatoria solo si el email cambia (auditoría interna 10/09).
export function panelUpdateProfile(input: { name?: string; email?: string; currentPassword?: string }) {
  return panelRequest<MemberProfile>('/member-profile', { method: 'PATCH', body: JSON.stringify(input) })
}
export function panelUpdateTheme(themePreference: MemberProfile['themePreference']) {
  return panelRequest<MemberProfile>('/member-profile/theme', { method: 'PATCH', body: JSON.stringify({ themePreference }) })
}
// (Fase 4 — Alex) Cambio de contraseña del PANEL (dueño/equipo) — no confundir
// con meChangePassword, que es la cuenta del cliente del storefront.
export function panelChangePassword(input: { currentPassword: string; newPassword: string }) {
  return panelRequest<{ message: string }>('/member-profile/change-password', { method: 'POST', body: JSON.stringify(input) })
}

// ── Verificar el email del member (hallazgo `alta-sin-verificar-email`) ──────
// No va en el wizard a propósito (decisión del 16/09): el member nace sin
// verificar con 7 días de plazo y lo resuelve acá, desde "Mi perfil".
export type EstadoVerificacionEmail = {
  email: string
  emailVerified: boolean
  dueAt: string | null
  // Negativo = el plazo ya venció.
  diasRestantes: number | null
  hayCodigoVigente: boolean
  // Segundos que faltan para poder pedir otro código. 0 = ya puede.
  esperaParaReenviar: number
}
export function panelEstadoVerificacionEmail() {
  return panelRequest<EstadoVerificacionEmail>('/member-profile/verificar-email')
}
export function panelEnviarCodigoVerificacion() {
  return panelRequest<{ enviado: true; email: string }>('/member-profile/verificar-email/enviar', { method: 'POST' })
}
export function panelConfirmarEmail(code: string) {
  return panelRequest<{ emailVerified: true }>('/member-profile/verificar-email/confirmar', { method: 'POST', body: JSON.stringify({ code }) })
}

// Sesiones (RBT-631) — vía BFF (pages/api/me/sessions/*), no panelRequest
// directo al backend: GET y revoke-all necesitan el refresh token de esta
// pestaña para que el backend marque isCurrent y preserve la sesión en uso,
// y ese token vive en una cookie httpOnly que solo el BFF puede leer.
async function bffRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await authedFetch(path, options)
  const isJson = res.headers.get('content-type')?.includes('application/json')
  const body = isJson ? await res.json().catch(() => null) : null
  if (!res.ok) {
    const message = mensajeDeError(res.status, body)
    throw new ApiError(res.status, Array.isArray(message) ? message.join(', ') : message)
  }
  return body as T
}
export function meListSessions() { return bffRequest<MeSession[]>('/api/me/sessions') }
export function meRevokeSession(id: string) { return bffRequest<{ ok: boolean }>(`/api/me/sessions/${id}`, { method: 'DELETE' }) }
export function meRevokeAllSessions() { return bffRequest<{ ok: boolean }>('/api/me/sessions/revoke-all', { method: 'POST' }) }

// ── Mensajes: chat cliente↔tienda ────────────────────────────────────────────
// Un hilo único por cliente (no por pedido) — el mismo shape de mensaje lo
// usan el cliente (storefront) y el panel (dueño/staff).
// `channel`/`deliveryStatus` son de WhatsApp: los mensajes del chat de la tienda vienen como STOREFRONT y sin estado.
export type ChatChannel = 'STOREFRONT' | 'WHATSAPP' | 'INSTAGRAM'
// `attachments`: las fotos del mensaje (solo WhatsApp). El resto de los archivos llega como etiqueta en el texto.
export type ChatAttachment = { tipo: 'image'; url: string }
export type ChatMessage = { id: string; sender: 'CUSTOMER' | 'STORE'; text: string; orderId: string | null; channel?: ChatChannel; deliveryStatus?: string | null; attachments?: ChatAttachment[] | null; viaOrbi?: boolean; createdAt: string }

// Storefront (cliente logueado)
export type MeConversation = { id: string | null; messages: ChatMessage[] }
export function meGetConversation() { return panelRequest<MeConversation>('/me/conversation') }
export function meSendConversationMessage(text: string) {
  return panelRequest<ChatMessage>('/me/conversation/messages', { method: 'POST', body: JSON.stringify({ text }) })
}

// Panel (dueño/staff) — bandeja de todas las conversaciones del negocio
export type ConversationRow = {
  id: string; customerId: string; customerName: string; customerEmail: string | null; customerAvatar: string | null
  isUnread: boolean; isArchived: boolean; lastChannel?: ChatChannel; lastMessage: ChatMessage | null; updatedAt: string
  // Lo último de cada bandeja y su propio "sin leer". Ausente en respuestas viejas o de la demo.
  canales?: Partial<Record<CanalDeBandeja, { lastMessage: ChatMessage; isUnread: boolean }>>
  // Orbi en este chat de WhatsApp: su estado y, si está pausado o derivado, por qué.
  bot?: { estado: BotChatEstado; motivo: string | null }
}
export function listConversations() { return panelRequest<ConversationRow[]>('/conversations') }
// `canal`: la bandeja desde la que se mira o se contesta (Mensajes locales = STOREFRONT, o WhatsApp). Las dos no se
// mezclan: cada una ve solo los mensajes de su canal.
export type CanalDeBandeja = 'STOREFRONT' | 'WHATSAPP'
export function getConversationMessages(id: string, canal?: CanalDeBandeja) {
  return panelRequest<ChatMessage[]>(`/conversations/${id}/messages${canal ? `?canal=${canal}` : ''}`)
}
export function sendConversationMessage(id: string, input: { text: string; orderId?: string; canal?: CanalDeBandeja }) {
  return panelRequest<ChatMessage>(`/conversations/${id}/messages`, { method: 'POST', body: JSON.stringify(input) })
}
// Manda una foto por WhatsApp (JPG, PNG o WebP, hasta 10 MB). `texto` es el pie de foto.
export async function sendConversationImage(id: string, input: { foto: File; texto?: string }) {
  const form = new FormData()
  form.append('file', input.foto, input.foto.name)
  if (input.texto?.trim()) form.append('texto', input.texto.trim())
  const res = await authedFetch(`${API_BASE}/conversations/${id}/messages/image`, { method: 'POST', body: form })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const message = mensajeDeError(res.status, body)
    throw new ApiError(res.status, Array.isArray(message) ? message.join(', ') : message)
  }
  return body as ChatMessage
}
// ── Orbi como atención al público por WhatsApp (paquete Avanzado) ─────────────
// DEFAULT sigue el modo general; ON/OFF lo decide el dueño para ese chat; PAUSADO = entró una persona y Orbi se calló;
// DERIVADO = Orbi pidió que lo atienda una persona. PAUSADO y DERIVADO solo los levanta el dueño.
export type BotModo = 'SELECCIONADOS' | 'TODOS'
export type BotChatEstado = 'DEFAULT' | 'ON' | 'OFF' | 'PAUSADO' | 'DERIVADO'
// Cómo atiende Orbi (lo elige el dueño): todo con IA, un menú de opciones y después IA, o solo menú (sin IA).
export type BotModalidad = 'CONVERSACIONAL' | 'MENU_Y_CONVERSACION' | 'SOLO_MENU'
export type MenuEstilo = 'LISTA' | 'BOTONES'
/** Una opción del menú. Las de fábrica: catalogo, pedidos, promos, envios, horarios, persona. Las del dueño: custom-N (con su `respuesta`). */
export type OpcionDeMenu = { id: string; titulo: string; descripcion?: string; activa: boolean; respuesta?: string }
/** Lo que Orbi configura igual en WhatsApp y en Instagram. */
export type OrbiCanalEstado = {
  disponible: boolean; conectado: boolean; enabled: boolean; modo: BotModo
  instrucciones: string | null; topeCreditos: number | null
  // Orbi toma pedidos (quedan pendientes, a coordinar por el chat), sus topes por pedido y si la tienda puede (o qué le falta).
  tomaPedidos: boolean; maxUnidades: number; maxMonto: number; pedidos: { disponible: boolean; motivo?: string }
  // El cupo del plan es uno para los dos canales: `usados` es lo de este canal, `otrosCanales` lo que gastó el otro y
  // `limite` lo que este canal todavía puede llegar a usar (su tope propio, o lo que deja el otro).
  cupo: { mes: string; usados: number; total: number; limite: number; porcentaje: number; otrosCanales?: number }
}
export type OrbiCanalCambios = {
  enabled?: boolean; modo?: BotModo; instrucciones?: string | null; topeCreditos?: number | null
  tomaPedidos?: boolean; maxUnidades?: number; maxMonto?: number
}
export type WhatsappBotEstado = OrbiCanalEstado & {
  modalidad: BotModalidad; menuEstilo: MenuEstilo; bienvenida: string | null; bienvenidaPorDefecto: string; menuOpciones: OpcionDeMenu[]
}
export function getWhatsappBot() { return panelRequest<WhatsappBotEstado>('/whatsapp/bot') }
export function updateWhatsappBot(input: OrbiCanalCambios & {
  modalidad?: BotModalidad; menuEstilo?: MenuEstilo; bienvenida?: string | null; menuOpciones?: OpcionDeMenu[]
}) {
  return panelRequest<WhatsappBotEstado>('/whatsapp/bot', { method: 'PATCH', body: JSON.stringify(input) })
}
/** Los OTROS números de WhatsApp (celular personal, socio, empleado) desde los que se le escribe al del negocio para cargar productos. */
export interface DuenosEstado {
  limite: number
  numeros: { id: string; waId: string; nombre: string | null; vinculadoAt: string }[]
  codigoVigenteHasta: string | null
  /** Paquete Avanzado. */
  disponible: boolean
  conectado: boolean
  /** El número del negocio, para mostrarlo y armar el enlace de WhatsApp. */
  numeroDelNegocio: string | null
}
export function getWhatsappDuenos() { return panelRequest<DuenosEstado>('/whatsapp/duenos') }
/** Un código de un solo uso (vence a los 15 minutos) para vincular un número: el único momento en que se ve. */
export function crearCodigoDuenos() { return panelRequest<{ codigo: string; expiraAt: string }>('/whatsapp/duenos/codigo', { method: 'POST' }) }
export function quitarNumeroDueno(id: string) { return panelRequest<DuenosEstado>(`/whatsapp/duenos/${id}`, { method: 'DELETE' }) }
/** Manejar la tienda escribiéndole al WhatsApp de Órbita. `numero` null = está apagado; `disponible` false = falta el plan Avanzado. */
export interface PorOrbitaEstado {
  limite: number
  numeros: { id: string; waId: string; nombre: string | null; vinculadoAt: string }[]
  codigoVigenteHasta: string | null
  numero: string | null
  /** Opcional: una API anterior no lo manda (valía para todos los planes). */
  disponible?: boolean
}
export function getWhatsappPorOrbita() { return panelRequest<PorOrbitaEstado>('/whatsapp/orbita') }
export function crearCodigoPorOrbita() { return panelRequest<{ codigo: string; expiraAt: string; numero: string }>('/whatsapp/orbita/codigo', { method: 'POST' }) }

/** Enciende (ON, también reactiva un chat pausado o derivado) o apaga (OFF) a Orbi en un chat de WhatsApp. */
export function setConversationBot(id: string, estado: 'ON' | 'OFF') {
  return panelRequest<{ botEstado: BotChatEstado }>(`/conversations/${id}/bot`, { method: 'PATCH', body: JSON.stringify({ estado }) })
}
export function updateConversation(id: string, input: { isUnread?: boolean; isArchived?: boolean }) {
  return panelRequest<{ ok: boolean }>(`/conversations/${id}`, { method: 'PATCH', body: JSON.stringify(input) })
}
// Contador liviano para la campana/el menú lateral (RBT-657) — no trae la
// lista completa de conversaciones, solo el número.
export function getUnreadConversationsCount() {
  return panelRequest<{ count: number }>('/conversations/unread-count')
}

// WhatsApp Business — conexión del negocio (solo propietario/admin)
export type WhatsappEstado = { connected: false } | { connected: true; displayPhone: string | null; phoneNumberId: string; connectedAt: string }
export function getWhatsappConnection() { return panelRequest<WhatsappEstado>('/whatsapp/connection') }
export function connectWhatsapp(input: { phoneNumberId: string; wabaId: string; accessToken: string }) {
  return panelRequest<{ connected: true; displayPhone: string | null; suscripta: boolean }>('/whatsapp/connection', { method: 'POST', body: JSON.stringify(input) })
}
// Conexión por Embedded Signup (el botón de Meta): el código y los ids que dio Meta al terminar el proceso.
export function connectWhatsappIntegrado(input: { code: string; phoneNumberId?: string; wabaId: string; businessId?: string }) {
  return panelRequest<{ connected: true; displayPhone: string | null; suscripta: boolean; coexistencia: boolean }>('/whatsapp/embedded-signup', { method: 'POST', body: JSON.stringify(input) })
}
export function disconnectWhatsapp() { return panelRequest<{ connected: false }>('/whatsapp/connection', { method: 'DELETE' }) }
// La plantilla del recordatorio de reservas en la cuenta conectada (Meta la revisa): cómo va y crearla.
export type PlantillaWhatsapp = { estado: string; motivo: string | null }
export function getPlantillaRecordatorio(modulo: 'TURNOS' | 'ALQUILERES' | 'GIMNASIO') {
  return panelRequest<{ plantilla: PlantillaWhatsapp | null }>(`/whatsapp/plantillas/recordatorio?modulo=${modulo}`)
}
export function crearPlantillaRecordatorio(modulo: 'TURNOS' | 'ALQUILERES' | 'GIMNASIO') {
  return panelRequest<{ plantilla: PlantillaWhatsapp }>('/whatsapp/plantillas/recordatorio', { method: 'POST', body: JSON.stringify({ modulo }) })
}
// Los mensajes de después del turno que salen solos (Turnos → Recordatorios y mensajes). Sin WhatsApp conectado, null.
export type MensajeTurnoAuto = 'completado' | 'ausente' | 'cancelado'
export type EstadoMensajeAuto = { activo: boolean; texto: string | null; plantilla: PlantillaWhatsapp | null; anterior: { texto: string } | null }
export function getMensajesAuto() {
  return panelRequest<{ mensajes: Record<MensajeTurnoAuto, EstadoMensajeAuto> | null }>('/whatsapp/turnos/automaticos')
}
export function revisionMensajeAuto(id: MensajeTurnoAuto, texto: string) {
  return panelRequest<{ mensaje: EstadoMensajeAuto }>('/whatsapp/turnos/automaticos/revision', { method: 'POST', body: JSON.stringify({ id, texto }) })
}
export function activarMensajeAuto(id: MensajeTurnoAuto, activo: boolean) {
  return panelRequest<{ mensaje: EstadoMensajeAuto }>('/whatsapp/turnos/automaticos/activo', { method: 'POST', body: JSON.stringify({ id, activo }) })
}
// La de "te toca volver" (Avanzado de Turnos): se crea al prender la función.
export function getPlantillaVolver() {
  return panelRequest<{ plantilla: PlantillaWhatsapp | null }>('/whatsapp/plantillas/volver')
}
export function crearPlantillaVolver() {
  return panelRequest<{ plantilla: PlantillaWhatsapp }>('/whatsapp/plantillas/volver', { method: 'POST' })
}

// Instagram — conexión del negocio (solo propietario/admin). Conectar devuelve la
// dirección del login de Instagram: el panel redirige al dueño ahí y Instagram lo
// devuelve a la API, que lo manda de vuelta con ?ig=conectado.
export type InstagramEstado =
  | { connected: false }
  | { connected: true; username: string | null; connectedAt: string; tokenExpiresAt: string; puedePublicar?: boolean; puedeComentar?: boolean; puedeVerEstadisticas?: boolean }
export function getInstagramConnection() { return panelRequest<InstagramEstado>('/instagram/connection') }
// `seccion`: la pantalla del panel a la que se vuelve al terminar el login de Instagram (por defecto Mensajes).
// `permisos: 'kit'`: además de los mensajes, pide los permisos del kit de difusión (publicar, comentarios y estadísticas).
export function startInstagramConnect(seccion?: 'mensajes' | 'difusion' | 'publicaciones' | 'comentarios' | 'estadisticas', permisos?: 'kit') {
  return panelRequest<{ url: string }>('/instagram/connect', {
    method: 'POST',
    body: JSON.stringify({ ...(seccion ? { seccion } : {}), ...(permisos ? { permisos } : {}) }),
  })
}

// Lo que Órbita publicó en el Instagram del negocio (Difusión → Publicaciones). Una publicación con video tarda
// en procesarse: nace PROCESSING y el panel la sigue con `continuar` hasta que queda PUBLISHED o FAILED.
export type InstagramPublicacion = {
  id: string
  estado: 'DRAFT' | 'SCHEDULED' | 'PROCESSING' | 'PUBLISHING' | 'PUBLISHED' | 'FAILED'
  tipo: 'IMAGE' | 'VIDEO' | 'CAROUSEL' | string
  productId: string | null
  productName: string | null
  caption: string
  /** 'image' o 'video' por cada elemento, en orden. */
  elementos: ('image' | 'video')[]
  miniatura: string | null
  permalink: string | null
  error: string | null
  createdAt: string
  /** Programadas: cuándo salen (ISO). */
  programadaPara: string | null
  /** Borradores y programadas: lo necesario para retomarlas en el compositor. */
  formato: 'cuadrado' | 'vertical' | null
  items: (InstagramItemPublicacion & { vista: string })[] | null
}
export type InstagramItemPublicacion = { origen: 'producto' | 'subida'; ref: string; tipo: 'image' | 'video' }
export type InstagramArchivoSubido = { ref: string; tipo: 'image' | 'video'; url: string }
export function getInstagramPosts() { return panelRequest<InstagramPublicacion[]>('/instagram/posts') }
export function crearPublicacionInstagram(input: { productId?: string; caption: string; formato: 'cuadrado' | 'vertical'; items: InstagramItemPublicacion[] }) {
  return panelRequest<InstagramPublicacion>('/instagram/posts', { method: 'POST', body: JSON.stringify(input) })
}
export type InstagramPublicacionBody = { id?: string; productId?: string; caption: string; formato: 'cuadrado' | 'vertical'; items: InstagramItemPublicacion[] }
export function programarPublicacionInstagram(input: InstagramPublicacionBody & { programarPara: string }) {
  return panelRequest<InstagramPublicacion>('/instagram/posts/schedule', { method: 'POST', body: JSON.stringify(input) })
}
export function guardarBorradorInstagram(input: InstagramPublicacionBody) {
  return panelRequest<InstagramPublicacion>('/instagram/posts/draft', { method: 'POST', body: JSON.stringify(input) })
}
export function desprogramarPublicacionInstagram(id: string) {
  return panelRequest<InstagramPublicacion>(`/instagram/posts/${id}/unschedule`, { method: 'POST' })
}
/** `conservarArchivos`: el borrador se acaba de publicar y sus archivos ya son de esa publicación. */
export function descartarPublicacionInstagram(id: string, conservarArchivos = false) {
  return panelRequest<{ ok: true }>(`/instagram/posts/${id}${conservarArchivos ? '?conservar=1' : ''}`, { method: 'DELETE' })
}
/** Lo publicado y lo programado de un mes (`2026-10`). */
export function getInstagramCalendario(mes: string) {
  return panelRequest<InstagramPublicacion[]>(`/instagram/posts/calendar?mes=${encodeURIComponent(mes)}`)
}
export function continuarPublicacionInstagram(id: string) {
  return panelRequest<InstagramPublicacion>(`/instagram/posts/${id}/continuar`, { method: 'POST' })
}
export function subirFotoInstagram(file: File) {
  const form = new FormData()
  form.append('file', file, file.name)
  return panelRequest<InstagramArchivoSubido>('/instagram/media/foto', { method: 'POST', body: form })
}
// El video no pasa por la API (pesa demasiado): se pide una dirección firmada y el navegador lo sube directo
// al almacenamiento, con el mismo formato que usa su librería (PUT con un FormData).
export async function subirVideoInstagram(file: File, onProgreso?: (porcentaje: number) => void): Promise<InstagramArchivoSubido> {
  const tipo = file.type || (file.name.toLowerCase().endsWith('.mov') ? 'video/quicktime' : 'video/mp4')
  const prep = await panelRequest<InstagramArchivoSubido & { subida: { url: string; token: string } }>('/instagram/media/video', {
    method: 'POST',
    body: JSON.stringify({ tipo, bytes: file.size }),
  })
  await new Promise<void>((resolve, reject) => {
    const form = new FormData()
    form.append('cacheControl', '3600')
    form.append('', file)
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', prep.subida.url)
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgreso?.(Math.round((e.loaded / e.total) * 100)) }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError(xhr.status, 'No se pudo subir el video. Probá de nuevo.')))
    xhr.onerror = () => reject(new ApiError(0, 'Se cortó la subida del video. Revisá tu conexión y probá de nuevo.'))
    xhr.send(form)
  })
  return { ref: prep.ref, tipo: 'video', url: prep.url }
}
// Bandeja de mensajes directos (Difusión → Mensajes).
export type InstagramCharla = {
  id: string
  nombre: string
  ultimo: string
  ultimoDe: 'cliente' | 'negocio' | null
  fecha: string
  noLeida: boolean
  /** Hasta cuándo se puede contestar (24 h desde el último mensaje del cliente); null si ya venció. */
  puedeResponderHasta: string | null
  /** Orbi en esta charla (mismos estados que en WhatsApp). */
  bot: { estado: BotChatEstado; motivo: string | null }
}
export type InstagramMensaje = {
  id: string
  de: 'cliente' | 'negocio'
  texto: string
  adjuntos: { tipo: 'image' | 'video' | 'audio' | 'file'; url: string }[]
  estado: string | null
  creado: string
  /** Lo mandó Orbi (no una persona). */
  viaOrbi: boolean
}
export function getInstagramCharlas() { return panelRequest<InstagramCharla[]>('/instagram/inbox') }
export function getInstagramNoLeidos() { return panelRequest<{ count: number }>('/instagram/inbox/unread-count') }
export function getInstagramMensajes(id: string) {
  return panelRequest<{ mensajes: InstagramMensaje[]; puedeResponderHasta: string | null; bot: InstagramCharla['bot'] }>(`/instagram/inbox/${id}/messages`)
}
// Orbi atendiendo los mensajes directos de Instagram (paquete Avanzado): lo mismo que en WhatsApp, sin el menú.
export function getInstagramBot() { return panelRequest<OrbiCanalEstado>('/instagram/bot') }
export function updateInstagramBot(input: OrbiCanalCambios) {
  return panelRequest<OrbiCanalEstado>('/instagram/bot', { method: 'PATCH', body: JSON.stringify(input) })
}
/** Enciende (ON, también reactiva una charla pausada o derivada) o apaga (OFF) a Orbi en una charla de Instagram. */
export function setInstagramCharlaBot(id: string, estado: 'ON' | 'OFF') {
  return panelRequest<{ botEstado: BotChatEstado }>(`/instagram/inbox/${id}/bot`, { method: 'PATCH', body: JSON.stringify({ estado }) })
}
export function responderInstagram(id: string, input: { texto?: string; foto?: File }) {
  const form = new FormData()
  if (input.texto?.trim()) form.append('texto', input.texto.trim())
  if (input.foto) form.append('file', input.foto, input.foto.name)
  return panelRequest<InstagramMensaje[]>(`/instagram/inbox/${id}/messages`, { method: 'POST', body: form })
}
export function marcarCharlaInstagram(id: string, leida: boolean) {
  return panelRequest<{ ok: true }>(`/instagram/inbox/${id}`, { method: 'PATCH', body: JSON.stringify({ leida }) })
}
// Comentarios de las últimas publicaciones (Difusión → Comentarios).
export type InstagramRespuesta = { id: string; usuario: string; texto: string; fecha: string | null }
export type InstagramComentario = InstagramRespuesta & { likes: number; oculto: boolean; respuestas: InstagramRespuesta[] }
export type InstagramPublicacionComentada = {
  id: string
  texto: string
  imagen: string | null
  enlace: string | null
  fecha: string | null
  totalComentarios: number
  comentarios: InstagramComentario[]
}
export function getInstagramComentarios() {
  return panelRequest<{ publicaciones: InstagramPublicacionComentada[]; ocultadosAutomaticamente?: number }>('/instagram/comments')
}
export function replyInstagramComment(id: string, texto: string) {
  return panelRequest<{ id: string }>(`/instagram/comments/${id}/reply`, { method: 'POST', body: JSON.stringify({ texto }) })
}
export function hideInstagramComment(id: string, oculto: boolean) {
  return panelRequest<{ id: string; oculto: boolean }>(`/instagram/comments/${id}/hide`, { method: 'POST', body: JSON.stringify({ oculto }) })
}

// Estadísticas de la cuenta (Difusión → Estadísticas). Una métrica en null es una que Instagram todavía no
// tiene (datos que demoran, cuentas con pocos seguidores).
export type InstagramEstadisticas = {
  dias: 7 | 28
  desde: string
  hasta: string
  cuenta: { usuario: string | null; seguidores: number | null; siguiendo: number | null; publicaciones: number | null }
  metricas: {
    alcance: number | null
    visualizaciones: number | null
    interacciones: number | null
    cuentasInteractuaron: number | null
    visitasAlPerfil: number | null
  }
  /** Las mismas métricas del período inmediatamente anterior, para comparar. */
  anterior?: InstagramEstadisticas['metricas']
  destacadas: { id: string; texto: string; imagen: string | null; enlace: string | null; fecha: string | null; likes: number; comentarios: number }[]
}
export function getInstagramEstadisticas(dias: 7 | 28) { return panelRequest<InstagramEstadisticas>(`/instagram/insights?dias=${dias}`) }

// Orbi en Difusión: todo es una sugerencia que la persona revisa; nada se publica ni se manda solo.
export type InstagramTextoDeOrbi = {
  versiones: { estilo: 'cercano' | 'vendedor' | 'breve'; texto: string }[]
  /** Sin el #. */
  hashtags: string[]
}
export function pedirTextoAOrbi(input: { productId?: string; idea?: string; elementos?: number; hayVideo?: boolean }) {
  return panelRequest<InstagramTextoDeOrbi>('/instagram/orbi/texto', { method: 'POST', body: JSON.stringify(input) })
}
export function pedirRespuestaAOrbi(input: { tipo: 'comentario' | 'mensaje'; texto?: string; publicacion?: string; conversationId?: string }) {
  return panelRequest<{ sugerencias: string[] }>('/instagram/orbi/respuesta', { method: 'POST', body: JSON.stringify(input) })
}
export function pedirLecturaAOrbi(dias: 7 | 28) {
  return panelRequest<{ resumen: string; sugerencias: string[] }>(`/instagram/orbi/lectura?dias=${dias}`)
}
// Publicaciones que Orbi armó a partir de las métricas de la cuenta: producto, fotos, texto, hashtags y cuándo
// conviene publicarlas. La persona las revisa; Orbi no publica nada solo.
export type InstagramSugerida = {
  productId: string
  nombre: string
  fotos: string[]
  tipo: 'foto' | 'carrusel'
  texto: string
  hashtags: string[]
  /** ISO (UTC). */
  cuando: string
  motivos: string[]
  basadaEnMetricas: boolean
}
export function getInstagramSugeridas(refrescar = false) {
  return panelRequest<InstagramSugerida[]>(`/instagram/orbi/sugeridas${refrescar ? '?refrescar=1' : ''}`)
}

// Qué tipo de publicación y qué momento le funciona mejor a la cuenta (sus últimas 50 publicaciones).
export type InstagramRendimiento = {
  muestra: number
  suficiente: boolean
  publicaciones: { id: string; texto: string; imagen: string | null; enlace: string | null; fecha: string | null; tipo: 'foto' | 'carrusel' | 'reel' | 'video'; likes: number; comentarios: number; interacciones: number }[]
  tipos: { tipo: 'foto' | 'carrusel' | 'reel' | 'video'; publicaciones: number; promedio: number }[]
  /** `clave`: día de la semana (0 = domingo … 6 = sábado). */
  mejoresDias: { clave: number; publicaciones: number; promedio: number }[]
  /** `clave`: hora (de Argentina) en que empieza la ventana de 3 horas. */
  mejoresHoras: { clave: number; publicaciones: number; promedio: number }[]
  proximoMomento: string
  momentos: string[]
  momentoDeLaCuenta: boolean
}
export function getInstagramRendimiento() { return panelRequest<InstagramRendimiento>('/instagram/insights/rendimiento') }

// Ajustes de Difusión: respuestas automáticas de los mensajes y moderación de los comentarios.
export type InstagramAjustes = {
  bienvenida: { activa: boolean; texto: string }
  ausencia: { activa: boolean; texto: string; desde: string; hasta: string; dias: number[] }
  moderacion: { activa: boolean; palabras: string[] }
}
export function getInstagramAjustes() { return panelRequest<InstagramAjustes>('/instagram/settings') }
export function saveInstagramAjustes(a: InstagramAjustes) {
  return panelRequest<InstagramAjustes>('/instagram/settings', { method: 'PUT', body: JSON.stringify(a) })
}

// De la charla a la venta (Difusión → Mensajes).
export type InstagramFichaCliente = {
  id: string
  nombre: string
  email: string | null
  telefono: string | null
  desde: string
  pedidos: { cantidad: number; total: number; ultimos: { id: string; numero: number; estado: string; total: number; fecha: string }[] }
}
export function enviarProductoInstagram(charlaId: string, productId: string) {
  return panelRequest<InstagramMensaje[]>(`/instagram/inbox/${charlaId}/product`, { method: 'POST', body: JSON.stringify({ productId }) })
}
export function getInstagramClienteDeCharla(charlaId: string) {
  return panelRequest<InstagramFichaCliente>(`/instagram/inbox/${charlaId}/customer`)
}
export function vincularInstagramCliente(charlaId: string, customerId: string) {
  return panelRequest<{ conversationId: string }>(`/instagram/inbox/${charlaId}/link`, { method: 'POST', body: JSON.stringify({ customerId }) })
}

// Productos de la tienda que todavía no se mostraron en Instagram desde Órbita.
export type InstagramIdea = { productId: string; nombre: string; foto: string | null; fotos: number; motivo: string }
export function getInstagramIdeas() { return panelRequest<InstagramIdea[]>('/instagram/posts/ideas') }
export function disconnectInstagram() { return panelRequest<{ connected: false }>('/instagram/connection', { method: 'DELETE' }) }

// Plantillas de mensaje (RBT-657)
export type MessageTemplateRow = { id: string; name: string; text: string; category: string; createdAt: string; updatedAt: string }
export function listMessageTemplates() { return panelRequest<MessageTemplateRow[]>('/message-templates') }
export function createMessageTemplate(input: { name: string; text: string; category: string }) {
  return panelRequest<MessageTemplateRow>('/message-templates', { method: 'POST', body: JSON.stringify(input) })
}
export function updateMessageTemplate(id: string, input: { name: string; text: string; category: string }) {
  return panelRequest<MessageTemplateRow>(`/message-templates/${id}`, { method: 'PUT', body: JSON.stringify(input) })
}
export function deleteMessageTemplate(id: string) {
  return panelRequest<{ ok: boolean }>(`/message-templates/${id}`, { method: 'DELETE' })
}

// ── Notificaciones (RBT-645 — motor de notificaciones) ──────────────────────

export type ApiNotification = {
  id: string
  event: string
  title: string
  body: string
  level: 'INFO' | 'WARNING' | 'DANGER'
  isRead: boolean
  resourceType: string | null
  resourceId: string | null
  createdAt: string
}

export function panelGetNotifications(params?: { page?: number; limit?: number; unreadOnly?: boolean }) {
  const qs = new URLSearchParams()
  if (params?.page) qs.set('page', String(params.page))
  if (params?.limit) qs.set('limit', String(params.limit))
  if (params?.unreadOnly) qs.set('unreadOnly', 'true')
  const suffix = qs.toString() ? `?${qs}` : ''
  return panelRequest<{ data: ApiNotification[]; total: number; page: number; limit: number }>(`/notifications${suffix}`)
}

export function panelGetUnreadNotificationsCount() {
  return panelRequest<{ count: number }>('/notifications/unread-count')
}

export function panelMarkNotificationRead(id: string) {
  return panelRequest<{ ok: boolean }>(`/notifications/${id}/read`, { method: 'PATCH' })
}

export function panelMarkAllNotificationsRead() {
  return panelRequest<{ ok: boolean }>('/notifications/read-all', { method: 'PATCH' })
}

// ─── Facturación electrónica ARCA ───────────────────────────────────────────

export type ArcaCondicion = 'MONOTRIBUTO' | 'RESPONSABLE_INSCRIPTO'

export type ArcaIvaServicios = '21' | '10.5' | 'EXENTO'

export interface ArcaConfigInput {
  cuit: string
  condicionIva: ArcaCondicion
  puntoVenta: number
  razonSocial: string
  domicilio: string
  ingresosBrutos?: string
  inicioActividades?: string
  concepto?: number
  /** El IVA de los servicios de un responsable inscripto (Turnos). */
  ivaServicios?: ArcaIvaServicios
}

export type ArcaEstado =
  | { disponible: false }
  | {
      disponible: true
      entorno: 'homologacion' | 'produccion'
      cuitRepresentante: string
      topeConsumidorFinal: number
      config: (ArcaConfigInput & { ingresosBrutos: string | null; inicioActividades: string | null; concepto: number }) | null
      habilitada: boolean
      /** El punto de venta que este negocio tiene que crear en SU ARCA: con eso se habilita solo. */
      puntoVentaAsignado?: number
      sugerido: { cuit: string; razonSocial: string }
    }

export interface ArcaComprobante {
  id: string
  /** De qué es: un pedido o un turno. */
  orderId: string | null
  reservaId: string | null
  letra: 'A' | 'B' | 'C'
  esNotaDeCredito: boolean
  numero: string | null
  estado: 'PENDIENTE' | 'AUTORIZADA' | 'RECHAZADA'
  anulada: boolean
  asociadoId: string | null
  fecha: string
  total: number
  receptorNombre: string | null
  cae: string | null
  caeVencimiento: string | null
  mensaje: string | null
  dePrueba: boolean
}

export type ArcaFila = ArcaComprobante & {
  orderNumber: number | null
  turno: { cliente: string; fecha: string; servicio: string } | null
}

export type ArcaDeVenta =
  | { activa: false }
  | {
      activa: true
      habilitada: boolean
      condicionEmisor: ArcaCondicion
      topeConsumidorFinal: number
      total: number
      nombreSugerido: string
      comprobantes: ArcaComprobante[]
    }

export interface ArcaReceptorInput {
  docTipo?: 80 | 96 | 99
  docNro?: string
  condicion?: 1 | 4 | 5 | 6
  nombre?: string
}

/** Las llamadas de facturación. Las mismas en Tienda (`venta` es un pedido), en Turnos (es un turno) y en el punto de venta. */
export interface ArcaApi {
  estado(): Promise<ArcaEstado>
  guardar(input: ArcaConfigInput): Promise<unknown>
  verificar(): Promise<{ listo: boolean; pasos: { clave: string; titulo: string; ok: boolean; detalle: string | null }[] }>
  listar(): Promise<ArcaFila[]>
  de(ventaId: string): Promise<ArcaDeVenta>
  facturar(ventaId: string, receptor: ArcaReceptorInput): Promise<ArcaComprobante>
  reintentar(id: string): Promise<ArcaComprobante>
  anular(id: string): Promise<ArcaComprobante>
  descargarPdf(c: ArcaComprobante): Promise<void>
}

const arcaEn = (base: string, ventas: string): ArcaApi => ({
  estado: () => panelRequest(`${base}/estado`),
  guardar: input => panelRequest(`${base}/config`, { method: 'PUT', body: JSON.stringify(input) }),
  verificar: () => panelRequest(`${base}/verificar`, { method: 'POST' }),
  listar: () => panelRequest(`${base}/comprobantes`),
  de: id => panelRequest(`${base}/${ventas}/${id}`),
  facturar: (id, receptor) => panelRequest(`${base}/${ventas}/${id}/factura`, { method: 'POST', body: JSON.stringify(receptor) }),
  reintentar: id => panelRequest(`${base}/comprobantes/${id}/reintentar`, { method: 'POST' }),
  anular: id => panelRequest(`${base}/comprobantes/${id}/anular`, { method: 'POST' }),
  async descargarPdf(c) {
    const res = await authedFetch(`${API_BASE}${base}/comprobantes/${c.id}/pdf`)
    if (!res.ok) throw new ApiError(res.status, mensajeDeError(res.status, await res.json().catch(() => null)))
    const url = URL.createObjectURL(await res.blob())
    const a = document.createElement('a')
    a.href = url
    a.download = `${c.esNotaDeCredito ? 'nota-de-credito' : 'factura'}-${c.letra}-${c.numero}.pdf`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  },
})

export const arcaPedidos = arcaEn('/arca', 'pedidos')
export const arcaTurnos = arcaEn('/arca/turnos', 'reservas')
export const arcaPos = arcaEn('/arca/pos', 'ventas')
