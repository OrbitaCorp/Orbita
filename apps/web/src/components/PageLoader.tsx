import { useEffect, useState, type CSSProperties } from 'react'
import { OrbitaLogo } from '@/design-system/components/OrbitaLogo'
import type { Tema } from '@/modules/ventas/panel/avanzado/plantillas/tipos'

// Lo que dura el desvanecido (la transición de opacidad de abajo), con margen.
const DESVANECIDO_MS = 400

// `title`: la marca que se muestra debajo del spinner. Por default "Órbita"
// (panel y checkout de la plataforma) — pero en el storefront de un negocio
// (subdominio/dominio propio) el visitante no tiene por qué saber qué es
// "Órbita": pasar el nombre real de la tienda ahí. `null` explícito (no
// omitir el prop) oculta el texto de marca por completo en vez de caer a
// "Órbita" — para el instante, muy raro, en que el nombre de la tienda
// todavía no se resolvió (ver _app.tsx).
//
// `tema`: el de la plantilla de Home activa, resuelto en el server
// (`__temaPlantilla`, ver forceSSR.ts). El loader se dibuja en _app.tsx, o
// sea AFUERA de `StorefrontChrome` — que es quien aplica la paleta de la
// plantilla al resto de la tienda. Sin esto, una tienda con plantilla
// arrancaba con el fondo de Apariencia y recién al hidratar saltaba al de la
// plantilla: un flash de otro color en cada carga. Se aplican solo los
// colores, no la tipografía: la fuente de la plantilla la baja
// `cargarFuentes()` en el chrome, así que durante el loader todavía no está
// y el texto de marca saltaría de fuente a mitad de la transición.
type Props = { visible: boolean; message?: string; title?: string | null; tema?: Tema | null }

export function PageLoader({ visible, message, title = 'Órbita', tema = null }: Props) {
  const vars = (tema
    ? {
        '--color-bg':        tema.bg,
        '--color-text':      tema.text,
        '--color-muted':     tema.muted,
        '--color-primary':   tema.primary,
      }
    : {}) as CSSProperties

  // _app.tsx lo deja montado debajo de cada página, invisible, para volver a
  // mostrarlo con un desvanecido. Ya desvanecido, deja de dibujar lo de
  // adentro: sus animaciones son infinitas y, dibujadas, el navegador hacía 60
  // cuadros por segundo que nadie veía. En un celular eso es batería; en la app
  // de Órbita se vio a la vista web usar un núcleo entero con el panel quieto
  // (07/12). La capa sigue montada, así que vuelve a aparecer con su desvanecido.
  const [apagado, setApagado] = useState(false)
  useEffect(() => {
    if (visible) return
    const espera = setTimeout(() => setApagado(true), DESVANECIDO_MS)
    return () => {
      clearTimeout(espera)
      setApagado(false)
    }
  }, [visible])

  return (
    <div
      aria-hidden={!visible}
      style={{
        ...vars,
        position:       'fixed',
        inset:          0,
        zIndex:         9999,
        display:        'flex',
        flexDirection:  'column',
        alignItems:     'center',
        justifyContent: 'center',
        gap:            28,
        background:     'var(--color-bg)',
        transition:     'opacity 300ms ease',
        opacity:        visible ? 1 : 0,
        pointerEvents:  visible ? 'auto' : 'none',
      }}
    >
      {!apagado && (<>

      {/* Glow radial de fondo — más visible en dark mode. Sale del primario
          (antes era un azul clavado, que sobre una plantilla de otro color
          dejaba un halo azulado que no pertenecía a la paleta). */}
      <div style={{
        position:     'absolute',
        inset:        0,
        background:   'radial-gradient(ellipse 520px 520px at 50% 50%, color-mix(in srgb, var(--color-primary) 8%, transparent) 0%, transparent 70%)',
        pointerEvents:'none',
      }} />

      {/* El logo del home, girando. En la tienda de un negocio va con los
          colores de la tienda, no con el azul de Órbita. */}
      <OrbitaLogo size={72} cargando tono={title === 'Órbita' ? 'marca' : 'tema'} />

      {/* Texto — entra con fadeUp */}
      <div style={{
        display:        'flex',
        flexDirection:  'column',
        alignItems:     'center',
        gap:            10,
        animation:      'fadeUp 0.5s ease forwards',
      }}>

        {title && (
          <span style={{
            fontSize:      20,
            fontWeight:    title === 'Órbita' ? 900 : 700,
            letterSpacing: '-0.02em',
            color:         'var(--color-text)',
          }}>
            {title}
          </span>
        )}

        {/* Mensaje opcional (ej. "Redirigiendo a Mercado Pago…") — sin esto,
            un salto a un sitio externo (no una navegación de Next.js) se
            veía como una pantalla en blanco sin explicación. */}
        {message && (
          <span style={{ fontSize: 13, color: 'var(--color-muted)', textAlign: 'center' }}>
            {message}
          </span>
        )}

        {/* Tres puntos pulsantes con stagger */}
        <div style={{ display: 'flex', gap: 5 }}>
          {([0, 0.2, 0.4] as const).map((delay, i) => (
            <span
              key={i}
              style={{
                display:      'block',
                width:        5,
                height:       5,
                borderRadius: '50%',
                background:   'var(--color-muted)',
                animation:    `blink 1.4s ease-in-out infinite ${delay}s`,
              }}
            />
          ))}
        </div>

      </div>
      </>)}
    </div>
  )
}
