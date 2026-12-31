import type { GetServerSideProps } from 'next'
import { getStorefrontConfig, getStorefrontSeo, getStorefrontProduct, getStorefrontCategories, StorefrontApiError, type StorefrontSeo, type StorefrontProductDetail, type StorefrontCategoryItem } from './api'
import {
  origenDeTienda, parametrosRelevantes, seoNoIndexable, seoInicio, seoCatalogo, seoCategoria, seoProducto,
  type ContextoSeo, type SeoPagina, type TipoPagina,
} from './seo'
import { ROOT_DOMAIN, esHostDePlataforma } from '@/lib/tenant'
import { RUTA_BLOG, cargarBlog, cargarNota, type DatosPaginaBlog, type DatosPaginaNota } from '@/modules/turismo/blog'
import { cargarDestino, listarDestinos, type ResultadoDestino } from '@/modules/turismo/cargarDestino'
import { RUTA_OPINAR, cargarOpinar, type DatosPaginaOpinar } from '@/modules/turismo/cargarOpinar'
import { cargarPortada, type DatosPortada } from '@/modules/turismo/cargarPortada'
import { crearTraductor, prefijoDeIdioma, type Idioma } from '@/modules/turismo/idiomas'
import { RUTA_DESTINOS, direccionesDeDestinos } from '@/modules/turismo/direcciones'
import { seoBlog, seoDestino, seoNota, seoPortadaTraslados, soloTitulo } from '@/modules/turismo/seoTraslados'
import { mensajeWhatsappGeneral, tieneSitioDeTraslados, urlLlamar, urlWhatsappMensaje } from '@/modules/turismo/tipos'
import { esSlugDemo } from '@/lib/demo/modo'
import { temaDePlantilla } from '@/modules/ventas/cliente/inicio/plantillaReal'
import type { Tema } from '@/modules/ventas/panel/avanzado/plantillas/tipos'
import { esNavegadorMovil } from '@/hooks/useMovilPlantilla'
import { esDeAlquileres, esDeGimnasio, esDeTurnos, sitioConReserva } from '@/lib/reservas/destinoPanel'

// Marca/branding de la tienda que el loader necesita para pintarse bien.
// Viaja serializado en `pageProps` (vía __NEXT_DATA__), así que está
// disponible en el PRIMER render — tanto en el HTML del server como en la
// hidratación del cliente.
export type StoreMetaSSR = {
  nombre: string
  logo:   string | null
  color:  string | null
  // Favicon propio del negocio (Apariencia → faviconUrl) — antes se guardaba
  // pero _document.tsx nunca lo leía (es estático, compartido con el panel).
  // _app.tsx lo inyecta con next/head en vez, página por página.
  favicon: string | null
  // Tema real de la tienda (2026-08-26) — antes se guardaban en la DB pero
  // nunca llegaban más allá de la vista previa del panel (StorePreview.tsx).
  // _app.tsx los usa para inyectar CSS variables + Google Fonts reales en
  // TODA la tienda (ver el <style> condicional ahí).
  colorBackground: string | null
  colorSecondary:  string | null
  colorAccent:     string | null
  fontFamily:      string | null
  fontFamilyBody:  string | null
  // Escala de texto (Apariencia → Tipografía → Pequeño/Mediano/Grande) — se
  // guardaba desde siempre pero ningún componente del storefront la leía
  // (a diferencia de fontFamily, que sí — ver el comentario de _app.tsx):
  // el visitante veía siempre el mismo tamaño sin importar lo que el dueño
  // eligiera. 0.9/1.15 (o null = 1, sin elegir todavía).
  fontScale: number | null
  // Modo de color elegido por el DUEÑO (2026-08-26) — es el default para un
  // visitante que todavía nunca tocó el toggle de tema del header; una vez
  // que lo toca, esa elección queda en su navegador y manda por sobre esto
  // (ver el script pre-hidratación en _app.tsx). Nunca le pisa la elección
  // ya hecha a un visitante que vuelve.
  colorMode: 'light' | 'dark' | 'system' | null
  // Píxel de Meta del dueño (lib/analytics/pixelTienda.ts): desde el primer render, para contar la visita al entrar.
  metaPixelId?: string | null
  /** Traslados con la página en pausa: los enlaces para que el pasajero igual pueda llamar o escribir. */
  contacto?: { llamar: string | null; whatsapp: string | null } | null
}

// 'ok' es el default optimista: si la config no llegó a tiempo (backend
// frío) se sigue mostrando la tienda normal — nunca se le muestra a un
// cliente real "en pausa" solo porque el server tardó. El bloqueo real de
// verdad (checkout) lo hace el backend igual (assertBusinessOperativo),
// esto es solo la experiencia visual.
//
// 'not_found' es distinto de los demás: no es optimista. Solo se marca
// cuando el backend confirmó un 404 real (el slug no corresponde a ningún
// negocio) — un timeout/error de red NUNCA cae acá, sigue siendo 'ok' (ver
// el catch de abajo). Antes cualquier subdominio sin negocio caía en el
// storefront normal, mostrando un catálogo vacío/roto en vez de avisar que
// ahí no hay ninguna tienda.
//
// 'maintenance' (2026-11-01): la API contestó un error de servidor (5xx, o el
// 429 "Rate exceeded" que da Google cuando Cloud Run no tiene instancias, como
// cuando se cortó la facturación) o ni siquiera contestó (error de red). Antes
// eso caía en 'ok' y la tienda salía como un cascarón vacío: header, footer y
// nada en el medio. Un timeout sigue siendo 'ok': lento no es caído.
export type StoreStatusSSR = 'ok' | 'paused' | 'inactive' | 'not_found' | 'maintenance'

// Respuestas que dicen "la API está caída", no "esta tienda tiene un problema".
const API_CAIDA = new Set([429, 500, 502, 503, 504])
const apiCaida = (e: unknown) => e instanceof StorefrontApiError ? API_CAIDA.has(e.status) : true

// Cuánto se espera a la config del backend ANTES de renderizar la página. Si
// tarda más (cold start de Railway), se sigue sin ella y el cliente la pide
// por su cuenta — nunca se bloquea la respuesta del server por esto.
//
// OJO con bajarlo: estaba en 2500ms y la latencia REAL del backend en
// producción es de ~2.3s a 3.9s de forma constante (medido 2026-08-11 contra
// api.orbita.site: /storefront/:slug ≈ 3.2s, /categories ≈ 2.3s, /products
// ≈ 3.7s — no es cold start, es el piso). O sea: la carrera la perdía SIEMPRE,
// el HTML salía con `__storeMeta: null` en cada carga y el loader terminaba
// mostrando el fallback en vez del branding real. Esperar 2500ms para no
// traer nada era el peor de los dos mundos. Este número tiene que quedar por
// ENCIMA de la latencia real; si el backend se acelera, se puede bajar.
const SSR_CONFIG_TIMEOUT_MS = 6000

// Memoria corta de la config por tienda, en el server. Este getServerSideProps
// corre en CADA navegación dentro de la tienda (Next lo vuelve a pedir en cada
// transición del lado del cliente: ficha ↔ catálogo ↔ inicio), y esperaba la
// config completa del backend cada vez — un pedido de ~cientos de ms a
// segundos, en serie, antes de poder mostrar la página siguiente. La misma
// tienda navegada seguido reusa la de hace unos segundos. TTL corto: solo
// alimenta branding/estado de pausa, y las páginas piden su config fresca
// aparte; que pausar o cambiar la marca se note en ≤ 20s es un costo chico.
// Solo se guardan respuestas OK (un error o un 404 se vuelve a intentar).
const TTL_CONFIG_SSR_MS = 20_000
const configSSR = new Map<string, { hasta: number; cfg: Awaited<ReturnType<typeof getStorefrontConfig>> }>()
async function getConfigConMemoria(slug: string) {
  const previa = configSSR.get(slug)
  if (previa && previa.hasta > Date.now()) return previa.cfg
  const cfg = await getStorefrontConfig(slug)
  configSSR.set(slug, { hasta: Date.now() + TTL_CONFIG_SSR_MS, cfg })
  // No dejar crecer el mapa sin tope si hay muchas tiendas en la misma instancia.
  if (configSSR.size > 200) configSSR.delete(configSSR.keys().next().value as string)
  return cfg
}

// ─── SEO ───────────────────────────────────────────────────────────────────
//
// Cada página de la tienda sale con su <head> (título, descripción, canonical,
// robots, Open Graph, datos estructurados) en el PRIMER HTML, que es el que
// leen Google y los previews de WhatsApp/Instagram/Facebook: ninguno espera a
// que corra el JavaScript. Por defecto una página sale con noindex; solo las
// que declaran un tipo (inicio, catálogo, categoría, producto) se indexan.

const TTL_SEO_MS = 60_000
const TIMEOUT_SEO_MS = 3500

/** Memoria corta por clave: un rastreador o un link compartido pega varias veces seguidas. */
function conMemoria<T>(ttlMs: number, max = 300) {
  const guardado = new Map<string, { hasta: number; valor: T }>()
  return async (clave: string, pedir: () => Promise<T>): Promise<T> => {
    const previo = guardado.get(clave)
    if (previo && previo.hasta > Date.now()) return previo.valor
    const valor = await pedir()
    guardado.set(clave, { hasta: Date.now() + ttlMs, valor })
    if (guardado.size > max) guardado.delete(guardado.keys().next().value as string)
    return valor
  }
}
const seoConMemoria = conMemoria<StorefrontSeo>(TTL_SEO_MS)
const productoConMemoria = conMemoria<StorefrontProductDetail>(30_000)
const categoriasConMemoria = conMemoria<StorefrontCategoryItem[]>(TTL_SEO_MS)

/** El resultado, o null si tardó más de `ms` o falló. Nada de esto puede colgar ni romper la tienda. */
async function conTimeout<T>(pedido: Promise<T>, ms = TIMEOUT_SEO_MS): Promise<T | null> {
  return Promise.race([pedido.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))])
}

const noEncontrado = (e: unknown) => e instanceof StorefrontApiError && (e.status === 404 || e.status === 400)

// El título de pestaña de las páginas que no se indexan.
const TITULOS_DE_RUTA: [RegExp, string][] = [
  [/\/carrito(\/|$)/, 'Carrito'], [/\/checkout(\/|$)/, 'Finalizar compra'], [/\/login(\/|$)/, 'Ingresar'],
  [/\/registro(\/|$)/, 'Crear cuenta'], [/\/forgot-password(\/|$)/, 'Recuperar contraseña'], [/\/perfil(\/|$)/, 'Mi cuenta'],
  [/\/pedido(\/|$)/, 'Mi pedido'], [/\/mi-reserva(\/|$)/, 'Mi reserva'], [/\/reserva(\/|$)/, 'Reservar'], [/\/legales\/denunciar(\/|$)/, 'Denunciar esta tienda'], [/\/legales(\/|$)/, 'Información legal'], [/\/descuentos(\/|$)/, 'Descuento'], [/\/oferta(\/|$)/, 'Oferta'],
]
const tituloDeRuta = (url: string | undefined) => TITULOS_DE_RUTA.find(([re]) => re.test((url ?? '').split('?')[0]))?.[1]

type DatosSeo = {
  tipo: TipoPagina | null
  slug: string
  nombre: string
  cfg: Awaited<ReturnType<typeof getStorefrontConfig>> | null
  estado: StoreStatusSSR
  /** Navegación dentro de la tienda (/_next/data/…): no es lo que lee un rastreador. */
  esNavegacion: boolean
}

type ConfigTienda = Awaited<ReturnType<typeof getStorefrontConfig>>

/**
 * ¿Corresponde mostrarla en Google, y con qué dominio? Si la API no contesta (o es una versión anterior sin este dato),
 * se decide con lo que ya se sabe.
 */
async function contextoSeo(slug: string, nombre: string, cfg: ConfigTienda): Promise<ContextoSeo> {
  const seoApi = await conTimeout(seoConMemoria(slug, () => getStorefrontSeo(slug)))
  return {
    slug,
    nombre,
    tagline: cfg.appearance?.tagline ?? null,
    logo: cfg.appearance?.logoUrl ?? null,
    origen: origenDeTienda(slug, seoApi?.primaryDomain, ROOT_DOMAIN),
    indexable: seoApi ? seoApi.indexable : cfg.business.isActive && !cfg.business.isPaused && !esSlugDemo(slug),
    instagram: cfg.contact?.instagram ?? null,
    facebook: cfg.contact?.facebook ?? null,
    tiktok: cfg.contact?.tiktok ?? null,
    googleVerificacion: seoApi?.googleSiteVerification ?? [],
  }
}

async function armarSeo(ctx: Parameters<GetServerSideProps>[0], d: DatosSeo): Promise<SeoPagina> {
  const { tipo, slug, nombre, cfg, estado, esNavegacion } = d
  const titulo = tituloDeRuta(ctx.resolvedUrl ?? ctx.req.url)

  if (estado === 'not_found') {
    ctx.res.statusCode = 404
    return seoNoIndexable(nombre, 'Tienda no encontrada')
  }
  // 503 + Retry-After: Google entiende "volvé más tarde" y no saca la tienda
  // del índice. Solo en la carga completa: en una navegación (/_next/data/…)
  // un 503 haría que Next recargue la página entera, que va a dar lo mismo.
  if (estado === 'maintenance') {
    if (!esNavegacion) {
      ctx.res.statusCode = 503
      ctx.res.setHeader('Retry-After', '300')
    }
    return seoNoIndexable(nombre, 'En mantenimiento')
  }
  // Sin tipo (carrito, checkout, perfil…), tienda pausada o sin config: no se indexa.
  if (!tipo || estado !== 'ok' || !cfg) return seoNoIndexable(nombre, titulo)

  // Al navegar dentro de la tienda el HTML no lo lee nadie más que la persona:
  // alcanza con un título, sin esperar a los pedidos de SEO. (Si no, cada click
  // del cliente se demoraría lo que tarda la API.)
  if (esNavegacion) return seoNoIndexable(nombre, tipo === 'catalogo' ? 'Catálogo' : undefined, 'noindex, follow')

  const contexto = await contextoSeo(slug, nombre, cfg)

  if (tipo === 'inicio') return seoInicio(contexto)
  if (tipo === 'catalogo') return seoCatalogo(contexto, parametrosRelevantes(ctx.query))

  if (tipo === 'categoria') {
    const categoria = typeof ctx.params?.categoria === 'string' ? ctx.params.categoria : ''
    const categorias = await conTimeout(categoriasConMemoria(slug, () => getStorefrontCategories(slug)))
    const cat = categorias?.find((c) => c.slug === categoria)
    if (categorias && !cat) {
      ctx.res.statusCode = 404
      return seoNoIndexable(nombre, 'Categoría no encontrada', 'noindex, follow')
    }
    // Sin poder confirmar la categoría (la API tardó) no se indexa: un título genérico no sirve.
    return cat ? seoCategoria(contexto, { slug: cat.slug, nombre: cat.name }) : seoNoIndexable(nombre, 'Catálogo', 'noindex, follow')
  }

  // producto
  const id = typeof ctx.params?.id === 'string' ? ctx.params.id : ''
  try {
    const producto = await Promise.race([
      productoConMemoria(`${slug}/${id}`, () => getStorefrontProduct(slug, id)),
      new Promise<null>((r) => setTimeout(() => r(null), TIMEOUT_SEO_MS)),
    ])
    // Tardó de más: se sirve igual, sin indexar (un título genérico no sirve).
    return producto ? seoProducto(contexto, producto) : seoNoIndexable(nombre, undefined, 'noindex, follow')
  } catch (e) {
    // Un producto borrado o inexistente es un 404 de verdad: antes la página
    // respondía 200 con un "no encontrado" armado en el navegador, y Google lo
    // toma por una página rota que sí existe (un "soft 404").
    if (noEncontrado(e)) {
      ctx.res.statusCode = 404
      return seoNoIndexable(nombre, 'Producto no encontrado', 'noindex, follow')
    }
    return seoNoIndexable(nombre, undefined, 'noindex, follow')
  }
}

// Fuerza SSR en las páginas del storefront en vez de dejar que Next.js las
// optimice automáticamente como estáticas (comportamiento default de un
// page sin getServerSideProps/getStaticProps), y de paso resuelve el
// branding de la tienda del lado del server.
//
// Por qué SSR: la combinación "página dinámica auto-estática" + el rewrite de
// subdominios de middleware.ts (NextResponse.rewrite, transparente para el
// browser — la URL real sigue siendo `jaja.orbita.site/`, nunca
// `/tienda/jaja`) dejaba a `router.isReady` sin resolver. Con SSR el server ya
// resuelve `params`/`query` a partir del path reescrito ANTES de renderizar.
//
// `__storefront: true` viaja en `pageProps` para que _app.tsx sepa que es una
// página de tienda sin mirar `router.pathname` (que en el primer render del
// cliente puede no coincidir con el del server para una ruta dinámica → React
// lo marca como hydration mismatch y la página queda trabada en el loader).
//
// `__storeMeta` resuelve el otro bug visible (2026-08-07): el loader mostraba
// la inicial "R" del MOCK (`TIENDA.nombre` es literalmente "Rama
// Indumentaria") en vez del logo real, porque el logo solo llegaba después de
// un fetch del lado del cliente. Trayéndolo acá, el HTML que sale del server
// ya viene con el logo/nombre/color correctos: se ven desde el primer byte,
// sin depender de que el JS haya corrido.
export function crearGetServerSideProps(tipo: TipoPagina | null = null): GetServerSideProps {
  return async (ctx) => {
  const slug = typeof ctx.params?.slug === 'string' ? ctx.params.slug : null

  let storeMeta: StoreMetaSSR | null = null
  let storeStatus: StoreStatusSSR = 'ok'
  // Plantilla de Home activa (Avanzado → Plantillas), conocida desde el
  // server — la usa SOLO Inicio.tsx (vía StorefrontChrome `homeTemplateSSR`)
  // para que su propio skeleton de carga ya sepa qué header/tema dibujar, en
  // vez de asumir "sin plantilla" hasta que el fetch del cliente responda.
  // El resto de las páginas del storefront reciben este mismo prop (todas
  // comparten este getServerSideProps) pero no lo usan — una plantilla
  // solo cambia el home, nunca el resto de la tienda.
  let homeTemplate: string | null = null
  let cfgOk: Awaited<ReturnType<typeof getStorefrontConfig>> | null = null
  if (slug) {
    try {
      // Carrera contra un timeout: si el backend está frío, la tienda igual
      // responde (el cliente completa el branding después).
      const cfg = await Promise.race([
        getConfigConMemoria(slug),
        new Promise<null>(resolve => setTimeout(() => resolve(null), SSR_CONFIG_TIMEOUT_MS)),
      ])
      if (cfg) {
        cfgOk = cfg
        homeTemplate = cfg.appearance?.homeTemplate ?? null
        storeMeta = {
          nombre: cfg.appearance?.storeName ?? cfg.business.name,
          logo:   cfg.appearance?.logoUrl ?? null,
          color:  cfg.appearance?.colorPrimary ?? null,
          // Favicon de la tienda: el que cargó el dueño; si no cargó ninguno
          // pero sí tiene logo, el logo. Sin nada, queda el de Órbita que
          // pone _document.tsx (pedido de Ale: el de Órbita es para la
          // landing y el panel, la tienda va con la marca del negocio).
          favicon: cfg.appearance?.faviconUrl ?? cfg.appearance?.logoUrl ?? null,
          metaPixelId: cfg.business.metaPixelId ?? null,
          colorBackground: cfg.appearance?.colorBackground ?? null,
          colorSecondary:  cfg.appearance?.colorSecondary ?? null,
          colorAccent:     cfg.appearance?.colorAccent ?? null,
          fontFamily:      cfg.appearance?.fontFamily ?? null,
          fontFamilyBody:  cfg.appearance?.fontFamilyBody ?? null,
          colorMode:       cfg.appearance?.colorMode ?? null,
          fontScale:       cfg.appearance?.fontScale != null ? Number(cfg.appearance.fontScale) : null,
          ...(cfg.business.contactoEnPausa && {
            contacto: {
              llamar: urlLlamar(cfg.contact?.whatsapp),
              whatsapp: urlWhatsappMensaje(cfg.contact?.whatsapp, mensajeWhatsappGeneral(cfg.appearance?.storeName || cfg.business.name)),
            },
          }),
        }
        // Una tienda pausada o nunca publicada no debería mostrar catálogo ni
        // dejar comprar — "Pausar tienda" en Configuración promete
        // explícitamente "deja de estar visible para tus clientes". Antes
        // esto no se chequeaba en ningún lado del storefront: pausar no
        // ocultaba nada. _app.tsx usa esto para pintar TiendaPausada en vez
        // de la página real, para TODAS las rutas de /tienda/[slug]/**.
        if (cfg.business.isPaused) storeStatus = 'paused'
        else if (!cfg.business.isActive) storeStatus = 'inactive'
      }
    } catch (err) {
      // 404 real del backend (el slug no existe como negocio) — distinto de
      // un error de red/backend caído, que sigue sin branding optimistamente
      // y el cliente reintenta. Nunca rompe el render de la página.
      if (err instanceof StorefrontApiError && err.status === 404) storeStatus = 'not_found'
      else if (apiCaida(err)) storeStatus = 'maintenance'
    }
  }

  // La paleta de esa plantilla, resuelta acá y no en _app.tsx a propósito:
  // `temaDePlantilla()` cuelga de `plantillas/datos.tsx` (78 KB), y _app.tsx
  // lo cargan TODAS las páginas — la landing y el panel se comerían ese peso
  // para nada. Del lado del server no cuesta nada, y el `Tema` es un objeto
  // plano de strings, serializable tal cual. Lo consume el PageLoader, que se
  // dibuja afuera de StorefrontChrome y si no arrancaría con la paleta de
  // Apariencia hasta que hidrate (ver el comentario de `tema` en PageLoader).
  const temaPlantilla: Tema | null = temaDePlantilla(homeTemplate) ?? null

  // OJO: `null` y no `undefined` — Next exige props serializables a JSON.
  // De qué lado del corte dibujar el primer HTML de una plantilla (ver
  // useMovilPlantilla): las plantillas no usan CSS fluido, eligen con un
  // booleano, y sin esta pista el teléfono recibía la portada de escritorio.
  const movil = esNavegadorMovil(ctx.req.headers['user-agent'])

  const esNavegacion = typeof ctx.req.headers['x-nextjs-data'] === 'string' || (ctx.req.url ?? '').startsWith('/_next/data/')
  const seo = await armarSeo(ctx, {
    tipo, slug: slug ?? '', nombre: storeMeta?.nombre ?? slug ?? 'Tienda', cfg: cfgOk, estado: storeStatus, esNavegacion,
  })

  // El rubro del negocio (null si la config no llegó): con "alquileres" o con
  // "gimnasio" (y un subrubro de Gimnasio), el sitio es el de reservas y no la
  // tienda (pages/tienda/[slug]/index.tsx). El slug va con él porque esas
  // páginas lo necesitan desde el primer render.
  const industry = cfgOk?.business.industry ?? null
  const subrubros = cfgOk?.business.subrubros ?? null

  return { props: { __storefront: true, __storeMeta: storeMeta, __storeStatus: storeStatus, __homeTemplate: homeTemplate, __temaPlantilla: temaPlantilla, __movil: movil, __seo: seo, __industry: industry, __subrubros: subrubros, __slug: slug } }
  }
}

/**
 * Para las páginas que solo existen en el sitio de un negocio de Alquileres
 * (/reserva, /mi-reserva/<token>): en cualquier otro negocio son un 404, tenga
 * el rubro que tenga (los negocios viejos lo tienen vacío). Si la config no
 * llegó a tiempo no se puede saber: se sirve igual y la página, que pide sus
 * datos desde el navegador, avisa si no hay nada para reservar.
 */
export function soloAlquileres(base: GetServerSideProps): GetServerSideProps {
  return async (ctx) => {
    const res = await base(ctx)
    if (!('props' in res)) return res
    const props = (await res.props) as { __industry?: string | null; __storeMeta?: StoreMetaSSR | null }
    // __storeMeta solo viene cuando la config llegó: recién ahí se sabe de qué rubro es.
    if (props.__storeMeta && !esDeAlquileres(props.__industry)) return { notFound: true }
    return res
  }
}

/** Como `soloAlquileres`, para lo que es solo de un negocio de Turnos (el enlace personal de un turno). */
export function soloTurnos(base: GetServerSideProps): GetServerSideProps {
  return async (ctx) => {
    const res = await base(ctx)
    if (!('props' in res)) return res
    const props = (await res.props) as { __industry?: string | null; __subrubros?: string[] | null; __storeMeta?: StoreMetaSSR | null }
    if (props.__storeMeta && !esDeTurnos(props.__industry, props.__subrubros)) return { notFound: true }
    return res
  }
}

/** Como `soloTurnos`, para lo que es solo de un negocio de Gimnasio (el enlace personal de un lugar en una clase). */
export function soloGimnasio(base: GetServerSideProps): GetServerSideProps {
  return async (ctx) => {
    const res = await base(ctx)
    if (!('props' in res)) return res
    const props = (await res.props) as { __industry?: string | null; __subrubros?: string[] | null; __storeMeta?: StoreMetaSSR | null }
    if (props.__storeMeta && !esDeGimnasio(props.__industry, props.__subrubros)) return { notFound: true }
    return res
  }
}

/**
 * Para /reserva: existe en el sitio de un negocio que reserva (Alquileres,
 * Gimnasio) y en una tienda es un 404. Como `soloAlquileres`: si la config no
 * llegó a tiempo no se puede saber, se sirve igual y la página avisa.
 */
export function soloSitiosDeReservas(base: GetServerSideProps): GetServerSideProps {
  return async (ctx) => {
    const res = await base(ctx)
    if (!('props' in res)) return res
    const props = (await res.props) as { __industry?: string | null; __subrubros?: string[] | null; __storeMeta?: StoreMetaSSR | null }
    if (props.__storeMeta && !sitioConReserva(props.__industry, props.__subrubros)) return { notFound: true }
    return res
  }
}

// ─── Traslados ─────────────────────────────────────────────────────────────

// Corta a propósito: el dueño guarda en el panel y enseguida mira cómo quedó.
const TTL_TRASLADOS_MS = 10_000
const configDeTraslados = conMemoria<ConfigTienda>(TTL_TRASLADOS_MS)
const portadaConMemoria = conMemoria<DatosPortada>(TTL_TRASLADOS_MS)
const destinoConMemoria = conMemoria<ResultadoDestino>(TTL_TRASLADOS_MS)
const blogConMemoria = conMemoria<DatosPaginaBlog>(TTL_TRASLADOS_MS)
const notaConMemoria = conMemoria<{ datos: DatosPaginaNota | null }>(TTL_TRASLADOS_MS)
const opinarConMemoria = conMemoria<DatosPaginaOpinar>(TTL_TRASLADOS_MS)
const direccionesConMemoria = conMemoria<Map<string, string>>(TTL_TRASLADOS_MS)

type PropsTienda = { __industry?: string | null; __homeTemplate?: string | null; __storeMeta?: StoreMetaSSR | null; __storeStatus?: StoreStatusSSR }

const esDeTraslados = (p: PropsTienda) => tieneSitioDeTraslados(p.__industry, p.__homeTemplate)
const esNavegacionInterna = (ctx: Parameters<GetServerSideProps>[0]) => typeof ctx.req.headers['x-nextjs-data'] === 'string'
/** Next no acepta `undefined` en las props, y la API puede omitir campos. */
const serializable = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

/**
 * Redirige dentro del mismo sitio y conserva los parámetros: quien llega de un anuncio trae el `gclid` con el que Google
 * cuenta la llamada. Temporal, porque el nombre puede volver a cambiar.
 */
function redirigirEnElSitio(ctx: Parameters<GetServerSideProps>[0], slug: string, ruta: string) {
  const query = new URLSearchParams()
  for (const [clave, valor] of Object.entries(ctx.query)) {
    if (ctx.params && clave in ctx.params) continue
    for (const v of Array.isArray(valor) ? valor : [valor]) if (v !== undefined) query.append(clave, v)
  }
  const inicio = esHostDePlataforma(ctx.req.headers.host) ? `/tienda/${slug}` : ''
  const resto = query.toString()
  // Nunca vacía: «?gclid=…» sola es la misma página, y redirigiría para siempre.
  return { redirect: { destination: `${`${inicio}${ruta}` || '/'}${resto ? `?${resto}` : ''}`, permanent: false } }
}

type PasoDeTraslados = { ir: string } | { props: Record<string, unknown>; seo: SeoPagina }

/** Una página interior del sitio, con todo su contenido en el HTML. `cargar` solo devuelve null si la API tardó o falló. */
const paginaDeTraslados = <T,>(
  parametro: string | null,
  cargar: (slug: string, pedida: string, cfg: ConfigTienda) => Promise<T | null>,
  armar: (r: T, cfg: ConfigTienda, contexto: () => Promise<ContextoSeo>) => Promise<PasoDeTraslados>,
): GetServerSideProps => async (ctx) => {
  const res = await crearGetServerSideProps()(ctx)
  if (!('props' in res)) return res
  const props = (await res.props) as PropsTienda
  const slug = String(ctx.params?.slug ?? '')
  // Sin config no se sabe el rubro: se sirve igual y la página pide sus datos.
  if (props.__storeStatus !== 'ok' || !props.__storeMeta) return res
  if (!esDeTraslados(props)) return { notFound: true }

  const { nombre } = props.__storeMeta
  const cfg = await conTimeout(configDeTraslados(slug, () => getStorefrontConfig(slug)))
  const r = cfg && (await cargar(slug, parametro ? String(ctx.params?.[parametro] ?? '') : '', cfg))
  if (!r) return res
  const paso = await armar(r, cfg, () => contextoSeo(slug, nombre, cfg))
  if ('ir' in paso) return redirigirEnElSitio(ctx, slug, paso.ir)
  return { props: { ...props, __seo: esNavegacionInterna(ctx) ? soloTitulo(paso.seo, nombre) : paso.seo, ...serializable(paso.props) } }
}

/** /traslados/<nombre>: la página de un destino. En otro idioma, /en/traslados/<nombre>. */
const paginaDeDestino = (idioma: Idioma) => paginaDeTraslados<ResultadoDestino>(
  'destino',
  (slug, pedida, cfg) => conTimeout(destinoConMemoria(`${slug}/${idioma}/${pedida}`, () => cargarDestino(slug, pedida, cfg, idioma))),
  async (r, cfg, contexto) => {
    if (r.tipo === 'mudado') return { ir: `${prefijoDeIdioma(idioma)}/${RUTA_DESTINOS}/${r.direccion}` }
    // A la portada y no a un 404: quien venía por un anuncio igual encuentra el teléfono.
    if (r.tipo === 'no') return { ir: prefijoDeIdioma(idioma) }
    // El dueño apagó ese idioma: la misma página, en español.
    if (idioma !== 'es' && !r.datos.idioma) return { ir: `/${RUTA_DESTINOS}/${r.datos.direccion}` }
    const tr = crearTraductor(idioma, r.datos.idioma?.textos)
    return { props: { __destino: r.datos, __idioma: idioma }, seo: seoDestino(await contexto(), cfg, r.datos.destino, r.datos.direccion, tr) }
  },
)
export const getServerSidePropsDestino = paginaDeDestino('es')
export const getServerSidePropsDestinoEn = paginaDeDestino('en')
export const getServerSidePropsDestinoPt = paginaDeDestino('pt')

/** /blog: todas las notas. Sin ninguna publicada, no hay página que mostrar. */
export const getServerSidePropsBlog = paginaDeTraslados<DatosPaginaBlog>(
  null,
  (slug, _, cfg) => conTimeout(blogConMemoria(slug, () => cargarBlog(slug, cfg))),
  async (r, cfg, contexto) => (r.notas.length === 0 ? { ir: '' } : { props: { __blog: r }, seo: seoBlog(await contexto(), cfg, r.notas) }),
)

/** /blog/<nota>. Si se ocultó o se borró, lleva al blog. */
export const getServerSidePropsNota = paginaDeTraslados<{ datos: DatosPaginaNota | null }>(
  'nota',
  (slug, pedida, cfg) => conTimeout(notaConMemoria(`${slug}/${pedida}`, async () => ({ datos: await cargarNota(slug, pedida, cfg) }))),
  async ({ datos }, cfg, contexto) => (datos ? { props: { __nota: datos }, seo: seoNota(await contexto(), cfg, datos.nota) } : { ir: `/${RUTA_BLOG}` }),
)

/** /opinar: el enlace que el dueño manda al terminar el viaje. No va a los buscadores. */
const paginaParaOpinar = (idioma: Idioma) => paginaDeTraslados<DatosPaginaOpinar>(
  null,
  (slug, _, cfg) => conTimeout(opinarConMemoria(`${slug}/${idioma}`, () => cargarOpinar(slug, cfg, idioma))),
  async (r) => (idioma !== 'es' && !r.idioma
    ? { ir: `/${RUTA_OPINAR}` }
    : { props: { __opinar: r, __idioma: idioma }, seo: seoNoIndexable(r.nombreNegocio, crearTraductor(idioma).t('Dejá tu testimonio')) }),
)
export const getServerSidePropsOpinar = paginaParaOpinar('es')
export const getServerSidePropsOpinarEn = paginaParaOpinar('en')
export const getServerSidePropsOpinarPt = paginaParaOpinar('pt')

const portadaDeTienda = crearGetServerSideProps('inicio')

/** La portada. En Traslados lleva además todo su contenido; si la API tarda, la arma el navegador como en una tienda. */
const portada = (idioma: Idioma): GetServerSideProps => async (ctx) => {
  const res = await portadaDeTienda(ctx)
  if (!('props' in res)) return res
  const props = (await res.props) as PropsTienda
  if (props.__storeStatus !== 'ok' || !props.__storeMeta) return res
  // /en y /pt existen solo en Traslados.
  if (!esDeTraslados(props)) return idioma === 'es' ? res : { notFound: true }
  const slug = String(ctx.params?.slug ?? '')
  const datos = await conTimeout(portadaConMemoria(`${slug}/${idioma}`, async () => cargarPortada(slug, await getStorefrontConfig(slug), idioma)))
  if (!datos) return res
  if (idioma !== 'es' && !datos.idioma) return redirigirEnElSitio(ctx, slug, '')
  const { nombre } = props.__storeMeta
  const seo = seoPortadaTraslados(await contextoSeo(slug, nombre, datos.config), datos.config, datos.destinos, crearTraductor(idioma, datos.idioma?.textos))
  return { props: { ...props, __seo: esNavegacionInterna(ctx) ? soloTitulo(seo, nombre) : seo, __portada: serializable(datos), __idioma: idioma } }
}
export const getServerSidePropsInicio = portada('es')
export const getServerSidePropsInicioEn = portada('en')
export const getServerSidePropsInicioPt = portada('pt')

const fichaDeProducto = crearGetServerSideProps('producto')

/** La ficha de un producto. En Traslados esa dirección ya circuló (WhatsApp, buscadores): lleva a la página del destino. */
export const getServerSidePropsProducto: GetServerSideProps = async (ctx) => {
  const res = await fichaDeProducto(ctx)
  if (!('props' in res)) return res
  const props = (await res.props) as PropsTienda
  if (props.__storeStatus !== 'ok' || !esDeTraslados(props)) return res
  const slug = String(ctx.params?.slug ?? '')
  const direcciones = await conTimeout(direccionesConMemoria(slug, async () => direccionesDeDestinos(await listarDestinos(slug))))
  if (!direcciones) return res
  const direccion = direcciones.get(String(ctx.params?.id ?? ''))
  return redirigirEnElSitio(ctx, slug, direccion ? `/${RUTA_DESTINOS}/${direccion}` : '')
}

/** El catálogo y las categorías. Traslados no los tiene: sus destinos están todos en la portada. */
const catalogoSalvoTraslados = (base: GetServerSideProps): GetServerSideProps => async (ctx) => {
  const res = await base(ctx)
  if (!('props' in res)) return res
  const props = (await res.props) as PropsTienda
  return props.__storeStatus === 'ok' && esDeTraslados(props) ? redirigirEnElSitio(ctx, String(ctx.params?.slug ?? ''), '') : res
}
export const getServerSidePropsCatalogo = catalogoSalvoTraslados(crearGetServerSideProps('catalogo'))
export const getServerSidePropsCategoria = catalogoSalvoTraslados(crearGetServerSideProps('categoria'))

// Sin tipo: la página no se indexa (carrito, checkout, perfil, login, legales…).
// Es el valor por defecto a propósito: una página nueva de la tienda no aparece
// en Google hasta que alguien decida que tiene que aparecer.
export const getServerSideProps = crearGetServerSideProps()
export const getServerSidePropsAlquileres = soloAlquileres(crearGetServerSideProps())
export const getServerSidePropsReserva = soloSitiosDeReservas(crearGetServerSideProps())
/** Lo que es solo del sitio de un negocio de Turnos (Mis turnos). */
export const getServerSidePropsTurnos = soloTurnos(crearGetServerSideProps())
/** Como la anterior, con el token del enlace personal entre las props (ya resuelto para el primer render). */
export const getServerSidePropsMiTurno: GetServerSideProps = async (ctx) => {
  const res = await getServerSidePropsTurnos(ctx)
  if (!('props' in res)) return res
  const token = typeof ctx.params?.token === 'string' ? ctx.params.token : null
  return { props: { ...(await res.props), token } }
}
/** "Mi clase" (/mi-clase/<token>, el enlace de los emails de Gimnasio): solo en el sitio de un gimnasio, con el token. */
export const getServerSidePropsMiClase: GetServerSideProps = async (ctx) => {
  const res = await soloGimnasio(crearGetServerSideProps())(ctx)
  if (!('props' in res)) return res
  const token = typeof ctx.params?.token === 'string' ? ctx.params.token : null
  return { props: { ...(await res.props), token } }
}
export const getServerSidePropsMiReserva: GetServerSideProps = async (ctx) => {
  const res = await getServerSidePropsAlquileres(ctx)
  if (!('props' in res)) return res
  const token = typeof ctx.params?.token === 'string' ? ctx.params.token : null
  return { props: { ...(await res.props), token } }
}
