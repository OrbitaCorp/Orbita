// src/modules/ventas/cliente/inicio/Inicio.tsx — Vista 01 (v3 editorial)

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useRouter } from 'next/router'
import { ArrowRight, ChevronLeft, ChevronRight, Copy, Check } from 'lucide-react'
import { StorefrontChrome } from '@/components/storefront/StorefrontChrome'
import { useMovilPlantilla } from '@/hooks/useMovilPlantilla'
import { useDeslizar } from '@/hooks/useDeslizar'
import { navRealDe } from '@/components/storefront/StorefrontHeader'
import { AccionesPlantilla, BuscadorPlantilla } from '@/components/storefront/AccionesPlantilla'
import { StorefrontFooter } from '@/components/storefront/StorefrontFooter'
import { ReturnRequestModal } from '@/components/storefront/ReturnRequestModal'
import { FloatingWhatsapp } from '@/components/storefront/FloatingWhatsapp'
import { WhatsappBanner } from '@/components/storefront/WhatsappBanner'
import { esSlugDemo } from '@/lib/demo/modo'
import { DEMO_WHATSAPP, MENSAJE_WHATSAPP_DEMO, TEXTOS_WHATSAPP_DEMO } from '@/lib/demo/whatsapp'
import { MenuDemoTienda } from '@/modules/demo/MenuDemoTienda'
import { MenuPromociones } from '@/components/storefront/MenuPromociones'
import { CountdownBanner } from '@/components/storefront/CountdownBanner'
import { CountdownOfertaSection } from '@/components/storefront/CountdownOfertaSection'
import { SeccionVideos } from '@/components/storefront/SeccionVideos'
import { ProductCard } from '@/components/storefront/ProductCard'
import type { Producto, TiendaConfig } from '@/lib/storefront/types'
import { openWpp, columnasDeGrilla, itemsPorFilaGrilla, esGrillaDeLista } from '@/lib/storefront/utils'
import {
    getStorefrontConfig, getStorefrontProducts, getStorefrontCategories, getActiveGames, getActivePromoModal,
    toTiendaConfig, toCategoria, toProducto,
    type StorefrontConfigResponse, type StorefrontCategoryItem, type StorefrontHeroSlide, type StorefrontStatsItem, type StorefrontBrandItem, type StorefrontProductItem, type ActiveGame, type ActivePromoModal,
} from '@/lib/storefront/api'
import { conOverrides, esPreview, usarOverridesPreview } from '@/lib/storefront/previewBridge'
import { renderHeroBgPattern } from '@/components/storefront/heroPatterns'
import { Skeleton, SkeletonText, SkeletonProductGrid } from '@/design-system/components/Skeleton'
import JuegoInline, { TEMAS, yaGano, yaPerdio, estaDeclinado, declinadoKey } from '@/modules/ventas/cliente/juegos/JuegoInline'
import { MarcoJuego as ModalJuego } from '@/modules/ventas/promos/MarcoJuego'
import { AnuncioPromo } from '@/modules/ventas/promos/AnuncioPromo'
// El mapa real de íconos vive junto al editor del panel (Categorias.tsx) —
// ver catIcons.tsx para el porqué de compartirlo entre panel y storefront.
import { CatIcon } from '@/modules/ventas/panel/catalogo/catIcons'
import { CATEGORY_LAYOUT_MAX, type CategoryLayout } from '@/modules/ventas/panel/configuracion/mock/apariencia.mock'
// Render compartido con el preview del panel: la portada con plantilla la
// dibuja el MISMO componente que la galería de Avanzado → Plantillas, con
// datos reales en vez de los de muestra (ver plantillaReal.ts). Así una
// plantilla nueva no necesita tocar este archivo.
import { Home as PlantillaHome } from '@/modules/ventas/panel/avanzado/plantillas/homes'
import { definicionPlantilla, plantillaReal, slidesPorDefecto, degradeAutomatico } from './plantillaReal'
import { contraste } from '@/lib/storefront/primarioTema'
import { EsqueletoPlantilla } from '@/modules/ventas/panel/avanzado/plantillas/esqueleto'
import { CSS as PLANTILLA_CSS, cargarFuentes as cargarFuentesDePlantillas } from '@/modules/ventas/panel/avanzado/plantillas/piezas'
import { TurismoHome } from '@/modules/turismo/storefront/TurismoHome'
import { esRubroTurismo, esPlantillaTurismo } from '@/modules/turismo/tipos'
import { hrefsDeDestinos } from '@/modules/turismo/direcciones'

// Fallback si el negocio nunca guardó su propia barra de stats (Apariencia →
// statsBar) — mismos valores decorativos que antes eran 100% hardcodeados.
const STATS_DEFAULT: StorefrontStatsItem[] = [
    { id: 'st1', value: '+1.200',  label: 'ventas realizadas' },
    { id: 'st2', value: '48 hs',   label: 'envío al país' },
    { id: 'st3', value: '30 días', label: 'cambios gratis' },
    { id: 'st4', value: '3 cuotas', label: 'sin interés' },
]

export type CatVisual = { id: string; slug: string; nombre: string; count: number; hue: number; icon: string | null; color: string | null; imageUrl: string | null }

// Huella del conjunto de juegos activos en este momento (tipo + campaña de
// cada uno) — si cambia (se activó/desactivó otro juego, o se reactivó
// alguno de los que ya estaban), el modal vuelve a tener sentido mostrarse.
function estadoJuegos(games: ActiveGame[]): string {
    return games.map(g => `${g.type}:${g.campaignVersion}`).sort().join('|')
}

// `__homeTemplate` — viaja en pageProps vía getServerSideProps (ver
// forceSSR.ts): la plantilla activa, ya resuelta del lado del server, para
// que el skeleton de más abajo (branch `cargando`) no tenga que asumir "sin
// plantilla" hasta que el fetch del cliente responda.
// Lo último que se cargó de cada portada, en la memoria de la pestaña.
//
// Volver al inicio desde un producto o desde el catálogo pedía todo de nuevo
// —seis pedidos— y mostraba el esqueleto otra vez, aunque esos mismos datos
// se habían visto hacía diez segundos. Ahora la portada se dibuja al toque
// con lo que había y se actualiza por atrás: si algo cambió, se nota cuando
// llega la respuesta, sin pantalla de carga en el medio.
//
// Es una variable del módulo: vive mientras la pestaña no se recargue, y del
// lado del servidor no se escribe nunca (solo la llenan los efectos).
type PortadaCargada = {
    config: StorefrontConfigResponse
    categorias: StorefrontCategoryItem[]
    productos: Producto[]
    destacados: Producto[]
    recomendados?: StorefrontProductItem[]
    topVentas?: StorefrontProductItem[]
}
const PORTADAS = new Map<string, PortadaCargada>()

// Con menos productos vendidos que esto, "Más vendidos" no aparece (ver
// `todosTopVentas`).
const MIN_TOP_VENTAS = 3

export default function Inicio({ __homeTemplate = null, __storeMeta = null, __industry = null }: { __homeTemplate?: string | null; __storeMeta?: { nombre?: string | null } | null; __industry?: string | null } = {}) {
    const router = useRouter()
    const { slug } = router.query as { slug: string }
    const base = `/tienda/${slug}`
    const go = (path: string) => router.push(`${base}${path}`)

    // El modal de arrepentimiento/devolucion. Con `piePropio` el
    // StorefrontFooter --que normalmente lo trae adentro-- no se dibuja, asi
    // que el estado vive aca y el pie de la plantilla lo abre por `acciones`.
    const [devolucionAbierta, setDevolucionAbierta] = useState(false)

    // Mismo criterio que irACta() de HeroCarousel (path interno vs URL
    // completa) — definida acá adentro porque go() de este componente ya
    // viene atado al slug de ESTA tienda. Usada por el ══ BANNER PARALLAX ══.
    function irACtaParallax(link: string | null | undefined) {
        const l = link?.trim()
        if (!l) { go('/catalogo'); return }
        if (/^https?:\/\//.test(l)) { window.location.href = l; return }
        go(l.startsWith('/') ? l : `/${l}`)
    }

    const [cargando, setCargando] = useState(true)
    const [configReal, setConfig] = useState<StorefrontConfigResponse | null>(null)
    // Preview de Apariencia (iframe del panel): el borrador sin guardar que
    // manda el panel se pisa acá arriba de lo que trajo el backend, así los
    // toggles, textos y layouts se ven al toque sin recargar ni guardar. En
    // una visita real `conOverrides` devuelve el mismo objeto — ver
    // lib/storefront/previewBridge.ts.
    const configConOverrides = conOverrides(configReal, usarOverridesPreview())
    // Vista previa por link (`?plantilla=<id>`): Orbi se la manda al dueño por WhatsApp para que vea SU tienda con
    // otro diseño antes de elegirlo (whatsapp-dueno-disenos.ts en la API). Es solo de este navegador: se pisa la
    // plantilla en la config que dibuja la portada y StorefrontChrome, y no se guarda nada. Un id que no existe o
    // está oculto no hace nada. Las de turismo van por TurismoHome, más abajo.
    const plantillaVista = typeof router.query.plantilla === 'string' && !esPlantillaTurismo(router.query.plantilla) && definicionPlantilla(router.query.plantilla)?.oculta !== true && definicionPlantilla(router.query.plantilla)
        ? router.query.plantilla
        : null
    const config = useMemo<StorefrontConfigResponse | null>(
        () => (plantillaVista && configConOverrides && !esRubroTurismo(configConOverrides.business.industry)
            ? { ...configConOverrides, appearance: { ...configConOverrides.appearance, homeTemplate: plantillaVista } as StorefrontConfigResponse['appearance'] }
            : configConOverrides),
        [configConOverrides, plantillaVista],
    )
    // La maqueta de la vista previa (más abajo) no pasa por StorefrontChrome, que es quien carga las tipografías.
    useEffect(() => { if (plantillaVista) cargarFuentesDePlantillas() }, [plantillaVista])
    // La que se sabe desde el servidor, para el esqueleto del primer HTML: con vista previa, la de la vista previa.
    const homeTemplateSSR = plantillaVista ?? __homeTemplate
    const [categorias, setCategorias] = useState<StorefrontCategoryItem[]>([])
    const [productos, setProductos] = useState<Producto[]>([])
    const [destacados, setDestacados] = useState<Producto[]>([])
    // Estantes que piden un orden propio al backend (ver el efecto de abajo).
    // Crudos: se pasan por toProducto al dibujar, con los badges del config
    // (que puede llegar después que estos).
    const [recomendados, setRecomendados] = useState<StorefrontProductItem[]>([])
    const [topVentas, setTopVentas] = useState<StorefrontProductItem[]>([])
    const [juegosActivos, setJuegosActivos] = useState<ActiveGame[]>([])
    const [modalJuego, setModalJuego] = useState(false)
    // Cuál de los juegos elegibles se está mostrando adentro del modal — solo
    // hace falta elegir cuando hay más de uno (ver el picker más abajo); con
    // uno solo se entra derecho a jugarlo.
    const [juegoElegido, setJuegoElegido] = useState<string | null>(null)
    // Vuelta del login con Google (ver returnTo en JuegoInline.tsx) — cuando
    // está presente, el modal se abre directo en la fase de reclamo, sin
    // pasar por ninguna de las reglas de "primera vez"/elegibilidad de abajo.
    const [reclamo, setReclamo] = useState<{ sessionId: string; tipo: string } | null>(null)

    // "Modales de anuncios" (paquete Avanzado, RBT-675) — hermano más simple
    // del modal de juegos: un solo modal por negocio, sin sesión ni premio,
    // texto libre. Ver el comentario del efecto de abajo para la prioridad
    // frente al modal de juegos.
    const [promoActivo, setPromoActivo] = useState<ActivePromoModal | null>(null)
    const [modalPromo, setModalPromo] = useState(false)

    // Tienda demo: los juegos y anuncios NO se abren solos al entrar; se
    // abren a mano desde el menú flotante (MenuDemoTienda), siempre como si
    // fuera la primera visita. `vez` remonta el juego en cada apertura.
    const enDemo = esSlugDemo(slug)
    const [juegoDemo, setJuegoDemo] = useState<{ juego: ActiveGame; vez: number } | null>(null)
    const [anuncioDemo, setAnuncioDemo] = useState<ActivePromoModal | null>(null)
    function abrirJuegoDemo(juego: ActiveGame) {
        try {
            for (const estado of ['ganado', 'perdido', 'declinado']) {
                localStorage.removeItem(`orbita-juego-${estado}:${slug}:${juego.type}:${juego.campaignVersion}`)
            }
        } catch { /* sin localStorage: el juego abre igual */ }
        setAnuncioDemo(null)
        setJuegoDemo(prev => ({ juego, vez: (prev?.vez ?? 0) + 1 }))
    }

    useEffect(() => {
        if (!slug) return
        let cancelado = false
        // Lo de la visita anterior, al toque (ver PORTADAS); el pedido de
        // abajo sale igual y lo pisa.
        const previa = PORTADAS.get(slug)
        if (previa) {
            setConfig(previa.config)
            setCategorias(previa.categorias)
            setProductos(previa.productos)
            setDestacados(previa.destacados)
            if (previa.recomendados) setRecomendados(previa.recomendados)
            if (previa.topVentas) setTopVentas(previa.topVentas)
            setCargando(false)
        }
        Promise.all([
            getStorefrontConfig(slug),
            getStorefrontCategories(slug),
            // Traslados muestra todos sus destinos en la portada: no tiene catálogo adonde ir a ver el resto.
            getStorefrontProducts(slug, { limit: esRubroTurismo(__industry) ? 100 : 16 }),
            getStorefrontProducts(slug, { featured: true, limit: 8 }),
        ]).then(([cfg, cats, general, feat]) => {
            if (cancelado) return
            setConfig(cfg)
            setCategorias(cats)
            const badges = { showNew: cfg.appearance?.showNewBadge, showOffer: cfg.appearance?.showOfferBadge, showLowStock: cfg.appearance?.showLowStock }
            const productosNuevos = general.data.map(p => toProducto(p, badges))
            const destacadosNuevos = feat.data.map(p => toProducto(p, badges))
            setProductos(productosNuevos)
            setDestacados(destacadosNuevos)
            PORTADAS.set(slug, { ...PORTADAS.get(slug), config: cfg, categorias: cats, productos: productosNuevos, destacados: destacadosNuevos })
        }).catch(() => { /* tienda no encontrada / backend caído: se muestra vacía, no rompe la página */ })
            .finally(() => { if (!cancelado) setCargando(false) })
        return () => { cancelado = true }
    }, [slug, __industry])

    // "Recomendados" y "Top ventas" aparte del Promise.all de arriba: si
    // alguno falla (o la API todavía no conoce el orden 'recommended', en la
    // ventana entre el deploy del frontend y el de la API), ese estante no
    // aparece y el resto del home carga igual. Los badges se toman del config
    // al dibujar (ver `estanteRecomendados` más abajo).
    useEffect(() => {
        if (!slug) return
        let cancelado = false
        getStorefrontProducts(slug, { sort: 'recommended', limit: 8 })
            .then(r => {
                if (cancelado) return
                setRecomendados(r.data)
                const previa = PORTADAS.get(slug)
                if (previa) previa.recomendados = r.data
            })
            .catch(() => { /* sin estante */ })
        getStorefrontProducts(slug, { sort: 'bestselling', soldOnly: true, limit: 8 })
            .then(r => {
                if (cancelado) return
                setTopVentas(r.data)
                const previa = PORTADAS.get(slug)
                if (previa) previa.topVentas = r.data
            })
            .catch(() => { /* sin estante */ })
        return () => { cancelado = true }
    }, [slug])

    // Aparte del Promise.all de arriba a propósito: si este pedido falla o
    // tarda, la home no debe quedar esperándolo — sin ningún juego activo
    // (caso normal, la mayoría de los negocios) el modal de abajo
    // simplemente no se muestra.
    useEffect(() => {
        if (!slug) return
        let cancelado = false
        getActiveGames(slug).then(g => { if (!cancelado) setJuegosActivos(g) }).catch(() => {})
        return () => { cancelado = true }
    }, [slug])

    // Mismo criterio que el fetch de juegos de arriba: aparte del Promise.all
    // principal, si falla o tarda no bloquea la home — sin ningún modal de
    // anuncio configurado (caso normal) esto simplemente no hace nada.
    useEffect(() => {
        if (!slug) return
        let cancelado = false
        getActivePromoModal(slug).then(m => { if (!cancelado) setPromoActivo(m) }).catch(() => {})
        return () => { cancelado = true }
    }, [slug])

    // Vuelta del login con Google (googleLoginUrl + returnTo, ver
    // JuegoInline.tsx) — antes esto aterrizaba en una página propia
    // (/juegos/reclamar); ahora vuelve acá mismo, al home, y este efecto
    // reabre el modal directo en la fase de reclamo. Se limpian los query
    // params apenas se capturan (no hace falta conservarlos: JuegoInline ya
    // tiene el sessionId en el estado de React) para no dejar la URL con
    // parámetros que ya cumplieron su función.
    useEffect(() => {
        if (!router.isReady || !slug) return
        const { reclamarSesion, reclamarTipo, ...resto } = router.query
        if (typeof reclamarSesion !== 'string' || !reclamarSesion) return
        setReclamo({ sessionId: reclamarSesion, tipo: typeof reclamarTipo === 'string' ? reclamarTipo.toUpperCase() : 'HOOP' })
        router.replace({ pathname: router.pathname, query: resto }, undefined, { shallow: true })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [router.isReady, slug])

    // Juegos activos que este navegador todavía puede jugar — el único
    // criterio real de "¿hay algo nuevo para ofrecer?". Ganó, perdió y
    // declinó bloquean solo la campaña ACTUAL — una campaña nueva
    // (relanzamiento, siempre una decisión deliberada del dueño, nunca algo
    // que el visitante controle) los vuelve a hacer elegibles a los tres
    // por igual. Se recalcula en cada render (lecturas de localStorage, son
    // baratas) en vez de guardarse en estado — así un juego nuevo, o uno
    // que se reactive/relance, entra solo sin lógica extra.
    const elegibles = slug ? juegosActivos.filter(g => !yaGano(slug, g.type, g.campaignVersion) && !yaPerdio(slug, g.type, g.campaignVersion) && !estaDeclinado(slug, g.type, g.campaignVersion)) : []

    // Pedido explícito del dueño: única forma de enterarse del juego es este
    // modal (sin banner permanente) — aparece UNA sola vez por navegador,
    // apenas hay algo elegible para ofrecer. Se marca "ya visto" apenas se
    // decide mostrarlo (no recién al cerrarlo) para que sea de verdad una
    // sola vez. La clave incluye tipo+campaignVersion de cada juego
    // elegible (no solo el slug): si se suma un juego nuevo, o se reactiva
    // uno viejo (nueva campaña — ver schema.prisma), cuenta como un aviso
    // distinto y vuelve a mostrarse, aunque ya se haya visto/declinado/
    // jugado la combinación anterior.
    useEffect(() => {
        if (!slug || enDemo || reclamo || elegibles.length === 0) return
        const key = `orbita-juego-modal:${slug}:${estadoJuegos(elegibles)}`
        try {
            if (localStorage.getItem(key)) return
            localStorage.setItem(key, '1')
            setModalJuego(true)
        } catch { /* sin localStorage (modo privado, etc.) — simplemente no se muestra */ }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slug, enDemo, reclamo, estadoJuegos(elegibles)])

    // Al cerrar con la X se declina lo que el modal esté ofreciendo en ese
    // momento — el picker completo si todavía no se eligió uno (varios
    // juegos), o solo el que se estaba por jugar — por tipo + campaignVersion,
    // así JuegoInline.tsx puede chequear su propio tipo sin tener que
    // reconstruir el estado de los demás juegos que había en ese momento.
    // (Si el modal está en medio de un reclamo, cerrar no declina nada —
    // no tiene sentido "declinar" un premio ya ganado.)
    function cerrarModal() {
        setModalJuego(false)
        setJuegoElegido(null)
        setReclamo(null)
        if (!slug || reclamo) return
        const aDeclinar = juegoElegido ? elegibles.filter(g => g.type === juegoElegido) : elegibles
        try {
            for (const g of aDeclinar) localStorage.setItem(`orbita-juego-declinado:${slug}:${g.type}:${g.campaignVersion}`, '1')
        } catch { /* sin localStorage — no se puede recordar, pero tampoco rompe nada */ }
    }

    // Mismo criterio de "una sola vez por campaña" que el modal de juegos,
    // pero más simple (un solo modal, no una lista de "elegibles" por tipo).
    // Prioridad: si en esta misma carga ya hay un modal de juego para
    // mostrar (o una vuelta de reclamo en curso), el modal de promo no se
    // ofrece — se va a mostrar en una visita futura en la que el juego ya
    // no sea elegible. Sin cola ni orden configurable por ahora (ver plan).
    useEffect(() => {
        if (!slug || enDemo || !promoActivo || reclamo || modalJuego || elegibles.length > 0) return
        const key = `orbita-promo-modal:${slug}:${promoActivo.campaignVersion}`
        try {
            if (localStorage.getItem(key)) return
            localStorage.setItem(key, '1')
            setModalPromo(true)
        } catch { /* sin localStorage — simplemente no se muestra */ }
    }, [slug, enDemo, promoActivo, reclamo, modalJuego, elegibles.length])

    function cerrarModalPromo() {
        setModalPromo(false)
    }

    // Pestaña flotante (paquete Avanzado): los modales se abren UNA sola vez por
    // navegador y cerrarlos los da por descartados, así que sin esto un visitante
    // que cerró sin querer no tenía forma de volver a jugar ni de ver el anuncio.
    // Ofrece lo que sigue disponible: los juegos que no ganó ni perdió (los
    // declinados incluidos: son los que cerró con la X) y el anuncio activo. Ganar
    // o perder una campaña sí la cierra, igual que antes. Recién cuando no hay un
    // modal abierto, para no taparlo ni superponerse.
    const jugables = slug && !enDemo ? juegosActivos.filter(g => !yaGano(slug, g.type, g.campaignVersion) && !yaPerdio(slug, g.type, g.campaignVersion)) : []
    const hayModalAbierto = modalJuego || modalPromo || !!reclamo
    function reabrirJuego(g: ActiveGame) {
        // El juego, al montarse, mira si esta campaña está declinada y en ese caso
        // muestra "no querés jugar": se revierte y, si se cierra de nuevo, se
        // vuelve a declinar en cerrarModal().
        try { if (slug) localStorage.removeItem(declinadoKey(slug, g.type, g.campaignVersion)) } catch { /* sin localStorage: abre igual */ }
        setModalPromo(false)
        setJuegoElegido(g.type)
        setModalJuego(true)
    }

    const tienda: TiendaConfig = config ? toTiendaConfig(config) : { nombre: '', sub: '', slug: slug ?? '', dominio: '', wpp: '', email: '' }
    // Mismo dato que ya desglosa ProductoDetalle.tsx (RBT-693) — acá se pasa
    // a cada ProductCard para el renglón "$X con transferencia" bajo el precio.
    const transferPct = config?.payment?.acceptsTransfer ? config?.payment?.transferDiscountPercent : null
    // Plantilla de Home (paquete Avanzado, prueba de concepto — ver
    // businesses.service.ts#setHomeTemplate). Categorías, filas de
    // productos, WhatsApp y footer son iguales con cualquier plantilla —
    // header, anuncio, hero y barra de confianza sí cambian de look con
    // Vidriera (ver StorefrontHeader `centrado`, AnnouncementBar `dark`,
    // HeroCarousel `vidriera` y el grid de stats más abajo), para que la
    // tienda real se vea tal cual la plantilla, no solo "parecido".
    // Con `config` ya cargado gana siempre lo que diga de verdad (puede ser
    // null: home clásico) — el prop del server solo tapa el instante ANTES
    // de que ese fetch responda, ver StorefrontChrome `homeTemplateSSR`.
    const homeTemplate = config ? (config.appearance?.homeTemplate ?? null) : homeTemplateSSR
    // [] es válido: el dueño borró todas y no quiere barra (solo cae al default si no hay config).
    const stats = config?.appearance?.statsBar ?? STATS_DEFAULT
    const catsVisual: CatVisual[] = categorias.map(c => ({ ...toCategoria(c), slug: c.slug }))
    // Los que cargó el dueño. Sin ninguno la portada no se queda pelada: ve tres
    // de por defecto, armados con sus categorías (ver slidesPorDefecto). Recién
    // cuando llega la config: antes no se sabe si los tiene.
    const heroSlidesPropios = config?.appearance?.heroSlides ?? []
    const heroSlides = heroSlidesPropios.length > 0 || !config
        ? heroSlidesPropios
        : slidesPorDefecto(catsVisual, tienda.nombre, config.appearance?.tagline ?? undefined)

    // ── Tira de marcas ──
    // Se filtran las que quedaron sin nombre: el nombre es lo que se dibuja
    // si no hay logo, y el `alt` si lo hay — sin él, la marca es un hueco.
    // El panel ya filtra al guardar, pero una tienda pudo haber guardado
    // antes de eso y acá no se puede confiar en el dato.
    const marcas = (config?.appearance?.brands ?? []).filter(m => m.name.trim() !== '')
    const tituloMarcas = (config?.appearance?.brandsTitle ?? '').trim()
    // Con pocas marcas el loop no tiene sentido (ver el render). El corte es
    // más alto que el de categorías porque cada marca ocupa bastante más
    // ancho que una pastilla de categoría.
    const marcasEnMarquee = marcas.length > 5

    // ── Video ── (qué videos se muestran y cómo: SeccionVideos.tsx)
    const tituloVideo = (config?.appearance?.videoTitle ?? '').trim()
    const subtituloVideo = (config?.appearance?.videoSubtitle ?? '').trim()

    // "Grilla de productos" de Apariencia (gridLayout) — hasta acá esta
    // página nunca la leía: los 5 estantes de abajo (Destacados/Nuevos
    // ingresos/Más vendidos/Lanzamientos/Más para vos) quedaban siempre en 4
    // columnas fijas, sin importar lo que el dueño eligiera en el panel
    // (reportado: "solo funciona la de 4 columnas en el storefront para
    // apariencia básica" — Catalogo.tsx/Categoria.tsx sí lo leían desde la
    // sesión anterior, esta página no). Mismo helper compartido que esas dos.
    const gridLayoutCfg = config?.appearance?.gridLayout
    const columnasEstante = columnasDeGrilla(gridLayoutCfg)
    const modoListaEstante = esGrillaDeLista(gridLayoutCfg)
    // Cuántos productos entran por fila por defecto: en 3 columnas o fallback
    // se corta de a 3, en 4 columnas de a 4, manteniendo exacta paridad con
    // columnasDeGrilla() para no dejar productos huérfanos en filas incompletas.
    const porEstante = itemsPorFilaGrilla(gridLayoutCfg)

    // ── Estantes de productos ──
    // Cuatro, cada uno con su interruptor en Apariencia y cada uno con lo que
    // dice su nombre (Ale, 19/09 — antes "Más vendidos", "Lanzamientos" y
    // "Más para vos" eran tandas de la misma lista de lo más nuevo):
    //   - Destacados:      los marcados con la estrella (isFeatured).
    //   - Nuevos ingresos: lo último cargado (`productos` ya viene así). Permite
    //                      configurar su máximo desde Apariencia (múltiplos de 3 o 4 según grilla).
    //   - Recomendados:    con reseñas o en oferta (sort 'recommended').
    //   - Top ventas:      con al menos una venta, por unidades vendidas.
    const ap = config?.appearance
    const maxNuevosCfg = config?.appearance?.homeTemplateData?.maxNuevosIngresos
    let limiteNuevos = (typeof maxNuevosCfg === 'number' && maxNuevosCfg > 0) ? maxNuevosCfg : porEstante
    // Cinturón defensivo: en 3 o 4 columnas, asegurar que siempre sea múltiplo de columnas
    // para nunca dejar una fila incompleta con un producto huérfano.
    if (gridLayoutCfg === '3col' && limiteNuevos % 3 !== 0) {
        limiteNuevos = Math.max(3, Math.floor(limiteNuevos / 3) * 3)
    } else if (gridLayoutCfg === '4col' && limiteNuevos % 4 !== 0) {
        limiteNuevos = Math.max(4, Math.floor(limiteNuevos / 4) * 4)
    }
    const nuevosIngresos = productos.slice(0, limiteNuevos)
    const badgesEstante = { showNew: ap?.showNewBadge, showOffer: ap?.showOfferBadge, showLowStock: ap?.showLowStock }
    // Enteros (hasta 8) para las plantillas: cada una corta por el ancho de SU
    // grilla, que puede ser de tres, de cinco o una tira de seis. El home
    // clásico se queda con una fila de la grilla de Apariencia.
    const todosRecomendados = recomendados.map(p => toProducto(p, badgesEstante))
    // "Más vendidos" solo con MIN_TOP_VENTAS productos vendidos o más: con uno
    // o dos el estante se veía vacío y no decía nada (pedido 17/11, nama-imp).
    // Con menos se trata como una tienda sin ventas: el home clásico no lo
    // muestra y las plantillas caen a lo que ya hacían sin ventas.
    const todosTopVentas = topVentas.length >= MIN_TOP_VENTAS ? topVentas.map(p => toProducto(p, badgesEstante)) : []
    const estanteRecomendados = todosRecomendados.slice(0, porEstante)
    const estanteTopVentas = todosTopVentas.slice(0, porEstante)
    // Las plantillas de Home siguen recibiendo su "más vendidos" como antes
    // (la segunda tanda de lo más nuevo): sus filas se configuran en la
    // pestaña Secciones de cada plantilla, no con estos interruptores.
    const masVendidos = productos.slice(porEstante, porEstante * 2)

    // ── Plantilla de Home (paquete Avanzado) ────────────────────────────────
    // Sin plantilla elegida (`homeTemplate` null) todo lo de abajo queda igual
    // que siempre: el home clásico de Órbita. Ese es el camino de vuelta si el
    // dueño se arrepiente — no hay nada que deshacer, alcanza con volver a
    // null (ver businesses.service.ts#setHomeTemplate).
    const plantilla = definicionPlantilla(homeTemplate)

    // De qué lado del breakpoint dibuja la plantilla — ver useMovilPlantilla.
    const movil = useMovilPlantilla()

    // Las tipografías de la plantilla las carga StorefrontChrome, para que
    // valgan también en el catálogo y la ficha. Ver la skill plantillas-home
    // § Tipografías.

    // La paleta y la tipografía de la plantilla activa (header, cartel, hero,
    // secciones, tarjetas, footer) y el modo oscuro del visitante las aplica
    // StorefrontChrome más abajo — ver variablesDeTema() en plantillaReal.ts
    // para el porqué.

    // Con una plantilla puesta, el esqueleto es el de ESA plantilla (ver
    // esqueleto.tsx): la misma portada con barras en vez de texto. Se sabe
    // cuál es desde el servidor (`__homeTemplate`), así que sale en el primer
    // HTML. El header va adentro del esqueleto en las que dibujan el suyo —
    // por eso `sinHeader`, igual que en la portada ya cargada.
    if (cargando && plantilla) {
        return (
            <StorefrontChrome tienda={tienda} config={config} homeTemplateSSR={homeTemplateSSR} sinHeader={!!plantilla.headerPropio}>
                {/* Vidriera: su hero lo dibuja la tienda (HeroCarousel), no la plantilla. */}
                {!plantilla.heroPropio && <Skeleton width="100%" height={movil ? 420 : 470} radius={0} />}
                <EsqueletoPlantilla p={plantilla} movil={movil} soloCuerpo={!plantilla.headerPropio} marca={__storeMeta?.nombre ?? undefined} />
            </StorefrontChrome>
        )
    }

    if (cargando) {
        return (
            <StorefrontChrome tienda={tienda} config={config} homeTemplateSSR={homeTemplateSSR}>
                {/* .sf-w/.sf-g4 acá duplicadas del <style> del return real más
                    abajo (este branch es un return aparte, no lo comparte) —
                    sin esto el skeleton se quedaba con el padding/columnas de
                    desktop siempre, sin colapsar en mobile como el contenido
                    real que lo reemplaza un instante después (bug real,
                    reportado). Si cambian los breakpoints de allá, cambiar
                    acá también. */}
                <style>{`
                    .sf-w  { max-width:1440px; margin:0 auto; padding:0 32px }
                    .sf-g4 { display:grid; grid-template-columns:repeat(4,1fr); gap:16px }
                    @media(max-width:1024px){ .sf-w { padding:0 24px } .sf-g4 { grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px } }
                    @media(max-width:640px){ .sf-w { padding:0 16px } .sf-g4 { gap:10px } }
                `}</style>
                <div className="sf-w" style={{ paddingTop: 24, paddingBottom: 64 }} aria-hidden="true">
                    <Skeleton width="100%" height={360} radius={16} />
                    <div style={{ display: 'flex', gap: 10, margin: '28px 0 40px', overflow: 'hidden' }}>
                        {[1, 2, 3, 4, 5, 6].map(i => <Skeleton key={i} width={96} height={96} radius={14} delay={i * 40} style={{ flexShrink: 0 }} />)}
                    </div>
                    {[1, 2].map(estante => (
                        <div key={estante} style={{ marginBottom: 40 }}>
                            <SkeletonText width={180} height={20} delay={estante * 60} style={{ marginBottom: 20, borderRadius: 6 }} />
                            <SkeletonProductGrid cantidad={4} className="sf-g4" />
                        </div>
                    ))}
                </div>
            </StorefrontChrome>
        )
    }

    // OJO con volver a poner `overflowX: 'hidden'` acá: el header de
    // StorefrontHeader.tsx es `position: sticky` — un ancestro con
    // overflow-x fijado (sin overflow-y) hace que el navegador compute
    // overflow-y como `auto` (regla de CSS Overflow: si un eje no es
    // `visible` y el otro sí, el `visible` pasa a `auto`), convirtiendo este
    // div en su propio contenedor de scroll y rompiendo el sticky del
    // header — es justo lo que pasaba: en TODAS las demás páginas del
    // storefront (Catálogo, Producto, Carrito...) el header queda fijo al
    // hacer scroll, en la Home no, porque era la única con este overflowX.
    // Cada elemento que de verdad necesita recortar su propio contenido
    // (el marquee de categorías, el banner de WhatsApp, los slides del hero)
    // ya tiene su propio `overflow: hidden` local más abajo — no hacía
    // falta este de más a nivel página.
    // `anuncio` se apaga con una plantilla de header propio: esas dibujan SU
    // cintillo o SU cartel corriendo arriba del navbar, parte de su diseño, y
    // el banner de Apariencia quedaba encima como una segunda franja (bug
    // visto al aplicar Atleta: dos carteles apilados).
    // Rubro Turismo (Traslados / Excursiones / Agencia): portada dedicada con
    // las 5 plantillas de turismo, destinos con galería de fotos, cotizador a
    // WhatsApp y testimonios públicos — sin carrito, stock ni chrome de tienda.
    // También acepta `?plantilla=turismo-...` para compartir vista previa por WhatsApp.
    const plantillaQuery = typeof router.query.plantilla === 'string' && esPlantillaTurismo(router.query.plantilla)
        ? router.query.plantilla
        : null
    if (config && (esRubroTurismo(config.business.industry) || esPlantillaTurismo(homeTemplate) || plantillaQuery)) {
        return (
            <TurismoHome
                slug={slug}
                config={config}
                categorias={categorias}
                destinos={productos}
                plantillaOverride={plantillaQuery}
                previewLinkMode={!!plantillaQuery}
                hrefDestino={hrefsDeDestinos(slug, router.asPath, productos)}
            />
        )
    }

    // Vista previa en una tienda que todavía no cargó productos ni categorías: con lo suyo la portada sale casi vacía y
    // no muestra cómo es el diseño. Ahí va la maqueta de la plantilla (la misma de la galería) con el nombre de la tienda.
    if (plantillaVista && plantilla && productos.length === 0 && categorias.length === 0) {
        return (
            <>
                <style dangerouslySetInnerHTML={{ __html: PLANTILLA_CSS }} />
                <AvisoVistaPrevia nombre={plantilla.nombre} conEjemplos />
                <PlantillaHome key={`${plantilla.id}-${movil ? 'm' : 'd'}`} p={{ ...plantilla, marca: tienda.nombre || plantilla.marca }} movil={movil} />
            </>
        )
    }

    return (
        <>
        {plantillaVista && plantilla && <AvisoVistaPrevia nombre={plantilla.nombre} />}
        <StorefrontChrome
            tienda={tienda}
            config={config}
            homeTemplateSSR={homeTemplateSSR}
            anuncio={!plantilla?.headerPropio}
            sinHeader={!!plantilla?.headerPropio}
        >
            {/* Los estilos de plantilla (PLANTILLA_CSS) ya no se inyectan acá:
                los pone StorefrontChrome, que envuelve TODAS las vistas. Acá
                solo cubrían la portada, y por eso la ficha de producto
                dibujaba mal la segunda foto de las tarjetas. */}
            <style>{`
                @keyframes sfFadeIn   { from { opacity:0; transform:translateY(8px)  } to { opacity:1; transform:translateY(0) } }
                @keyframes sfDotPulse { 0%,100%{ opacity:1; transform:scale(1)  } 50%{ opacity:.4; transform:scale(.7) } }
                @keyframes sfFloat    { 0%,100%{ transform:translateY(0)   } 33%{ transform:translateY(-7px)  } 66%{ transform:translateY(-3px) } }
                @keyframes sfBadge    { 0%,100%{ transform:translateY(0)   } 50%{ transform:translateY(-8px) } }
                @keyframes sfMarquee  { from { transform:translateX(0) } to { transform:translateX(-50%) } }
                .sf-cat-scroll::-webkit-scrollbar { display:none }
                /* 28s -> 36s: pedido explícito, "un poquito más lenta" (con
                   captura del carrusel de categorías de la home). */
                .sf-marquee-track { display:flex; gap:8px; width:max-content; animation:sfMarquee 36s linear infinite; }
                .sf-marquee-track:hover { animation-play-state:paused; }
                .sf-marquee-wrap { position:relative; overflow:hidden; mask-image:linear-gradient(to right, transparent 0%, black 8%, black 92%, transparent 100%); -webkit-mask-image:linear-gradient(to right, transparent 0%, black 8%, black 92%, transparent 100%); }
                /* "Menos movimiento" del sistema: se frena. Acá además se
                   habilita el scroll a mano, a diferencia del cartel de
                   AnnouncementBar (que congelado se sigue leyendo entero):
                   una tira congelada se come las categorías/marcas que
                   quedaron fuera de pantalla, así que tiene que haber forma
                   de llegar a ellas sin la animación. */
                @media (prefers-reduced-motion: reduce) {
                    .sf-marquee-track { animation:none; }
                    .sf-marquee-wrap  { overflow-x:auto; }
                }

                /* ── Tira de marcas ── (Apariencia → "Marcas con las que
                   trabajás"). Gris y a color al pasar el mouse, como la
                   tienda de referencia del pedido.
                   El tratamiento gris vive adentro del media query de
                   hover:hover a propósito: en un celular no hay con qué
                   "pasar el mouse", así que dejarlo gris sería un logo peor
                   para siempre — ahí van a color de entrada. Mismo criterio
                   que los íconos flotantes de la ProductCard (globals.css).
                   Se mueven filter/opacity/color y NO el tamaño: el hover no
                   puede correr de lugar a los logos de al lado. */
                .sf-marcas { background:var(--color-surface); border-top:1px solid var(--color-border); border-bottom:1px solid var(--color-border); padding:30px 0 34px; margin-bottom:52px; }
                .sf-marcas-volanta { font-size:11px; font-weight:700; letter-spacing:0.14em; text-transform:uppercase; color:var(--color-muted); text-align:center; margin-bottom:22px; }
                .sf-marca { display:flex; align-items:center; justify-content:center; height:46px; padding:0 10px; flex-shrink:0; }
                .sf-marca-img { max-height:46px; max-width:150px; width:auto; object-fit:contain; display:block; transition:filter 260ms ease, opacity 260ms ease; }
                .sf-marca-txt { font-family:var(--font-heading, inherit); font-size:23px; font-weight:600; letter-spacing:0.06em; text-transform:uppercase; white-space:nowrap; color:var(--color-muted); transition:color 260ms ease; }
                @media (hover:hover) {
                    .sf-marca-img { filter:grayscale(1); opacity:0.55; }
                    .sf-marca:hover .sf-marca-img { filter:grayscale(0); opacity:1; }
                    .sf-marca:hover .sf-marca-txt { color:var(--color-primary); }
                }

                /* ── Estilos de la sección de categorías (Apariencia →
                   "Estilo de las categorías", ver SeccionCategorias) ──
                   Todos con altura de fila/tap >= 44px por la pauta de touch
                   target, y el hover moviendo color o la foto DENTRO de un
                   overflow:hidden — nunca la caja, para no correr el layout. */

                /* Índice: dos columnas de nombres grandes con filete y botón de acceso. */
                .sf-cat-indice { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); column-gap:40px; }
                .sf-cat-indice-row { display:flex; align-items:center; justify-content:space-between; gap:16px; width:100%; min-height:54px; padding:12px 2px; background:none; border:none; border-bottom:1px solid var(--color-border); cursor:pointer; font-family:inherit; text-align:left; transition:border-color 150ms; }
                .sf-cat-indice-row:hover { border-bottom-color:var(--color-text); }
                .sf-cat-indice-nombre { font-size:22px; font-weight:700; letter-spacing:-0.02em; color:var(--color-text); transition:color 150ms; }
                .sf-cat-indice-row:hover .sf-cat-indice-nombre { color:var(--color-primary); }
                .sf-cat-indice-btn { width:32px; height:32px; border-radius:50%; border:1px solid var(--color-border); background:var(--color-surface); color:var(--color-muted); display:grid; place-items:center; flex-shrink:0; transition:background 180ms cubic-bezier(0.16,1,0.3,1), border-color 180ms, color 180ms, transform 180ms; }
                .sf-cat-indice-row:hover .sf-cat-indice-btn { background:var(--color-primary); border-color:var(--color-primary); color:var(--color-on-primary,#fff); transform:translateX(3px); }
                @media(max-width:760px){
                    .sf-cat-indice { grid-template-columns:minmax(0,1fr); }
                    .sf-cat-indice-nombre { font-size:18px; }
                    .sf-cat-indice-btn { width:28px; height:28px; }
                }

                /* Etiquetas: una línea con scroll, solo el nombre. */
                .sf-cat-chips-wrap { overflow-x:auto; scrollbar-width:none; }
                .sf-cat-chips-wrap::-webkit-scrollbar { display:none }
                .sf-cat-chips { display:flex; gap:8px; width:max-content; min-width:100%; }
                .sf-cat-chip { flex-shrink:0; height:40px; padding:0 16px; border-radius:999px; border:1px solid var(--color-border); background:var(--color-bg); color:var(--color-text); font-size:13px; font-weight:500; font-family:inherit; cursor:pointer; transition:border-color 150ms, color 150ms; }
                .sf-cat-chip:hover { border-color:var(--color-primary); color:var(--color-primary); }
                @media(max-width:640px){ .sf-cat-chip { height:44px } }

                /* Mosaico: la primera 2x2, el resto 1x1. */
                .sf-cat-mosaico { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); grid-auto-rows:152px; gap:12px; }
                .sf-cat-tile { position:relative; overflow:hidden; border-radius:16px; border:none; padding:0; cursor:pointer; background:none; display:block; }
                .sf-cat-tile--grande { grid-column:span 2; grid-row:span 2; }
                .sf-cat-tile-foto { position:absolute; inset:0; background-size:cover; background-position:center; transition:transform 400ms ease; }
                .sf-cat-tile:hover .sf-cat-tile-foto { transform:scale(1.06); }
                .sf-cat-tile-velo { position:absolute; inset:0; background:linear-gradient(to top, rgba(15,23,42,0.72) 0%, rgba(15,23,42,0.18) 52%, transparent 78%); }
                .sf-cat-tile-texto { position:absolute; left:16px; right:16px; bottom:14px; display:flex; flex-direction:column; gap:2px; text-align:left; }
                .sf-cat-tile-nombre { color:#fff; font-weight:700; font-size:16px; letter-spacing:-0.01em; }
                .sf-cat-tile--grande .sf-cat-tile-nombre { font-size:22px; }
                @media(max-width:1024px){ .sf-cat-mosaico { grid-template-columns:repeat(2,minmax(0,1fr)); grid-auto-rows:132px } .sf-cat-tile--grande { grid-row:span 1 } }

                /* Tarjetas: grilla pareja, nombre debajo de la foto. */
                .sf-cat-tarjetas { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:16px; }
                .sf-cat-tarjeta { background:none; border:none; padding:0; cursor:pointer; text-align:left; display:flex; flex-direction:column; gap:2px; font-family:inherit; }
                .sf-cat-tarjeta-marco { display:block; width:100%; aspect-ratio:1/1; border-radius:12px; overflow:hidden; margin-bottom:8px; }
                .sf-cat-tarjeta-foto { display:block; width:100%; height:100%; background-size:cover; background-position:center; transition:transform 400ms ease; }
                .sf-cat-tarjeta:hover .sf-cat-tarjeta-foto { transform:scale(1.06); }
                .sf-cat-tarjeta-nombre { font-size:14px; font-weight:600; color:var(--color-text); transition:color 150ms; }
                .sf-cat-tarjeta:hover .sf-cat-tarjeta-nombre { color:var(--color-primary); }
                .sf-cat-tarjeta-count { font-size:11.5px; color:var(--color-muted); font-family:"Geist Mono",monospace; }
                @media(max-width:1024px){ .sf-cat-tarjetas { grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px } }
                @media(max-width:640px){ .sf-cat-tarjetas { grid-template-columns:repeat(2,minmax(0,1fr)) } }

                /* Círculos: medallones en fila con scroll, nombre debajo. */
                .sf-cat-circulos-wrap { overflow-x:auto; scrollbar-width:none; }
                .sf-cat-circulos-wrap::-webkit-scrollbar { display:none }
                .sf-cat-circulos { display:flex; gap:22px; width:max-content; min-width:100%; padding-top:2px; }
                .sf-cat-circulo { flex-shrink:0; width:92px; background:none; border:none; padding:0; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:8px; font-family:inherit; }
                .sf-cat-circulo > span:first-child { transition:transform 200ms ease; }
                .sf-cat-circulo:hover > span:first-child { transform:scale(1.05); }
                .sf-cat-circulo-nombre { font-size:12.5px; font-weight:500; color:var(--color-body); text-align:center; line-height:1.25; }
                .sf-cat-circulo:hover .sf-cat-circulo-nombre { color:var(--color-primary); }

                @media (prefers-reduced-motion: reduce) {
                    .sf-cat-tile:hover .sf-cat-tile-foto,
                    .sf-cat-tarjeta:hover .sf-cat-tarjeta-foto,
                    .sf-cat-circulo:hover > span:first-child { transform:none; }
                }

                /* Contenedor base — 1440 (antes 1280): pedido explícito de
                   que las cards de los estantes (4 por fila, ver el
                   comentario de .sf-g4 más abajo) se vean grandes SIN
                   perder la fila de a 4 — con 1280 quedaban en ~292px cada
                   una; a 1440 quedan en ~330px, más grande que las de 3
                   columnas que se habían probado antes. Todo lo que cuelga
                   de esta clase (estantes, categorías, stats) crece parejo;
                   el hero (.sf-hero-grid/.sf-hero-inner de abajo) tiene su
                   propio max-width por separado — se lo sube igual acá
                   abajo para que no quede más angosto que el resto del
                   home. */
                .sf-w  { max-width:1440px; margin:0 auto; padding:0 32px }
                /* Grillas de productos — columnas según "Grilla de
                   productos" de Apariencia (columnasEstante, arriba). Antes
                   quedaban SIEMPRE en 4, fijo, sin leer esa config
                   (reportado: "solo funciona la de 4 columnas... para
                   apariencia básica"). El bug que había llevado a fijarlo en
                   4 en primer lugar —con 3 columnas el 4to producto de cada
                   estante quedaba huérfano, solo en su propia fila, porque
                   los .slice(n, n+4) de arriba siempre cortaban de a 4— ya
                   no aplica: porEstante corta de a 3 cuando la grilla
                   elegida es de 3 columnas, así que no sobra ninguno. El
                   catálogo y la categoría (Catalogo.tsx/Categoria.tsx) usan
                   el mismo helper (columnasDeGrilla, lib/storefront/utils.ts). */
                .sf-g4 { display:grid; grid-template-columns:${columnasEstante}; gap:16px }
                /* Estantes en modo "Lista": una columna, tarjetas
                   horizontales (mismo ProductCard layout="list" que ya usan
                   Catalogo.tsx/Categoria.tsx). */
                .sf-g4-lista { display:flex; flex-direction:column; gap:12px }
                /* Vidriera: "fotos pegadas entre sí ocupando todo el ancho" —
                   sin gap entre cards (ver skill plantillas-home, descripción
                   de Vidriera). Las cards en sí no pierden su radio propio acá
                   (ProductCard es compartido con catálogo/búsqueda, tocar su
                   estilo interno queda fuera de esta pasada) — esto sí ya
                   cierra la mayor parte de la diferencia visual. */
                .sf-g4-vidriera { gap:0 !important; }
                /* Hero de la plantilla Vidriera: título editorial enorme
                   (132px desktop / 62px mobile), tal cual el mock (Carrusel
                   en panel/avanzado/plantillas/piezas.tsx). */
                .sf-hero-title-vid { font-size: 132px; line-height: 0.88; font-weight: 800; letter-spacing: -0.045em; }
                @media(max-width:640px){ .sf-hero-title-vid { font-size: 62px; } }
                /* Grid hero */
                .sf-hero-grid { display:grid; grid-template-columns:1fr 400px; gap:40px; align-items:center; max-width:1440px; margin:0 auto; padding:0 48px }
                /* Ocupa bastante espacio en el primer momento — pedido
                   explícito del dueño, con una tienda de referencia (hero
                   grande, header más alto). El mínimo es "piso" para pantallas
                   bajas: en la mayoría el hero termina más alto todavía por el
                   propio contenido (título/imagen), esto solo evita que se vea
                   chico en desktop. */
                /* width:100% es obligatorio ahora que la caja de fondo del
                   slide es un flex column: con margin:0 auto (para centrar el
                   contenido) el ancho automatico pasa a ser "lo que mide el
                   contenido" en vez del ancho del slide, y el bloque quedaba
                   angosto y corrido a la izquierda. */
                /* El piso ahora sigue a la pantalla: el hero ocupa el alto visible
                   menos ~120px de anuncio + header, así el carrusel de categorías
                   queda debajo del pliegue en vez de asomar (pedido del dueño). El
                   px de antes queda como mínimo para pantallas bajas. svh: en el
                   celular no cuenta la barra del navegador. */
                .sf-hero-inner { min-height:max(680px, calc(100vh - 120px)); min-height:max(680px, calc(100svh - 120px)); padding-top:88px; padding-bottom:88px; width:100% }
                /* Grid envíos / beneficios */
                .sf-2col { display:grid; grid-template-columns:1.1fr 1fr; gap:18px }

                /* ══ Banner parallax ══ — fondo fijo (background-attachment:
                   fixed) mientras el resto de la página se desplaza; la URL
                   de la imagen va inline (es propia de cada tienda), acá solo
                   lo que es igual para todas. */
                /* margin-bottom: sin esto la sección siguiente (Lanzamientos,
                   con solo paddingBottom, sin paddingTop propio — mismo
                   criterio que Nuevos ingresos/Más vendidos) quedaba pegada
                   contra el borde de la foto (bug real, reportado con
                   captura). */
                .sf-parallax { position:relative; min-height:440px; margin-bottom:56px; display:flex; align-items:center; overflow:hidden; background-size:cover; background-position:center; background-attachment:fixed; }
                .sf-parallax-title { font-size:40px; font-weight:800; letter-spacing:-0.02em; line-height:1.12; color:#fff; margin:0 0 14px; text-shadow:0 2px 16px rgba(0,0,0,0.35); }
                .sf-parallax-sub   { font-size:16px; color:rgba(255,255,255,0.90); line-height:1.6; margin:0 0 26px; max-width:440px; }
                /* iOS Safari ignora background-attachment: fixed (y en Android
                   es poco fiable), así que en celular el efecto se hace de otra
                   forma: una capa position:fixed del tamaño de la pantalla con
                   la foto, y la sección la recorta con clip-path — se ve solo
                   la franja que cae dentro del banner y la foto "queda quieta"
                   mientras la página pasa. Sin JS, lo anima el compositor. La
                   URL llega por la variable --sf-par-img (inline, propia de
                   cada tienda). Con prefers-reduced-motion se queda estático. */
                @media(max-width:640px){
                    .sf-parallax { background-attachment:scroll; }
                    @media (prefers-reduced-motion: no-preference) {
                        .sf-parallax { background-image:none !important; clip-path:inset(0); }
                        .sf-parallax::before { content:''; position:fixed; top:0; left:0; width:100%; height:100vh; height:100lvh; background:var(--sf-par-img) center/cover no-repeat; z-index:0; pointer-events:none; }
                    }
                }
                @media (prefers-reduced-motion: reduce) { .sf-parallax { background-attachment:scroll; } }

                /* ── Tablet (≤1024px) ── */
                @media(max-width:1024px){
                    .sf-w         { padding:0 24px }
                    .sf-g4        { grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px }
                    .sf-hero-grid { grid-template-columns:1fr; padding:0 32px }
                    .sf-hero-inner { min-height:max(520px, calc(100vh - 120px)); min-height:max(520px, calc(100svh - 120px)); padding-top:64px; padding-bottom:64px }
                    .sf-hero-card { display:none }
                    .sf-2col      { grid-template-columns:1fr }
                    .sf-parallax  { min-height:380px; margin-bottom:44px; }
                    .sf-parallax-title { font-size:32px; }
                }
                /* ── Mobile (≤640px) ── */
                @media(max-width:640px){
                    .sf-w          { padding:0 16px }
                    .sf-g4         { gap:10px }
                    .sf-marcas     { padding:22px 0 24px; margin-bottom:32px }
                    .sf-marcas-volanta { margin-bottom:16px }
                    .sf-marca      { height:36px; padding:0 6px }
                    .sf-marca-img  { max-height:36px; max-width:104px }
                    .sf-marca-txt  { font-size:18px }
                    .sf-hero-grid  { padding:0 20px }
                    .sf-hero-inner { min-height:max(420px, calc(100vh - 120px)); min-height:max(420px, calc(100svh - 120px)); padding-top:40px; padding-bottom:40px }
                    /* Bajan de "centradas a media altura" (donde el texto
                       las tapa, ver el comentario en HeroCarousel) al
                       renglón de abajo, a la altura de los dots — mismo
                       left/right:14 de siempre, solo cambia el eje
                       vertical. !important porque top/transform vienen
                       inline desde arrowStyle() (Inicio.tsx), más
                       específico que esta clase. */
                    .sf-hero-arrow-left, .sf-hero-arrow-right { top:auto !important; bottom:14px !important; transform:none !important; }
                    /* Grilla de 2×2 en vez de renglones sueltos alineados a
                       la izquierda (pedido 29/09): valor arriba, leyenda
                       abajo, centrados y con filetes — mismo criterio que
                       las plantillas avanzadas en celular. Si hay una
                       cantidad impar, el último ocupa el ancho entero. */
                    .sf-stats-wrap { padding:0 !important }
                    .sf-stats-row  { display:grid !important; grid-template-columns:repeat(2,minmax(0,1fr)); width:100% }
                    .sf-stats-cell { display:block !important }
                    .sf-stats-cell:nth-child(even) { border-left:1px solid var(--color-border) }
                    .sf-stats-cell:nth-child(n+3)  { border-top:1px solid var(--color-border) }
                    .sf-stats-cell:last-child:nth-child(odd) { grid-column:1 / -1 }
                    .sf-stats-div  { display:none !important }
                    .sf-stats-item { flex-direction:column; align-items:center !important; text-align:center; gap:2px !important; padding:12px 8px !important }
                    .sf-parallax   { min-height:320px; margin-bottom:32px; }
                    .sf-parallax-title { font-size:26px; }
                    .sf-parallax-sub   { font-size:14px; }
                }
            `}</style>

            {/* ══ HERO ══ — las plantillas con `heroPropio` (Escaparate) dibujan
                el suyo adentro de `PlantillaHome`, con estos mismos slides
                (ver plantillaReal.ts): el HeroCarousel genérico solo sabe
                dibujar UN slide rotando a pantalla completa, no dos campañas
                partidas — dibujar los dos sería un hero duplicado. */}
            {heroSlides.length > 0 && !plantilla?.heroPropio && <HeroCarousel slides={heroSlides} go={go} vidriera={plantilla?.heroGrande ?? false} primario={plantilla ? null : config?.appearance?.colorPrimary} />}

            {/* ══ CUERPO ══
                Con plantilla elegida lo dibuja el render compartido con el
                preview del panel (mismo componente, datos reales): barra de
                confianza, destacados, categorías, más vendidos, cupón y
                WhatsApp, en el orden y con la forma que define la plantilla.
                Sin plantilla, el home clásico de Órbita de acá abajo. */}
            {plantilla ? (
                <PlantillaHome
                    p={plantillaReal({
                        base: plantilla,
                        productos,
                        destacados,
                        masVendidos,
                        categorias: catsVisual,
                        stats: (config?.appearance?.showStatsBar ?? true) ? stats : [],
                        cupon: config?.appearance?.homeTemplateData?.cupon ?? null,
                        heroSlides: heroSlidesPropios,
                        transferPct,
                        // Para el pie: la raiz de la tienda (enlaces que
                        // navegan) y el contacto real (redes y horario).
                        baseUrl: base,
                        contacto: config?.contact,
                        // El pie es obligatorio (lleva los legales): ya no se apaga desde Apariencia.
                        mostrarPie: true,
                        marca: tienda.nombre,
                        tagline: config?.appearance?.tagline ?? undefined,
                        secciones: config?.appearance?.homeTemplateData?.secciones ?? undefined,
                        // Lo de Apariencia: interruptores, anuncio, parallax,
                        // marcas, y los estantes con lo que dice su nombre.
                        apariencia: config?.appearance,
                        nuevos: productos,
                        recomendados: todosRecomendados,
                        topVentas: todosTopVentas,
                        hayWhatsapp: !!tienda.wpp,
                    })}
                    movil={movil}
                    // `soloCuerpo` recorta header, hero y pie de la maqueta
                    // porque los pone la tienda real. Las plantillas con
                    // `headerPropio` son al revés: su navbar, su hero y su pie
                    // SON el diseño (ver tipos.ts), así que se dibujan enteras
                    // y el chrome se corre — ver `sinHeader` más arriba.
                    soloCuerpo={!plantilla.headerPropio}
                    acciones={{
                        irAInicio: () => go('/'),
                        irACatalogo: () => go('/catalogo'),
                        irACategoria: (s) => go(`/catalogo?cat=${encodeURIComponent(s)}`),
                        irAProducto: (s) => go(`/producto/${s}`),
                        // Con el interruptor de WhatsApp apagado no hay a
                        // quién escribirle: los botones de la plantilla que
                        // abren el chat no se dibujan.
                        abrirWhatsapp: tienda.wpp && config?.appearance?.showWhatsapp !== false ? () => openWpp(tienda.wpp, config?.appearance?.whatsappText ?? undefined) : undefined,
                        irALink: irACtaParallax,
                        // Arrepentimiento/devolucion: el pie normal de Orbita
                        // lo muestra por obligacion legal, asi que el pie de
                        // la plantilla tiene que poder abrirlo igual, sin
                        // depender del interruptor de devoluciones.
                        abrirDevolucion: () => setDevolucionAbierta(true),
                        // Los tres huecos interactivos del navbar de la
                        // plantilla: cuenta+carrito, buscador y navegación.
                        // La maqueta pone la forma y el tema; esto, el
                        // comportamiento real.
                        renderAcciones: ({ movil: m }) => (
                            <AccionesPlantilla
                                t={plantilla.tema}
                                movil={m}
                                esVidriera={config?.business?.mode === 'SHOWCASE'}
                            />
                        ),
                        // "Barra de búsqueda" apagada: null, y no `undefined`
                        // — sin la función, el header dibuja el buscador de
                        // muestra de la vitrina, que no busca nada.
                        renderBuscador: ({ placeholder }) => (config?.appearance?.showSearch ?? true) ? <BuscadorPlantilla t={plantilla.tema} placeholder={placeholder || undefined} /> : null,
                        // La cuenta regresiva de la portada y su fila de
                        // productos en oferta: los mismos dos componentes
                        // del home clásico. Sin countdown activo no dibujan
                        // nada.
                        renderOferta: () => slug ? (
                            <>
                                <CountdownBanner slug={slug} lugar="HOME" />
                                <CountdownOfertaSection
                                    slug={slug}
                                    badges={{ showNew: config?.appearance?.showNewBadge, showOffer: config?.appearance?.showOfferBadge, showLowStock: config?.appearance?.showLowStock }}
                                />
                            </>
                        ) : null,
                        // "Video en tu tienda": el mismo componente del
                        // home clásico. Sin ningún link válido devuelve null
                        // y el bloque de la plantilla no se dibuja.
                        renderVideo: () => (config?.appearance?.showVideo ?? false) ? (
                            <SeccionVideos
                                titulo={tituloVideo}
                                subtitulo={subtituloVideo}
                                layout={config?.appearance?.videoLayout}
                                videos={config?.appearance?.videos}
                                videoUrlLegado={config?.appearance?.videoUrl}
                                go={go}
                            />
                        ) : null,
                        // "Estilo de header" de Apariencia: con plantilla
                        // activa antes se ignoraba del todo.
                        navLayout: (config?.appearance?.headerLayout ?? undefined) as 'full' | 'standard' | 'centered' | 'minimal' | undefined,
                        nav: navRealDe(config?.appearance?.headerLinks).map(l => ({
                            label: l.label,
                            onClick: () => go(l.path),
                        })),
                        // La tarjeta real, no la maqueta del panel: la
                        // plantilla pone la grilla (altos, a sangre) y acá
                        // adentro va el carrito/variantes/modo vidriera de
                        // verdad.
                        // `opts` viene de la plantilla (a sangre o no, y el
                        // alto de foto de esa fila): la tarjeta real se dibuja
                        // con el tema de la plantilla y con ESA forma, en vez
                        // de quedar siempre con el look por defecto de Órbita
                        // adentro de una grilla pensada para otra cosa.
                        renderProducto: (x, _i, opts) => {
                            // En todos los estantes: Recomendados y Top
                            // ventas vienen de pedidos aparte y pueden traer
                            // un producto que no está entre los últimos 16.
                            const real = [productos, destacados, todosRecomendados, todosTopVentas]
                                .map(lista => lista.find(pr => pr.id === x.slug)).find(Boolean)
                            return real ? (
                                <ProductCard
                                    producto={real}
                                    mode={config?.business?.mode === 'SHOWCASE' ? 'SHOWCASE' : 'FULL'}
                                    tema={plantilla.tema}
                                    sangre={opts.sangre}
                                    alto={opts.alto}
                                    transferPct={transferPct}
                                />
                            ) : null
                        },
                    }}
                />
            ) : (
            <>
            {/* ══ COUNTDOWN (paquete Avanzado) ══ — solo la variante de portada.
                La de "todas las páginas" la dibuja StorefrontChrome debajo del
                header; el componente descarta la que no corresponde al
                `placement` guardado, así que acá no hay nada que decidir.
                Si no hay countdown activo no renderiza nada y esta sección
                simplemente no existe, igual que antes. */}
            {slug && <CountdownBanner slug={slug} lugar="HOME" />}

            {/* ══ STATS BAR ══ */}
            {(config?.appearance?.showStatsBar ?? true) && stats.length > 0 && (
                    <div data-ap-sec="stats" className="sf-stats-wrap" style={{ background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)', padding: '12px 0' }}>
                        <div className="sf-w" style={{ display: 'flex', justifyContent: 'center' }}>
                            <div className="sf-stats-row" style={{ display: 'flex', alignItems: 'center' }}>
                                {stats.map((s, i, arr) => (
                                    <span key={s.id} className="sf-stats-cell" style={{ display: 'inline-flex', alignItems: 'center' }}>
                                        <span className="sf-stats-item" style={{ padding: '0 24px', display: 'flex', alignItems: 'baseline', gap: 5 }}>
                                            <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-primary)', fontFamily: '"Geist Mono", monospace' }}>{s.value}</span>
                                            <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-body)' }}>{s.label}</span>
                                        </span>
                                        {i < arr.length - 1 && <span className="sf-stats-div" style={{ width: 1, height: 14, background: 'var(--color-border)', flexShrink: 0 }} />}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
            )}

            {/* ══ CATEGORÍAS ══ */}
            {catsVisual.length > 0 && (config?.appearance?.showCategoriesSection ?? true) && (
                <SeccionCategorias cats={catsVisual} go={go} estilo={config?.appearance?.categoryLayout} categoryIds={config?.appearance?.categoryIds} />
            )}

            {/* ══ OFERTA CON CUENTA REGRESIVA (paquete Avanzado) ══ — el
                cartel con el reloj y, al lado, los productos que están en
                oferta de verdad. Va ARRIBA de Destacados a propósito: es lo
                único de la portada que se vence, y abajo de tres secciones de
                catálogo la urgencia no se ve. Sin countdown con descuento (el
                caso de casi todas las tiendas) no dibuja nada. */}
            {slug && (
                <CountdownOfertaSection
                    slug={slug}
                    badges={{ showNew: config?.appearance?.showNewBadge, showOffer: config?.appearance?.showOfferBadge, showLowStock: config?.appearance?.showLowStock }}
                />
            )}

            {/* ══ ESTANTES ══ — ver "Estantes de productos" arriba. */}
            {(ap?.showFeaturedSection ?? true) && destacados.length > 0 && (
                <section data-ap-sec="estante-destacados" className="sf-w" style={{ paddingTop: 36, paddingBottom: 36 }}>
                    <SectionHead color="#EF4444" eyebrow="Destacados" titulo="Productos destacados" onVer={() => go('/catalogo')} />
                    <EstanteProductos productos={destacados} modoLista={modoListaEstante} mode={config?.business?.mode === 'SHOWCASE' ? 'SHOWCASE' : 'FULL'} transferPct={transferPct} />
                </section>
            )}

            {(ap?.showNewArrivalsSection ?? true) && nuevosIngresos.length > 0 && (
                <section data-ap-sec="estante-nuevos" className="sf-w" style={{ paddingBottom: 36 }}>
                    <SectionHead color="#10B981" eyebrow="Nuevos ingresos" titulo="Recién llegados" onVer={() => go('/catalogo')} />
                    <EstanteProductos productos={nuevosIngresos} modoLista={modoListaEstante} mode={config?.business?.mode === 'SHOWCASE' ? 'SHOWCASE' : 'FULL'} transferPct={transferPct} />
                </section>
            )}

            {(ap?.showRecommendedSection ?? true) && estanteRecomendados.length > 0 && (
                <section data-ap-sec="estante-recomendados" className="sf-w" style={{ paddingBottom: 36 }}>
                    <SectionHead color="var(--color-primary)" eyebrow="Recomendados" titulo="Recomendados para vos" onVer={() => go('/catalogo')} />
                    <EstanteProductos productos={estanteRecomendados} modoLista={modoListaEstante} mode={config?.business?.mode === 'SHOWCASE' ? 'SHOWCASE' : 'FULL'} transferPct={transferPct} />
                </section>
            )}

            {(ap?.showBestSellersSection ?? true) && estanteTopVentas.length > 0 && (
                <section data-ap-sec="estante-topventas" className="sf-w" style={{ paddingBottom: 36 }}>
                    <SectionHead color="#F59E0B" eyebrow="Top ventas" titulo="Más vendidos" onVer={() => go('/catalogo?sort=bestselling')} />
                    <EstanteProductos productos={estanteTopVentas} modoLista={modoListaEstante} mode={config?.business?.mode === 'SHOWCASE' ? 'SHOWCASE' : 'FULL'} transferPct={transferPct} verTodos={estanteTopVentas.length < porEstante ? () => go('/catalogo?sort=bestselling') : undefined} />
                </section>
            )}

            {/* ══ BANNER PARALLAX ══ — imagen de fondo fija durante el scroll,
                con título/bajada/botón encima. Apagado por default
                (showParallaxBanner false) y solo se dibuja con una imagen
                cargada: sin eso sería un bloque vacío. Editable desde
                Configuración → Apariencia → "Banner con efecto parallax".
                Pedido explícito del dueño, con una tienda de referencia
                (fondo fijo, texto y CTA encima, el resto de la página
                sigue el scroll normal). */}
            {(config?.appearance?.showParallaxBanner ?? false) && config?.appearance?.parallaxImageUrl && (
                <section data-ap-sec="parallax" className="sf-parallax" style={{ backgroundImage: `url(${config.appearance.parallaxImageUrl})`, ['--sf-par-img' as string]: `url(${config.appearance.parallaxImageUrl})` }}>
                    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(15,23,42,0.62) 0%, rgba(15,23,42,0.30) 55%, rgba(15,23,42,0.10) 100%)' }} />
                    <div className="sf-w" style={{ position: 'relative', zIndex: 1, width: '100%' }}>
                        <div style={{ maxWidth: 520, padding: '56px 0' }}>
                            {config.appearance.parallaxTitle && <h2 className="sf-parallax-title">{config.appearance.parallaxTitle}</h2>}
                            {config.appearance.parallaxSubtitle && <p className="sf-parallax-sub">{config.appearance.parallaxSubtitle}</p>}
                            <button
                                className="ds-hover"
                                onClick={() => irACtaParallax(config.appearance?.parallaxCtaLink)}
                                style={{ height: 48, padding: '0 26px', borderRadius: 8, background: 'var(--color-primary)', color: 'var(--color-on-primary)', border: 'none', fontSize: 14, fontWeight: 700, cursor: 'pointer', transition: 'background 150ms, color 150ms' }}
                            >
                                {config.appearance.parallaxCtaText || 'Ver más'}
                            </button>
                        </div>
                    </div>
                </section>
            )}

            {/* ══ TIRA DE MARCAS ══ — "Trabajamos con las mejores marcas":
                los logos en gris, a color al pasar el mouse (ver el CSS de
                .sf-marca arriba). Editable en Apariencia → "Marcas con las
                que trabajás".
                Mismo gate que el parallax: no alcanza con el toggle, tiene
                que haber al menos una marca cargada — si no sería una franja
                con un título y nada abajo.
                Va acá abajo, cerca del pie, y no debajo del hero: la barra de
                stats ya ocupa ese lugar (el de "señal de confianza apenas
                entrás") y dos franjas seguidas compitiendo se anulan. */}
            {(config?.appearance?.showBrands ?? false) && marcas.length > 0 && (
                <section data-ap-sec="marcas" className="sf-marcas">
                    {tituloMarcas && <div className="sf-marcas-volanta">{tituloMarcas}</div>}
                    {marcasEnMarquee ? (
                        // Un poco más lenta que la de categorías (36s): estas
                        // no se tocan, se leen al pasar — y son menos ítems,
                        // así que a la misma velocidad se sentía apurada.
                        <MarqueeLoop items={marcas} gap={26} duracion={48} render={(m, key) => <MarcaItem key={key} m={m} />} />
                    ) : (
                        // Pocas marcas: quietas y centradas. Un loop de tres
                        // logos es un movimiento que no aporta nada.
                        <div className="sf-w" style={{ display: 'flex', gap: 26, flexWrap: 'wrap', justifyContent: 'center' }}>
                            {marcas.map(m => <MarcaItem key={m.id} m={m} />)}
                        </div>
                    )}
                </section>
            )}

            {/* ══ VIDEO ══ — uno o varios videos del negocio, después de la
                tira de marcas y antes del pie (pedido explícito del dueño:
                "después del efecto parallax, antes del footer"), en el
                diseño elegido en Apariencia → "Video en tu tienda". Sin
                ningún link válido no dibuja nada. */}
            {(config?.appearance?.showVideo ?? false) && (
                <div data-ap-sec="video">
                    <SeccionVideos
                        titulo={tituloVideo}
                        subtitulo={subtituloVideo}
                        layout={config?.appearance?.videoLayout}
                        videos={config?.appearance?.videos}
                        videoUrlLegado={config?.appearance?.videoUrl}
                        go={go}
                    />
                </div>
            )}

            {/* ══ BANNER WHATSAPP ══ — diseño elegido en Apariencia (ver
                WhatsappBanner.tsx y WHATSAPP_LAYOUTS en apariencia.mock.ts).
                El gate (toggle + número real cargado) sigue acá, como en
                cualquier otra sección; el componente decide el resto. */}
            {/* Tienda demo: el banner invita a tener la tienda propia y le
                escribe a Órbita (ver lib/demo/whatsapp.ts). Por slug y no por
                window, así sale igual en el render del servidor. */}
            {esSlugDemo(config?.business?.subdomain) ? (DEMO_WHATSAPP && (
                <WhatsappBanner
                    layout="clasico"
                    wpp={DEMO_WHATSAPP}
                    message={MENSAJE_WHATSAPP_DEMO}
                    textos={TEXTOS_WHATSAPP_DEMO}
                />
            )) : config?.appearance?.showWhatsapp !== false && tienda.wpp && (
                <div data-ap-sec="whatsapp">
                    <WhatsappBanner
                        layout={config?.appearance?.whatsappLayout}
                        wpp={tienda.wpp}
                        message={config?.appearance?.whatsappText}
                        scheduleText={config?.contact?.scheduleText}
                    />
                </div>
            )}
            </>
            )}

            {/* Las plantillas con `piePropio` ya dibujaron el suyo adentro de
                PlantillaHome (es parte de su diseño: columnas, tipografía y
                cierre propios). Sin esto quedaban dos pies, uno abajo del otro. */}
            {!plantilla?.piePropio && (
                <StorefrontFooter tienda={tienda} slug={slug} logoUrl={config?.appearance?.logoUrl} contact={config?.contact} showSocial={config?.appearance?.showSocialFooter ?? true} />
            )}
            {/* El pie de la plantilla dibuja el boton, pero el modal en si lo
                monta esta pagina: dentro de PlantillaHome no hay a donde. */}
            {plantilla?.piePropio && (
                <ReturnRequestModal isOpen={devolucionAbierta} onClose={() => setDevolucionAbierta(false)} slug={slug} tienda={tienda} />
            )}
      <FloatingWhatsapp wpp={tienda.wpp} visible={!!config?.appearance?.showWhatsapp && !!tienda.wpp} message={config?.appearance?.whatsappText} />

            {(reclamo || (modalJuego && elegibles.length > 0)) && (() => {
                // Resuelve QUÉ va adentro del modal en este render: la vuelta
                // de Google manda directo a reclamar; si no, o hay un solo
                // juego elegible (entra derecho) o ya se eligió uno del
                // picker — sin ninguna de las dos, se muestra el picker.
                const tipoMostrado = reclamo ? reclamo.tipo : (juegoElegido ?? (elegibles.length === 1 ? elegibles[0].type : null))
                const mostrarPicker = !reclamo && !tipoMostrado
                const juegoMostrado = juegosActivos.find(g => g.type === tipoMostrado)
                return (
                    <ModalJuego
                        tema={mostrarPicker ? null : juegoMostrado?.theme}
                        presentacion={juegoMostrado?.presentation}
                        titulo={reclamo ? 'Reclamá tu premio' : mostrarPicker ? '¡Jugá y ganá un descuento!' : (elegibles.find(g => g.type === tipoMostrado)?.name || TEMAS[tipoMostrado ?? '']?.titulo || 'Juego con premio')}
                        onVolver={!reclamo && juegoElegido ? () => setJuegoElegido(null) : undefined}
                        onCerrar={cerrarModal}
                    >
                        {mostrarPicker ? (
                            <PickerJuegos juegos={elegibles} onElegir={setJuegoElegido} />
                        ) : (
                            <JuegoInline slug={slug} tipo={tipoMostrado!} nombreTienda={tienda.nombre} sessionIdReclamo={reclamo?.sessionId} tema={juegoMostrado?.theme} />
                        )}
                    </ModalJuego>
                )
            })()}

            {/* Modal de anuncios (paquete Avanzado, RBT-675) — mismo "marco"
                que el modal de juegos (backdrop + cierra solo con la X),
                sin URL propia. La condición de arriba ya evita que se
                muestre mientras el modal de juegos está en pantalla, este
                chequeo acá es defensivo, por si algo cambia el orden. */}
            {modalPromo && promoActivo && !modalJuego && !reclamo && (
                promoActivo.format ? (
                    <AnuncioPromo
                        anuncio={promoActivo}
                        formato={promoActivo.format}
                        diseno={promoActivo.design}
                        onCerrar={cerrarModalPromo}
                        onCta={() => { cerrarModalPromo(); irACtaDe(promoActivo, go) }}
                    />
                ) : (
                    <ModalJuego titulo={promoActivo.title} onCerrar={cerrarModalPromo}>
                        <PromoModalContenido promo={promoActivo} go={go} />
                    </ModalJuego>
                )
            )}

            {!enDemo && !hayModalAbierto && (jugables.length > 0 || promoActivo) && (
                <MenuPromociones
                    juegos={jugables}
                    anuncios={promoActivo ? [promoActivo] : []}
                    onJugar={reabrirJuego}
                    onAnuncio={() => setModalPromo(true)}
                />
            )}
            {enDemo && (
                <MenuDemoTienda slug={slug} juegos={juegosActivos} onJugar={abrirJuegoDemo} onAnuncio={a => { setJuegoDemo(null); setAnuncioDemo(a) }} />
            )}
            {juegoDemo && (
                <ModalJuego
                    tema={juegoDemo.juego.theme}
                    presentacion={juegoDemo.juego.presentation}
                    titulo={juegoDemo.juego.name || TEMAS[juegoDemo.juego.type]?.titulo || 'Juego con premio'}
                    onCerrar={() => setJuegoDemo(null)}
                >
                    <JuegoInline key={juegoDemo.vez} slug={slug} tipo={juegoDemo.juego.type} nombreTienda={tienda.nombre} tema={juegoDemo.juego.theme} />
                </ModalJuego>
            )}
            {anuncioDemo && (
                anuncioDemo.format ? (
                    <AnuncioPromo
                        anuncio={anuncioDemo}
                        formato={anuncioDemo.format}
                        diseno={anuncioDemo.design}
                        onCerrar={() => setAnuncioDemo(null)}
                        onCta={() => { setAnuncioDemo(null); irACtaDe(anuncioDemo, go) }}
                    />
                ) : (
                    <ModalJuego titulo={anuncioDemo.title} onCerrar={() => setAnuncioDemo(null)}>
                        <PromoModalContenido promo={anuncioDemo} go={go} />
                    </ModalJuego>
                )
            )}
        </StorefrontChrome>
        </>
    )
}

// ─── Modal de "hay un juego con premio" (primera visita) ───────────────────────
// Convención visual del storefront (no es el Modal del panel): overlay fijo +
// card centrada — mismo patrón que VariantPickerModal.tsx, salvo que acá el
// backdrop NO cierra al click: pedido explícito del dueño, cerrar es una
// decisión que solo puede tomarse con la X (ver cerrarModal en Inicio()).
// Es solo el "marco" (backdrop + card + título + X) — el contenido (picker o
// el juego en sí, vía JuegoInline) lo decide quien lo usa. Sin esto no hay
// URL propia para el juego (pedido explícito del dueño 2026-08-27): todo el
// flujo — elegir, jugar y reclamar — pasa DENTRO de este mismo modal.
// El mismo marco se reusa para el modal de anuncios (RBT-675, ver
// PromoModalContenido más abajo) — el dueño ya adelantó que el criterio de
// UX ("sin URL propia, todo en un modal") aplica igual ahí.
// El marco vive en promos/MarcoJuego.tsx: la vista previa del panel usa el mismo.

// ─── Selector de juego (solo cuando hay más de uno elegible a la vez) ──────────
function PickerJuegos({ juegos, onElegir }: { juegos: ActiveGame[]; onElegir: (tipo: string) => void }) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p style={{ fontSize: 13, color: 'var(--color-muted)', margin: '0 0 4px' }}>Elegí uno y jugá — cada juego se juega una sola vez.</p>
            {juegos.map(j => {
                const tema = TEMAS[j.type] ?? TEMAS.HOOP
                return (
                    <button
                        key={j.type}
                        onClick={() => onElegir(j.type)}
                        style={{
                            display: 'flex', alignItems: 'center', gap: 14, padding: '12px 14px', borderRadius: 12,
                            background: 'var(--color-surface)', border: '1px solid var(--color-border)',
                            cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', width: '100%',
                        }}
                    >
                        <div style={{ width: 36, height: 36, borderRadius: 9, flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--color-primary-bg)' }}>
                            <tema.Icon size={17} strokeWidth={1.8} color="var(--color-primary)" />
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--color-text)' }}>{j.name || tema.titulo}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--color-muted)', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tema.instrucciones}</div>
                        </div>
                        <ArrowRight size={15} strokeWidth={2} color="var(--color-muted)" style={{ flexShrink: 0 }} />
                    </button>
                )
            })}
        </div>
    )
}

// ─── Contenido del modal de anuncios (RBT-675) ─────────────────────────────────
// Texto libre a propósito — no se ata a ningún Discount/Cupón real (el
// motor no tiene "2x1" implementado, ver discount-engine.ts en el backend).
// El botón "Copiar" es el mismo patrón (navigator.clipboard + 2s de aviso)
// que ya usa JuegoInline.tsx para el código del premio de un juego.
// El botón del anuncio solo lleva a rutas de ESTA tienda: la API ya descarta
// los links externos (hallazgo ctalink-externo), y acá tampoco se sigue uno por
// si ese filtro se afloja. go() viene atado al slug de la tienda.
function irACtaDe(promo: ActivePromoModal, go: (path: string) => void) {
    const link = promo.ctaLink?.trim()
    if (!link || /^[a-z][a-z0-9+.-]*:/i.test(link) || link.startsWith('//')) { go('/catalogo'); return }
    go(link.startsWith('/') ? link : `/${link}`)
}

function PromoModalContenido({ promo, go }: { promo: ActivePromoModal; go: (path: string) => void }) {
    const [copiado, setCopiado] = useState(false)

    function copiarCodigo(codigo: string) {
        navigator.clipboard.writeText(codigo).catch(() => {})
        setCopiado(true)
        setTimeout(() => setCopiado(false), 2000)
    }

    const irACta = () => irACtaDe(promo, go)

    return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center', padding: '8px 4px 4px' }}>
            {promo.badge && (
                <span style={{
                    display: 'inline-flex', alignItems: 'center', height: 26, padding: '0 13px', borderRadius: 999,
                    background: 'var(--color-primary)', color: '#fff', fontSize: 12.5, fontWeight: 800, letterSpacing: '0.03em',
                }}>
                    {promo.badge}
                </span>
            )}
            {promo.message && (
                <p style={{ fontSize: 14, color: 'var(--color-muted)', lineHeight: 1.6, margin: 0, maxWidth: 420 }}>{promo.message}</p>
            )}
            {promo.code && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 9px 9px 16px', borderRadius: 10, border: '1.5px dashed var(--color-border-strong)', background: 'var(--color-surface)' }}>
                    <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace', letterSpacing: '0.04em' }}>{promo.code}</span>
                    <button onClick={() => copiarCodigo(promo.code!)} style={{ height: 32, padding: '0 11px', borderRadius: 7, border: 'none', cursor: 'pointer', background: copiado ? 'var(--color-success)' : 'var(--color-primary)', color: '#fff', fontSize: 12, fontWeight: 700, flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        {copiado ? <><Check size={12} /> Copiado</> : <><Copy size={12} /> Copiar</>}
                    </button>
                </div>
            )}
            <button
                onClick={irACta}
                className="ds-hover"
                style={{ width: '100%', maxWidth: 260, height: 44, marginTop: 4, padding: '0 22px', borderRadius: 10, background: 'var(--color-primary)', color: '#fff', border: 'none', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7 }}
            >
                {promo.ctaText?.trim() || 'Ver catálogo'} <ArrowRight size={15} />
            </button>
        </div>
    )
}

// ─── Encabezado de sección ─────────────────────────────────────────────────────

function SectionHead({ color, eyebrow, titulo, onVer }: { color: string; eyebrow: string; titulo: string; onVer: () => void }) {
    return (
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 18, flexWrap: 'wrap', gap: 8 }}>
            <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: color, animation: 'sfDotPulse 2s infinite' }} />
                    <span style={{ fontSize: 11, fontWeight: 700, color, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{eyebrow}</span>
                </div>
                <h2 style={{ fontSize: 21, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--color-text)', margin: '5px 0 0' }}>{titulo}</h2>
            </div>
            <button className="ds-link" onClick={onVer} style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer' }}>Ver todos →</button>
        </div>
    )
}

// ─── Estante de productos (home clásico) ───────────────────────────────────────
// Los 5 estantes de la portada (Destacados/Nuevos ingresos/Más vendidos/
// Lanzamientos/Más para vos) comparten esta misma grilla — antes cada uno
// tenía su propio `<div className="sf-g4">`, hardcodeado a 4 columnas y sin
// soporte de lista. `modoLista` viene de esGrillaDeLista(gridLayout) en el
// componente de arriba; en ese caso se reusa el mismo ProductCard
// layout="list" que ya usan Catalogo.tsx/Categoria.tsx, apilado en una sola
// columna en vez de la grilla de .sf-g4 (que ya lee columnasDeGrilla).
function EstanteProductos({ productos, modoLista, mode, transferPct, verTodos }: { productos: Producto[]; modoLista: boolean; mode: 'FULL' | 'SHOWCASE'; transferPct: number | null; verTodos?: () => void }) {
    if (modoLista) {
        return (
            <div className="sf-g4-lista">
                {productos.map(p => <ProductCard key={p.id} producto={p} layout="list" mode={mode} transferPct={transferPct} />)}
            </div>
        )
    }
    return (
        <div className="sf-g4">
            {productos.map(p => <ProductCard key={p.id} producto={p} mode={mode} transferPct={transferPct} />)}
            {verTodos && <TarjetaVerTodos onClick={verTodos} />}
        </div>
    )
}

// El lugar que sobra en una fila corta ("Más vendidos" con 3 en una grilla de
// 4): una tarjeta del mismo tamaño que la de producto —la grilla la estira al
// alto de la fila; el recuadro de arriba repite la foto 3:4 y el mismo radio—
// que lleva al catálogo completo. Sobria a propósito: borde y texto, sin color
// de acento (ver feedback de diseño "menos IA").
function TarjetaVerTodos({ onClick }: { onClick: () => void }) {
    return (
        <button
            type="button"
            className="ds-hover"
            onClick={onClick}
            aria-label="Ver todos los productos"
            style={{
                display: 'flex', flexDirection: 'column', width: '100%', padding: 0, background: 'transparent',
                border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit',
            }}
        >
            <span style={{
                width: '100%', aspectRatio: '3 / 4', borderRadius: 16, border: '1px solid var(--color-border)',
                background: 'var(--color-surface)', display: 'flex', flexDirection: 'column', alignItems: 'center',
                justifyContent: 'center', gap: 10, color: 'var(--color-text)',
            }}>
                <span style={{ width: 44, height: 44, borderRadius: '50%', border: '1px solid var(--color-border)', display: 'grid', placeItems: 'center' }}>
                    <ArrowRight size={18} strokeWidth={2} />
                </span>
                <span style={{ fontSize: 15, fontWeight: 600 }}>Ver todos</span>
            </span>
        </button>
    )
}

// ─── Hero carousel ─────────────────────────────────────────────────────────────
// Los slides reales (StorefrontConfig.heroSlides) solo traen {titulo,
// subtitulo, img, cta} — sin el eyebrow/producto-overlay/precio que tenía el
// mock, que no tienen dónde editarse en Apariencia. Con imagen sube esa foto
// de fondo; sin ella, un degradé estable por índice.
const HERO_GRADS = [
    'linear-gradient(120deg, #0F172A 0%, #1E3A5F 42%, #1D4ED8 100%)',
    'linear-gradient(120deg, #1E1B4B 0%, #4C1D95 45%, #7C3AED 100%)',
    'linear-gradient(120deg, #052E2B 0%, #0A6638 45%, #10B981 100%)',
]

function HeroCarousel({ slides, go, vidriera = false, primario = null }: { slides: StorefrontHeroSlide[]; go: (p: string) => void; vidriera?: boolean; primario?: string | null }) {
    const [idx, setIdx] = useState(0)
    const [paused, setPaused] = useState(false)
    const n = slides.length

    // En la vista previa del panel no rota: el dueño está editando un slide y
    // que se le vaya a otro a los pocos segundos no deja ver el cambio.
    // `idx` en las dependencias: cualquier cambio de slide (flecha, punto o
    // deslizar con el dedo) reinicia la cuenta, así el que acaba de deslizar
    // no ve cambiar el slide solo medio segundo después.
    useEffect(() => {
        if (paused || n <= 1 || esPreview()) return
        const id = setInterval(() => setIdx(i => (i + 1) % n), 4000)
        return () => clearInterval(id)
    }, [paused, n, idx])

    const goSlide = (i: number) => setIdx((i + n) % n)
    // Deslizar con el dedo, además de las flechas (celular).
    const deslizar = useDeslizar(dir => goSlide(idx + dir))

    // El link del CTA es texto libre cargado en Apariencia: puede ser un path
    // interno ("/catalogo/camperas") o una URL completa. Vacío = /catalogo.
    function irACta(link: string | undefined) {
        if (!link) { go('/catalogo'); return }
        if (/^https?:\/\//.test(link)) { window.location.href = link; return }
        go(link.startsWith('/') ? link : `/${link}`)
    }

    return (
        <div data-ap-sec="hero" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} {...deslizar}
            style={{ position: 'relative', overflow: 'hidden', borderBottom: '1px solid var(--color-border)' }}>
            {/* alignItems:'stretch' + el `flex:1` de cada caja de fondo (abajo)
                son lo que hace que TODOS los slides midan lo mismo: la pista
                toma la altura del más alto y los demás estiran su fondo hasta
                ahí, en vez de cortar el color a media altura y dejar el resto
                en blanco (bug real: con un slide de imagen centrada al lado de
                tres full-bleed quedaban ~200px de vacío abajo). */}
            <div style={{ display: 'flex', alignItems: 'stretch', width: `${n * 100}%`, transform: `translateX(-${idx * (100 / n)}%)`, transition: 'transform 680ms cubic-bezier(0.4,0,0.2,1)' }}>
                {slides.map((s, i) => {
                    const centrada = s.imageStyle === 'centered'
                    // Slide con fondo de color propio (imagen centrada) de un tono
                    // parecido al primario: el botón en el primario se perdía en
                    // el fondo (reportado en la demo de ropa: casi negro sobre
                    // casi negro). Ahí el botón va blanco, como el del slide
                    // automático. 3:1 = contraste mínimo de un componente (WCAG).
                    const ctaBlanco = s.automatico || (centrada && !!s.bgColor && !!primario && (contraste(primario, s.bgColor) ?? 21) < 3)
                    // Único overlay que pide texto OSCURO en vez de blanco:
                    // 'blanco' es un velo CLARO (ver overlayGradient más
                    // abajo) — el título/subtítulo/CTA blancos de siempre
                    // quedarían invisibles encima. Solo aplica al full-bleed
                    // real: 'centrada' tiene su propio fondo (bgColor/
                    // bgPattern, sin pasar por este campo) y Vidriera fuerza
                    // su propio velo diagonal siempre oscuro.
                    const textoOscuro = !centrada && !vidriera && s.imageOverlay === 'blanco'
                    // `big` = tipografía editorial de Vidriera (132px/62px,
                    // CTA subrayado sin botón) — solo se pide para la rama
                    // full-bleed de abajo, que es la única que usa el mock
                    // (Carrusel en piezas.tsx). Las variantes con imagen
                    // centrada/lateral no la piden: no fueron pensadas para
                    // un título tan grande al lado de una foto recortada.
                    function textoBloque(align: 'left' | 'center' | 'right', big = false) {
                        return (
                            // Textos y CTA más grandes — acompañan al hero más
                            // alto (pedido explícito del dueño, con una tienda
                            // de referencia de hero grande).
                            <div style={{ ...(align !== 'left' ? { textAlign: align } : undefined), ...(big ? { maxWidth: 760 } : undefined) }}>
                                <h1
                                    className={big ? 'sf-hero-title-vid' : undefined}
                                    style={{
                                        fontSize: big ? undefined : 'clamp(36px, 4.6vw, 64px)',
                                        fontWeight: big ? undefined : 900,
                                        letterSpacing: big ? undefined : '-0.04em',
                                        lineHeight: big ? undefined : 1.02,
                                        color: textoOscuro ? '#0F172A' : '#fff', whiteSpace: 'pre-line', margin: 0,
                                        fontFamily: big ? 'var(--font-heading, inherit)' : undefined,
                                    }}
                                >{s.titulo}</h1>
                                {s.subtitulo && (
                                    <p style={{ fontSize: big ? 20 : 17, fontWeight: big ? 600 : 400, color: textoOscuro ? 'rgba(15,23,42,0.78)' : 'rgba(255,255,255,0.92)', lineHeight: 1.6, marginTop: big ? 8 : 18, maxWidth: 460, ...(align === 'center' ? { marginLeft: 'auto', marginRight: 'auto' } : align === 'right' ? { marginLeft: 'auto' } : {}) }}>{s.subtitulo}</p>
                                )}
                                <div style={{ display: 'flex', gap: 10, marginTop: big ? 24 : 28, flexWrap: 'wrap', ...(align === 'center' ? { justifyContent: 'center' } : align === 'right' ? { justifyContent: 'flex-end' } : {}) }}>
                                    {big ? (
                                        // CTA de texto subrayado, sin botón — tal cual Carrusel
                                        // en panel/avanzado/plantillas/piezas.tsx.
                                        <span
                                            onClick={() => irACta(s.ctaLink)}
                                            style={{ cursor: 'pointer', fontSize: 15, fontWeight: 800, letterSpacing: '0.16em', textTransform: 'uppercase', color: textoOscuro ? '#0F172A' : '#fff', borderBottom: `2px solid ${textoOscuro ? '#0F172A' : '#fff'}`, paddingBottom: 4 }}
                                        >
                                            {s.cta || 'Ver catálogo'}
                                        </span>
                                    ) : (
                                        // Botón sólido que toma el color primario de Apariencia
                                        // adaptando inteligentemente el texto con var(--color-on-primary)
                                        // El slide por defecto no tiene foto, solo un degradé
                                        // del primario: el botón en el mismo primario no se
                                        // distinguiría, así que va blanco.
                                        <button className="ds-hover" onClick={() => irACta(s.ctaLink)} style={{ height: 54, padding: '0 28px', borderRadius: 11, background: ctaBlanco ? '#fff' : 'var(--color-primary)', color: ctaBlanco ? '#0F172A' : 'var(--color-on-primary)', fontSize: 15.5, fontWeight: 700, border: textoOscuro ? '1px solid rgba(15,23,42,0.12)' : 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8, boxShadow: '0 8px 22px rgba(0,0,0,0.22)', transition: 'background 150ms, color 150ms, transform 150ms' }}>
                                            {s.cta || 'Ver catálogo'} <ArrowRight size={16} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        )
                    }

                    if (centrada) {
                        const posCenter = s.imagePosition === 'center'
                        if (posCenter) {
                            // Posición "Centro" real: apilado, texto arriba e
                            // imagen abajo, todo centrado en el ancho del
                            // slide — antes quedaba metido en la misma
                            // columna angosta que "Derecha" (layout de 2
                            // columnas de siempre) y se veía igual.
                            return (
                                <div key={s.id} style={{ width: `${100 / n}%`, flexShrink: 0, display: 'flex' }}>
                                    <div style={{ position: 'relative', overflow: 'hidden', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', background: s.bgColor || HERO_GRADS[i % HERO_GRADS.length] }}>
                                        {renderHeroBgPattern(s.bgPattern, { scope: s.bgPatternScope, anchor: s.imagePosition })}
                                        <div className="sf-hero-inner" style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 34, maxWidth: 900, margin: '0 auto', padding: '0 48px' }}>
                                            {textoBloque('center')}
                                            {s.img && <img src={s.img} alt="" style={{ maxWidth: '100%', maxHeight: 380, objectFit: 'contain' }} />}
                                        </div>
                                    </div>
                                </div>
                            )
                        }
                        const imgPrimero = s.imagePosition === 'left'
                        const justify = s.imagePosition === 'left' ? 'flex-start' : 'flex-end'
                        return (
                            <div key={s.id} style={{ width: `${100 / n}%`, flexShrink: 0, display: 'flex' }}>
                                <div style={{ position: 'relative', overflow: 'hidden', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', background: s.bgColor || HERO_GRADS[i % HERO_GRADS.length] }}>
                                    {renderHeroBgPattern(s.bgPattern, { scope: s.bgPatternScope, anchor: s.imagePosition })}
                                    <div className="sf-hero-inner" style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 40, flexWrap: 'wrap', maxWidth: 1440, margin: '0 auto', padding: '0 48px' }}>
                                        <div style={{ flex: '1 1 380px', order: imgPrimero ? 2 : 1 }}>{textoBloque('left')}</div>
                                        {s.img && (
                                            <div style={{ flex: '1 1 320px', display: 'flex', justifyContent: justify, order: imgPrimero ? 1 : 2 }}>
                                                <img src={s.img} alt="" style={{ maxWidth: '100%', maxHeight: 480, objectFit: 'contain' }} />
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )
                    }

                    // Dónde va el texto (Apariencia → slide → "Posición del texto").
                    // Antes era fijo a la izquierda y al medio, que sigue siendo
                    // lo que cae para un slide guardado antes de que existiera
                    // el campo. Vidriera no lo usa: su diseño lo fija ella.
                    const lado: 'left' | 'center' | 'right' = vidriera ? 'left' : (s.textAlign === 'center' || s.textAlign === 'right' ? s.textAlign : 'left')
                    const alto: 'top' | 'center' | 'bottom' = vidriera ? 'center' : (s.textVertical === 'top' || s.textVertical === 'bottom' ? s.textVertical : 'center')
                    // Los velos que oscurecen "del lado del texto" (diagonal,
                    // viñeta, color de marca, blanco) se dan vuelta con el
                    // texto: si no, el texto a la derecha quedaba sobre la
                    // parte sin velo de la foto. Con el texto al medio, el velo
                    // se concentra en el centro.
                    const xTexto = lado === 'left' ? 25 : lado === 'right' ? 75 : 50
                    const yTexto = alto === 'top' ? 30 : alto === 'bottom' ? 70 : 50
                    const deUnLado = (c0: string, c1: string, c2: string) => lado === 'center'
                        ? `radial-gradient(70% 85% at 50% ${yTexto}%, ${c0} 0%, ${c1} 45%, ${c2} 80%)`
                        : `linear-gradient(${lado === 'right' ? 260 : 100}deg, ${c0} 0%, ${c1} 36%, ${c2} 66%)`
                    // Velo diagonal: oscuro del lado del texto, transparente
                    // del otro — tal cual Carrusel en piezas.tsx. Vidriera lo
                    // usa siempre (su mock limpio no pasa por el campo de
                    // abajo, es una decisión fija de la plantilla, ver
                    // soloTexto en SlideItem de Apariencia.tsx); fuera de
                    // Vidriera es una de las opciones que elige el dueño
                    // (imageOverlay, Apariencia.tsx → "Overlay de imagen").
                    const veloDiagonal = deUnLado('rgba(0,0,0,0.88)', 'rgba(0,0,0,0.58)', 'rgba(0,0,0,0.12)')
                    // 'tint' = comportamiento de siempre (tinte parejo +
                    // puntos) y el default para slides guardados antes de
                    // que existiera este campo — no les cambia el diseño.
                    const overlay = vidriera ? 'diagonal' : (s.imageOverlay ?? 'tint')
                    const overlayGradient =
                        overlay === 'none' ? null :
                        overlay === 'diagonal' ? veloDiagonal :
                        overlay === 'bottom' ? 'linear-gradient(to top, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.30) 42%, rgba(0,0,0,0) 75%)' :
                        overlay === 'top' ? 'linear-gradient(to bottom, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0.30) 42%, rgba(0,0,0,0) 75%)' :
                        // Viñeta: oscuro concentrado donde está el texto, se
                        // desvanece hacia afuera — más suave y redondeada que
                        // 'diagonal', sin un borde recto.
                        overlay === 'radial' ? `radial-gradient(60% 90% at ${xTexto}% ${yTexto}%, rgba(0,0,0,0.65) 0%, rgba(0,0,0,0.25) 45%, rgba(0,0,0,0) 75%)` :
                        // Único overlay a color: el primario del negocio en
                        // vez de negro, mismo trazo que 'diagonal'.
                        overlay === 'marca' ? deUnLado('color-mix(in srgb, var(--color-primary) 82%, black)', 'color-mix(in srgb, var(--color-primary) 45%, transparent)', 'transparent') :
                        // Único overlay CLARO — pedido explícito con una
                        // tienda de referencia: velo blanco (en vez de negro)
                        // del lado del texto, se desvanece hacia la foto.
                        // Va de la mano con `textoOscuro` (más arriba): acá
                        // solo se pinta el velo, el texto pasa a oscuro aparte.
                        overlay === 'blanco' ? deUnLado('rgba(255,255,255,0.92)', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0.05)') :
                        'linear-gradient(rgba(15,23,42,0.55),rgba(15,23,42,0.55))' // 'tint'
                    // La textura de puntos de 'tint' se borra del lado del texto.
                    const mascaraPuntos = lado === 'right' ? 'linear-gradient(to left, transparent, black 60%)'
                        : lado === 'center' ? 'radial-gradient(closest-side, transparent 40%, black)'
                        : 'linear-gradient(to right, transparent, black 60%)'
                    return (
                        <div key={s.id} style={{ width: `${100 / n}%`, flexShrink: 0, display: 'flex' }}>
                            <div style={{
                                position: 'relative', overflow: 'hidden',
                                flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center',
                                // backgroundImage y no el atajo `background`: al
                                // cambiar el velo o la foto, React reescribía el
                                // atajo y eso borraba el backgroundSize de abajo
                                // (que no cambia, así que no se volvía a poner).
                                // Sin `cover` la foto se repetía en mosaico: se
                                // veía dos veces en la vista previa del panel,
                                // que recibe cada cambio en vivo (reportado con
                                // captura, 17/11).
                                backgroundImage: s.img
                                    ? (overlayGradient ? `${overlayGradient}, url(${s.img})` : `url(${s.img})`)
                                    : s.automatico ? degradeAutomatico('var(--color-primary)', i) : HERO_GRADS[i % HERO_GRADS.length],
                                backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat',
                            }}>
                                {/* Textura de puntos — solo con el overlay
                                    'tint' (comportamiento de siempre). Las
                                    demás opciones (diagonal, degradé, ninguno)
                                    son un velo limpio sin textura encima. */}
                                {overlay === 'tint' && (
                                    <div style={{ position: 'absolute', inset: 0, opacity: 0.40, backgroundImage: 'radial-gradient(rgba(255,255,255,0.18) 1px, transparent 1px)', backgroundSize: '22px 22px', maskImage: mascaraPuntos, WebkitMaskImage: mascaraPuntos }} />
                                )}

                                <div className="sf-hero-grid sf-hero-inner" style={{
                                    gridTemplateColumns: '1fr',
                                    alignItems: alto === 'top' ? 'start' : alto === 'bottom' ? 'end' : 'center',
                                    justifyItems: lado === 'left' ? 'start' : lado === 'right' ? 'end' : 'center',
                                }}>
                                    {textoBloque(lado, vidriera)}
                                </div>
                            </div>
                        </div>
                    )
                })}
            </div>

            {/* Flechas — centradas verticalmente a media altura en desktop
                (ahí el texto es angosto, maxWidth 460/760, y nunca las
                toca). En mobile (.sf-hero-arrow-left/right, media query
                ≤640px acá abajo) bajan a la esquina inferior, junto a los
                dots — mismo lugar que la referencia que mandó el dueño.
                Esconderlas del todo (intento anterior) sacaba también la
                navegación con click/tap, no solo la tapada visual del
                texto — con el hero mucho más bajo y angosto en un celular,
                cualquier punto A MEDIA ALTURA siempre iba a tener texto
                cerca sea cual sea su largo, pero abajo del todo, donde ya
                terminó el bloque de texto y viven los dots, no hay con qué
                chocar. */}
            {n > 1 && <>
                <button className="ds-hover sf-hero-arrow sf-hero-arrow-left" onClick={() => goSlide(idx - 1)} aria-label="Anterior" style={arrowStyle('left')}><ChevronLeft size={19} /></button>
                <button className="ds-hover sf-hero-arrow sf-hero-arrow-right" onClick={() => goSlide(idx + 1)} aria-label="Siguiente" style={arrowStyle('right')}><ChevronRight size={19} /></button>

                {/* Dots */}
                <div style={{ position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 3, display: 'flex', gap: 6 }}>
                    {slides.map((_, i) => (
                        <button key={i} className="ds-hover" onClick={() => goSlide(i)} aria-label={`Slide ${i + 1}`}
                            style={{ height: 7, width: i === idx ? 22 : 7, borderRadius: 999, border: 'none', cursor: 'pointer', background: i === idx ? '#fff' : 'rgba(255,255,255,0.42)', transition: 'width 280ms ease', padding: 0 }} />
                    ))}
                </div>
            </>}
        </div>
    )
}

function arrowStyle(side: 'left' | 'right'): React.CSSProperties {
    return {
        position: 'absolute', [side]: 14, top: '50%', transform: 'translateY(-50%)', zIndex: 3,
        width: 38, height: 38, borderRadius: '50%',
        background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.24)', backdropFilter: 'blur(8px)',
        color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer',
    }
}

// ─── Carrusel de categorías (marquee automático si > 4 items) ─────────────────

const CAT_MIN_MARQUEE = 4

function CatPill({ c, go }: { c: CatVisual; go: (p: string) => void }) {
    return (
        <button
            onClick={() => go(`/catalogo?cat=${encodeURIComponent(c.slug)}`)}
            style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 9, height: 50, padding: '0 14px 0 7px', cursor: 'pointer', borderRadius: 999, border: '1px solid var(--color-border)', background: 'var(--color-bg)', transition: 'border-color 150ms' }}
            onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--color-border-strong)')}
            onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--color-border)')}
        >
            {/* Foto real de la categoría si el vendedor cargó una (pedido
                explícito: "el storefront se debe poder ver si es que tienen
                imagenes enves de icono que se vean esas imagenes") — sin
                imagen, cae al ícono+color de siempre (mismo criterio visual
                que el panel: tinte del color al 13% de fondo + ícono en el
                color sólido; sin `color`, degradé por hue). */}
            {c.imageUrl ? (
                <span style={{ width: 34, height: 34, borderRadius: '50%', flexShrink: 0, overflow: 'hidden' }}>
                    <img src={c.imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                </span>
            ) : (
                <span style={{
                    width: 34, height: 34, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center',
                    background: c.color ? `${c.color}22` : `radial-gradient(circle at 35% 30%, oklch(0.86 0.07 ${c.hue}), oklch(0.74 0.08 ${c.hue}))`,
                    color: c.color ?? 'var(--color-muted)',
                }}>
                    <CatIcon icono={c.icon ?? 'tag'} size={16} />
                </span>
            )}
            <span style={{ textAlign: 'left' }}>
                <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--color-text)', lineHeight: 1.2 }}>{c.nombre}</span>
                <span style={{ display: 'block', fontSize: 11, color: 'var(--color-muted)', marginTop: 1, fontFamily: '"Geist Mono", monospace' }}>{c.count} productos</span>
            </span>
        </button>
    )
}

// ─── Sección "Comprá por categoría" ────────────────────────────────────────────
// Seis estilos elegibles desde Configuración → Apariencia (CATEGORY_LAYOUTS en
// apariencia.mock.ts). El encabezado (título + "Ver todas") es común a los
// seis; lo que cambia es el cuerpo.
//
// `mosaico` y `tarjetas` dependen de que las categorías tengan FOTO: el panel
// ya los ofrece deshabilitados si no hay ninguna, pero se revalida acá y se
// cae a `pills` — el dueño puede haber elegido mosaico y borrado las fotos
// después, y una grilla de rectángulos vacíos es peor que el estilo de
// siempre.
//
// `categoryIds` (elegidas a mano en el panel, ver CATEGORY_LAYOUT_MAX) solo
// aplica a índice/mosaico/tarjetas — pastillas/etiquetas/círculos siempre
// muestran TODAS las activas, no tienen selector en el panel. [] = automático:
// todas para índice; las primeras N (por orden del catálogo) CON FOTO para
// mosaico/tarjetas — nunca cae a un color de relleno ahí, la foto no es
// opcional en esos dos estilos.
export function resolverCategorias(cats: CatVisual[], estilo: CategoryLayout, categoryIds: string[] | null | undefined): CatVisual[] {
    if (estilo !== 'indice' && estilo !== 'mosaico' && estilo !== 'tarjetas') return cats

    // Si se definieron categorías específicas, se respeta el orden explícito
    // indicado por el usuario (categoryIds), no el orden por defecto del catálogo.
    let candidatas: CatVisual[]
    if (categoryIds && categoryIds.length > 0) {
        const mapa = new Map(cats.map(c => [c.id, c]))
        const elegidas = categoryIds.map(id => mapa.get(id)).filter((c): c is CatVisual => Boolean(c))
        candidatas = elegidas.length > 0 ? elegidas : cats
    } else {
        candidatas = cats
    }

    const base = estilo === 'indice' ? candidatas : candidatas.filter(c => !!c.imageUrl)
    const tope = CATEGORY_LAYOUT_MAX[estilo]
    return tope ? base.slice(0, tope) : base
}

function SeccionCategorias({ cats, go, estilo, categoryIds }: { cats: CatVisual[]; go: (p: string) => void; estilo: string | null | undefined; categoryIds?: string[] | null }) {
    const hayFotos = cats.some(c => !!c.imageUrl)
    const pedido = (estilo ?? 'pills') as CategoryLayout
    const elegido: CategoryLayout = (pedido === 'mosaico' || pedido === 'tarjetas') && !hayFotos ? 'pills' : pedido
    const catsAMostrar = resolverCategorias(cats, elegido, categoryIds)

    if (catsAMostrar.length === 0) return null

    return (
        <div data-ap-sec="categorias" style={{ paddingTop: 24, paddingBottom: 28 }}>
            <div className="sf-w" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: elegido === 'indice' ? 6 : 12, gap: 10 }}>
                <h2 style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>Comprá por categoría</h2>
                <button className="ds-link" onClick={() => go('/catalogo')} style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-primary)', background: 'none', border: 'none', cursor: 'pointer' }}>Ver todas →</button>
            </div>

            {/* pastillas/etiquetas/círculos: siempre TODAS las activas (`cats`),
                sin selección ni tope — son los tres estilos "de navegación",
                pensados para mostrar el catálogo entero de un vistazo. */}
            {elegido === 'pills'    && <CategoriaCarrusel cats={cats} go={go} />}
            {elegido === 'indice'   && <CatIndice cats={catsAMostrar} go={go} />}
            {elegido === 'chips'    && <CatChips cats={cats} go={go} />}
            {elegido === 'mosaico'  && <CatMosaico cats={catsAMostrar} go={go} />}
            {elegido === 'tarjetas' && <CatTarjetas cats={catsAMostrar} go={go} />}
            {elegido === 'circulos' && <CatCirculos cats={cats} go={go} />}
        </div>
    )
}

// Medallón redondo de una categoría: foto real si la hay, y si no el
// ícono+color de siempre (mismo criterio que CatPill). `size` en px.
function CatMedallon({ c, size }: { c: CatVisual; size: number }) {
    if (c.imageUrl) {
        return (
            <span style={{ width: size, height: size, borderRadius: '50%', flexShrink: 0, overflow: 'hidden', display: 'block' }}>
                <img src={c.imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            </span>
        )
    }
    return (
        <span style={{
            width: size, height: size, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center',
            background: c.color ? `${c.color}22` : `radial-gradient(circle at 35% 30%, oklch(0.86 0.07 ${c.hue}), oklch(0.74 0.08 ${c.hue}))`,
            color: c.color ?? 'var(--color-muted)',
        }}>
            <CatIcon icono={c.icon ?? 'tag'} size={Math.round(size * 0.42)} />
        </span>
    )
}

// ── Índice ── Editorial: solo los nombres, en tipografía grande a dos
// columnas, separados por filete y con botón flecha para acceder directamente
// a cada categoría. Cero dependencia de fotos e íconos — sobrio y directo.
function CatIndice({ cats, go }: { cats: CatVisual[]; go: (p: string) => void }) {
    return (
        <div className="sf-w">
            <div className="sf-cat-indice">
                {cats.map(c => (
                    <button key={c.id} className="sf-cat-indice-row" onClick={() => go(`/catalogo?cat=${encodeURIComponent(c.slug)}`)}>
                        <span className="sf-cat-indice-nombre">{c.nombre}</span>
                        <span className="sf-cat-indice-btn" aria-hidden="true">
                            <ArrowRight size={15} strokeWidth={2.2} />
                        </span>
                    </button>
                ))}
            </div>
        </div>
    )
}

// ── Etiquetas ── El nombre y nada más, en una línea con scroll horizontal.
// Para tiendas con muchas categorías donde la sección es navegación
// secundaria y no merece peso visual propio.
function CatChips({ cats, go }: { cats: CatVisual[]; go: (p: string) => void }) {
    // Mismo carrusel automático que pastillas (mismo umbral y mismo loop).
    if (cats.length > CAT_MIN_MARQUEE) {
        return (
            <MarqueeLoop items={cats} gap={8} render={(c, key) => (
                <button key={key} className="sf-cat-chip" onClick={() => go(`/catalogo?cat=${encodeURIComponent(c.slug)}`)}>{c.nombre}</button>
            )} />
        )
    }
    return (
        <div className="sf-cat-chips-wrap">
            <div className="sf-w sf-cat-chips">
                {cats.map(c => (
                    <button key={c.id} className="sf-cat-chip" onClick={() => go(`/catalogo?cat=${encodeURIComponent(c.slug)}`)}>
                        {c.nombre}
                    </button>
                ))}
            </div>
        </div>
    )
}

// ── Mosaico ── Bento: la primera categoría ocupa 2x2 y el resto 1x1, foto de
// fondo + degradé + nombre encima. Pensado para 3-7 categorías con foto: con
// muchas más, la primera deja de destacar y conviene `tarjetas`.
function CatMosaico({ cats, go }: { cats: CatVisual[]; go: (p: string) => void }) {
    return (
        <div className="sf-w">
            <div className="sf-cat-mosaico">
                {cats.map((c, i) => (
                    <button
                        key={c.id}
                        className={`sf-cat-tile${i === 0 ? ' sf-cat-tile--grande' : ''}`}
                        onClick={() => go(`/catalogo?cat=${encodeURIComponent(c.slug)}`)}
                    >
                        {/* Solo `backgroundImage`, nunca mezclado con el
                            shorthand `background`: React aplica las dos
                            claves del objeto y el shorthand en undefined
                            RESETEA la longhand que se acaba de setear — con
                            las dos juntas, las categorías CON foto quedaban
                            sin fondo (bug encontrado verificando en vivo).
                            Un degradé también es un background-image válido,
                            así que una sola clave cubre los dos casos. */}
                        <span className="sf-cat-tile-foto" style={{ backgroundImage: c.imageUrl ? `url(${c.imageUrl})` : `linear-gradient(135deg, oklch(0.80 0.07 ${c.hue}), oklch(0.66 0.09 ${c.hue}))` }} />
                        <span className="sf-cat-tile-velo" />
                        {/* Sin "N productos" (pedido 29/09): en el mosaico la
                            foto y el nombre alcanzan, el contador era ruido. */}
                        <span className="sf-cat-tile-texto">
                            <span className="sf-cat-tile-nombre">{c.nombre}</span>
                        </span>
                    </button>
                ))}
            </div>
        </div>
    )
}

// ── Tarjetas ── Todas del mismo tamaño, foto cuadrada arriba y el nombre
// DEBAJO (no encima): escala parejo a 12+ categorías, donde el mosaico se
// desarma, y el nombre siempre se lee aunque la foto sea clara.
function CatTarjetas({ cats, go }: { cats: CatVisual[]; go: (p: string) => void }) {
    return (
        <div className="sf-w">
            <div className="sf-cat-tarjetas">
                {cats.map(c => (
                    <button key={c.id} className="sf-cat-tarjeta" onClick={() => go(`/catalogo?cat=${encodeURIComponent(c.slug)}`)}>
                        <span className="sf-cat-tarjeta-marco">
                            {/* Una sola clave, igual que en el mosaico — ver
                                el comentario de arriba sobre el shorthand. */}
                            <span className="sf-cat-tarjeta-foto" style={{ backgroundImage: c.imageUrl ? `url(${c.imageUrl})` : `linear-gradient(135deg, oklch(0.80 0.07 ${c.hue}), oklch(0.66 0.09 ${c.hue}))` }} />
                        </span>
                        <span className="sf-cat-tarjeta-nombre">{c.nombre}</span>
                        <span className="sf-cat-tarjeta-count">{c.count} productos</span>
                    </button>
                ))}
            </div>
        </div>
    )
}

// ── Círculos ── El gesto de las historias de Instagram: medallones redondos
// en fila con scroll y el nombre debajo. Anda con foto Y con ícono (el
// recorte circular sirve para los dos), así que no depende de que el dueño
// haya subido imágenes.
function CatCirculos({ cats, go }: { cats: CatVisual[]; go: (p: string) => void }) {
    // Mismo carrusel automático que pastillas (mismo umbral y mismo loop).
    if (cats.length > CAT_MIN_MARQUEE) {
        return (
            <MarqueeLoop items={cats} gap={22} render={(c, key) => (
                <button key={key} className="sf-cat-circulo" onClick={() => go(`/catalogo?cat=${encodeURIComponent(c.slug)}`)}>
                    <CatMedallon c={c} size={76} />
                    <span className="sf-cat-circulo-nombre">{c.nombre}</span>
                </button>
            )} />
        )
    }
    return (
        <div className="sf-cat-circulos-wrap">
            <div className="sf-w sf-cat-circulos">
                {cats.map(c => (
                    <button key={c.id} className="sf-cat-circulo" onClick={() => go(`/catalogo?cat=${encodeURIComponent(c.slug)}`)}>
                        <CatMedallon c={c} size={76} />
                        <span className="sf-cat-circulo-nombre">{c.nombre}</span>
                    </button>
                ))}
            </div>
        </div>
    )
}

// ─── Una marca de la tira ─────────────────────────────────────────────────
// Con logo cargado se dibuja el logo (y el nombre queda en el `alt`, que es
// lo que leen los lectores de pantalla y lo que se ve si la imagen no carga);
// sin logo, el nombre en tipografía — que no es un fallback pobre, es como se
// ve la tienda de referencia del pedido (puras palabras en gris, la de abajo
// del mouse a color).
//
// No es un enlace a propósito: Órbita no tiene filtro por marca, así que
// hacerlo clickeable prometería una página que no existe.
function MarcaItem({ m }: { m: StorefrontBrandItem }) {
    return (
        <div className="sf-marca">
            {m.logoUrl
                ? <img className="sf-marca-img" src={m.logoUrl} alt={m.name} loading="lazy" />
                : <span className="sf-marca-txt">{m.name}</span>}
        </div>
    )
}

// ─── Marquee en loop, sin costura ─────────────────────────────────────────
// La mecánica compartida por el carrusel de categorías y la tira de marcas.
// Está acá una sola vez a propósito: la cuenta de abajo salió de un bug
// concreto y es lo bastante sutil como para que tenerla duplicada signifique
// arreglarla dos veces la próxima.
//
// El truco del loop sin costuras es matemáticamente simple (duplicar el
// contenido y animar de 0% a -50%: al llegar al final, la segunda copia
// queda pixel a pixel donde arrancó la primera, así que el reinicio del
// `infinite` de CSS es invisible) — pero con POCOS items y pantalla ANCHA,
// 2 copias fijas no alcanzan: se llega a ver el set completo Y el arranque
// de la repetición al mismo tiempo, y el ojo lee eso como "se cortó y
// reinició" aunque el CSS nunca dé un salto real (bug reportado: con 6
// categorías en una pantalla grande, se notaba clarísimo).
//
// Se mide el ancho real del contenedor y de UN set, y se repite ese set las
// veces que hagan falta para que el track completo mida siempre al menos el
// DOBLE del contenedor visible — así queda garantizado que en todo momento
// hay contenido de sobra afuera de los dos lados, sea cual sea la cantidad
// de items o el ancho de pantalla. La animación sigue siendo 0%→-50% sin
// tocar el CSS: en vez de 2 copias del set, son 2 mitades idénticas, cada
// una con `repeticiones` copias adentro — el punto medio del track sigue
// siendo exactamente donde arrancó, la métrica no cambia, solo lo que hay
// adentro de cada mitad.
// Velocidad de lectura de las cintas que corren solas (categorías): lo
// bastante lenta para leer cada píldora al pasar.
const VELOCIDAD_MARQUEE_PX_S = 30

function MarqueeLoop<T>({ items, gap, duracion, render }: {
    items: T[]
    gap: number
    /** Segundos de una vuelta entera. Sin esto se calcula a VELOCIDAD_MARQUEE_PX_S. */
    duracion?: number
    render: (item: T, key: string) => ReactNode
}) {
    const wrapRef = useRef<HTMLDivElement>(null)
    // Ojo acá: este ref mide el ancho de UN set — tiene que apuntar a un
    // elemento que SIEMPRE tenga exactamente una copia adentro, separado del
    // track visible (que sí crece con `repeticiones`). Si midiera el track
    // visible, la cuenta se retroalimentaría sola: al recalcular en un
    // resize, ya no mediría "un set" sino "un set × repeticiones anterior",
    // y el resultado se iría de rango.
    const medidorRef = useRef<HTMLDivElement>(null)
    const [repeticiones, setRepeticiones] = useState(1)
    // Sin `duracion` fija, la vuelta dura lo que tarda en recorrer su mitad a
    // VELOCIDAD_MARQUEE_PX_S. Con una duración fija (los 36s del CSS) la
    // velocidad dependía de la distancia: la mitad mide ~2 pantallas (ver
    // `repeticiones`), así que en un monitor ancho las categorías corrían a
    // más de 100 px/s, imposibles de leer (reportado con captura, 16/11).
    const [duracionMedida, setDuracionMedida] = useState<number | null>(null)

    useEffect(() => {
        const medir = () => {
            const anchoVisible = wrapRef.current?.clientWidth ?? 0
            const anchoSet = medidorRef.current?.scrollWidth ?? 0
            if (!anchoVisible || !anchoSet) return
            const rep = Math.max(1, Math.ceil((anchoVisible * 2) / anchoSet))
            setRepeticiones(rep)
            // Cada mitad = `rep` sets separados por `gap`, más el paddingRight
            // (otro `gap`): rep × (set + gap).
            setDuracionMedida((rep * (anchoSet + gap)) / VELOCIDAD_MARQUEE_PX_S)
        }
        medir()
        window.addEventListener('resize', medir)
        return () => window.removeEventListener('resize', medir)
    }, [items.length, gap])
    const duracionFinal = duracion ?? duracionMedida

    return (
        <div className="sf-marquee-wrap" ref={wrapRef}>
            {/* Medidor invisible: exactamente UN set, siempre — nunca crece
                con `repeticiones`. Fuera de flujo (absolute + visibility:
                hidden) para no ocupar espacio ni tapar nada, pero conserva su
                ancho real para poder medirlo. */}
            <div
                ref={medidorRef}
                aria-hidden
                style={{ display: 'flex', gap, position: 'absolute', visibility: 'hidden', pointerEvents: 'none' }}
            >
                {items.map((x, i) => render(x, `medidor-${i}`))}
            </div>

            {/* gap:0 y el espacio entre las dos mitades va como paddingRight de
                cada una: así el track mide exactamente 2 × (mitad + gap) y el
                -50% de la animación cae justo donde arrancó, con cualquier
                separación (con el gap del CSS, la costura se corría gap/2). */}
            <div className="sf-marquee-track" style={{ gap: 0, ...(duracionFinal ? { animationDuration: `${duracionFinal}s` } : undefined) }}>
                {/* Dos mitades idénticas (loop sin costura) — cada una con
                    `repeticiones` copias del set, calculadas arriba. */}
                {[0, 1].map(mitad => (
                    <div key={mitad} style={{ display: 'flex', gap, paddingRight: gap }}>
                        {Array.from({ length: repeticiones }).flatMap((_, r) =>
                            items.map((x, i) => render(x, `${i}-${mitad}-${r}`)),
                        )}
                    </div>
                ))}
            </div>
        </div>
    )
}

function CategoriaCarrusel({ cats, go }: { cats: CatVisual[]; go: (p: string) => void }) {
    const isMarquee = cats.length > CAT_MIN_MARQUEE

    // El encabezado (título + "Ver todas") lo pone SeccionCategorias, que es
    // común a los 6 estilos — acá queda solo el cuerpo.
    return (
        <>
            {isMarquee ? (
                /* ── Marquee automático ── */
                <MarqueeLoop items={cats} gap={8} render={(c, key) => <CatPill key={key} c={c} go={go} />} />
            ) : (
                /* ── Scroll estático si ≤ 4 ── */
                <div className="sf-w">
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {cats.map(c => <CatPill key={c.id} c={c} go={go} />)}
                    </div>
                </div>
            )}
        </>
    )
}


/**
 * La franja de arriba de la vista previa por link (`?plantilla=<id>`): que quede claro que es cómo SE VERÍA su tienda
 * y que no cambió nada. Para aplicarlo se le contesta a Orbi por WhatsApp (el link sale de ahí).
 */
function AvisoVistaPrevia({ nombre, conEjemplos = false }: { nombre: string; conEjemplos?: boolean }) {
    return (
        <div
            role="status"
            style={{
                position: 'sticky', top: 0, zIndex: 60, padding: '10px 16px', background: '#111827', color: '#fff',
                fontFamily: 'system-ui, -apple-system, sans-serif', fontSize: 13, lineHeight: 1.45, textAlign: 'center',
            }}
        >
            <strong style={{ fontWeight: 600 }}>Vista previa del diseño {nombre}.</strong>{' '}
            <span style={{ opacity: 0.82 }}>
                {conEjemplos
                    ? 'Así se vería tu tienda, con productos de ejemplo hasta que cargues los tuyos. No cambió nada: para aplicarlo, contestale a Orbi por WhatsApp.'
                    : 'Así se vería tu tienda con este diseño. No cambió nada: para aplicarlo, contestale a Orbi por WhatsApp.'}
            </span>
        </div>
    )
}
