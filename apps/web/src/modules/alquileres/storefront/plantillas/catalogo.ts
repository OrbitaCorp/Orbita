// Las plantillas del sitio de un alojamiento: cinco portadas distintas, no una
// paleta cambiada. Cada una trae su composición (Portadas.tsx), sus colores, su
// par tipográfico y sus bordes, y todo el sitio (la ficha de cada propiedad, la
// reserva, "Mi reserva") se viste con lo mismo.
//
// El dueño elige una en su panel (Tu sitio) y carga su foto de portada, su
// título y su descripción: el resto sale de sus propiedades. Se guarda en
// `datos.publico.apariencia` de la config de reservas, que el sitio ya lee.
//
// Con ?plantilla=<id> en la portada se mira otra sin guardarla: la usa la vista
// previa del panel. Solo acepta los ids de acá.
//
// Referencias: The Shippen (foto entera con las fechas adentro), Rental12
// (agencia, con el buscador montado sobre la foto) y Cabo (editorial).

export type PlantillaId = 'horizonte' | 'agencia' | 'casona' | 'agenda' | 'refugio'

export interface PlantillaAlojamiento {
  id: PlantillaId
  nombre: string
  /** Para quién va, en una línea. */
  para: string
  queTrae: string
  /** Familias de Google Fonts (css2). */
  fuentes: string[]
  titulo: string
  texto: string
  /** Arranca en oscuro; el visitante lo puede dar vuelta. */
  oscuro: boolean
  /** Tres colores para la miniatura: fondo, marca y texto. */
  muestra: [string, string, string]
  claro: string
  noche: string
}

const NOCHE = '--color-bg: #10130F; --color-border: #2C322A; --color-border-strong: #414A3E; --color-text: #F4F2EA; --color-body: #CFCDC2; --color-muted: #A3A497; --color-subtle: #74776B; --color-surface: #181C16; --color-surface-alt: #232920;'

export const PLANTILLAS: PlantillaAlojamiento[] = [
  {
    id: 'horizonte', nombre: 'Horizonte', para: 'Cabañas, quintas y lugares con paisaje', oscuro: false,
    queTrae: 'Tu mejor foto a pantalla completa, con las fechas adentro.',
    fuentes: ['Marcellus', 'Mulish:wght@400;500;600;700'], titulo: "'Marcellus', Georgia, serif", texto: "'Mulish', system-ui, sans-serif",
    muestra: ['#FDFCF8', '#2F5D46', '#1C2A22'],
    claro: '--color-bg: #FDFCF8; --color-border: #E3E0D4; --color-border-strong: #C6C3B4; --color-text: #1C2A22; --color-body: #3C4A42; --color-muted: #5D6B62; --color-surface: #F4F2EA; --color-surface-alt: #E8E5D8; --color-primary: #2F5D46; --color-primary-h: #234835; --color-primary-bg: #DFEBE3; --chip-primary-fg: #234835; --color-on-primary: #FFFFFF; --rv-r: 14px; --rv-r-sm: 10px;',
    noche: `${NOCHE} --color-primary: #8FC7A6; --color-primary-h: #A9D6BB; --color-primary-bg: #24392D; --chip-primary-fg: #B9E0C8; --color-on-primary: #0E1F16; --rv-r: 14px; --rv-r-sm: 10px;`,
  },
  {
    id: 'agencia', nombre: 'Agencia', para: 'Varias propiedades o una administración', oscuro: false,
    queTrae: 'Buscador grande por fechas, filtros y todas tus propiedades en grilla.',
    fuentes: ['Plus+Jakarta+Sans:wght@400;500;600;700;800'], titulo: "'Plus Jakarta Sans', system-ui, sans-serif", texto: "'Plus Jakarta Sans', system-ui, sans-serif",
    muestra: ['#FFFFFF', '#C2410C', '#0B1F3A'],
    claro: '--color-bg: #FFFFFF; --color-border: #DFE6EF; --color-border-strong: #BCC9D9; --color-text: #0B1F3A; --color-body: #33465F; --color-muted: #566A84; --color-surface: #F3F6FA; --color-surface-alt: #E3EAF3; --color-primary: #C2410C; --color-primary-h: #9A3412; --color-primary-bg: #FFEDE2; --chip-primary-fg: #9A3412; --color-on-primary: #FFFFFF; --rv-r: 18px; --rv-r-sm: 12px;',
    noche: '--color-bg: #0A1422; --color-border: #22334A; --color-border-strong: #354964; --color-text: #F1F5FA; --color-body: #C4D0DF; --color-muted: #94A6BC; --color-subtle: #64768D; --color-surface: #101D2E; --color-surface-alt: #1A2A3F; --color-primary: #FB923C; --color-primary-h: #FDBA74; --color-primary-bg: #4A2410; --chip-primary-fg: #FDBA74; --color-on-primary: #2A1205; --rv-r: 18px; --rv-r-sm: 12px;',
  },
  {
    id: 'casona', nombre: 'Casona', para: 'Casas con historia, posadas y hoteles chicos', oscuro: false,
    queTrae: 'Estilo revista: títulos con serifa, foto en arco y mucho aire.',
    fuentes: ['Cormorant+Garamond:ital,wght@0,500;0,600;1,500', 'Jost:wght@400;500;600'], titulo: "'Cormorant Garamond', Georgia, serif", texto: "'Jost', system-ui, sans-serif",
    muestra: ['#FAF6EF', '#9A4B2F', '#2E2018'],
    claro: '--color-bg: #FAF6EF; --color-border: #E2D6C4; --color-border-strong: #C5B49B; --color-text: #2E2018; --color-body: #53443A; --color-muted: #75645A; --color-surface: #F2EADD; --color-surface-alt: #E7DBC8; --color-primary: #9A4B2F; --color-primary-h: #7C3A23; --color-primary-bg: #F3DED2; --chip-primary-fg: #7C3A23; --color-on-primary: #FFFFFF; --rv-r: 2px; --rv-r-sm: 2px;',
    noche: '--color-bg: #17110D; --color-border: #382C23; --color-border-strong: #514236; --color-text: #F6EFE4; --color-body: #D5C8B8; --color-muted: #AC9C8B; --color-subtle: #7B6D60; --color-surface: #201813; --color-surface-alt: #2D231C; --color-primary: #E09A78; --color-primary-h: #EBB397; --color-primary-bg: #47291C; --chip-primary-fg: #EBB397; --color-on-primary: #2A140A; --rv-r: 2px; --rv-r-sm: 2px;',
  },
  {
    id: 'agenda', nombre: 'Agenda', para: 'Quien quiere que se vea al toque qué hay libre', oscuro: false,
    queTrae: 'El calendario abierto y con precio, al lado de las fotos.',
    fuentes: ['Outfit:wght@400;500;600;700'], titulo: "'Outfit', system-ui, sans-serif", texto: "'Outfit', system-ui, sans-serif",
    muestra: ['#F2FAF8', '#0F766E', '#10302D'],
    claro: '--color-bg: #FFFFFF; --color-border: #D8E9E6; --color-border-strong: #ADCDC8; --color-text: #10302D; --color-body: #35524F; --color-muted: #54706D; --color-surface: #F0FAF8; --color-surface-alt: #DCF1ED; --color-primary: #0F766E; --color-primary-h: #115E59; --color-primary-bg: #CCEFEA; --chip-primary-fg: #115E59; --color-on-primary: #FFFFFF; --rv-r: 24px; --rv-r-sm: 14px;',
    noche: '--color-bg: #0A1716; --color-border: #1F3634; --color-border-strong: #31504D; --color-text: #EEF8F6; --color-body: #C0D5D2; --color-muted: #8FAAA6; --color-subtle: #5F7B78; --color-surface: #10211F; --color-surface-alt: #193230; --color-primary: #5EEAD4; --color-primary-h: #99F6E4; --color-primary-bg: #134E4A; --chip-primary-fg: #99F6E4; --color-on-primary: #042F2E; --rv-r: 24px; --rv-r-sm: 14px;',
  },
  {
    id: 'refugio', nombre: 'Refugio', para: 'Domos, cabañas de diseño y escapadas en pareja', oscuro: true,
    queTrae: 'Oscura y de película: fotos enormes que se recorren de costado.',
    fuentes: ['Bricolage+Grotesque:wght@500;600;700', 'Figtree:wght@400;500;600;700'], titulo: "'Bricolage Grotesque', system-ui, sans-serif", texto: "'Figtree', system-ui, sans-serif",
    muestra: ['#10130F', '#E8B45A', '#F4F2EA'],
    claro: '--color-bg: #F8F5EF; --color-border: #E0DACD; --color-border-strong: #C3BBA8; --color-text: #1D1F18; --color-body: #46483D; --color-muted: #64665A; --color-surface: #EFEADF; --color-surface-alt: #E3DCCC; --color-primary: #8A5A0B; --color-primary-h: #6D4607; --color-primary-bg: #F5E4C2; --chip-primary-fg: #6D4607; --color-on-primary: #FFFFFF; --rv-r: 10px; --rv-r-sm: 8px;',
    noche: `${NOCHE} --color-primary: #E8B45A; --color-primary-h: #F1C983; --color-primary-bg: #453312; --chip-primary-fg: #F1C983; --color-on-primary: #1D1505; --rv-r: 10px; --rv-r-sm: 8px;`,
  },
]

export const PLANTILLA_DE_FABRICA: PlantillaId = 'horizonte'

export const esPlantilla = (v: unknown): v is PlantillaId => typeof v === 'string' && PLANTILLAS.some(p => p.id === v)

export const plantillaPorId = (id: unknown): PlantillaAlojamiento => PLANTILLAS.find(p => p.id === id) ?? PLANTILLAS[0]

/** Pide las letras de una plantilla, una sola vez por página. */
export function cargarFuentes(p: PlantillaAlojamiento): void {
  if (typeof document === 'undefined') return
  const id = `als-fuentes-${p.id}`
  if (document.getElementById(id)) return
  const link = document.createElement('link')
  link.id = id
  link.rel = 'stylesheet'
  link.href = `https://fonts.googleapis.com/css2?${p.fuentes.map(f => `family=${f}`).join('&')}&display=swap`
  document.head.appendChild(link)
}

/** Los tokens de una plantilla, de día y de noche. */
export const cssDePlantilla = (p: PlantillaAlojamiento) => `
  .als[data-plantilla='${p.id}'] { ${p.claro} --als-ft: ${p.titulo}; --als-fb: ${p.texto}; }
  .als[data-plantilla='${p.id}'][data-oscuro='true'] { ${p.noche} }
`
