// Envoltorio único del storefront: header + (opcional) banner de anuncio +
// la paleta/tipografía de la plantilla activa, aplicada como variables CSS
// heredadas a TODO lo de adentro (children incluidos).
//
// Por qué existe — pedido explícito con dos capturas comparando el header
// del home (Vidriera aplicada) contra el de /catalogo: "no entiendo por qué
// no aplicás como componente? Así no tenés que andar aplicando diferentes
// header a cada vista dependiendo de la plantilla". Antes de esto, cada una
// de las ~12 páginas del storefront (Catálogo, Categoría, Producto,
// Carrito, Perfil, cupones, pedido/*) copiaba a mano el mismo bloque:
//
//   <div style={{ minHeight:'100vh', background:'var(--color-bg)' }}>
//     <StorefrontHeader tienda={...} logoUrl={...} ... centrado={...} />
//     <AnnouncementBar ... />  {/* en las que la tenían */}
//     ...contenido de la página...
//   </div>
//
// Un primer arreglo (fix anterior) le sumó `centrado` a las 12 — eso
// emparejó el LAYOUT del header, pero dejó al descubierto un problema más
// de fondo: el "Ingresar" del catálogo seguía saliendo AZUL (el primario de
// Apariencia del negocio) en vez de OSCURO (el primario de la plantilla),
// porque `variablesDeTema()` solo se aplicaba en el div raíz de Inicio.tsx
// — ninguna otra página envolvía su contenido en esas variables. Con
// StorefrontChrome, ese envoltorio (header + anuncio + variables de tema)
// vive en un solo lugar: una plantilla nueva, o un cambio de paleta, se
// ven en TODAS las páginas sin tocar ninguna de ellas.
//
// Reemplaza al div raíz de cada página (no lo agrega adentro) — el uso es
// <StorefrontChrome tienda={tienda} config={config}>{...lo que antes iba
// dentro del div, footer/whatsapp incluidos...}</StorefrontChrome>.

import { useEffect, type ReactNode } from 'react'
import { StorefrontHeader, navRealDe } from './StorefrontHeader'
import { leerMarca } from './marca'
import { AccionesPlantilla, BuscadorPlantilla } from './AccionesPlantilla'
import { useMovilPlantilla } from '@/hooks/useMovilPlantilla'
import { Home as PlantillaHome, LAYOUTS_CON_HEADER_PROPIO } from '@/modules/ventas/panel/avanzado/plantillas/homes'
import { cargarFuentes, CSS as PLANTILLA_CSS } from '@/modules/ventas/panel/avanzado/plantillas/piezas'
import { AnnouncementBar } from './AnnouncementBar'
import { BarraDemo } from '@/modules/demo/BarraDemo'
import { esSlugDemo } from '@/lib/demo/modo'
import { CountdownBanner } from './CountdownBanner'
import { BarraPedido, EspacioBarraPedido, esRutaDeCompra } from './BarraPedido'
import { useRouter } from 'next/router'
import { definicionPlantilla, variablesDeTema, headerCentrado, headerBold, anuncioReal } from '@/modules/ventas/cliente/inicio/plantillaReal'
import type { TiendaConfig } from '@/lib/storefront/types'
import type { StorefrontConfigResponse } from '@/lib/storefront/api'

type Props = {
  tienda: TiendaConfig
  config: StorefrontConfigResponse | null
  // El banner de envíos/promo — Inicio.tsx, Catalogo.tsx y Categoria.tsx ya
  // lo mostraban; el resto de las páginas de cuenta/checkout deliberadamente
  // no (menos distracción en medio de una compra o de datos personales) —
  // default false preserva exactamente ese criterio, cada página que lo
  // quiera lo pide.
  anuncio?: boolean
  // Plantilla activa conocida ANTES de que `config` termine de cargar (ver
  // forceSSR.ts § __homeTemplate) — solo la usa el skeleton de Inicio.tsx,
  // mientras `config` todavía es null. Con `config` ya cargado, gana siempre
  // lo que diga `config.appearance.homeTemplate` (puede ser null de verdad,
  // no solo "todavía no llegó"): por eso no es un default de `homeTemplate`,
  // es un valor aparte que solo se usa cuando `config` es null. Sin esto, la
  // pantalla de carga de una tienda con plantilla activa mostraba el header
  // y los colores clásicos por un instante (bug real, reportado: "aparece
  // la plantilla original de apariencia" en la carga).
  homeTemplateSSR?: string | null
  // La página dibuja su propio header y este envoltorio no tiene que poner
  // ninguno. Hoy lo usa solo el home con una plantilla que declara
  // `headerPropio` (ver tipos.ts): ese navbar es parte del diseño de la
  // plantilla —cambia la forma, los íconos y hasta dónde va el buscador— y
  // la única manera de que salga idéntico a su vitrina es dejar que lo
  // dibuje ella, con las acciones reales enchufadas adentro.
  //
  // El resto de las páginas (catálogo, ficha, carrito) siguen con el header
  // de siempre, pintado con la paleta de la plantilla — mismo criterio que
  // ya regía para Vidriera y Escaparate.
  sinHeader?: boolean
  children: ReactNode
}

export function StorefrontChrome({ tienda, config, anuncio = false, homeTemplateSSR = null, sinHeader = false, children }: Props) {
  // El slug sale del router y no de un prop: Chrome lo envuelve TODO el
  // storefront y agregar un prop obligatorio obligaría a tocar cada página.
  // Sirve igual accediendo por subdominio — el middleware reescribe a
  // /tienda/[slug], así que `query.slug` está en los dos modos.
  const router = useRouter()
  const { slug } = router.query as { slug?: string }
  const base = `/tienda/${slug}`
  // De qué lado del breakpoint dibujar el navbar de la plantilla. Estaba fijo
  // en escritorio: un cliente entrando desde el teléfono al catálogo se comía
  // el header ancho, con el panel lateral de 232px incluido.
  const movil = useMovilPlantilla()
  const homeTemplate = config ? (config.appearance?.homeTemplate ?? null) : homeTemplateSSR
  const plantilla = definicionPlantilla(homeTemplate)
  // Los enlaces reales del header, para el nav propio de la plantilla.
  const navReal = navRealDe(config?.appearance?.headerLinks)
  // La paleta y la tipografía de la plantilla mandan SIEMPRE, en toda la
  // tienda y sin importar el modo oscuro del visitante (pedido explícito:
  // "los colores de las plantillas quedan fijos y deben aplicarse a todo el
  // storefront al igual que su tipografía").
  //
  // Antes se salteaban con el modo oscuro puesto, porque las primeras
  // plantillas solo definían su versión clara y el resultado era el fondo
  // negro de siempre con el primario clarito encima. Hoy cada plantilla
  // declara su tema completo —`oscuro: true` para las que ya son oscuras,
  // como Premium— así que ese recorte solo lograba que la ficha de producto
  // se viera con los colores de Órbita y no con los de la plantilla (bug
  // reportado con captura).
  const varsPlantilla = plantilla ? variablesDeTema(plantilla.tema) : undefined
  // "Estilo de header" de Apariencia (Configuración → Apariencia → Diseño y
  // layout). Hasta acá el valor se guardaba bien pero NUNCA se leía en ningún
  // lado: la tienda real mostraba el mismo layout sea cual sea la opción
  // elegida (reportado con captura).
  //
  // Después se leyó, pero solo SIN plantilla activa: con una puesta, el
  // ajuste volvía a no hacer nada. Eso era demasiado — pedido explícito:
  // "centradas o al costado del logo eso es para editar en apariencia". La
  // plantilla aporta el DISEÑO (colores, tipografía, forma, íconos); QUÉ
  // enlaces se muestran y dónde se ubican es del dueño. Mismo criterio que el
  // pie: diseño de la plantilla, contenido de la tienda.
  //
  // La única excepción es `centrado`: una plantilla que lo declara (Vidriera)
  // lo tiene como identidad —logo al medio con el buscador debajo—, así que
  // ahí sí manda ella. `navCentrada` y `sinNav` pasan a valer siempre.
  const headerLayout = config?.appearance?.headerLayout
  const centrado = headerCentrado(homeTemplate) || headerLayout === 'centered'
  const bold = headerBold(homeTemplate)
  const navCentrada = headerLayout === 'standard'
  const sinNav = headerLayout === 'minimal'
  // El ícono de marca es opcional SOLO bajo una plantilla que lo declare
  // (`headerBold`, hoy Escaparate) — para cualquier otra página/plantilla
  // sigue mostrándose siempre, sin cambios. Guardado en homeTemplateData
  // (JSON por plantilla, ver home-template-data.dto.ts) porque es contenido
  // de ESA plantilla, no de Apariencia general.
  const logoIcono = bold ? (config?.appearance?.homeTemplateData?.mostrarIconoLogo ?? false) : true
  // ¿Esta página dibuja el header de la plantilla en vez del clásico? El home
  // no: ya viene adentro de su propio `Home()` (por eso `sinHeader`).
  const usaHeaderPropio = !sinHeader && !!plantilla && LAYOUTS_CON_HEADER_PROPIO.has(plantilla.layout)
  // Circuito y su panel lateral: el header no es una franja sino una columna,
  // así que el contenido de la página va a su derecha. En celular su bloque ya
  // dibuja una barra común arriba y se apila como el resto.
  const lateral = usaHeaderPropio && !!plantilla?.headerLateral && !movil
  // La barra "Tu pedido" de abajo (BarraPedido.tsx): solo con la config ya
  // cargada y la tienda vendiendo (en vitrina no hay carrito), y nunca en el
  // carrito ni en el checkout, donde ya se está comprando.
  const conBarraPedido = !!config && config.business?.mode !== 'SHOWCASE' && !esRutaDeCompra(router.pathname)

  // Las tipografías de la plantilla. `loadFont()` de Apariencia no las conoce
  // (varias piden pesos 800/900), por eso su propio cargador. Vive acá y no en
  // Inicio: las variables CSS ya decían la fuente en TODAS las vistas, pero el
  // archivo solo se bajaba en la portada, así que el catálogo y la ficha caían
  // a la fuente de fallback.
  useEffect(() => {
    if (plantilla) cargarFuentes()
  }, [plantilla])

  return (
    <div style={{ minHeight: '100vh', background: 'var(--color-bg)', ...varsPlantilla }}>
      {/* Los estilos propios de las plantillas (reveals, hover de fotos,
          marquee, botones). También estaban solo en la portada, y son los que
          hacen `.pl-b { position: absolute; opacity: 0 }`: sin ellos la
          segunda foto de una ProductCard con tema no se apilaba sobre la
          primera sino que se dibujaba AL LADO, y el crossfade del hover no
          existía. Se veía en "También te puede gustar" de la ficha. */}
      {plantilla && <style>{PLANTILLA_CSS}</style>}
      {/* Tienda demo: la franja para pasar de la tienda de ropa a la de
          tecnología (y al panel). Arriba de todo, en todas las páginas. */}
      {esSlugDemo(slug) && slug && <BarraDemo slug={slug} />}
      {/* Cartelera ARRIBA del header, no debajo — así la dibujan las dos
          maquetas (Vidriera y Escaparate, ver homes.tsx: `<Marquee>`/el div
          fijo van antes de `<HeaderCentrado>`/el navbar) y el propio preview
          de Apariencia (StorePreview.tsx: "Announcement bar" antes de
          "Header"). Quedó al revés acá siendo la única pieza de la tienda
          real que dibujaba primero el header — bug reportado con captura
          (Escaparate aplicada vs. la maqueta original).

          Con una plantilla que dibuja su propio header (`usaHeaderPropio`) el
          anuncio ya viene adentro de ese header (`anuncio: anuncioReal(...)`
          más abajo): dibujar también este salía DOBLE en el catálogo y en las
          categorías — la franja de la plantilla y, debajo, la barra clásica
          (reportado con captura en Cruzyparfums, plantilla Sobrio). */}
      {anuncio && !usaHeaderPropio && (
        <AnnouncementBar
          text={config?.appearance?.shippingText}
          visible={config?.appearance?.showAnnouncementBar ?? true}
          scroll={config?.appearance?.announcementScroll ?? false}
          dark={centrado}
        />
      )}
      {/* Cuenta regresiva "en todas las páginas" (paquete Avanzado). Va DEBAJO
          del AnnouncementBar y no en su lugar: son dos cosas distintas y el
          dueño puede tener las dos. Si el countdown está configurado como "solo
          en la portada", esto no dibuja nada — lo dibuja Inicio.tsx. */}
      {slug && <CountdownBanner slug={slug} lugar="ALL_PAGES" />}
      {/* El header de la plantilla, en TODAS las vistas — no solo la portada.
          Es el mismo JSX que dibuja su bloque en homes.tsx, así que el
          catálogo y la ficha de producto se ven con la misma marca, la misma
          tipografía y los mismos íconos que el home (antes la ficha salía con
          el header clásico de Órbita, reportado con captura). El home no lo
          dibuja acá: ya viene adentro de su propio `Home()` — por eso
          `sinHeader`. */}
      {usaHeaderPropio && plantilla ? (
        // Circuito: su header es una COLUMNA al costado, así que el contenido
        // de la página va a su derecha y no debajo. El resto se apila como
        // siempre. En celular su propio bloque ya dibuja una barra arriba.
        <div style={lateral ? { display: 'flex', alignItems: 'flex-start' } : undefined}>
        <PlantillaHome
          p={{
            ...plantilla,
            marca: tienda.nombre || plantilla.marca,
            tagline: config?.appearance?.tagline?.trim() ?? '',
            links: navReal.map(l => l.label),
            sec: config?.appearance?.homeTemplateData?.secciones ?? undefined,
            // El anuncio y el buscador son del header, así que valen en
            // todas las vistas y no solo en la portada.
            anuncio: anuncioReal(config?.appearance, config?.appearance?.homeTemplateData?.secciones ?? undefined),
            ocultarBuscador: config?.appearance?.showSearch === false,
          }}
          movil={movil}
          soloHeader
          acciones={{
            irAInicio: () => router.push(`${base}/`),
            irACatalogo: () => router.push(`${base}/catalogo`),
            irACategoria: (s) => router.push(`${base}/catalogo?cat=${encodeURIComponent(s)}`),
            irAProducto: (s) => router.push(`${base}/producto/${s}`),
            navLayout: (headerLayout ?? undefined) as 'full' | 'standard' | 'centered' | 'minimal' | undefined,
            nav: navReal.map(l => ({ label: l.label, onClick: () => router.push(`${base}${l.path}`) })),
            renderAcciones: ({ movil: m }) => (
              <AccionesPlantilla t={plantilla.tema} movil={m} esVidriera={config?.business?.mode === 'SHOWCASE'} />
            ),
            renderBuscador: ({ placeholder }) => (config?.appearance?.showSearch ?? true) ? <BuscadorPlantilla t={plantilla.tema} placeholder={placeholder || undefined} /> : null,
          }}
        />
        {lateral && <div style={{ flex: 1, minWidth: 0 }}>{children}</div>}
        </div>
      ) : !sinHeader && (
        <StorefrontHeader
          tienda={tienda}
          logoUrl={config?.appearance?.logoUrl}
          headerLinks={config?.appearance?.headerLinks}
          showSearch={config?.appearance?.showSearch ?? true}
          esVidriera={config?.business?.mode === 'SHOWCASE'}
          centrado={centrado}
          escaparate={bold}
          logoIcono={logoIcono}
          navCentrada={navCentrada}
          sinNav={sinNav}
          // Solo sin plantilla: con una activa, la marca es parte de SU diseño.
          marca={plantilla ? undefined : leerMarca(config?.appearance?.homeTemplateData?.secciones)}
        />
      )}
      {/* Con header lateral el contenido ya se dibujó adentro de la fila, a la
          derecha del panel — ver arriba. */}
      {!lateral && children}
      <EspacioBarraPedido habilitada={conBarraPedido} />
      <BarraPedido base={base} habilitada={conBarraPedido} />
    </div>
  )
}
