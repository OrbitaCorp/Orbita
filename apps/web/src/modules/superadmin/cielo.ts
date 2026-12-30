// ─── El cielo de Órbita ──────────────────────────────────────────────────────
//
// La portada de orbita.site es un planeta visto desde cerca: arriba el espacio,
// abajo el suelo, y en el borde la atmósfera en anillos azules planos. En el
// panel es la misma escena: el suelo es la hoja donde se trabaja, y el cielo
// lleva lo más importante (el número del mes, la entrada) y el menú de la compu.
// El cielo es el mismo en claro y en oscuro: lo que cambia es el suelo.
//
// Es solo escena: los gráficos y los botones no salen de los anillos.

export const CIELO = {
  fondo: '#050A18',
  tinta: '#FFFFFF',
  tintaSuave: '#B7C9F0',
  /** Los anillos, del suelo hacia afuera. */
  anillos: ['#2F6BF0', '#1C50C9', '#143A94', '#0D2560', '#0A1839'],
  borde: '#E3EEFF',
} as const

// Se dibuja con una elipse más ancha que la pantalla: sus sombras sin difuminar
// son los anillos, parejos en cualquier ancho y sin medir nada con JavaScript
// (la entrada de la app ya sale dibujada del servidor).
//   --flecha  cuánto baja la curva en los costados
//   --anillo  el ancho de cada anillo
//   --suelo   el color de la hoja
export const ESTILO_HORIZONTE = `
.sa-horizonte { --flecha: 24px; --anillo: 18px; position: absolute; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; }
.sa-horizonte::before {
  content: ''; position: absolute; left: -60%; width: 220%; top: calc(100% - var(--flecha)); height: calc(var(--flecha) * 18.3); border-radius: 50%; background: var(--suelo);
  box-shadow: 0 0 0 1.5px ${CIELO.borde}, 0 0 0 var(--anillo) ${CIELO.anillos[0]}, 0 0 0 calc(var(--anillo) * 2) ${CIELO.anillos[1]}, 0 0 0 calc(var(--anillo) * 3) ${CIELO.anillos[2]}, 0 0 0 calc(var(--anillo) * 4) ${CIELO.anillos[3]}, 0 0 0 calc(var(--anillo) * 5.8) ${CIELO.anillos[4]};
}
.sa-horizonte svg { position: absolute; left: 0; width: 100%; height: calc(var(--flecha) + 2px); top: calc(100% - var(--flecha) - var(--anillo) * 4.85); overflow: visible; }
.sa-horizonte path { fill: none; stroke: rgba(191,219,254,0.34); stroke-width: 1; stroke-dasharray: 4 7; vector-effect: non-scaling-stroke; }
.sa-horizonte i { position: absolute; left: 41%; top: calc(100% - var(--flecha) * 0.967 - var(--anillo) * 4.85); width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; background: #fff; }
`
