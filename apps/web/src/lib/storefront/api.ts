// Cliente público del storefront — sin auth (rutas @Public() del backend),
// scopeado siempre por slug. Mismo API_BASE que lib/auth/authClient.ts.
//
// Los adaptadores (toTiendaConfig/toCategoria/toProducto) convierten la
// respuesta real del backend a los tipos locales de lib/storefront/types.ts,
// para no tener que reescribir los componentes que ya consumen esos tipos
// (ProductCard, StorefrontHeader/Footer, etc. — ya son prop-driven).

import type { Categoria, Cupon, Oferta, Producto, TiendaConfig } from './types'
import { mensajeDeError, type MeOrderDetail } from '@/lib/api'
import { tokenStore } from '@/lib/auth/authClient'
import { conOverrides, overridesPreview } from './previewBridge'

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'
const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? 'orbita.site'

export class StorefrontApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function storefrontRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}/storefront${path}`, init)
  const isJson = res.headers.get('content-type')?.includes('application/json')
  const body = isJson ? await res.json().catch(() => null) : null
  if (!res.ok) {
    const message = mensajeDeError(res.status, body)
    throw new StorefrontApiError(res.status, Array.isArray(message) ? message.join(', ') : message)
  }
  return body as T
}

// ─── Config (branding + apariencia + contacto) ─────────────────────────────

export type StorefrontHeroSlide = {
  id: string; titulo: string; subtitulo: string; img: string | null; cta: string; ctaLink?: string
  imageStyle?: string; imagePosition?: string; imageOverlay?: string; bgPattern?: string; bgPatternScope?: string; bgColor?: string
  textAlign?: string; textVertical?: string
  // Solo del front: el slide lo armó la tienda sola (ver slidesPorDefecto en
  // plantillaReal.ts), no está guardado. La API nunca lo manda.
  automatico?: boolean
}
export type StorefrontHeaderLink = { id: string; label: string; on: boolean }
export type StorefrontStatsItem = { id: string; value: string; label: string }
// Marca de la tira del home. Sin `logoUrl` se dibuja el `name` en
// tipografía — la tira funciona igual con una tienda que solo escribió
// nombres (ver brand-item.dto.ts en apps/api).
export type StorefrontBrandItem = { id: string; name: string; logoUrl?: string | null }

// Un video de la sección de video del home (ver `videos` en schema.prisma).
export type StorefrontVideoItem = { id: string; url: string; title?: string; text?: string; ctaText?: string; ctaLink?: string; posterUrl?: string; eyebrow?: string }
// Un bloque del contenido de la ficha de producto (videos alternados con
// texto, debajo de Características) — ver ContenidoFicha en SeccionVideos.tsx.
export type StorefrontContentBlock = { id: string; url: string; eyebrow?: string; title?: string; text?: string; ctaText?: string }
// Cómo se muestran: uno grande, alternado con texto, verticales en fila, o
// uno grande con la lista al costado. null = 'cine'.
export type VideoLayout = 'cine' | 'alternado' | 'reels' | 'lista'

// Diseño del banner de WhatsApp del home, antes del pie — ver
// WhatsappBanner.tsx. null = 'clasico' (el de siempre).
export type WhatsappLayout = 'clasico' | 'minimal' | 'franja' | 'bento'

// Contenido propio de una plantilla de Home. Cada clave la usa UNA plantilla
// (`cupon` de Vidriera, `mostrarIconoLogo` de Escaparate) — se van sumando
// acá a medida que una plantilla nueva necesite algo que las demás no
// tienen.
export type HomeTemplateData = {
  cupon?: { titulo: string; bajada: string; codigo: string } | null
  // Escaparate: por default el header muestra solo el nombre de la tienda en
  // texto (como su diseño original) — con esto en `true`, el dueño elige
  // mostrar además el ícono/logo subido. Ver StorefrontChrome.tsx.
  mostrarIconoLogo?: boolean | null
  // Lo que el dueño editó de las secciones propias de la plantilla activa,
  // indexado por sección y campo (ver plantillas/secciones.ts). Lo que falte
  // cae al texto con el que se diseñó la sección.
  secciones?: Record<string, Record<string, string>> | null
  // Máximo de productos a mostrar en el estante "Nuevos ingresos" del home
  maxNuevosIngresos?: number | null
}

export type StorefrontConfigResponse = {
  // `industry` y `subrubros` son opcionales: una API anterior a ese cambio no los
  // manda (y entonces el sitio es la tienda, como siempre).
  business: {
    id: string; name: string; subdomain: string; mode: string; isActive: boolean; isPaused: boolean; industry?: string | null; subrubros?: string[] | null
    // Solo en un negocio de Turnos: cómo atiende y, si tiene local, su dirección.
    operatesPhysical?: boolean; operatesOnline?: boolean; direccion?: string | null
    // Píxel de Meta del dueño (Difusión → Anuncios, Avanzado). null sin píxel, sin Avanzado o en la demo.
    metaPixelId?: string | null
    // La conversión de Google Ads del dueño (solo Traslados). null sin configurar; una API anterior no la manda.
    googleAds?: { conversionId: string; label: string } | null
    // Traslados: la pausó el propio dueño, así que la pantalla de «en pausa» puede mostrar cómo contactarlo.
    contactoEnPausa?: boolean
    // En qué idiomas se ve su página, además del español (solo Traslados con Avanzado).
    idiomas?: ('en' | 'pt')[]
  }
  appearance: {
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
    // Estilo de la sección "Comprá por categoría" — null = 'pills' (el de
    // siempre). Lo resuelve SeccionCategorias en Inicio.tsx.
    categoryLayout: string | null
    // Categorías elegidas a mano para índice/mosaico/tarjetas — [] =
    // automático. Lo resuelve resolverCategorias() en Inicio.tsx.
    categoryIds: string[]
    // Plantilla de Home activa (Avanzado → Plantillas) — null = home clásico.
    // "vidriera" es la única real hoy (ver Inicio.tsx).
    homeTemplate: string | null
    // Campos que pide UNA plantilla puntual y no tienen sentido para las
    // demás (el cupón de Vidriera, por ejemplo). Va como JSON libre a
    // propósito: así una plantilla nueva suma los suyos sin migración de
    // base ni columnas que quedan en null para todas las demás.
    homeTemplateData: HomeTemplateData | null
    heroSlides: StorefrontHeroSlide[]
    headerLinks: StorefrontHeaderLink[]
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
    // Banner en modo "cartelera" (se desliza en loop) en vez de fijo
    // centrado — ver AnnouncementBar.tsx.
    announcementScroll: boolean
    showStatsBar: boolean
    // Banner de imagen a pantalla completa en medio del home clásico, con
    // efecto parallax (fondo fijo mientras el resto de la página se
    // desplaza) — ver Inicio.tsx § "BANNER PARALLAX" y Apariencia.tsx.
    // Solo se dibuja con showParallaxBanner true Y parallaxImageUrl cargada
    // (sin imagen no hay nada que mostrar).
    showParallaxBanner: boolean
    // Tira de marcas del home clásico (gris, a color al pasar el mouse) —
    // ver Inicio.tsx § "TIRA DE MARCAS". Mismo gate que el parallax: no
    // alcanza con el toggle, tiene que haber al menos una marca cargada.
    showBrands: boolean
    // Sección de video del home clásico — ver Inicio.tsx § "VIDEO". Mismo
    // gate que el parallax: no alcanza con el toggle, el link tiene que
    // resolver a un embed reconocido (ver parseVideoEmbed en
    // lib/storefront/utils.ts).
    showVideo: boolean
    shippingText: string | null
    whatsappText: string | null
    // Diseño del banner de WhatsApp del home — ver WhatsappBanner.tsx.
    // Opcional: misma ventana de deploy que videoLayout.
    whatsappLayout?: WhatsappLayout | null
    statsBar: StorefrontStatsItem[]
    parallaxImageUrl: string | null
    parallaxTitle: string | null
    parallaxSubtitle: string | null
    parallaxCtaText: string | null
    parallaxCtaLink: string | null
    brandsTitle: string | null
    brands: StorefrontBrandItem[]
    videoTitle: string | null
    videoSubtitle: string | null
    videoUrl: string | null
    // Varios videos y el diseño con que se muestran — ver SeccionVideos.tsx.
    // Opcionales: entre el deploy del frontend y el de la API a mano hay
    // unos minutos en que la API todavía no los manda.
    videoLayout?: VideoLayout | null
    videos?: StorefrontVideoItem[]
    // Los cuatro estantes de productos del home clásico. Opcionales por la
    // ventana de deploy: sin el campo, el estante se muestra (default true).
    showFeaturedSection?: boolean
    showNewArrivalsSection?: boolean
    showRecommendedSection?: boolean
    showBestSellersSection?: boolean
  } | null
  contact: {
    whatsapp: string | null
    email: string | null
    scheduleText: string | null
    // Para Términos y Privacidad (hallazgo `legales-sin-cuit`): 11 dígitos sin
    // guiones. Opcionales: una API anterior a ese cambio no los manda.
    cuit?: string | null
    legalName?: string | null
    instagram: string | null
    tiktok: string | null
    facebook: string | null
  } | null
  // Métodos de pago/envío reales de Configuración general — antes el
  // checkout no tenía forma de saber qué activó el negocio. `acceptsMercadopago`
  // es el toggle crudo; `mercadopagoAvailable` además exige la conexión OAuth
  // real (Fase 8) — es el que el checkout usa para decidir si mostrar el botón.
  payment: {
    acceptsMercadopago: boolean
    mercadopagoAvailable: boolean
    acceptsCash: boolean
    acceptsTransfer: boolean
    acceptsPickup: boolean
    transferAlias: string | null
    transferCbu: string | null
    transferHolder: string | null
    transferBank: string | null
    cashDiscountPercent: number | null
    // RBT-692 — mismo criterio, generalizado a Mercado Pago y "Transferencia"
    // (acceptsTransfer, hoy "Coordinar por WhatsApp").
    mercadopagoDiscountPercent: number | null
    transferDiscountPercent: number | null
    // RBT-691 — alícuota de IVA del negocio (21 / 10.5 / 0). `null` cuando el
    // dueño activó "Deshabilitar IVA" — a diferencia de los descuentos de
    // arriba (que dependen del toggle del MEDIO de pago), acá el toggle es
    // el de IVA en sí (ver Configuración → Pagos).
    ivaRate: number | null
    pickupAddress: string | null
    pickupBranchName: string | null
    pickupPaymentMethods: string[]
    // El cliente no elige método de pago: solo confirma el pedido, y el
    // negocio se comunica después para coordinar cómo paga.
    acceptsCoordinateLater: boolean
    // Postventa: qué puede pedir el cliente al devolver/cancelar un pedido
    // (ver Devolucion.tsx/Cancelar.tsx/Seguimiento.tsx) — la aprobación del
    // negocio sigue siendo obligatoria siempre.
    returnsEnabled: boolean
    returnsCreditNoteEnabled: boolean
    returnsMpRefundEnabled: boolean
    cancellationsEnabled: boolean
    cancellationsCreditNoteEnabled: boolean
    cancellationsMpRefundEnabled: boolean
    // Cartelito "Cambios" de la ficha de producto (ver CajaEnvios en
    // ProductoDetalle.tsx) — null = el frontend muestra su propio default
    // ("30 días gratis"), no viene resuelto del backend.
    returnsWindowText: string | null
    checkoutPhoneMode?: 'REQUIRED' | 'OPTIONAL' | 'HIDDEN'
  } | null
  shipping: {
    freeShippingFrom: number | null
    shippingPolicy: string | null
    // Cartelito "Envíos" de la ficha de producto — mismo criterio que
    // returnsWindowText de arriba.
    shippingEstimateText: string | null
    // Con cuáles de los transportistas el negocio coordina de verdad los
    // envíos — vacío = todos habilitados (retrocompatible).
    enabledCarriers: string[]
    // Costo de envío por transportista — sin costo general de respaldo, un
    // transportista sin costo acá no calcula envío. Parcial: solo trae los
    // que el negocio cargó. Claves = ApiCarrier.
    carrierShippingCosts: Record<string, number>
  } | null
}

export async function getStorefrontConfig(slug: string) {
  const cfg = await storefrontRequest<StorefrontConfigResponse>(`/${slug}`)
  // Preview de Apariencia (iframe del panel): el borrador sin guardar pisa lo
  // que vino del backend. Fuera del preview devuelve el MISMO objeto — ver
  // previewBridge.ts.
  return conOverrides(cfg, overridesPreview())
}

// ─── SEO (qué le decimos a Google de la tienda) ────────────────────────────

export type StorefrontSeo = {
  /** Publicada, en línea, no es la demo y tiene productos a la venta. */
  indexable: boolean
  /** Dominio propio activo — el canónico. null = se queda el subdominio de Órbita. */
  primaryDomain: string | null
  /** Tokens de Google Search Console de los dominios propios: la portada los muestra en una etiqueta <meta>. */
  googleSiteVerification?: string[]
}

export type StorefrontSitemap = StorefrontSeo & {
  categories: { slug: string; updatedAt: string }[]
  products: { id: string; updatedAt: string }[]
}

export function getStorefrontSeo(slug: string) {
  return storefrontRequest<StorefrontSeo>(`/${slug}/seo`)
}

export function getStorefrontSitemap(slug: string) {
  return storefrontRequest<StorefrontSitemap>(`/${slug}/sitemap`)
}

export type TiendaDelDirectorio = {
  name: string
  subdomain: string
  /** Dominio propio activo; null = la tienda vive en su subdominio de Órbita. */
  domain: string | null
  description: string | null
  logoUrl: string | null
}

export type DirectorioDeTiendas = {
  total: number
  page: number
  perPage: number
  stores: TiendaDelDirectorio[]
}

/** Las tiendas que corresponde mostrar en Google (orbita.site/tiendas). */
export function getDirectorioTiendas(page = 1) {
  return storefrontRequest<DirectorioDeTiendas>(`/directory/stores?page=${page}`)
}

export type MotivoDenuncia = 'PRODUCTO_PROHIBIDO' | 'FALSIFICACION' | 'ESTAFA' | 'DATOS_PERSONALES' | 'OTRO'

/**
 * "Denunciar esta tienda": llega al equipo de Órbita (bandeja de soporte del
 * superadmin + mail), no a la tienda. Pública, sin sesión. `website` es el
 * campo trampa para bots: tiene que ir vacío.
 */
export async function denunciarTienda(
  slug: string,
  datos: { reason: MotivoDenuncia; details: string; name: string; email: string; website?: string },
): Promise<void> {
  const res = await fetch(`${API_BASE}/support/report-store`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug, ...datos }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    const message = mensajeDeError(res.status, body)
    throw new StorefrontApiError(res.status, Array.isArray(message) ? message.join(', ') : message)
  }
}

/** Slug de la tienda que tiene este dominio propio, o null. Lo usa el robots/sitemap por host. */
export async function getSlugDeDominio(dominio: string): Promise<string | null> {
  const r = await storefrontRequest<{ slug: string | null }>(`/by-domain/${encodeURIComponent(dominio)}`)
  return r.slug ?? null
}

// ─── Productos ──────────────────────────────────────────────────────────────

export type StorefrontProductItem = {
  id: string
  name: string
  description: string | null
  categoryId: string | null
  categoryName: string | null
  price: number
  comparePrice: number | null
  // Techo del rango de precio ("De $X a $Y" en la card) cuando el producto
  // tiene variantes con precios distintos — null si todas cuestan lo mismo
  // (o si no tiene variantes). `price` de arriba sigue siendo el piso.
  priceTo: number | null
  imageUrl: string | null
  images: string[]
  // Hasta 2 tipos de opción (Color, Talle...) — [] si no tiene. El tope de 2
  // es sobre la CANTIDAD DE TIPOS, no sobre cuántos valores tiene cada uno
  // (todos sus valores vienen siempre). Solo la opción `isVisual` (Color)
  // trae `imageUrl` por valor — el resto siempre null, se muestra como
  // texto (ver ProductCard.tsx).
  variantOptions: { name: string; isVisual: boolean; values: { value: string; imageUrl: string | null }[] }[]
  isFeatured: boolean
  // "Se hace por pedido": se ve en la tienda pero no se compra, solo se consulta por WhatsApp (sin carrito).
  byOrder?: boolean
  inStock: boolean
  // Vencimiento del descuento REAL que se le está aplicando a este producto —
  // de ahí sale el "termina en 2d 4h" de la card. null = sin descuento, o con
  // descuento pero sin fecha de fin. Sale del descuento en sí (ver
  // descuentosDeItems en el backend), así que nunca promete una urgencia que
  // no existe.
  offerEndsAt?: string | null
  // Nunca la cantidad exacta (no se expone stock real al público) — solo si
  // el producto está en (o por debajo de) su umbral de alerta configurado
  // en el panel. Gateado por el toggle "Insignia de stock bajo" de Apariencia.
  lowStock: boolean
  // "2x1"/"3x2" — solo si el producto participa de una promo BUY_X_PAY_Y
  // activa (RBT-675, paquete Avanzado). null = no participa. Tiene prioridad
  // sobre "Oferta"/"Nuevo" en toProducto(): es la señal más específica.
  promoLabel: string | null
  createdAt: string
}

// 'recommended' = estante "Recomendados" del home (con reseñas o en oferta).
export type StorefrontSort = 'relevancia' | 'precio-asc' | 'precio-desc' | 'bestselling' | 'recommended'

// Faceta de filtro genérica (talle, color, o cualquier otra variación que el
// negocio haya definido — ver ProductOption en el backend). `count` es
// cuántos productos del resultado ACTUAL (con el resto de los filtros ya
// aplicados) tienen ese valor en alguna variante con stock.
export type StorefrontFacet = { id: string; name: string; values: { id: string; value: string; count: number }[] }

export type StorefrontProductsFilters = {
  // Uno o varios ids (multi-select en el catálogo) — se manda como CSV al
  // backend, ver storefront-products-query.dto.ts.
  categoryId?: string | string[]
  // Uno o varios ids de ProductOptionValue (talle/color/etc, multi-select) —
  // mismo formato CSV. Valores del MISMO tipo de opción son OR entre sí,
  // tipos distintos son AND (se resuelve en el backend).
  optionValues?: string | string[]
  // Una o varias marcas (la característica "Marca" de los productos, ver
  // marcaDeSpecs en storefront.service.ts) — OR entre sí, AND con lo demás.
  brand?: string | string[]
  // Filtra a los productos alcanzados por un CUPÓN puntual (alcance producto
  // o categoría) — lo usa DescuentoExclusivo.tsx. Mutuamente excluyente con
  // discountId (uno es cupón por código, el otro descuento por id).
  discountCode?: string
  // Igual que discountCode pero para un DESCUENTO (sin código) — lo usa
  // DescuentoCompartido.tsx (/tienda/:slug/oferta/:id).
  discountId?: string
  search?: string
  featured?: boolean
  onSale?: boolean
  inStock?: boolean
  minPrice?: number
  maxPrice?: number
  sort?: StorefrontSort
  // Con sort 'bestselling': solo productos con al menos una venta (estante
  // "Top ventas" del home; el catálogo no lo usa).
  soldOnly?: boolean
  page?: number
  limit?: number
}

export function getStorefrontProducts(slug: string, filters: StorefrontProductsFilters = {}) {
  const qs = new URLSearchParams()
  if (filters.categoryId) qs.set('categoryId', Array.isArray(filters.categoryId) ? filters.categoryId.join(',') : filters.categoryId)
  if (filters.optionValues) qs.set('optionValues', Array.isArray(filters.optionValues) ? filters.optionValues.join(',') : filters.optionValues)
  if (filters.brand && filters.brand.length > 0) qs.set('brand', Array.isArray(filters.brand) ? filters.brand.join(',') : filters.brand)
  if (filters.discountCode) qs.set('discountCode', filters.discountCode)
  if (filters.discountId) qs.set('discountId', filters.discountId)
  if (filters.search) qs.set('search', filters.search)
  if (filters.featured) qs.set('featured', 'true')
  if (filters.onSale) qs.set('onSale', 'true')
  if (filters.inStock) qs.set('inStock', 'true')
  if (filters.minPrice !== undefined) qs.set('minPrice', String(filters.minPrice))
  if (filters.maxPrice !== undefined) qs.set('maxPrice', String(filters.maxPrice))
  if (filters.sort && filters.sort !== 'relevancia') qs.set('sort', filters.sort)
  if (filters.soldOnly) qs.set('soldOnly', 'true')
  if (filters.page) qs.set('page', String(filters.page))
  if (filters.limit) qs.set('limit', String(filters.limit))
  const query = qs.toString()
  // availableBrands: opcional — una API anterior al filtro de marca no lo manda.
  return storefrontRequest<{ data: StorefrontProductItem[]; total: number; page: number; limit: number; availableOptions: StorefrontFacet[]; availableBrands?: { value: string; count: number }[] }>(
    `/${slug}/products${query ? `?${query}` : ''}`,
  )
}

export type StorefrontProductDetail = {
  id: string
  name: string
  description: string | null
  categoryId: string | null
  categoryName: string | null
  price: number
  comparePrice: number | null
  isFeatured: boolean
  // "Se hace por pedido": la ficha no deja comprar ni agregar al carrito, solo consultar por WhatsApp.
  byOrder?: boolean
  // Ver StorefrontProductItem.promoLabel — mismo criterio (badge de la foto).
  promoLabel: string | null
  // Explicación rica del 2x1/3x2 para la sección debajo del precio (RBT-675)
  // — con varias promos activas a la vez, el badge solo ("2x1") no alcanza
  // para saber a qué corresponde. `otherProducts` son los DEMÁS productos
  // (sin este) que completan la promo cuando alcance='PRODUCT' — [] si este
  // producto ya alcanza solo (con suficientes unidades). Con
  // alcance='CATEGORY', `categoryName` ya lo explica, `otherProducts` queda
  // vacío (la categoría puede tener muchos productos, no se listan todos).
  promo: {
    label: string
    llevaCantidad: number
    pagaCantidad: number
    scope: 'PRODUCT' | 'CATEGORY'
    categoryName: string | null
    otherProducts: { id: string; name: string; imageUrl: string | null }[]
  } | null
  // Ficha técnica opcional que el vendedor cargó ("RAM" -> "16GB") — [] =
  // no tiene, el detalle no muestra la tabla de "Características".
  specs: { label: string; value: string }[]
  // Link (YouTube/Vimeo/archivo) o archivo subido — ver parseVideoEmbed.
  // null = el producto no tiene video, la galería solo muestra fotos.
  videoUrl: string | null
  // Opcional por la ventana de deploy (la API sale a mano, después).
  contentBlocks?: StorefrontContentBlock[]
  tags: { id: string; name: string }[]
  options: { id: string; name: string; position: number; isVisual: boolean; values: { id: string; value: string; position: number }[] }[]
  variants: {
    id: string
    sku: string | null
    price: number
    comparePrice: number | null
    isDefault: boolean
    optionValues: { optionValueId: string; value: string }[]
    inStock: boolean
    lowStock: boolean
    // false = el negocio (vidriera) no cargó el stock de esta variante: la ficha no escribe ninguna cantidad ni
    // "Sin stock". Ausente (API anterior) = se muestra, como siempre.
    stockVisible?: boolean
    // Techo público del stock real (nunca el inventario completo — ver
    // storefront.service.ts) y también el tope real para el carrito: nunca
    // se puede agregar más que esto de una variante.
    maxQty: number
  }[]
  images: { url: string; position: number; isPrimary: boolean; optionValueId: string | null; hasAiBackground: boolean }[]
}

// Link corto de un producto (/p/<código>): devuelve el id de la ficha a la que redirigir.
export function getStorefrontProductoCorto(slug: string, codigo: string) {
  return storefrontRequest<{ id: string }>(`/${slug}/p/${encodeURIComponent(codigo)}`)
}

export function getStorefrontProduct(slug: string, id: string) {
  return storefrontRequest<StorefrontProductDetail>(`/${slug}/products/${id}`)
}

// ─── Carrito: revalidar contra la base ──────────────────────────────────────

export type CartValidationItem = {
  variantId: string
  ok: boolean
  motivo?: 'NO_DISPONIBLE' | 'SIN_STOCK' | 'STOCK_INSUFICIENTE'
  nombre: string | null
  variante: string | null
  precio: number | null
  precioAnt: number | null
  maxQty: number
  imgUrl: string | null
  // "2x1 aplicado"/"3x2 aplicado" (RBT-675) — solo si el descuento que ganó
  // esta línea es específicamente BUY_X_PAY_Y (no cualquier descuento
  // automático: eso ya lo dice `precioAnt`). `promoId` es el id del
  // Discount — sirve para colorear el chip siempre igual para la MISMA
  // promo cuando hay varias activas a la vez (ver PromoChip).
  promoLabel: string | null
  promoId: string | null
}

// `ticketDiscount`: descuento automático (RBT-613) de alcance TICKET (toda la
// compra, no un producto puntual) — a diferencia de `precio`/`precioAnt` por
// ítem (que ya vienen descontados si corresponde), esto no tiene dónde
// "esconderse" en una línea sola, así que viaja aparte.
// `coupon`: estado del código pasado en `couponCode` (si vino uno) — permite
// mostrar "cupón inválido: <motivo>" apenas se aplica, sin esperar a que el
// cliente confirme la compra para enterarse (ver CartContext.revalidar()).
export type CartValidationResponse = {
  items: CartValidationItem[]
  // esPorcentaje/valor: la TASA que produjo `monto` (1% vs $120 fijo) — sin
  // esto la pantalla solo podía mostrar el resultado final, nunca CÓMO se
  // llegó a él (pedido explícito: "necesito que se vea el porcentaje de
  // descuento que se está aplicando").
  ticketDiscount: { nombre: string; monto: number; esPorcentaje: boolean; valor: number } | null
  coupon: { ok: true; code: string; name: string } | { ok: false; reason: string } | null
}

export function validateCart(slug: string, items: { variantId: string; quantity: number }[], couponCode?: string) {
  // Único llamado de este archivo que manda Authorization: si hay sesión de
  // cliente, el backend puede chequear el tope de usos POR CLIENTE de un
  // cupón (maxUsesPerCustomer) al previsualizar — sin esto, ese chequeo
  // recién se hacía al confirmar la compra (checkoutStorefront() sí manda
  // token, vía el BFF). El resto de este archivo sigue sin auth a propósito.
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  return storefrontRequest<CartValidationResponse>(`/${slug}/cart/validate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ items, couponCode: couponCode?.trim() || undefined }),
  })
}

// ─── Pedido: seguimiento público (guest checkout, sin sesión) ──────────────
// Mismo shape que devuelve GET /me/orders/:id (MeOrderDetail, en lib/api.ts —
// el backend reusa el mismo OrdersService.findOne() para las dos rutas), acá
// sin auth: con `email` si es un pedido de invitado (tiene que matchear
// OnlineOrderDetails.buyerEmail), sin `email` si hay sesión de cliente (el
// backend valida contra el token). 404 en cualquier mismatch.
export type OrderTrackingDetail = MeOrderDetail

// El email va en un header, no en la query: así no queda en ninguna URL
// (auditoría interna 10/09, ítem web.cliente.checkout — ver emailPedido.ts).
export function getOrderTracking(slug: string, orderId: string, email?: string | null) {
  return storefrontRequest<OrderTrackingDetail>(`/${slug}/orders/${orderId}/tracking`, email ? { headers: { 'x-buyer-email': email } } : undefined)
}

// ─── Categorías ─────────────────────────────────────────────────────────────

export type StorefrontCategoryItem = {
  id: string
  name: string
  slug: string
  icon: string | null
  color: string | null
  imageUrl: string | null
  parentId: string | null
  productCount: number
}

// La API incluye también las categorías madre sin productos propios (para poder
// armar el árbol). Por defecto se devuelven solo las que tienen productos —
// lo que esperan el home y la página de categoría—; el filtro del catálogo
// pide `conAncestros` para dibujar las raíces desplegables.
export async function getStorefrontCategories(slug: string, opts?: { conAncestros?: boolean }) {
  const cats = (await storefrontRequest<StorefrontCategoryItem[]>(`/${slug}/categories`)) ?? []
  return opts?.conAncestros ? cats : cats.filter(c => (c.productCount ?? 0) > 0)
}

// ─── Cupón por código ───────────────────────────────────────────────────────
// La vista de listado público de cupones (CuponesPublicos.tsx) se sacó — la
// única forma de aplicar un cupón ahora es tipeando el código a mano (en el
// carrito o en el checkout) o entrando por un link de descuento exclusivo.
// El endpoint de listado (`GET /storefront/:slug/coupons`) sigue existiendo
// en el backend por si algo más lo necesita, pero el frontend ya no lo llama.

export type StorefrontCoupon = {
  code: string
  name: string
  type: string // DiscountType del backend (PERCENT_* / AMOUNT_*)
  value: number
  minAmount: number | null
  endDate: string | null // ISO
  categories: string[]
  // Solo lo trae exclusiveDiscount() — DiscountScope del backend
  // ('PRODUCT' | 'CATEGORY' | 'TICKET').
  scope?: string
}

// Resuelve UN código puntual (tipeado a mano o por link directo) — sirve
// tanto para cupones privados (el caso de uso real de "descuento exclusivo")
// como públicos. 404 si no existe, está desactivado, vencido o agotado.
export function getStorefrontExclusiveDiscount(slug: string, code: string) {
  return storefrontRequest<StorefrontCoupon>(`/${slug}/exclusive-discount/${encodeURIComponent(code)}`)
}

// ─── Descuento compartido (sin código — ver DescuentoCompartido.tsx) ──────

export type StorefrontDiscountLanding = {
  id: string
  name: string
  type: string
  value: number
  minAmount: number | null
  endDate: string | null
  categories: string[]
  scope: string // 'PRODUCT' | 'CATEGORY' | 'TICKET'
}

// Resuelve un DESCUENTO (no cupón) por id, para el link compartible que
// genera el dueño desde DescuentosCrear.tsx. 404 si no existe, no tiene el
// link activo, está desactivado, vencido o agotado.
export function getStorefrontDiscountLanding(slug: string, id: string) {
  return storefrontRequest<StorefrontDiscountLanding>(`/${slug}/discounts/${encodeURIComponent(id)}`)
}

// ─── Adaptadores (respuesta real → tipos locales del storefront) ──────────

// Sin `hue` real del backend (es un placeholder de diseño): se deriva uno
// estable a partir del id, así el mismo producto/categoría siempre cae en el
// mismo color mientras no tenga foto.
function hueFromId(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360
  return h
}

const NUEVO_DIAS = 7

export function toTiendaConfig(config: StorefrontConfigResponse): TiendaConfig {
  return {
    nombre: config.appearance?.storeName ?? config.business.name,
    sub: config.appearance?.tagline ?? '',
    slug: config.business.subdomain,
    dominio: `${config.business.subdomain}.${ROOT_DOMAIN}`,
    wpp: config.contact?.whatsapp ?? '',
    email: config.contact?.email ?? '',
  }
}

export function toCategoria(c: StorefrontCategoryItem): Categoria {
  return { id: c.id, nombre: c.name, count: c.productCount, hue: hueFromId(c.id), icon: c.icon, color: c.color, imageUrl: c.imageUrl }
}

// El backend no tiene un campo "descripción" para el cupón — se usa el `name`.
const SCOPE_A_ALCANCE: Record<string, Cupon['alcance']> = {
  PRODUCT: 'producto',
  CATEGORY: 'categoria',
  TICKET: 'ticket',
}

export function toCupon(c: StorefrontCoupon): Cupon {
  return {
    codigo: c.code,
    tipo: c.type.startsWith('PERCENT') ? 'porcentaje' : 'monto',
    valor: c.value,
    descripcion: c.name,
    minCompra: c.minAmount ?? undefined,
    vencimiento: c.endDate
      ? new Date(c.endDate).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' })
      : undefined,
    categorias: c.categories.length ? c.categories : undefined,
    alcance: c.scope ? SCOPE_A_ALCANCE[c.scope] : undefined,
  }
}

export function toOferta(d: StorefrontDiscountLanding): Oferta {
  return {
    id: d.id,
    tipo: d.type.startsWith('PERCENT') ? 'porcentaje' : 'monto',
    valor: d.value,
    descripcion: d.name,
    minCompra: d.minAmount ?? undefined,
    vencimiento: d.endDate
      ? new Date(d.endDate).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' })
      : undefined,
    categorias: d.categories.length ? d.categories : undefined,
    alcance: SCOPE_A_ALCANCE[d.scope] ?? 'ticket',
  }
}

// Los toggles "Insignia de producto nuevo"/"Insignia de oferta" de Apariencia
// (showNewBadge/showOfferBadge) gatean si el badge se MUESTRA — el cálculo
// de si el producto ES nuevo/está en oferta no cambia. Default true (se
// muestran) si todavía no se cargó la config, mismo criterio "fail-open" que
// el resto del storefront.
// "-20%": el porcentaje real de descuento contra el precio anterior. Menos de
// 1% (un descuento simbólico) no se puede escribir como porcentaje sin que
// diga "-0%": ahí queda el "Oferta" de siempre.
function badgeOferta(precio: number, precioAnt: number): string {
  const pct = Math.round((1 - precio / precioAnt) * 100)
  return pct >= 1 ? `-${pct}%` : 'Oferta'
}

export function toProducto(
  p: StorefrontProductItem | StorefrontProductDetail,
  badges?: { showNew?: boolean; showOffer?: boolean; showLowStock?: boolean },
): Producto {
  const esNuevo = 'createdAt' in p && Date.now() - new Date(p.createdAt).getTime() < NUEVO_DIAS * 24 * 60 * 60 * 1000
  const enOferta = p.comparePrice !== null && p.comparePrice > p.price
  const imageUrl = 'imageUrl' in p ? p.imageUrl : (p.images[0]?.url ?? null)
  // Segunda foto real, para el hover de la card (ver Producto.imgUrl2). En
  // el listado `images` ya viene ordenada [principal, ...resto] (backend,
  // orderedImageUrls()), así que el índice 1 es literalmente "la otra
  // foto". En el detalle (relacionados de ProductoDetalle.tsx) no hay esa
  // garantía de orden, así que ahí alcanza con cualquier no-principal.
  const imageUrl2 = 'imageUrl' in p ? (p.images[1] ?? null) : (p.images.find(i => !i.isPrimary)?.url ?? null)
  const inStock = 'inStock' in p ? p.inStock : p.variants.some(v => v.inStock)
  const bajoStock = 'inStock' in p ? p.lowStock : p.variants.some(v => v.lowStock)
  const showOffer = badges?.showOffer ?? true
  const showNew = badges?.showNew ?? true
  const showLowStock = badges?.showLowStock ?? false
  return {
    id: p.id,
    nombre: p.name,
    cat: p.categoryName ?? '',
    precio: p.price,
    precioAnt: enOferta ? p.comparePrice : null,
    // Solo viene en el listado (StorefrontProductItem) — el detalle no
    // arma cards, así que no necesita esta señal.
    precioHasta: 'priceTo' in p ? p.priceTo : null,
    // "2x1"/"3x2" (RBT-675) gana siempre que el producto participe — es más
    // específico que "Oferta"/"Nuevo" y no depende de los toggles de
    // Apariencia (no es un badge cosmético, es una promo real corriendo).
    badge: p.promoLabel ?? ((enOferta && showOffer) ? badgeOferta(p.price, p.comparePrice!) : (esNuevo && showNew) ? 'Nuevo' : null),
    hue: hueFromId(p.id),
    stock: inStock,
    byOrder: p.byOrder === true,
    lowStock: bajoStock && showLowStock,
    imgUrl: imageUrl,
    imgUrl2: imageUrl2,
    // Solo viene en el listado (StorefrontProductItem) — el detalle
    // (StorefrontProductDetail) no se usa hoy para armar una ProductCard.
    variantOptions: 'variantOptions' in p ? p.variantOptions : [],
    // `?? null` y no directo: un backend anterior a esta versión no manda el
    // campo, y la card simplemente no muestra la cuenta regresiva.
    ofertaHasta: ('offerEndsAt' in p ? p.offerEndsAt : null) ?? null,
  }
}

// ─── Arrepentimiento / Devolución / Garantía (RBT-683, botón del footer) ───
// Sin auth, un solo POST que devuelve el número de trámite — no hay estados
// ni "mis solicitudes": la resolución del caso queda 100% fuera de Órbita,
// coordinada por email/WhatsApp directo entre cliente y comercio (ver
// ReturnRequestsService en el backend).

export type ReturnRequestReason = 'ARREPENTIMIENTO' | 'GARANTIA' | 'OTRO'

export type CreateReturnRequestInput = {
  orderNumber: string
  email: string
  phone?: string
  reason: ReturnRequestReason
  comment?: string
}

export function createReturnRequest(slug: string, input: CreateReturnRequestInput) {
  return storefrontRequest<{ trackingNumber: string }>(`/${slug}/return-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

// ─── Prueba social (paquete Avanzado) ──────────────────────────────────────
// Sin auth. null = el negocio no tiene el toggle prendido (o no tiene el
// add-on) — el storefront no muestra nada. Los eventos SIEMPRE son pedidos
// reales de la tienda (ver SocialProofService en el backend): nunca hay un
// mensaje inventado acá.
export type StorefrontSocialProofEvent = { id: string; firstName: string; lastInitial: string; productName: string; occurredAt: string }
export type StorefrontSocialProofFeed = { position: 'BOTTOM_LEFT' | 'BOTTOM_RIGHT'; events: StorefrontSocialProofEvent[] }

export function getSocialProofFeed(slug: string) {
  return storefrontRequest<StorefrontSocialProofFeed | null>(`/${slug}/social-proof/recent`)
}

// ─── Oferta relámpago (paquete Avanzado) ────────────────────────────────────
// Sin auth. `null` = no hay nada que mostrar (sin el add-on, apagado, o ya
// vencido y sin mensaje de cierre). El contenido sale de
// la config propia del módulo, NO de Descuentos: hubo una versión anterior que
// derivaba el countdown del descuento más urgente con "link compartible" y se
// descartó (ver CountdownConfig en schema.prisma).
export type StorefrontActiveCountdown = {
  id: string
  title: string
  subtitle: string | null
  endDate: string
  // Qué decir cuando el reloj llegó a cero. Si es null, el backend ni siquiera
  // devuelve el countdown vencido — o sea: si esto llega, hay algo que mostrar.
  finishedMessage: string | null
  ctaText: string | null
  ctaLink: string | null
  placement: 'HOME' | 'ALL_PAGES'
  // Cómo se dibuja en la portada. null o ausente: la cartelera de siempre.
  format?: string | null
  design?: string | null
  isActive: boolean
  // Descuento REAL que gestiona este módulo (opcional: el countdown también
  // sirve de cartel solo). Con `discountId` la portada puede pedir sus
  // productos con getStorefrontProducts(slug, { discountId }) — ver
  // CountdownOfertaSection.tsx.
  discountId: string | null
  conDescuento: boolean
  descuentoTipo: 'PERCENT' | 'AMOUNT' | null
  descuentoValor: number | null
  // Si el dueño quiere además la SECCIÓN de la portada con esos productos y la
  // cuenta regresiva grande. El backend ya la reporta en false cuando no hay
  // descuento vigente, así que acá no hay que cruzar nada.
  showProductsOnHome: boolean
}

export function getActiveCountdown(slug: string) {
  return storefrontRequest<StorefrontActiveCountdown | null>(`/${slug}/countdown/active`)
}

// ─── Reseñas (listado público, sin auth) ────────────────────────────────────
// No vive bajo /storefront/:slug (el backend la resuelve directo por
// productId, sin slug de por medio) — por eso pega a `${API_BASE}/products`
// en vez de usar storefrontRequest.
export type StorefrontProductReview = {
  id: string
  productId: string
  text: string
  isVerified: boolean
  createdAt: string
  customerName: string
}
export async function getProductReviews(productId: string): Promise<StorefrontProductReview[]> {
  const res = await fetch(`${API_BASE}/products/${productId}/reviews`)
  const isJson = res.headers.get('content-type')?.includes('application/json')
  const body = isJson ? await res.json().catch(() => null) : null
  if (!res.ok) {
    const message = mensajeDeError(res.status, body)
    throw new StorefrontApiError(res.status, Array.isArray(message) ? message.join(', ') : message)
  }
  return body as StorefrontProductReview[]
}

// ─── Juegos con premio (paquete Avanzado, Fase 2.2) ─────────────────────────
// Mismo criterio que validateCart(): sin auth por default (jugar sin cuenta
// es válido), pero si hay sesión de cliente se manda el token — el backend
// lo usa para reclamar el premio de una sin pasar por el login con Google.
function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

export type GameStartResponse = {
  sessionId: string
  gameName: string | null
  percentPerWin: number
  maxPercent: number
  timeLimitMs: number
  maxAttempts: number
}

export function startGameSession(slug: string, type: string) {
  return storefrontRequest<GameStartResponse>(`/${slug}/games/${type}/start`, { method: 'POST', headers: authHeaders() })
}

// Juegos activos de este negocio — lo usa Inicio.tsx para mostrar (o no) el
// aviso "Jugá y ganá" en el home. Sin auth, es de lectura pública.
// maxPercent/maxAttempts se usan en la pantalla de intro del juego para
// anunciar el premio antes de jugar ("N rondas · hasta X% OFF").
export type ActiveGame = { type: string; name: string | null; campaignVersion: number; maxPercent: number; maxAttempts: number; theme?: string | null; presentation?: string | null }
export function getActiveGames(slug: string) {
  return storefrontRequest<ActiveGame[]>(`/${slug}/games/active`)
}

// Modal de anuncios activo (paquete "Avanzado") — hermano más simple de
// ActiveGame: un solo modal (no una lista), sin auth, lectura pública.
// `null` = el negocio no tiene ninguno activo/vigente ahora mismo.
export type ActivePromoModal = {
  title: string
  message: string | null
  badge: string | null
  code: string | null
  ctaText: string | null
  ctaLink: string | null
  // Opcionales: la API puede ir un deploy atrás del front. Sin `format`, la
  // ventana de siempre.
  format?: string | null
  design?: string | null
  imageUrl?: string | null
  campaignVersion: number
}
export function getActivePromoModal(slug: string) {
  return storefrontRequest<ActivePromoModal | null>(`/${slug}/promo-modal/active`)
}

export type GameFinishResponse = {
  status: 'WON' | 'LOST' | 'CLAIMED'
  discountPercent: number | null
  code: string | null
  // Vencimiento del cupón — dura lo mismo que la vigencia del juego en el
  // que se ganó (null = sin vencimiento, el juego no tenía vigencia cargada).
  expiresAt: string | null
}

export function finishGameSession(slug: string, sessionId: string, hits: number) {
  return storefrontRequest<GameFinishResponse>(`/${slug}/games/finish`, {
    method: 'POST', headers: authHeaders(), body: JSON.stringify({ sessionId, hits }),
  })
}

export type GameClaimResponse = { code: string; discountPercent: number; expiresAt: string | null }

export function claimGameSession(slug: string, sessionId: string) {
  return storefrontRequest<GameClaimResponse>(`/${slug}/games/claim`, {
    method: 'POST', headers: authHeaders(), body: JSON.stringify({ sessionId }),
  })
}

// Registra una visita al storefront (sea subdominio *.orbita.site o dominio propio).
// Corre con keepalive y tolera fallos de red silenciosamente.
export async function recordStorefrontVisit(slug: string, data: { domain?: string; path?: string }): Promise<{ ok: boolean }> {
  try {
    return await storefrontRequest<{ ok: boolean }>(`/${slug}/visit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      keepalive: true,
    })
  } catch {
    return { ok: false }
  }
}

// Avisa que alguien abrió la ficha de un producto, UNA vez por producto y
// sesión del navegador: recargar o volver atrás no suma. Alimenta "lo más
// visto" del reporte semanal del dueño. Nunca falla hacia el visitante.
export function recordProductView(slug: string, productId: string): void {
  try {
    const clave = `orbita_pv_${slug}_${productId}`
    if (sessionStorage.getItem(clave)) return
    sessionStorage.setItem(clave, '1')
  } catch {
    // sessionStorage bloqueado (incógnito estricto): se cuenta igual.
  }
  storefrontRequest<{ ok: boolean }>(`/${slug}/products/${productId}/view`, { method: 'POST', keepalive: true })
    .catch(() => {})
}

// Alguien tocó Llamar o WhatsApp en un sitio de Traslados (modules/turismo/contactos.ts). Nunca falla hacia el visitante.
export type CanalContacto = 'llamar' | 'whatsapp'

export function registrarContacto(slug: string, datos: { canal: CanalContacto; lugar: string; deAnuncio: boolean }): void {
  storefrontRequest<{ ok: boolean }>(`/${slug}/contacto`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos), keepalive: true,
  }).catch(() => {})
}

// ─── La página en otro idioma (solo Traslados, src/idiomas en la API) ───────

/** `textos`: lo que escribió el dueño, español → traducido. `faltan`: cuántos quedan en español. */
export type StorefrontTextos = { textos: Record<string, string>; faltan: number }

export function getStorefrontTextos(slug: string, idioma: 'en' | 'pt') {
  return storefrontRequest<StorefrontTextos>(`/${slug}/textos/${idioma}`)
}

/** Traduce lo que falte y espera a que esté: puede tardar varios segundos. */
export function completarStorefrontTextos(slug: string, idioma: 'en' | 'pt') {
  return storefrontRequest<StorefrontTextos>(`/${slug}/textos/${idioma}`, { method: 'POST' })
}

// ─── Testimonios públicos de pasajeros (Turismo y rubros sin órdenes) ───────

export type PublicTestimonial = {
  id: string
  authorName: string
  authorOrigin: string | null
  serviceName: string | null
  rating: number
  text: string
  createdAt: string
}

export type PublicTestimonialsResponse = {
  items: PublicTestimonial[]
  total: number
  avgRating: number
}

export function getStorefrontTestimonials(slug: string) {
  return storefrontRequest<PublicTestimonialsResponse>(`/${slug}/testimonials`)
}

export function createPublicTestimonial(
  slug: string,
  payload: { authorName: string; authorOrigin?: string; serviceName?: string; rating: number; text: string; website?: string },
) {
  return storefrontRequest<{ id: string; status: string; message: string }>(`/${slug}/testimonials`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

// ─── El blog de un sitio de Traslados ──────────────────────────────────────

/** Una parte de la nota. Texto plano: nunca HTML. */
export type ParteDeNota = { titulo: string; texto: string }

export type NotaResumen = {
  slug: string
  title: string
  excerpt: string
  imageUrl: string | null
  /** El destino del que habla. */
  productId: string | null
  publishedAt: string | null
  updatedAt: string
}

export type NotaPublica = NotaResumen & { sections: ParteDeNota[] }

export function getStorefrontBlog(slug: string) {
  return storefrontRequest<{ items: NotaResumen[] }>(`/${slug}/blog`)
}

export function getStorefrontNota(slug: string, nota: string) {
  return storefrontRequest<NotaPublica>(`/${slug}/blog/${encodeURIComponent(nota)}`)
}
