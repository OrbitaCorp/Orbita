// Tipos, 10 plantillas visuales y helpers del rubro Turismo (Traslados / Excursiones / Agencia).
// Fuente única de verdad compartida entre el storefront público y el panel admin.
// La lista de ids tiene que coincidir con TURISMO_HOME_TEMPLATES de la API (set-home-template.dto.ts): tipos.test.ts lo
// controla. Orbi por WhatsApp manda los links de vista previa de a 5 (whatsapp-dueno-disenos.ts en la API).

import { contraste, onColorPara } from '@/lib/storefront/primarioTema'
import type { StorefrontConfigResponse } from '@/lib/storefront/api'
import type { Producto } from '@/lib/storefront/types'
import { EN_ESPANOL, type Frase, type Traductor } from './idiomas'

export type PlantillaTurismoId =
  | 'turismo-selva'
  | 'turismo-ejecutivo'
  | 'turismo-postal'
  | 'turismo-costa'
  | 'turismo-nocturno'
  | 'turismo-aventura'
  | 'turismo-iguazu'
  | 'turismo-fauna'
  | 'turismo-ruinas'
  | 'turismo-ruta'

export const PLANTILLAS_TURISMO_IDS: readonly PlantillaTurismoId[] = [
  'turismo-selva',
  'turismo-ejecutivo',
  'turismo-postal',
  'turismo-costa',
  'turismo-nocturno',
  'turismo-aventura',
  'turismo-iguazu',
  'turismo-fauna',
  'turismo-ruinas',
  'turismo-ruta',
] as const

export function esRubroTurismo(industry?: string | null): boolean {
  return (industry ?? '').trim().toLowerCase() === 'turismo'
}

/** ¿El sitio es el de Traslados (portada y página por destino) y no una tienda? */
export function tieneSitioDeTraslados(industry?: string | null, homeTemplate?: string | null): boolean {
  return esRubroTurismo(industry) || esPlantillaTurismo(homeTemplate)
}

export function esPlantillaTurismo(id?: string | null): id is PlantillaTurismoId {
  return !!id && (PLANTILLAS_TURISMO_IDS as readonly string[]).includes(id)
}

export type BloqueTurismo = 'cotizador' | 'destinos' | 'vehiculos' | 'choferes' | 'nosotros' | 'opiniones' | 'blog'

/**
 * Lo que hace que una plantilla no sea otra con distinto color. Cada una declara sus formas y su orden, y las dibujan
 * storefront/{PortadaDiseno,DestinosDiseno,NosotrosDiseno,OpinionesDiseno,piezas}.tsx. Todas muestran los mismos datos:
 * lo que el dueño carga se ve en cualquiera. tipos.test.ts controla que no haya dos parecidas.
 */
export interface DisenoTurismo {
  cabecera: 'clara' | 'centrada' | 'fuerte'
  portada: 'izquierda' | 'formulario' | 'centrada' | 'dosColumnas' | 'panel' | 'afiche' | 'lamina' | 'collage' | 'boleto' | 'marco'
  destinos: 'tarjetas' | 'foto' | 'apaisadas' | 'lista' | 'mosaico' | 'alternados' | 'redondos' | 'recorrido' | 'compactas' | 'altas'
  vehiculos: 'tarjetas' | 'filas' | 'foto' | 'banda'
  nosotros: 'fotoIzquierda' | 'fotoDerecha' | 'columnas' | 'fondo'
  opiniones: 'tarjetas' | 'citas' | 'columnas' | 'tira'
  /** Las portadas 'formulario' y 'marco' llevan el cotizador adentro: no tiene lugar acá. */
  orden: readonly BloqueTurismo[]
  radioBoton: number
}

export interface PlantillaTurismoDef {
  id: PlantillaTurismoId
  nombre: string
  subtitulo: string
  idealPara: string
  oscuro: boolean
  diseno: DisenoTurismo
  // Tokens de color (contraste AA >= 4.5:1 verificado)
  bg: string
  surface: string
  surfaceSoft: string
  text: string
  muted: string
  border: string
  primary: string
  onPrimary: string
  accent: string
  onAccent: string
  heroOverlay: string
  heroDefaultImg: string
  sobreDefaultImg: string
  radius: number
  fontHeading: string
  fontBody: string
}

export const PLANTILLAS_TURISMO: readonly PlantillaTurismoDef[] = [
  {
    id: 'turismo-selva',
    nombre: 'Selva Editorial',
    subtitulo: 'Verde profundo, crema cálido y fotos protagonistas',
    idealPara: 'Cataratas, Iguazú, traslados y recorridos de naturaleza',
    oscuro: false,
    diseno: {
      cabecera: 'clara', portada: 'izquierda', destinos: 'tarjetas', vehiculos: 'tarjetas', nosotros: 'fotoIzquierda', opiniones: 'tarjetas',
      orden: ['cotizador', 'destinos', 'vehiculos', 'choferes', 'nosotros', 'opiniones', 'blog'],
      radioBoton: 12,
    },
    bg: '#FAF8F4',
    surface: '#FFFFFF',
    surfaceSoft: '#F1EFE8',
    text: '#14261C',
    muted: '#4A5D52',
    border: '#E2DFD5',
    primary: '#14532D',
    onPrimary: '#FFFFFF',
    accent: '#C2410C',
    onAccent: '#FFFFFF',
    heroOverlay: 'linear-gradient(135deg, rgba(12, 42, 24, 0.86) 0%, rgba(20, 83, 45, 0.56) 55%, rgba(12, 42, 24, 0.72) 100%)',
    heroDefaultImg: '/plantillas-turismo/cataratas-hero.jpg',
    sobreDefaultImg: '/plantillas-turismo/mis-selva-iguazu.jpg',
    radius: 18,
    fontHeading: "'Playfair Display', Georgia, 'Times New Roman', serif",
    fontBody: "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'turismo-ejecutivo',
    nombre: 'Ejecutivo & Aeropuerto',
    subtitulo: 'Sobria, con el formulario para pedir precio al lado del título',
    idealPara: 'Remises ejecutivos, aeropuerto, hoteles y viajes corporativos',
    oscuro: false,
    diseno: {
      cabecera: 'clara', portada: 'formulario', destinos: 'compactas', vehiculos: 'filas', nosotros: 'columnas', opiniones: 'columnas',
      orden: ['destinos', 'nosotros', 'vehiculos', 'choferes', 'opiniones', 'blog'],
      radioBoton: 12,
    },
    bg: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceSoft: '#EEF2F6',
    text: '#0F172A',
    muted: '#475569',
    border: '#E2E8F0',
    primary: '#0F172A',
    onPrimary: '#FFFFFF',
    accent: '#0284C7',
    onAccent: '#FFFFFF',
    heroOverlay: 'linear-gradient(135deg, rgba(15, 23, 42, 0.90) 0%, rgba(30, 41, 59, 0.72) 100%)',
    heroDefaultImg: '/plantillas-turismo/mis-puente-posadas.jpg',
    sobreDefaultImg: '/plantillas-turismo/mis-atardecer-puerto-iguazu.jpg',
    radius: 14,
    fontHeading: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
    fontBody: "'Inter', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'turismo-postal',
    nombre: 'Postal Inmersiva',
    subtitulo: 'Título centrado sobre la foto y destinos a foto completa',
    idealPara: 'Agencias de viajes, tours fotográficos y circuitos multi-destino',
    oscuro: false,
    diseno: {
      cabecera: 'centrada', portada: 'centrada', destinos: 'foto', vehiculos: 'foto', nosotros: 'fondo', opiniones: 'citas',
      orden: ['cotizador', 'destinos', 'nosotros', 'vehiculos', 'choferes', 'opiniones', 'blog'],
      radioBoton: 12,
    },
    bg: '#F7F5F0',
    surface: '#FFFFFF',
    surfaceSoft: '#ECE7DD',
    text: '#18181B',
    muted: '#52525B',
    border: '#E4DFD3',
    primary: '#18181B',
    onPrimary: '#FFFFFF',
    accent: '#B45309',
    onAccent: '#FFFFFF',
    heroOverlay: 'linear-gradient(180deg, rgba(12, 12, 14, 0.42) 0%, rgba(12, 12, 14, 0.78) 100%)',
    heroDefaultImg: '/plantillas-turismo/mis-cataratas-aerea.jpg',
    sobreDefaultImg: '/plantillas-turismo/mis-arcoiris-cataratas.jpg',
    radius: 20,
    fontHeading: "'Playfair Display', Georgia, serif",
    fontBody: "'Inter', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'turismo-costa',
    nombre: 'Ruta & Boutique',
    subtitulo: 'Texto y foto lado a lado, destinos apaisados y el equipo bien arriba',
    idealPara: 'Choferes locales, tours familiares y experiencias a medida',
    oscuro: false,
    diseno: {
      cabecera: 'clara', portada: 'dosColumnas', destinos: 'apaisadas', vehiculos: 'filas', nosotros: 'fotoDerecha', opiniones: 'tira',
      orden: ['destinos', 'nosotros', 'choferes', 'cotizador', 'vehiculos', 'opiniones', 'blog'],
      radioBoton: 999,
    },
    bg: '#FFFBF5',
    surface: '#FFFFFF',
    surfaceSoft: '#F6EFE4',
    text: '#1C2A32',
    muted: '#54646E',
    border: '#EAE0D2',
    primary: '#0E7490',
    onPrimary: '#FFFFFF',
    accent: '#C2410C',
    onAccent: '#FFFFFF',
    heroOverlay: 'linear-gradient(135deg, rgba(14, 78, 99, 0.86) 0%, rgba(14, 116, 144, 0.54) 60%, rgba(194, 65, 12, 0.45) 100%)',
    heroDefaultImg: '/plantillas-turismo/triple-frontera.jpg',
    sobreDefaultImg: '/plantillas-turismo/mis-pasarelas.jpg',
    radius: 24,
    fontHeading: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
    fontBody: "'Inter', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'turismo-nocturno',
    nombre: 'VIP Privado',
    subtitulo: 'Oscura y dorada: primero el vehículo y después los destinos en lista, como una carta',
    idealPara: 'Traslados privados VIP, flota premium y viajes interprovinciales',
    oscuro: true,
    diseno: {
      cabecera: 'clara', portada: 'panel', destinos: 'lista', vehiculos: 'foto', nosotros: 'columnas', opiniones: 'tarjetas',
      orden: ['vehiculos', 'destinos', 'cotizador', 'nosotros', 'choferes', 'opiniones', 'blog'],
      radioBoton: 4,
    },
    bg: '#0B0F17',
    surface: '#131A26',
    surfaceSoft: '#1B2434',
    text: '#F8FAFC',
    muted: '#94A3B8',
    border: '#243044',
    primary: '#D97706',
    onPrimary: '#0B0F17',
    accent: '#F59E0B',
    onAccent: '#0B0F17',
    heroOverlay: 'linear-gradient(135deg, rgba(11, 15, 23, 0.92) 0%, rgba(19, 26, 38, 0.70) 55%, rgba(11, 15, 23, 0.88) 100%)',
    heroDefaultImg: '/plantillas-turismo/mis-luna-puente-posadas.jpg',
    sobreDefaultImg: '/plantillas-turismo/mis-cataratas-atardecer.jpg',
    radius: 16,
    fontHeading: "'Playfair Display', Georgia, serif",
    fontBody: "'Inter', system-ui, -apple-system, sans-serif",
  },
  // ── Las cinco de la segunda tanda (pedido de Mateo, 18/12/2026) ──────────
  // Todas claras: el tema oscuro de TurismoHome tiene el dorado de VIP Privado escrito a mano.
  // El rubro Turismo es de Misiones (Mateo, 18/12/2026): las fotos de las diez son de la provincia, una portada distinta
  // por plantilla (mis-*.jpg, de Pexels, licencia libre), y los temas también (Iguazú, la selva, las ruinas, la Ruta 12).
  {
    id: 'turismo-aventura',
    nombre: 'Aventura & Río',
    subtitulo: 'Título gigante de afiche, mosaico de fotos y bordes rectos',
    idealPara: 'Lancha bajo las Cataratas, rafting, kayak, tirolesa y trekking en la selva',
    oscuro: false,
    diseno: {
      cabecera: 'fuerte', portada: 'afiche', destinos: 'mosaico', vehiculos: 'banda', nosotros: 'fondo', opiniones: 'columnas',
      orden: ['destinos', 'vehiculos', 'cotizador', 'nosotros', 'choferes', 'opiniones', 'blog'],
      radioBoton: 0,
    },
    bg: '#F6F7F1',
    surface: '#FFFFFF',
    surfaceSoft: '#ECEEE3',
    text: '#1A1F14',
    muted: '#525A47',
    border: '#DCDFD0',
    primary: '#1A1F14',
    onPrimary: '#FFFFFF',
    accent: '#4D7C0F',
    onAccent: '#FFFFFF',
    heroOverlay: 'linear-gradient(100deg, rgba(16, 20, 12, 0.90) 0%, rgba(26, 31, 20, 0.62) 50%, rgba(26, 31, 20, 0.18) 100%)',
    heroDefaultImg: '/plantillas-turismo/mis-lancha-cataratas.jpg',
    sobreDefaultImg: '/plantillas-turismo/mis-garganta-del-diablo.jpg',
    radius: 6,
    fontHeading: "'Archivo', 'Inter', system-ui, sans-serif",
    fontBody: "'Inter', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'turismo-iguazu',
    nombre: 'Río Iguazú',
    subtitulo: 'La foto entera arriba, el texto en una lámina y destinos que se alternan a los costados',
    idealPara: 'Cataratas lado argentino y brasileño, Garganta del Diablo y circuitos de varios días',
    oscuro: false,
    diseno: {
      cabecera: 'centrada', portada: 'lamina', destinos: 'alternados', vehiculos: 'tarjetas', nosotros: 'columnas', opiniones: 'citas',
      orden: ['destinos', 'vehiculos', 'choferes', 'cotizador', 'nosotros', 'opiniones', 'blog'],
      radioBoton: 8,
    },
    bg: '#F4F7FA',
    surface: '#FFFFFF',
    surfaceSoft: '#E6ECF2',
    text: '#0C1B2A',
    muted: '#475769',
    border: '#D9E1EA',
    primary: '#1E3A5F',
    onPrimary: '#FFFFFF',
    accent: '#9A3412',
    onAccent: '#FFFFFF',
    heroOverlay: 'linear-gradient(180deg, rgba(12, 27, 42, 0.30) 0%, rgba(12, 27, 42, 0.52) 55%, rgba(12, 27, 42, 0.86) 100%)',
    heroDefaultImg: '/plantillas-turismo/mis-rio-iguazu.jpg',
    sobreDefaultImg: '/plantillas-turismo/mis-pasarela-garganta.jpg',
    radius: 10,
    fontHeading: "'Fraunces', Georgia, 'Times New Roman', serif",
    fontBody: "'Inter', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'turismo-fauna',
    nombre: 'Selva & Fauna',
    subtitulo: 'Portada de color con fotos en arco y destinos redondos',
    idealPara: 'Avistaje de aves y fauna, senderos por la selva, Güirá Oga y safaris fotográficos',
    oscuro: false,
    diseno: {
      cabecera: 'clara', portada: 'collage', destinos: 'redondos', vehiculos: 'banda', nosotros: 'fotoDerecha', opiniones: 'tarjetas',
      orden: ['destinos', 'cotizador', 'vehiculos', 'nosotros', 'opiniones', 'choferes', 'blog'],
      radioBoton: 999,
    },
    bg: '#FFFCF5',
    surface: '#FFFFFF',
    surfaceSoft: '#F3EEE2',
    text: '#0F2E2C',
    muted: '#4B6361',
    border: '#EAE3D3',
    primary: '#0F766E',
    onPrimary: '#FFFFFF',
    accent: '#BE123C',
    onAccent: '#FFFFFF',
    heroOverlay: 'linear-gradient(135deg, rgba(8, 62, 58, 0.86) 0%, rgba(15, 118, 110, 0.48) 60%, rgba(190, 18, 60, 0.30) 100%)',
    heroDefaultImg: '/plantillas-turismo/mis-coati.jpg',
    sobreDefaultImg: '/plantillas-turismo/mis-tucan.jpg',
    radius: 28,
    fontHeading: "'Poppins', 'Inter', system-ui, sans-serif",
    fontBody: "'Inter', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'turismo-ruinas',
    nombre: 'Ruinas Jesuíticas',
    subtitulo: 'Blanco, negro y el rojo de la piedra: título gigante y destinos en fotos altas',
    idealPara: 'Circuito jesuítico, San Ignacio Miní, city tour por Posadas y paseos guiados',
    oscuro: false,
    diseno: {
      cabecera: 'fuerte', portada: 'marco', destinos: 'altas', vehiculos: 'banda', nosotros: 'fotoIzquierda', opiniones: 'citas',
      orden: ['destinos', 'vehiculos', 'nosotros', 'opiniones', 'choferes', 'blog'],
      radioBoton: 0,
    },
    bg: '#FFFFFF',
    surface: '#FFFFFF',
    surfaceSoft: '#F2F2F2',
    text: '#111111',
    muted: '#525252',
    border: '#E5E5E5',
    primary: '#111111',
    onPrimary: '#FFFFFF',
    accent: '#C2261D',
    onAccent: '#FFFFFF',
    heroOverlay: 'linear-gradient(90deg, rgba(10, 10, 10, 0.90) 0%, rgba(10, 10, 10, 0.70) 55%, rgba(10, 10, 10, 0.40) 100%)',
    heroDefaultImg: '/plantillas-turismo/mis-san-ignacio-mini.jpg',
    sobreDefaultImg: '/plantillas-turismo/mis-ruinas-portal.jpg',
    radius: 0,
    fontHeading: "'Oswald', 'Arial Narrow', system-ui, sans-serif",
    fontBody: "'Inter', system-ui, -apple-system, sans-serif",
  },
  {
    id: 'turismo-ruta',
    nombre: 'Ruta & Combi',
    subtitulo: 'Portada con un boleto y destinos como paradas de un recorrido',
    idealPara: 'Traslados grupales en combi por la Ruta 12 y 14, contingentes, egresados y Saltos del Moconá',
    oscuro: false,
    diseno: {
      cabecera: 'clara', portada: 'boleto', destinos: 'recorrido', vehiculos: 'tarjetas', nosotros: 'fondo', opiniones: 'tira',
      orden: ['cotizador', 'destinos', 'opiniones', 'vehiculos', 'choferes', 'nosotros', 'blog'],
      radioBoton: 10,
    },
    bg: '#FBF6EC',
    surface: '#FFFFFF',
    surfaceSoft: '#F2EADB',
    text: '#2A2017',
    muted: '#66574A',
    border: '#E8DDC9',
    primary: '#A3410B',
    onPrimary: '#FFFFFF',
    accent: '#1F5130',
    onAccent: '#FFFFFF',
    heroOverlay: 'linear-gradient(120deg, rgba(42, 32, 23, 0.88) 0%, rgba(163, 65, 11, 0.52) 60%, rgba(31, 81, 48, 0.40) 100%)',
    heroDefaultImg: '/plantillas-turismo/mis-tierra-colorada.jpg',
    sobreDefaultImg: '/plantillas-turismo/mis-campo-el-dorado.jpg',
    radius: 18,
    fontHeading: "'Rubik', 'Inter', system-ui, sans-serif",
    fontBody: "'Inter', system-ui, -apple-system, sans-serif",
  },
] as const

export function obtenerPlantillaTurismo(id?: string | null): PlantillaTurismoDef {
  return PLANTILLAS_TURISMO.find(p => p.id === id) ?? PLANTILLAS_TURISMO[0]
}

// Destinos de muestra de Misiones usados SOLO en el link de vista previa
// (`?plantilla=...`) cuando el dueño todavía no cargó sus propios destinos.
/** Fondo para texto blanco (pie, franjas): el color del negocio o, si es claro y no se leería, el del texto. */
export function fondoFuerte(tema: PlantillaTurismoDef): string {
  if (tema.oscuro) return '#070A10'
  return (contraste(tema.primary, '#FFFFFF') ?? 21) >= 4.5 ? tema.primary : tema.text
}

/**
 * El diseño con el color del negocio. En los oscuros manda el del diseño: el color elegido puede no leerse sobre el fondo.
 */
export function temaDelNegocio(plantilla?: string | null, colorPrimario?: string | null): PlantillaTurismoDef {
  const tema = obtenerPlantillaTurismo(plantilla)
  const color = colorPrimario?.trim()
  // El texto de los botones acompaña: con un color claro, el blanco no se lee.
  return color && !tema.oscuro ? { ...tema, primary: color, onPrimary: onColorPara(color) } : tema
}

export const DESTINOS_EJEMPLO_MISIONES: Producto[] = [
  {
    id: 'demo-cataratas',
    nombre: 'Cataratas del Iguazú — Lado Argentino',
    cat: 'Argentina',
    precio: 0,
    precioAnt: null,
    badge: null,
    hue: 145,
    stock: true,
    byOrder: true,
    imgUrl: '/plantillas-turismo/cataratas-hero.jpg',
  },
  {
    id: 'demo-aeropuerto',
    nombre: 'Traslado Aeropuerto IGR ↔ Hotel',
    cat: 'Aeropuertos',
    precio: 25000,
    precioAnt: null,
    badge: null,
    hue: 210,
    stock: true,
    byOrder: true,
    imgUrl: '/plantillas-turismo/traslado-ejecutivo.jpg',
  },
  {
    id: 'demo-triple-frontera',
    nombre: 'Hito Tres Fronteras & City Tour Iguazú',
    cat: 'Excursiones',
    precio: 0,
    precioAnt: null,
    badge: null,
    hue: 28,
    stock: true,
    byOrder: true,
    imgUrl: '/plantillas-turismo/triple-frontera.jpg',
  },
]

// ─── Contenido editable de Turismo (vive en homeTemplateData.secciones) ─────

export const MAX_CHOFERES_TURISMO = 12

export interface ChoferTurismo {
  id: string
  nombre: string
  vehiculo: string
  descripcion: string
  foto: string
  whatsapp: string
  idiomas: string
}

/** Un vehículo de la flota. Vive en `homeTemplateData.secciones` como `turismoVehiculo_0..11`. */
export interface VehiculoTurismo {
  id: string
  nombre: string
  foto: string
  /** Segunda foto (el interior, casi siempre). */
  foto2: string
  pasajeros: number
  valijas: number
  aire: boolean
  detalle: string
}

export const MAX_VEHICULOS_TURISMO = 12

export interface ConfigTurismo {
  heroEtiqueta: string
  heroTitulo: string
  heroSubtitulo: string
  heroCta: string
  heroImagen: string
  mostrarCotizador: boolean
  cotizadorTitulo: string
  sobreTitulo: string
  sobreSubtitulo: string
  sobreTexto: string
  sobreImagen: string
  experienciaBadge: string
  diferenciales: { titulo: string; texto: string }[]
  mostrarChoferes: boolean
  choferesTitulo: string
  choferesSubtitulo: string
  choferes: ChoferTurismo[]
}

// Lo que dice la página mientras el dueño no escribió lo suyo. Cuentan cómo se pide un viaje y nada más: la página es de
// un negocio real y no puede prometer puntualidad, aire acondicionado, habilitación ni horarios que nadie confirmó.
export const DIFERENCIALES_DEFAULT: { titulo: Frase; texto: Frase }[] = [
  { titulo: 'Hablás con nosotros', texto: 'Escribinos por WhatsApp o llamanos y coordinamos el viaje.' },
  { titulo: 'Decinos a dónde vas', texto: 'Contanos desde dónde salís, qué día y a qué hora.' },
  { titulo: 'Cuántos viajan', texto: 'Avisanos cuántos son y cuántas valijas llevan.' },
  { titulo: 'El precio, antes de viajar', texto: 'Pedinos el precio de tu traslado y lo confirmamos por mensaje.' },
]

// Los textos de fábrica de antes. «Guardar cambios» de Mi Página graba todos los campos, así que muchas páginas los
// tienen guardados como si los hubiera escrito el dueño: se toman como vacíos y sale el texto nuevo.
const DE_FABRICA_ANTES = new Set([
  'Traslados seguros y a medida',
  'Cotizá tu traslado en segundos',
  'Más que un traslado, una experiencia tranquila',
  'Acompañamos tu viaje con puntualidad, conocimiento local y vehículos cómodos para que solo te ocupes de disfrutar cada destino.',
  'Atención personalizada',
  'Conocé a quienes te acompañan en cada traslado, con vehículos cómodos y atención directa.',
  'Puntualidad garantizada',
  'Te pasamos a buscar a horario por el aeropuerto, terminal o alojamiento.',
  'Esperas sin apuro',
  'Disfrutá cada destino a tu ritmo; coordinamos el regreso cuando quieras.',
  'Vehículo cómodo y seguro',
  'Aire acondicionado, amplio espacio para equipaje y habilitación al día.',
  'Atención directa 24/7',
  'Coordinás directo por WhatsApp sin intermediarios ni vueltas.',
])

/** Lo que escribió el dueño, o '' si no escribió nada (o quedó guardado el texto de fábrica de antes). */
function propio(v: string | null | undefined): string {
  const t = (v ?? '').trim()
  return DE_FABRICA_ANTES.has(t) || /^Viajá cómodo y seguro con /.test(t) ? '' : t
}

/** Con `tr`, en el idioma del visitante. El panel lo llama sin él: el dueño edita siempre en español. */
export function leerConfigTurismo(config?: StorefrontConfigResponse | null, tr: Traductor = EN_ESPANOL): ConfigTurismo {
  const { t, d } = tr
  const sec = config?.appearance?.homeTemplateData?.secciones ?? {}
  const heroSec = sec.turismoHero ?? {}
  const sobreSec = sec.turismoSobreMi ?? {}
  const cotSec = sec.turismoCotizador ?? {}
  const difSec = sec.turismoDiferenciales ?? {}
  const choferesSec = sec.turismoChoferes ?? {}

  const primerSlide = (config?.appearance?.heroSlides ?? [])[0]
  const nombre = config?.appearance?.storeName || config?.business?.name || 'Traslados'
  const tagline = config?.appearance?.tagline || ''
  const cargado = (v: string | null | undefined) => d((v ?? '').trim())

  const diferenciales = [0, 1, 2, 3].map((i) => ({
    titulo: d(propio(difSec[`t${i}`])) || t(DIFERENCIALES_DEFAULT[i].titulo),
    texto: d(propio(difSec[`d${i}`])) || t(DIFERENCIALES_DEFAULT[i].texto),
  }))

  const choferes: ChoferTurismo[] = []
  for (let i = 0; i < MAX_CHOFERES_TURISMO; i++) {
    const ch = sec[`turismoChofer_${i}`]
    if (!ch || typeof ch !== 'object') continue
    const nombreCh = (ch.nombre ?? '').trim()
    const fotoCh = (ch.foto ?? '').trim()
    if (!nombreCh && !fotoCh) continue
    choferes.push({
      id: (ch.id ?? '').trim() || `chofer-${i + 1}`,
      nombre: nombreCh,
      vehiculo: (ch.vehiculo ?? '').trim(),
      descripcion: cargado(ch.descripcion),
      foto: fotoCh,
      whatsapp: (ch.whatsapp ?? '').trim(),
      idiomas: cargado(ch.idiomas),
    })
  }

  return {
    heroEtiqueta: d(propio(heroSec.etiqueta)) || t('Traslados'),
    heroTitulo: d(propio(heroSec.titulo) || propio(primerSlide?.titulo)) || t('Viajá con {nombre}', { nombre }),
    heroSubtitulo:
      d((heroSec.subtitulo ?? '').trim() || primerSlide?.subtitulo || tagline) ||
      t('Contanos a dónde vas y te pasamos el precio por WhatsApp.'),
    heroCta: d((heroSec.cta ?? '').trim() || primerSlide?.cta || '') || t('Consultar por WhatsApp'),
    heroImagen: (heroSec.imagen ?? '').trim() || primerSlide?.img || '',
    mostrarCotizador: cotSec.activo !== 'false',
    cotizadorTitulo: d(propio(cotSec.titulo)) || t('Pedí el precio de tu traslado'),
    sobreTitulo: d(propio(sobreSec.titulo)) || t('Conocé {nombre}', { nombre }),
    sobreSubtitulo: cargado(sobreSec.subtitulo) || t('Sobre nosotros'),
    sobreTexto:
      d(propio(sobreSec.texto)) ||
      t('Hacemos traslados. Contanos a dónde vas, qué día y cuántos son, y te respondemos por WhatsApp.'),
    sobreImagen: (sobreSec.imagen ?? '').trim() || '',
    experienciaBadge: d(propio(sobreSec.badge)),
    diferenciales,
    mostrarChoferes: choferesSec.activo === 'true',
    choferesTitulo: cargado(choferesSec.titulo) || t('Nuestro equipo de choferes'),
    choferesSubtitulo:
      d(propio(choferesSec.subtitulo)) || t('Conocé a quienes manejan.'),
    choferes,
  }
}

/** La flota cargada. Sin foto ni nombre no es un vehículo; sin ninguno, la sección no se dibuja. */
export function leerFlotaTurismo(config?: StorefrontConfigResponse | null): VehiculoTurismo[] {
  return leerFlotaDeSecciones(config?.appearance?.homeTemplateData?.secciones)
}

export function leerFlotaDeSecciones(secciones?: Record<string, Record<string, string>> | null): VehiculoTurismo[] {
  const sec = secciones ?? {}
  const flota: VehiculoTurismo[] = []
  for (let i = 0; i < MAX_VEHICULOS_TURISMO; i++) {
    const v = sec[`turismoVehiculo_${i}`]
    if (!v || typeof v !== 'object') continue
    const nombre = (v.nombre ?? '').trim()
    const foto = (v.foto ?? '').trim()
    if (!nombre && !foto) continue
    flota.push({
      id: (v.id ?? '').trim() || `vehiculo-${i + 1}`,
      nombre,
      foto,
      foto2: (v.foto2 ?? '').trim(),
      pasajeros: enteroPositivo(v.pasajeros),
      valijas: enteroPositivo(v.valijas),
      aire: v.aire === 'true',
      detalle: (v.detalle ?? '').trim(),
    })
  }
  return flota
}

/** Las secciones con la flota nueva. Las demás (portada, choferes, etc.) quedan como estaban. */
export function serializarFlotaTurismo(
  actual: Record<string, Record<string, string>> | null | undefined,
  flota: VehiculoTurismo[],
): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {}
  for (const [k, v] of Object.entries(actual ?? {})) {
    if (!/^turismoVehiculo_\d+$/.test(k)) out[k] = v
  }
  flota
    .filter((v) => v.nombre.trim() || v.foto.trim())
    .slice(0, MAX_VEHICULOS_TURISMO)
    .forEach((v, i) => {
      out[`turismoVehiculo_${i}`] = {
        id: v.id,
        nombre: v.nombre.trim(),
        foto: v.foto.trim(),
        foto2: v.foto2.trim(),
        pasajeros: v.pasajeros > 0 ? String(v.pasajeros) : '',
        valijas: v.valijas > 0 ? String(v.valijas) : '',
        aire: v.aire ? 'true' : 'false',
        detalle: v.detalle.trim(),
      }
    })
  return out
}

// ─── Datos del viaje de cada destino ────────────────────────────────────────
//
// Viven en las características del producto (`specs`, pares etiqueta/valor): no hace falta tabla propia y Orbi ya las lee
// para contestar. «Incluye» y «Antes de viajar» se repiten, una por renglón; el resto son datos sueltos.

export const MAX_RENGLONES_DESTINO = 10
const L_DISTANCIA = 'Distancia'
const L_TIEMPO = 'Tiempo de viaje'
const L_INCLUYE = 'Incluye'
const L_ANTES = 'Antes de viajar'

export interface Spec { label: string; value: string }

export interface DatosDestino {
  distancia: string
  tiempo: string
  incluye: string[]
  antes: string[]
  /** Características con otro nombre (las pudo cargar Orbi). La página las muestra, y en el formulario se pueden sacar. */
  otros: Spec[]
}

export function leerDatosDestino(specs?: Spec[] | null): DatosDestino {
  const d: DatosDestino = { distancia: '', tiempo: '', incluye: [], antes: [], otros: [] }
  for (const { label, value } of specs ?? []) {
    if (label === L_INCLUYE) d.incluye.push(value)
    else if (label === L_ANTES) d.antes.push(value)
    else if (label === L_DISTANCIA && !d.distancia) d.distancia = value
    else if (label === L_TIEMPO && !d.tiempo) d.tiempo = value
    else d.otros.push({ label, value })
  }
  return d
}

export function specsDeDestino(d: DatosDestino): Spec[] {
  const lista = (label: string, valores: string[]) =>
    valores.map((v) => v.trim()).filter(Boolean).slice(0, MAX_RENGLONES_DESTINO).map((v) => ({ label, value: v.slice(0, 300) }))
  const propias = [
    ...lista(L_DISTANCIA, [d.distancia]),
    ...lista(L_TIEMPO, [d.tiempo]),
    ...lista(L_INCLUYE, d.incluye),
    ...lista(L_ANTES, d.antes),
  ]
  // La API acepta hasta 30 por producto.
  return [...propias, ...d.otros].slice(0, 30)
}

function enteroPositivo(raw?: string): number {
  const n = Number.parseInt(raw ?? '', 10)
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function serializarConfigTurismo(
  actual: Record<string, Record<string, string>> | null | undefined,
  cfg: ConfigTurismo,
): Record<string, Record<string, string>> {
  const dif: Record<string, string> = {}
  cfg.diferenciales.slice(0, 4).forEach((d, i) => {
    dif[`t${i}`] = d.titulo.trim()
    dif[`d${i}`] = d.texto.trim()
  })
  const baseLimpias: Record<string, Record<string, string>> = {}
  for (const [k, v] of Object.entries(actual ?? {})) {
    if (!/^turismoChofer_\d+$/.test(k)) baseLimpias[k] = v
  }
  const lista = cfg.choferes
    .slice(0, MAX_CHOFERES_TURISMO)
    .filter((c) => c.nombre.trim() || c.foto.trim())
  const choferesMap: Record<string, Record<string, string>> = {}
  lista.forEach((c, i) => {
    choferesMap[`turismoChofer_${i}`] = {
      id: (c.id || `chofer-${i + 1}`).trim(),
      nombre: c.nombre.trim(),
      vehiculo: c.vehiculo.trim(),
      descripcion: c.descripcion.trim(),
      foto: c.foto.trim(),
      whatsapp: c.whatsapp.trim(),
      idiomas: c.idiomas.trim(),
    }
  })
  return {
    ...baseLimpias,
    turismoHero: {
      etiqueta: cfg.heroEtiqueta.trim(),
      titulo: cfg.heroTitulo.trim(),
      subtitulo: cfg.heroSubtitulo.trim(),
      cta: cfg.heroCta.trim(),
      imagen: cfg.heroImagen.trim(),
    },
    turismoCotizador: {
      activo: cfg.mostrarCotizador ? 'true' : 'false',
      titulo: cfg.cotizadorTitulo.trim(),
    },
    turismoSobreMi: {
      subtitulo: cfg.sobreSubtitulo.trim(),
      titulo: cfg.sobreTitulo.trim(),
      texto: cfg.sobreTexto.trim(),
      imagen: cfg.sobreImagen.trim(),
      badge: cfg.experienciaBadge.trim(),
    },
    turismoDiferenciales: dif,
    turismoChoferes: {
      activo: cfg.mostrarChoferes ? 'true' : 'false',
      titulo: cfg.choferesTitulo.trim(),
      subtitulo: cfg.choferesSubtitulo.trim(),
      cantidad: String(lista.length),
    },
    ...choferesMap,
  }
}

// ─── Helpers de precios y WhatsApp ──────────────────────────────────────────

/** En otro idioma va «ARS»: quien llega de afuera lee «$» como dólares. */
export function formatearPesosTurismo(precio: number, tr: Traductor = EN_ESPANOL): string {
  const n = Math.round(precio)
  return tr.idioma === 'es' ? `$${n.toLocaleString('es-AR')}` : `ARS ${n.toLocaleString(tr.idioma === 'en' ? 'en-US' : 'pt-BR')}`
}

export function textoPrecioTurismo(precio: number, tr: Traductor = EN_ESPANOL): { tienePrecio: boolean; etiqueta: string } {
  if (precio > 0) {
    return { tienePrecio: true, etiqueta: tr.t('Desde {precio} est.', { precio: formatearPesosTurismo(precio, tr) }) }
  }
  return { tienePrecio: false, etiqueta: tr.t('A consultar por WhatsApp') }
}

// Códigos de área argentinos de 3 cifras; 11 es el único de 2 y el resto son de 4.
const AREAS_DE_3 = new Set(
  ('220 221 223 230 236 237 249 260 261 263 264 266 280 291 294 297 298 299 336 341 342 343 345 348 351 353 358 ' +
    '362 364 370 376 379 380 381 383 385 387 388').split(' '),
)
const largoDelArea = (local: string) => (local.startsWith('11') ? 2 : AREAS_DE_3.has(local.slice(0, 3)) ? 3 : 4)

/** Los 10 números de área y abonado, sin el 0 ni el 15. null = no es un número argentino completo. */
function localArgentino(digitos: string): string | null {
  let d = digitos.replace(/^0/, '')
  const area = largoDelArea(d)
  if (d.length === 12 && d.slice(area, area + 2) === '15') d = d.slice(0, area) + d.slice(area + 2)
  return /^(11|[23]\d)\d{8}$/.test(d) ? d : null
}

/**
 * El número como lo pide WhatsApp, lo haya escrito como lo haya escrito: «3757 55-0139», «03757 15 55-0139» y
 * «+54 3757 550139» son 5493757550139. Uno de otro país queda igual.
 */
export function limpiarTelefonoWhatsapp(raw?: string | null): string {
  const texto = (raw ?? '').trim()
  const digitos = texto.replace(/\D/g, '').replace(/^00/, '')
  if (/^(\+|00)/.test(texto) && !digitos.startsWith('54')) return digitos
  const local = localArgentino(digitos.startsWith('54') ? digitos.slice(2).replace(/^9/, '') : digitos)
  return local ? `549${local}` : digitos
}

/** false = falta el código de área o sobran números: el botón de WhatsApp no abriría ningún chat. */
export function telefonoCompleto(raw?: string | null): boolean {
  const d = limpiarTelefonoWhatsapp(raw)
  return d.startsWith('54') ? /^549\d{10}$/.test(d) : /^[1-9]\d{9,14}$/.test(d)
}

export function urlWhatsappMensaje(rawPhone: string | null | undefined, mensaje: string): string | null {
  const digits = limpiarTelefonoWhatsapp(rawPhone)
  if (!digits) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(mensaje)}`
}

/** «Cataratas del Iguazú» → «Traslado a Cataratas del Iguazú»: el título dice lo mismo que la gente busca. */
export function tituloDestino(nombre: string, tr: Traductor = EN_ESPANOL): string {
  const n = nombre.trim()
  return /^(traslado|transfer|remis|taxi|excursi[oó]n|tour|city tour|circuito|paseo|viaje|visita)\b/i.test(n) ? tr.d(n) : tr.t('Traslado a {destino}', { destino: tr.d(n) })
}

/** Link para llamar desde el celular. El número es el mismo de WhatsApp, guardado con código de país. */
export function urlLlamar(rawPhone: string | null | undefined): string | null {
  const digits = limpiarTelefonoWhatsapp(rawPhone)
  return digits.length >= 8 ? `tel:+${digits}` : null
}

/** El número como lo lee una persona: 5493757123456 → "3757 12-3456". Los de otro país van con el + adelante. */
export function telefonoLegible(rawPhone: string | null | undefined): string {
  const digits = limpiarTelefonoWhatsapp(rawPhone)
  const local = digits.match(/^549?(\d{10})$/)?.[1]
  if (!local) return digits ? `+${digits}` : ''
  const largoArea = largoDelArea(local)
  const abonado = local.slice(largoArea)
  return `${local.slice(0, largoArea)} ${abonado.slice(0, -4)}-${abonado.slice(-4)}`
}

// Los mensajes van en el idioma del pasajero, que los lee antes de mandarlos, pero el destino se nombra siempre como lo
// cargó el dueño: es quien lo recibe.
export function mensajeWhatsappDestino(nombreDestino: string, precioEstimado: number, opcion?: string, tr: Traductor = EN_ESPANOL): string {
  const partes = [tr.t('¡Hola! Quiero consultar por el traslado/servicio: *{destino}*', { destino: nombreDestino })]
  if (opcion) partes.push(tr.t('Opción: {opcion}', { opcion }))
  if (precioEstimado > 0) partes.push(tr.t('(vi el precio estimado desde {precio})', { precio: formatearPesosTurismo(precioEstimado, tr) }))
  partes.push(tr.t('¿Me pasás disponibilidad y detalles?'))
  return partes.join('\n')
}

/**
 * Para `onFocus` de un campo de fecha: no deja elegir un día que ya pasó. Se pone al tocarlo y no al dibujar la página
 * porque el servidor puede estar en otro día que el pasajero.
 */
export function desdeHoy(e: { currentTarget: HTMLInputElement }): void {
  const hoy = new Date()
  e.currentTarget.min = [hoy.getFullYear(), hoy.getMonth() + 1, hoy.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

/** Antes, la pantalla de Configuración completaba sola este horario y se guardaba sin que nadie lo eligiera: no se muestra. */
export const HORARIO_DE_FABRICA = 'Todos los días · 24 hs'
export const horarioDelNegocio = (texto?: string | null): string => {
  const h = (texto ?? '').trim()
  return h === HORARIO_DE_FABRICA ? '' : h
}

/** El campo de fecha da 2027-01-15; en el mensaje va 15/01/2027. */
function fechaLegible(fecha: string): string {
  const m = fecha.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : fecha
}

export function mensajeWhatsappGeneral(nombreNegocio: string, tr: Traductor = EN_ESPANOL): string {
  return tr.t('¡Hola {nombre}! Quiero consultar por un traslado / servicio.', { nombre: nombreNegocio })
}

export function mensajeWhatsappVehiculo(vehiculo: string, tr: Traductor = EN_ESPANOL): string {
  return tr.t('¡Hola! Quiero consultar por un traslado en *{vehiculo}*.', { vehiculo: vehiculo.trim() || tr.t('uno de sus vehículos') })
}

export function mensajeWhatsappCotizador(datos: {
  destino: string
  origen?: string
  fecha?: string
  pasajeros?: string
  valijas?: string
  hora?: string
  /** true = ida y vuelta, false = solo ida; sin dato no se menciona. */
  idaYVuelta?: boolean
  notas?: string
}, tr: Traductor = EN_ESPANOL): string {
  const { t } = tr
  const lineas = [t('¡Hola! Quiero cotizar un traslado:')]
  if (datos.origen?.trim()) lineas.push(t('• Origen / Hotel: {x}', { x: datos.origen.trim() }))
  if (datos.destino.trim()) lineas.push(t('• Destino: {x}', { x: datos.destino.trim() }))
  if (datos.fecha?.trim()) lineas.push(t('• Fecha estimada: {x}', { x: fechaLegible(datos.fecha.trim()) }))
  if (datos.hora?.trim()) lineas.push(t('• Hora: {x}', { x: datos.hora.trim() }))
  if (datos.idaYVuelta !== undefined) lineas.push(t(datos.idaYVuelta ? '• Viaje: ida y vuelta' : '• Viaje: solo ida'))
  if (datos.pasajeros?.trim()) lineas.push(t('• Pasajeros: {x}', { x: datos.pasajeros.trim() }))
  if (datos.valijas?.trim()) lineas.push(t('• Valijas: {x}', { x: datos.valijas.trim() }))
  if (datos.notas?.trim()) lineas.push(t('• Detalle: {x}', { x: datos.notas.trim() }))
  return lineas.join('\n')
}

export function mensajeWhatsappChofer(nombreChofer: string, vehiculo?: string, tr: Traductor = EN_ESPANOL): string {
  const mensaje = tr.t('¡Hola! Quiero consultar disponibilidad para un traslado con *{chofer}*.', { chofer: nombreChofer.trim() })
  return vehiculo?.trim() ? mensaje.replace(/\.$/, ` (${vehiculo.trim()}).`) : mensaje
}
