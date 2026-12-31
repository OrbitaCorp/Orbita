import { useEffect, useState } from 'react'
import { MovilSSR } from '@/hooks/useMovilPlantilla'
import { useRouter } from 'next/router'
import type { AppProps } from 'next/app'
import dynamic from 'next/dynamic'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '@/styles/globals.css'
import 'leaflet/dist/leaflet.css'
import Head from 'next/head'
import { SeoHead } from '@/components/storefront/SeoHead'
import type { SeoPagina } from '@/lib/storefront/seo'
import { PageLoader } from '@/components/PageLoader'
import { LoaderEmpuje, duracionLoaderLanding } from '@/components/LoaderEmpuje'
import { AuthProvider } from '@/lib/auth/AuthContext'
import { CartProvider } from '@/lib/storefront/CartContext'
import { currentSlug } from '@/lib/tenant'
import { cssPrimarioTienda } from '@/lib/storefront/primarioTema'
import { esPreview } from '@/lib/storefront/previewBridge'
import { getStorefrontConfig, recordStorefrontVisit } from '@/lib/storefront/api'
import type { StoreMetaSSR, StoreStatusSSR } from '@/lib/storefront/forceSSR'
// Solo el tipo: el módulo de plantillas pesa 78 KB y este archivo lo carga
// TODA la página de la app. El objeto en sí llega serializado desde el server
// (ver `__temaPlantilla` en forceSSR.ts).
import type { Tema as TemaPlantilla } from '@/modules/ventas/panel/avanzado/plantillas/tipos'
import { TiendaPausada } from '@/components/storefront/TiendaPausada'
import { fontStack, googleFontsHref } from '@/lib/fonts'
import { TEMA_SCRIPT } from '@/lib/csp'
import { iniciarDemo } from '@/lib/demo'
import { BannerCookies } from '@/components/shared/BannerCookies'
import { EVENTO_CAMBIO, estadisticasPermitidas } from '@/lib/cookies/consentimiento'
import { pixelPageView } from '@/lib/analytics/metaPixel'
import { configurarPixelTienda, tiendaPageView } from '@/lib/analytics/pixelTienda'
import { registrarVisitaWeb } from '@/lib/analytics/origenVisita'
import { CuentaEnLaApp } from '@/lib/app/cuenta'
import { TelefonoDeLaApp } from '@/lib/app/telefono'

const queryClient = new QueryClient()
iniciarDemo(queryClient)

// Páginas públicas de orbita.site donde se muestra el aviso de cookies. Las
// demás (login, alta de negocio, panel, superadmin) son de quien ya usa la
// plataforma y no llevan más que las cookies necesarias.
const PAGINAS_PUBLICAS_ORBITA = new Set(['/', '/nosotros', '/planes', '/traslados', '/terminos', '/privacidad', '/cookies', '/eliminacion-de-datos'])

// La temática vigente de orbita.site (Superadmin → Sitio web) fuera de la portada: en las pantallas
// de Órbita que no arma PaginaV2 (la entrada, el alta y sus pasos, recuperar la contraseña) queda solo
// su efecto de fondo, la nieve de Navidad, para que al tocar «Crear tu espacio» no se corte la fiesta.
// PaginaV2 ya la dibuja entera en la portada, /planes, /nosotros, /tiendas y las legales. Import
// dinámico y sin SSR: ni las tiendas ni los paneles cargan ese código, y no hay HTML servido con el
// que tenga que coincidir. Ver modules/landing/components/v2/tematica/EfectoEnOtrasPantallas.tsx.
const EfectoEnOtrasPantallas = dynamic(() => import('@/modules/landing/components/v2/tematica/EfectoEnOtrasPantallas'), { ssr: false })
// Y en la portada de las tiendas, si el equipo lo prende: unos segundos al entrar (EfectoEnTiendas.tsx).
const EfectoEnTiendas = dynamic(() => import('@/modules/landing/components/v2/tematica/EfectoEnTiendas'), { ssr: false })
const RUTAS_CON_EFECTO_DEL_SITIO = new Set(['/login', '/forgot-password', '/restablecer-contrasena', '/aceptar-invitacion', '/activar/[token]', '/demo'])
const llevaElEfectoDelSitio = (ruta: string) => RUTAS_CON_EFECTO_DEL_SITIO.has(ruta) || ruta.startsWith('/onboarding/')

// El backend ya valida colorPrimary/colorBackground como hex al guardar (ver
// update-storefront-config.dto.ts), pero acá se vuelve a chequear: son
// interpolados sin escapar dentro de un <style> inyectado en TODA la tienda
// más abajo, así que una fila vieja (guardada antes de esa validación) no
// puede colarse a romper el <style>/inyectar CSS o HTML arbitrario. Un valor
// que no matchea simplemente no se aplica — la tienda cae al azul por
// defecto de siempre, nunca rompe la página.
const HEX_COLOR = /^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/
function safeHex(v: string | null): string | null {
    if (!v) return null
    return HEX_COLOR.test(v) ? (v.startsWith('#') ? v : `#${v}`) : null
}

// Mismo criterio que safeHex: el backend ya valida fontScale entre 0.5 y 2
// (update-storefront-config.dto.ts), pero se vuelve a chequear antes de
// interpolarlo en el <style> de abajo — no confiar nunca en un valor que
// termina sin escapar en HTML/CSS. 1 (o afuera de rango) no se aplica: es el
// tamaño de siempre, no hace falta ningún zoom.
function safeScale(v: number | null): number | null {
    if (v == null || !Number.isFinite(v) || v < 0.5 || v > 2 || v === 1) return null
    return v
}

// Piso de tiempo que se muestra el loader — puramente estético (evita un
// parpadeo si todo resuelve casi instantáneo), no depende de datos.
const MIN_LOADER_MS = 500
// Cuánto tiene que tardar una navegación dentro de la tienda para que aparezca
// el loader (ver el efecto de `navegando` más abajo).
const DEMORA_LOADER_MS = 150

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter()

  // La landing (orbita.site, '/') tiene su propio loader, "Empuje"
  // (components/LoaderEmpuje.tsx): la primera carga de la sesión espera a que
  // termine su intro; después usa el mínimo de siempre. `pageProps.__storefront`
  // descarta la raíz de una tienda (subdominio), que también es '/'.
  const esLanding = !Boolean((pageProps as { __storefront?: boolean }).__storefront) && router.pathname === '/'
  const [esLandingInicial] = useState(esLanding)

  const [minTimeDone, setMinTimeDone] = useState(false)
  useEffect(() => {
    const ms = esLandingInicial ? duracionLoaderLanding(MIN_LOADER_MS) : MIN_LOADER_MS
    const timer = setTimeout(() => setMinTimeDone(true), ms)
    return () => clearTimeout(timer)
  }, [esLandingInicial])

  // OJO: NO derivar esto de `router.pathname`. Confirmado en dev (y explica
  // el bug de fondo en producción): en el primer render del cliente,
  // `useRouter().pathname` puede no coincidir todavía con lo que vio el
  // server para una ruta dinámica con SSR (`/tienda/[slug]`) — React lo
  // detecta como hydration mismatch y la página queda trabada en el loader
  // para siempre. `pageProps.__storefront` viene serializado en
  // `__NEXT_DATA__` (ver `lib/storefront/forceSSR.ts`), así que server y
  // cliente ven el mismo valor desde el primer render, sin depender de que
  // el router "esté listo" ni de su timing interno.
  const isStorefront = Boolean((pageProps as { __storefront?: boolean }).__storefront)

  // Decisión 2026-08-15: el loader del storefront pasa a ser SIEMPRE el de
  // Órbita (`PageLoader`, marca de la plataforma) — antes acá se usaba
  // `StorefrontLoader` con el logo/nombre de CADA tienda, y ese componente
  // solo se veía en la carga inicial: `loading` nunca se volvía a activar en
  // navegaciones posteriores dentro del storefront (ir al login, avanzar en
  // el checkout, etc.), así que el spinner desaparecía después del primer
  // load y no volvía a aparecer nunca más. Al unificar en `PageLoader` para
  // toda la app, ya no hace falta esperar a resolver el branding de la
  // tienda (`storeMetaSettled` de antes) antes de poder ocultar el loader —
  // sigue habiendo un fetch de `storeMeta` más abajo, pero ahora es SOLO
  // para `TiendaPausada` (nombre/logo cuando la tienda está pausada), no
  // para el loader.
  const [navegando, setNavegando] = useState(false)
  useEffect(() => {
    if (!isStorefront) return
    // Dos reglas para no tapar la tienda con el loader de pantalla completa
    // (fade de 300ms) sin necesidad:
    //  · Un cambio de URL `shallow` (el catálogo sincroniza filtros y página
    //    con `router.replace(..., { shallow: true })`) no carga ninguna página
    //    nueva: antes disparaba el loader igual, con cada filtro o página.
    //  · Solo aparece si la navegación tarda más de DEMORA_LOADER_MS: una
    //    transición rápida (ficha ↔ catálogo con la página ya cargada) se ve
    //    directa, sin el parpadeo del velo entrando y saliendo.
    let temporizador: ReturnType<typeof setTimeout> | null = null
    const limpiar = () => { if (temporizador) { clearTimeout(temporizador); temporizador = null } }
    const empieza = (_url: string, opts?: { shallow?: boolean }) => {
      if (opts?.shallow) return
      limpiar()
      temporizador = setTimeout(() => setNavegando(true), DEMORA_LOADER_MS)
    }
    const termina = () => { limpiar(); setNavegando(false) }
    router.events.on('routeChangeStart', empieza)
    router.events.on('routeChangeComplete', termina)
    router.events.on('routeChangeError', termina)
    return () => {
      limpiar()
      router.events.off('routeChangeStart', empieza)
      router.events.off('routeChangeComplete', termina)
      router.events.off('routeChangeError', termina)
    }
  }, [isStorefront, router.events])

  // Contador de visitas al storefront: registra 1 visita por sesión de navegación
  // (sea subdominio *.orbita.site o dominio propio vinculado).
  useEffect(() => {
    if (!isStorefront) return
    const slug = (router.query.slug as string) || currentSlug()
    if (!slug || typeof window === 'undefined') return
    // El dueño mirando la vista previa de Apariencia no es una visita.
    if (esPreview()) return

    const registrar = () => {
      const sessionKey = `orbita_v_${slug}`
      try {
        if (sessionStorage.getItem(sessionKey)) return
        sessionStorage.setItem(sessionKey, '1')
      } catch {
        // Si el navegador bloquea sessionStorage (ej. modo incógnito estricto), continúa
      }

      const hostname = window.location.hostname
      const path = window.location.pathname
      recordStorefrontVisit(slug, { domain: hostname, path }).catch(() => {})
    }

    // "Solo necesarias" en el aviso de cookies: la visita no se cuenta. Si más
    // tarde cambia de idea (Preferencias de cookies, en el pie), se cuenta desde ahí.
    if (!estadisticasPermitidas()) {
      const alCambiar = () => {
        if (!estadisticasPermitidas()) return
        window.removeEventListener(EVENTO_CAMBIO, alCambiar)
        registrar()
      }
      window.addEventListener(EVENTO_CAMBIO, alCambiar)
      return () => window.removeEventListener(EVENTO_CAMBIO, alCambiar)
    }
    registrar()
  }, [isStorefront, router.query.slug])

  // Píxel de Meta: cuenta la página al entrar y en cada navegación. Él decide
  // si corre (solo orbita.site, solo landing y alta, y salvo "Solo necesarias").
  // De paso, la visita a la web con de dónde vino (origenVisita.ts), una vez por pestaña: es lo que el Superadmin →
  // Wizard muestra en «De dónde viene la gente».
  useEffect(() => {
    const alNavegar = () => {
      pixelPageView()
      registrarVisitaWeb()
    }
    alNavegar()
    router.events.on('routeChangeComplete', alNavegar)
    return () => router.events.off('routeChangeComplete', alNavegar)
  }, [router.events])

  // Aviso de cookies: en toda tienda en funcionamiento y en las páginas públicas
  // de orbita.site (ver PAGINAS_PUBLICAS_ORBITA).
  const slugCookies = isStorefront ? (typeof router.query.slug === 'string' ? router.query.slug : currentSlug()) : null
  const avisoCookies = isStorefront
    ? (slugCookies ? { variante: 'tienda' as const, href: `/tienda/${slugCookies}/legales/cookies` } : null)
    : PAGINAS_PUBLICAS_ORBITA.has(router.pathname) ? { variante: 'orbita' as const, href: '/cookies' } : null

  // Nombre/logo reales de la tienda — hoy solo para `TiendaPausada` (se
  // muestra cuando el negocio está pausado/suspendido). Ya no gatea el
  // loader (ver arriba). Desde 2026-08-07 llega RESUELTO DEL SERVER en
  // `pageProps.__storeMeta` (ver `lib/storefront/forceSSR.ts`); el fetch de
  // abajo es solo el fallback para cuando el server no pudo resolverlo
  // (backend frío) — sin cap de tiempo porque nada espera a que termine.
  //
  // OJO: NO esperar a `router.isReady` para resolver el slug. Confirmado en
  // producción (con el rewrite de subdominios de middleware.ts) que
  // `router.isReady` puede quedarse en `false` para siempre en una página
  // estáticamente optimizada — un bug preexistente del router, no algo que
  // se introdujo acá. `currentSlug()` lee `window.location.host` directo,
  // sin pasar por el router — para el caso real (subdominio) resuelve al
  // toque, sin depender de que el router "esté listo".
  const ssrNombre  = (pageProps as { __storeMeta?: StoreMetaSSR | null }).__storeMeta?.nombre ?? null
  const ssrLogo    = (pageProps as { __storeMeta?: StoreMetaSSR | null }).__storeMeta?.logo ?? null
  // El favicon de cada tienda (Apariencia → faviconUrl) no puede vivir en
  // _document.tsx (es estático y compartido con el panel) — se inyecta acá
  // con next/head, la única pieza común a TODAS las páginas del storefront.
  const ssrFavicon = (pageProps as { __storeMeta?: StoreMetaSSR | null }).__storeMeta?.favicon ?? null

  // Tema real de la tienda (2026-08-26) — mismo canal que nombre/logo/favicon
  // de arriba (__storeMeta, resuelto en forceSSR.ts). Antes esta config se
  // guardaba pero nunca salía del panel (solo la vista previa de Apariencia
  // la usaba) — la tienda real de cada negocio se veía siempre con el azul y
  // la fuente Geist fijos de globals.css, sin importar lo que el dueño
  // configurara.
  const ssrColorPrimary    = safeHex((pageProps as { __storeMeta?: StoreMetaSSR | null }).__storeMeta?.color ?? null)
  const ssrColorBackground = safeHex((pageProps as { __storeMeta?: StoreMetaSSR | null }).__storeMeta?.colorBackground ?? null)
  // "Textos y fondos oscuros" en Apariencia — el default (#0F172A) matchea
  // exacto el default de --color-text, así que se mapea ahí. Solo aplica en
  // claro (mismo motivo que colorBackground): es un tono pensado para texto
  // SOBRE una superficie clara, ilegible tal cual sobre el fondo oscuro fijo.
  const ssrColorSecondary  = safeHex((pageProps as { __storeMeta?: StoreMetaSSR | null }).__storeMeta?.colorSecondary ?? null)
  // "Badges y highlights" — reemplaza el color genérico de badge en
  // ProductCard.tsx (el que no es ni descuento ni "Nuevo", que tienen su
  // propio color con significado — rojo/verde — y se dejan como están).
  const ssrColorAccent     = safeHex((pageProps as { __storeMeta?: StoreMetaSSR | null }).__storeMeta?.colorAccent ?? null)
  const ssrFontHeading     = (pageProps as { __storeMeta?: StoreMetaSSR | null }).__storeMeta?.fontFamily ?? null
  const ssrFontBody        = (pageProps as { __storeMeta?: StoreMetaSSR | null }).__storeMeta?.fontFamilyBody ?? null
  const ssrFontsHref = googleFontsHref([ssrFontHeading, ssrFontBody])
  // "Escala de texto" (Pequeño/Mediano/Grande, Apariencia → Tipografía) — se
  // guardaba desde siempre pero no se aplicaba en ningún lado (a diferencia
  // de fontFamily, unas líneas arriba): el storefront entero está armado con
  // font-size en PX inline (no rem), así que agrandar el font-size de :root
  // no mueve nada de eso. `zoom` sí escala todo lo que cuelga de `body`
  // (texto, íconos, paddings) sin necesidad de reescribir cada componente a
  // rem — un poco más que "solo texto", pero es la única forma real de que
  // el selector haga algo con la base de código actual. null/1 = sin elegir
  // todavía, no se inyecta nada (mismo criterio que los demás campos).
  const ssrFontScale = safeScale((pageProps as { __storeMeta?: StoreMetaSSR | null }).__storeMeta?.fontScale ?? null)
  // Modo de color elegido por el dueño — solo se usa en el script
  // pre-hidratación de más abajo (define el default para un visitante que
  // nunca tocó el toggle); acá no hace falta más que leerlo tal cual.
  const ssrColorMode = (pageProps as { __storeMeta?: StoreMetaSSR | null }).__storeMeta?.colorMode ?? null

  const [storeMeta, setStoreMeta] = useState<{ nombre: string; logo: string | null } | null>(
    ssrNombre ? { nombre: ssrNombre, logo: ssrLogo } : null,
  )
  // Píxel de Meta del dueño (lib/analytics/pixelTienda.ts): viene con __storeMeta; si el server no llegó a resolverla,
  // del fetch de respaldo de abajo. undefined = todavía no se sabe.
  const ssrPixel = ssrNombre ? ((pageProps as { __storeMeta?: StoreMetaSSR | null }).__storeMeta?.metaPixelId ?? null) : undefined
  const [pixelRespaldo, setPixelRespaldo] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    if (!isStorefront || ssrNombre) return
    let cancelado = false
    const slug = currentSlug() ?? (router.isReady && typeof router.query.slug === 'string' ? router.query.slug : undefined)
    if (!slug) return
    getStorefrontConfig(slug).then(cfg => {
      if (cancelado) return
      setStoreMeta({ nombre: cfg.appearance?.storeName ?? cfg.business.name, logo: cfg.appearance?.logoUrl ?? null })
      setPixelRespaldo(cfg.business.metaPixelId ?? null)
    }).catch(() => { /* sin config real, TiendaPausada se muestra sin nombre/logo */ })
    return () => { cancelado = true }
  }, [isStorefront, ssrNombre, router.isReady, router.query.slug])

  const loading = !minTimeDone || navegando

  // Paleta de la plantilla de Home activa, ya resuelta en el server (ver
  // forceSSR.ts — se resuelve allá para no meterle `plantillas/datos.tsx` al
  // bundle de la landing y el panel). El loader se dibuja acá, afuera de
  // `StorefrontChrome`: sin esto, una tienda con plantilla arranca con el
  // fondo de Apariencia y recién al hidratar salta al de la plantilla.
  const temaPlantilla = (pageProps as { __temaPlantilla?: TemaPlantilla | null }).__temaPlantilla ?? null

  // Resuelto en el server (forceSSR.ts) — no depende de ningún fetch del
  // cliente, así que se puede usar desde el primer render sin esperar nada.
  const storeStatus = (pageProps as { __storeStatus?: StoreStatusSSR }).__storeStatus ?? 'ok'
  const storePausada = isStorefront && storeStatus !== 'ok'

  // Píxel de Meta del dueño: solo en su tienda en funcionamiento. Cuenta la página al entrar y en cada navegación
  // (sin contar los cambios de filtros, que solo tocan la query). Él decide el resto: vista previa, cookies, Do Not Track.
  const pixelDeLaTienda = !isStorefront || storePausada ? null : (ssrPixel !== undefined ? ssrPixel : pixelRespaldo)
  useEffect(() => {
    if (pixelDeLaTienda !== undefined) configurarPixelTienda(pixelDeLaTienda)
  }, [pixelDeLaTienda])
  const rutaSinQuery = router.asPath.split(/[?#]/)[0]
  useEffect(() => {
    if (isStorefront && !storePausada) tiendaPageView()
  }, [isStorefront, storePausada, rutaSinQuery])

  return (
    <QueryClientProvider client={queryClient}>
      {/* Viewport para TODAS las páginas. Va acá y no en _document.tsx porque
          Next (pages router) pisa el de _document con su default
          `width=device-width`. `interactive-widget=resizes-content` hace que en
          móvil, al abrir el teclado, se achique el viewport de layout (y el
          100dvh) en vez de que el teclado tape el contenido — clave para el
          sheet de Orbi en el wizard. */}
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content" />
      </Head>

      {/* El <head> de SEO de cada página de la tienda: título, descripción,
          canonical, robots, Open Graph y datos estructurados. Lo arma
          lib/storefront/forceSSR.ts. */}
      {isStorefront && <SeoHead seo={(pageProps as { __seo?: SeoPagina | null }).__seo} />}

      {isStorefront && (ssrFavicon || ssrColorPrimary || ssrColorBackground || ssrColorSecondary || ssrColorAccent || ssrFontHeading || ssrFontBody || ssrFontScale) && (
        <Head>
          {ssrFavicon && <link rel="icon" href={ssrFavicon} />}
          {/* Preconnects a fonts.googleapis.com/gstatic.com ya están en
              _document.tsx para toda la app — no hace falta repetirlos acá. */}
          {ssrFontsHref && <link rel="stylesheet" href={ssrFontsHref} />}
          {(ssrColorPrimary || ssrColorBackground || ssrColorSecondary || ssrColorAccent || ssrFontHeading || ssrFontBody || ssrFontScale) && (
            <style dangerouslySetInnerHTML={{ __html: `
              ${ssrColorPrimary ? `
              /* !important acá a propósito: esta regla y la de globals.css
                 pisan el mismo selector (:root/.dark) con la misma
                 especificidad — sin esto, cuál gana depende del orden en que
                 Next.js termine inyectando cada <style>/<link>, que no está
                 garantizado. Es la única forma de que esto ande siempre,
                 pase lo que pase con el orden real de las hojas de estilo. */
              /* En oscuro un primario oscuro se aclara para que se vea (texto,
                 hovers, botones): ver primarioTema.ts. */
              ${cssPrimarioTienda(ssrColorPrimary)}
              ` : ''}
              ${ssrColorBackground ? `
              /* Solo en claro: si el visitante eligió oscuro (toggle más abajo
                 en este archivo), se queda con la paleta oscura fija de
                 siempre en vez de un fondo personalizado pensado para claro. */
              :root:not(.dark) { --color-bg: ${ssrColorBackground} !important; }
              ` : ''}
              ${ssrColorSecondary ? `
              /* "Textos y fondos oscuros" — mismo criterio que colorBackground:
                 es un tono pensado para texto sobre una superficie CLARA
                 (el default #0F172A matchea el de --color-text), ilegible tal
                 cual sobre el fondo oscuro fijo. Solo en claro. */
              :root:not(.dark) { --color-text: ${ssrColorSecondary} !important; }
              ` : ''}
              ${ssrColorAccent ? `
              /* "Badges y highlights" — nueva variable, la usa el badge
                 genérico de ProductCard.tsx (el que no es descuento/"Nuevo",
                 esos tienen su propio color con significado). Igual en ambos
                 modos, como colorPrimary: un acento vivo se banca los dos
                 fondos sin necesitar una versión aparte para oscuro. */
              :root, .dark { --color-accent: ${ssrColorAccent} !important; }
              ` : ''}
              ${ssrFontHeading ? `
              :root { --font-heading: ${fontStack(ssrFontHeading)}; }
              h1, h2, h3, h4, h5, h6 { font-family: var(--font-heading); }
              ` : ''}
              ${ssrFontBody ? `
              :root { --font-body: ${fontStack(ssrFontBody)}; }
              body { font-family: var(--font-body); }
              ` : ''}
              ${ssrFontScale ? `
              /* Ver el comentario de ssrFontScale más arriba: zoom, no
                 font-size de :root, porque el storefront está armado en PX
                 inline. Va en <html>, no en <body>, para que el header
                 sticky (position:fixed/sticky referenciado contra el
                 viewport en algunas pantallas) escale junto con el resto en
                 vez de quedar con un tamaño de "viewport sin zoomear" que no
                 coincide con el body ya escalado debajo. */
              html { zoom: ${ssrFontScale}; }
              ` : ''}
            `}} />
          )}
        </Head>
      )}
      {/*
        Script sincrónico — corre antes de que React hidrate.
        Aplica el tema oscuro desde localStorage para evitar flash blanco.

        El storefront (tienda del cliente) y el panel (dueño) usan claves
        separadas y reglas distintas:
        - Panel/marketing: sigue el sistema operativo si el dueño nunca
          eligió nada a mano (comportamiento de siempre, useDarkMode.ts).
        - Storefront: el VISITANTE manda siempre que haya tocado el toggle
          del header a mano (queda en su navegador, orbita-theme-tienda, y
          nada de lo de acá abajo se lo pisa nunca). Para un visitante que
          todavía nunca lo tocó, el default lo elige el DUEÑO en Apariencia
          → Modo de color (2026-08-26): 'light'/'dark' fuerza ese modo,
          'system' seguí el SO del visitante (antes esto último no existía —
          el storefront nunca heredaba el modo del sistema operativo, ver
          COLOR_MODE_DEFAULT más abajo).
        No se puede usar el router de Next acá (corre antes de hidratar) —
        se detecta "es storefront" con la misma lógica de middleware.ts
        (slugFromHost) pero en el cliente, a partir de location.

        El código vive en lib/csp.ts (TEMA_SCRIPT) desde el 15/09 (auditoría
        interna, hallazgo csp-scripts): la CSP lo autoriza por hash sha256,
        así que tiene que ser el MISMO string en todas las páginas — por eso
        ya no interpola nada y lee ROOT_DOMAIN y el modo de color por defecto
        de los atributos data-* de este mismo <script> (document.currentScript).
        Ver en csp.ts por qué hash y no nonce.
      */}
      <script
        data-root-domain={process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? 'orbita.local'}
        data-color-mode={isStorefront ? (ssrColorMode ?? 'light') : 'light'}
        data-storefront={isStorefront ? '1' : undefined}
        dangerouslySetInnerHTML={{ __html: TEMA_SCRIPT }}
      />
      <AuthProvider>
        <CartProvider>
          {storePausada ? (
            <TiendaPausada status={storeStatus as Exclude<StoreStatusSSR, 'ok'>} nombre={storeMeta?.nombre} logo={storeMeta?.logo} traslados={(pageProps as { __industry?: string | null }).__industry === 'turismo'} contacto={(pageProps as { __storeMeta?: StoreMetaSSR | null }).__storeMeta?.contacto} />
          ) : (
            <>
              {/* En el storefront, la marca del loader es la TIENDA, no
                  Órbita — el visitante entró a un negocio, no a la
                  plataforma. `storeMeta?.nombre` casi siempre está resuelto
                  ya en el primer render (viene de __storeMeta, SSR); si el
                  backend estuvo frío y ni eso ni el fallback resolvieron
                  todavía, se pasa `null` (no "Órbita") — PageLoader oculta
                  el texto de marca en ese caso en vez de mostrar la marca
                  equivocada. */}
              {esLanding
                ? <LoaderEmpuje visible={loading} />
                : <PageLoader visible={loading} title={isStorefront ? (storeMeta?.nombre ?? null) : undefined} tema={temaPlantilla} />}
              {/* La pista de pantalla para las plantillas de Home (ver
                  useMovilPlantilla). Fuera de la tienda no viene y queda en
                  false, como siempre. */}
              <MovilSSR.Provider value={!!(pageProps as { __movil?: boolean }).__movil}>
                <Component {...pageProps} />
              </MovilSSR.Provider>
              {avisoCookies && <BannerCookies variante={avisoCookies.variante} hrefPolitica={avisoCookies.href} reservas={['alquileres', 'turismo'].includes((pageProps as { __industry?: string | null }).__industry ?? '')} idioma={(pageProps as { __idioma?: 'es' | 'en' | 'pt' }).__idioma} />}
              {!isStorefront && llevaElEfectoDelSitio(router.pathname) && <EfectoEnOtrasPantallas />}
              {isStorefront && router.pathname === '/tienda/[slug]' && <EfectoEnTiendas />}
              {/* Dentro de la app de celular (la del equipo de Órbita): le dice que
                  hay una sesión del equipo, para que pida la huella o el patrón del
                  teléfono, y cierra la sesión cuando la app lo pide (lib/app/cuenta.ts). */}
              <CuentaEnLaApp />
              {/* Y ata el teléfono a la sesión del superadmin, para que le lleguen
                  los avisos del equipo (lib/app/telefono.ts). Fuera de la app no hace nada. */}
              <TelefonoDeLaApp />
            </>
          )}
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}
