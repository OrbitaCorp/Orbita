// ─── Colores y medidas de las pantallas propias de la app ───────────────────
//
// Son pocas (carga, bloqueo, sin conexión, error y la invitación a las
// notificaciones) y son la misma escena que la entrada de la web y Resumen: el
// cielo y los anillos salen de apps/web/src/modules/superadmin/cielo.ts, y la
// hoja, clara u oscura según el teléfono, de estilo.ts, en esa misma carpeta.
// Si esos cambian, se cambian acá. El color del cielo está también en app.json
// (la imagen de arranque) y los de los anillos, en scripts/generar-iconos.cjs.

export const COLORES = {
  fondo: '#050A18',
  sobreFondo: '#FFFFFF',
} as const

/** Cuánto baja la curva del planeta en los costados y el ancho de cada anillo: --flecha y --anillo de la web. */
export const HORIZONTE = {
  telefono: { flecha: 24, anillo: 18 },
  tablet: { flecha: 40, anillo: 20 },
  acostado: { flecha: 12, anillo: 6 },
} as const

/** La hoja donde van los textos y los botones. */
export interface Hoja {
  fondo: string
  /** En una tablet el panel lleva la hoja de la compu. */
  fondoAncho: string
  titulo: string
  cuerpo: string
  tenue: string
  error: string
  primario: string
  sobrePrimario: string
  /** El botón que no se puede tocar. */
  apagado: string
  /** Velo al apretar un botón en Android (misma idea que .ds-hover de la web). */
  velo: string
  veloPrimario: string
}

export const HOJA: { clara: Hoja; oscura: Hoja } = {
  clara: {
    fondo: '#F2F4F7', fondoAncho: '#FFFFFF', titulo: '#0F131A', cuerpo: '#343C49', tenue: '#586170', error: '#A4262B',
    primario: '#2563EB', sobrePrimario: '#FFFFFF', apagado: '#E3E7ED',
    velo: 'rgba(15,19,26,0.08)', veloPrimario: 'rgba(255,255,255,0.20)',
  },
  oscura: {
    fondo: '#060A14', fondoAncho: '#0A0F1B', titulo: '#F3F6FC', cuerpo: '#C3CBDB', tenue: '#97A2B8', error: '#F79DA0',
    primario: '#62A0FF', sobrePrimario: '#050A18', apagado: '#161E30',
    velo: 'rgba(255,255,255,0.10)', veloPrimario: 'rgba(5,10,24,0.16)',
  },
}

// Objetivo táctil mínimo: 44pt en iOS y 48dp en Android.
export const TOQUE_MINIMO = 48

// Para las pantallas que tapan todo lo demás (carga, avisos).
export const CUBRE_TODO = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const

/**
 * ¿El color es oscuro? Decide si los íconos de la barra de estado van claros
 * u oscuros. Luminancia relativa de WCAG, con el corte donde el texto blanco
 * y el negro contrastan igual.
 */
export function esOscuro(hex: string): boolean {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!m) return true
  const canal = (v: string) => {
    const c = parseInt(v, 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const luminancia = 0.2126 * canal(m[1]) + 0.7152 * canal(m[2]) + 0.0722 * canal(m[3])
  return luminancia < 0.179
}
