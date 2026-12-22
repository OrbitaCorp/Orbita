// ─── Colores y medidas de las pantallas propias de la app ───────────────────
//
// Son pocas (carga, sin conexión, error) y usan la paleta oscura de Órbita:
// la misma del login y del alta de la web (.tuo-espacio, en
// apps/web/src/modules/turnos/_shared/orbita/estilo.tsx). Si esa paleta
// cambia, se cambia acá.

export const COLORES = {
  fondo: '#000000',
  superficie: '#0D1322',
  borde: 'rgba(147,197,253,0.18)',
  texto: '#F1F5FD',
  cuerpo: '#B6C2DA',
  tenue: '#8794B2',
  primario: '#60A5FA',
  sobrePrimario: '#05080F',
  // Velo al apretar un botón (misma idea que .ds-hover de la web).
  velo: 'rgba(255,255,255,0.12)',
} as const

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
