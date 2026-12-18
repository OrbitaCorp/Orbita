// Tipos, 10 plantillas visuales y helpers del rubro Turismo (Traslados / Excursiones / Agencia).
// Fuente única de verdad compartida entre el storefront público y el panel admin.
// La lista de ids tiene que coincidir con TURISMO_HOME_TEMPLATES de la API (set-home-template.dto.ts): tipos.test.ts lo
// controla. Orbi por WhatsApp manda los links de vista previa de a 5 (whatsapp-dueno-disenos.ts en la API).

import type { StorefrontConfigResponse } from '@/lib/storefront/api'
import type { Producto } from '@/lib/storefront/types'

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

export function esPlantillaTurismo(id?: string | null): id is PlantillaTurismoId {
  return !!id && (PLANTILLAS_TURISMO_IDS as readonly string[]).includes(id)
}

export interface PlantillaTurismoDef {
  id: PlantillaTurismoId
  nombre: string
  subtitulo: string
  idealPara: string
  oscuro: boolean
  heroLayout: 'editorial' | 'split' | 'fullbleed' | 'boutique' | 'nocturno'
  cardLayout: 'editorial' | 'clean' | 'postal' | 'boutique' | 'vip'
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
    heroLayout: 'editorial',
    cardLayout: 'editorial',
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
    subtitulo: 'Sobrio, puntual y con cotizador arriba del pliegue',
    idealPara: 'Remises ejecutivos, aeropuerto, hoteles y viajes corporativos',
    oscuro: false,
    heroLayout: 'split',
    cardLayout: 'clean',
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
    subtitulo: 'Hero cinematográfico y tarjetas fotográficas tipo revista',
    idealPara: 'Agencias de viajes, tours fotográficos y circuitos multi-destino',
    oscuro: false,
    heroLayout: 'fullbleed',
    cardLayout: 'postal',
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
    subtitulo: 'Cálida, cercana y enfocada en el guía y sus pasajeros',
    idealPara: 'Choferes locales, tours familiares y experiencias a medida',
    oscuro: false,
    heroLayout: 'boutique',
    cardLayout: 'boutique',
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
    subtitulo: 'Modo oscuro elegante con acentos dorados y servicio 24/7',
    idealPara: 'Traslados privados VIP, flota premium y viajes interprovinciales',
    oscuro: true,
    heroLayout: 'nocturno',
    cardLayout: 'vip',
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
  // Cada una mueve varias cosas a la vez respecto de las de arriba (como pide la skill plantillas-home § Que no se
  // parezca a otra): la combinación de portada y tarjetas, el radio, el par de tipografías y la foto. Todas claras: el
  // tema oscuro de TurismoHome tiene el dorado de VIP Privado escrito a mano.
  // El rubro Turismo es de Misiones (Mateo, 18/12/2026): las fotos de las diez son de la provincia, una portada distinta
  // por plantilla (mis-*.jpg, de Pexels, licencia libre), y los temas también (Iguazú, la selva, las ruinas, la Ruta 12).
  {
    id: 'turismo-aventura',
    nombre: 'Aventura & Río',
    subtitulo: 'Negro oliva, verde lima y bordes rectos: energía de expedición',
    idealPara: 'Lancha bajo las Cataratas, rafting, kayak, tirolesa y trekking en la selva',
    oscuro: false,
    heroLayout: 'editorial',
    cardLayout: 'clean',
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
    subtitulo: 'Azul de río, serif clásica y fotos de paisaje a pantalla completa',
    idealPara: 'Cataratas lado argentino y brasileño, Garganta del Diablo y circuitos de varios días',
    oscuro: false,
    heroLayout: 'fullbleed',
    cardLayout: 'postal',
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
    subtitulo: 'Verde agua, arena y coral, con esquinas bien redondeadas',
    idealPara: 'Avistaje de aves y fauna, senderos por la selva, Güirá Oga y safaris fotográficos',
    oscuro: false,
    heroLayout: 'boutique',
    cardLayout: 'editorial',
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
    subtitulo: 'Blanco y negro con el rojo de la piedra, títulos condensados y cotizador al lado',
    idealPara: 'Circuito jesuítico, San Ignacio Miní, city tour por Posadas y paseos guiados',
    oscuro: false,
    heroLayout: 'split',
    cardLayout: 'postal',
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
    subtitulo: 'Crema, ocre de tierra colorada y verde yerbal: cálida y viajera',
    idealPara: 'Traslados grupales en combi por la Ruta 12 y 14, contingentes, egresados y Saltos del Moconá',
    oscuro: false,
    heroLayout: 'nocturno',
    cardLayout: 'boutique',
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

export const DIFERENCIALES_DEFAULT: { titulo: string; texto: string }[] = [
  { titulo: 'Puntualidad garantizada', texto: 'Te pasamos a buscar a horario por el aeropuerto, terminal o alojamiento.' },
  { titulo: 'Esperas sin apuro', texto: 'Disfrutá cada destino a tu ritmo; coordinamos el regreso cuando quieras.' },
  { titulo: 'Vehículo cómodo y seguro', texto: 'Aire acondicionado, amplio espacio para equipaje y habilitación al día.' },
  { titulo: 'Atención directa 24/7', texto: 'Coordinás directo por WhatsApp sin intermediarios ni vueltas.' },
]

export function leerConfigTurismo(config?: StorefrontConfigResponse | null): ConfigTurismo {
  const sec = config?.appearance?.homeTemplateData?.secciones ?? {}
  const heroSec = sec.turismoHero ?? {}
  const sobreSec = sec.turismoSobreMi ?? {}
  const cotSec = sec.turismoCotizador ?? {}
  const difSec = sec.turismoDiferenciales ?? {}
  const choferesSec = sec.turismoChoferes ?? {}

  const primerSlide = (config?.appearance?.heroSlides ?? [])[0]
  const nombre = config?.appearance?.storeName || config?.business?.name || 'Traslados y Turismo'
  const tagline = config?.appearance?.tagline || ''

  const diferenciales = [0, 1, 2, 3].map((i) => ({
    titulo: (difSec[`t${i}`] ?? '').trim() || DIFERENCIALES_DEFAULT[i].titulo,
    texto: (difSec[`d${i}`] ?? '').trim() || DIFERENCIALES_DEFAULT[i].texto,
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
      descripcion: (ch.descripcion ?? '').trim(),
      foto: fotoCh,
      whatsapp: (ch.whatsapp ?? '').trim(),
      idiomas: (ch.idiomas ?? '').trim(),
    })
  }

  return {
    heroEtiqueta: (heroSec.etiqueta ?? '').trim() || 'Traslados seguros y a medida',
    heroTitulo: (heroSec.titulo ?? '').trim() || primerSlide?.titulo || `Viajá cómodo y seguro con ${nombre}`,
    heroSubtitulo:
      (heroSec.subtitulo ?? '').trim() ||
      primerSlide?.subtitulo ||
      tagline ||
      'Traslados al aeropuerto, excursiones, recorridos personalizados y atención directa por WhatsApp.',
    heroCta: (heroSec.cta ?? '').trim() || primerSlide?.cta || 'Consultar por WhatsApp',
    heroImagen: (heroSec.imagen ?? '').trim() || primerSlide?.img || '',
    mostrarCotizador: cotSec.activo !== 'false',
    cotizadorTitulo: (cotSec.titulo ?? '').trim() || 'Cotizá tu traslado en segundos',
    sobreTitulo: (sobreSec.titulo ?? '').trim() || 'Más que un traslado, una experiencia tranquila',
    sobreSubtitulo: (sobreSec.subtitulo ?? '').trim() || 'Sobre nosotros',
    sobreTexto:
      (sobreSec.texto ?? '').trim() ||
      'Acompañamos tu viaje con puntualidad, conocimiento local y vehículos cómodos para que solo te ocupes de disfrutar cada destino.',
    sobreImagen: (sobreSec.imagen ?? '').trim() || '',
    experienciaBadge: (sobreSec.badge ?? '').trim() || 'Atención personalizada',
    diferenciales,
    mostrarChoferes: choferesSec.activo === 'true',
    choferesTitulo: (choferesSec.titulo ?? '').trim() || 'Nuestro equipo de choferes',
    choferesSubtitulo:
      (choferesSec.subtitulo ?? '').trim() ||
      'Conocé a quienes te acompañan en cada traslado, con vehículos cómodos y atención directa.',
    choferes,
  }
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

export function formatearPesosTurismo(precio: number): string {
  return '$' + Math.round(precio).toLocaleString('es-AR')
}

export function textoPrecioTurismo(precio: number): { tienePrecio: boolean; etiqueta: string } {
  if (precio > 0) {
    return { tienePrecio: true, etiqueta: `Desde ${formatearPesosTurismo(precio)} est.` }
  }
  return { tienePrecio: false, etiqueta: 'A consultar por WhatsApp' }
}

export function limpiarTelefonoWhatsapp(raw?: string | null): string {
  const digits = (raw ?? '').replace(/\D/g, '')
  return digits
}

export function urlWhatsappMensaje(rawPhone: string | null | undefined, mensaje: string): string | null {
  const digits = limpiarTelefonoWhatsapp(rawPhone)
  if (!digits) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(mensaje)}`
}

export function mensajeWhatsappDestino(nombreDestino: string, precioEstimado: number, opcion?: string): string {
  const partes = [`¡Hola! Quiero consultar por el traslado/servicio: *${nombreDestino}*`]
  if (opcion) partes.push(`Opción: ${opcion}`)
  if (precioEstimado > 0) partes.push(`(vi el precio estimado desde ${formatearPesosTurismo(precioEstimado)})`)
  partes.push('¿Me pasás disponibilidad y detalles?')
  return partes.join('\n')
}

export function mensajeWhatsappCotizador(datos: {
  destino: string
  origen?: string
  fecha?: string
  pasajeros?: string
  notas?: string
}): string {
  const lineas = ['¡Hola! Quiero cotizar un traslado:']
  if (datos.origen?.trim()) lineas.push(`• Origen / Hotel: ${datos.origen.trim()}`)
  if (datos.destino.trim()) lineas.push(`• Destino: ${datos.destino.trim()}`)
  if (datos.fecha?.trim()) lineas.push(`• Fecha estimada: ${datos.fecha.trim()}`)
  if (datos.pasajeros?.trim()) lineas.push(`• Pasajeros: ${datos.pasajeros.trim()}`)
  if (datos.notas?.trim()) lineas.push(`• Detalle: ${datos.notas.trim()}`)
  return lineas.join('\n')
}

export function mensajeWhatsappChofer(nombreChofer: string, vehiculo?: string): string {
  const veh = vehiculo?.trim() ? ` (${vehiculo.trim()})` : ''
  return `¡Hola! Quiero consultar disponibilidad para un traslado con *${nombreChofer.trim()}*${veh}.`
}
