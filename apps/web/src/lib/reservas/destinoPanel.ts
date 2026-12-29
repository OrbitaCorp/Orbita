// A dónde lleva /panel y qué muestra <slug>.orbita.site según el rubro
// principal del negocio (Business.industry: llega en la sesión por GET
// /auth/me y en la config pública del sitio). Tienda va a su panel y muestra
// su tienda, como siempre; Alquileres, a su panel (pages/panel/alquileres.tsx)
// y a su sitio de reservas; Turnos, a su panel (pages/panel/turnos.tsx) y a su
// sitio de turnos (modules/turnos/storefront/SitioReal.tsx); Gimnasio, a su panel
// (pages/panel/gimnasio.tsx) y a su sitio de clases. Sin rubro, o con cualquier
// otro, no cambia nada: es el camino de Tienda.
//
// Vive en lib/reservas para que Turnos sume acá su rubro cuando tenga su
// panel y su sitio en producción, en lugar de tocar pages/panel/index.tsx y
// pages/tienda/[slug]/index.tsx.

type Rubro = string | undefined | null
type Subrubros = readonly string[] | undefined | null

export const esDeAlquileres = (industry: Rubro): boolean => industry === 'alquileres'
/**
 * Las claves de rubro de Turnos (RUBROS_TURNOS, en modules/turnos/datos), copiadas
 * por lo mismo que las de Gimnasio; un test de Turnos cuida que sean las mismas.
 */
export const RUBROS_DE_TURNOS: readonly string[] = [
  'barberia', 'peluqueria', 'estilista', 'maquillaje', 'estetica', 'unas', 'pestanas', 'depilacion', 'spa', 'tatuajes', 'consulta', 'centro-medico',
  'clinica', 'odonto', 'medicina-estetica', 'kinesio', 'psico', 'nutricion', 'podologia', 'fono', 'medicina-alternativa', 'electro', 'clases',
]

/**
 * Un negocio de Turnos: rubro principal "turnos" (decisión del 15/11) y su rubro
 * de Turnos en subrubros (así lo guarda el alta: industry "turnos", subrubros
 * ["barberia"]). Mismo criterio que Gimnasio: "turnos" escrito a mano como rubro
 * de una tienda no la convierte en un negocio de Turnos.
 */
export const esDeTurnos = (industry: Rubro, subrubros: Subrubros): boolean =>
  industry === 'turnos' && (subrubros ?? []).some(s => RUBROS_DE_TURNOS.includes(s))

/** El rubro de Turnos del negocio (barberia, psico…), o null si no es de Turnos. */
export const rubroDeTurnos = (industry: Rubro, subrubros: Subrubros): string | null =>
  esDeTurnos(industry, subrubros) ? (subrubros ?? []).find(s => RUBROS_DE_TURNOS.includes(s)) ?? null : null

/**
 * Las claves de rubro de Gimnasio (RUBROS_GYM, en modules/gimnasio/datos). Van
 * copiadas porque esta librería no importa a los módulos; un test de Gimnasio
 * (datos/origen/__tests__/sitio.test.ts) cuida que sean las mismas.
 */
export const RUBROS_DE_GIMNASIO: readonly string[] = ['gym', 'crossfit', 'funcional', 'yoga', 'danza', 'artes-marciales', 'natacion', 'talleres']

/**
 * Un negocio de Gimnasio: rubro principal "gimnasio" y, entre sus subrubros,
 * uno de Gimnasio (así lo guarda su alta: industry "gimnasio", subrubros
 * ["crossfit"]). Hacen falta las dos cosas: el rubro principal también se
 * escribe a mano en Configuración → Información del negocio de Tienda
 * ("Rubro (opcional)", texto libre), y una tienda que ponga "gimnasio" ahí
 * tiene que seguir viendo su tienda.
 */
export const esDeGimnasio = (industry: Rubro, subrubros: Subrubros): boolean =>
  industry === 'gimnasio' && (subrubros ?? []).some(s => RUBROS_DE_GIMNASIO.includes(s))

/** Los subrubros del punto de venta. La lista con todo lo demás es modules/pos/datos/subrubros.ts (un test cuida que coincidan). */
export const RUBROS_DE_POS: readonly string[] = [
  'kiosco', 'almacen', 'super', 'carniceria', 'verduleria', 'fiambreria', 'panaderia', 'bebidas', 'ferreteria', 'libreria', 'ropa', 'petshop', 'celulares',
]

/** Un negocio que vende en el mostrador: rubro principal "pos" y uno de sus subrubros. Mismo criterio que Gimnasio. */
export const esDePos = (industry: Rubro, subrubros: Subrubros): boolean =>
  industry === 'pos' && (subrubros ?? []).some(s => RUBROS_DE_POS.includes(s))

/** `query` es `window.location.search` ("" o "?a=b"): viaja entera. */
export function destinoDelPanel(industry: Rubro, query: string, subrubros?: Subrubros): string {
  if (esDeAlquileres(industry)) return `/panel/alquileres${query}`
  if (esDeTurnos(industry, subrubros)) return `/panel/turnos${query}`
  if (esDeGimnasio(industry, subrubros)) return `/panel/gimnasio${query}`
  if (esDePos(industry, subrubros)) return `/panel/pos${query}`
  return `/admin/ventas/dashboard${query}`
}

/** Qué se muestra en la portada del sitio del negocio: su tienda (lo de siempre) o su sitio de reservas. */
export function sitioDelNegocio(industry: Rubro, subrubros?: Subrubros): 'tienda' | 'alquileres' | 'gimnasio' | 'turnos' | 'pos' {
  if (esDeAlquileres(industry)) return 'alquileres'
  if (esDeTurnos(industry, subrubros)) return 'turnos'
  if (esDeGimnasio(industry, subrubros)) return 'gimnasio'
  if (esDePos(industry, subrubros)) return 'pos'
  return 'tienda'
}

/** Si el sitio del negocio tiene la página /reserva: los que reservan sí; en una tienda o un mostrador es un 404. */
export const sitioConReserva = (industry: Rubro, subrubros?: Subrubros): boolean => !['tienda', 'pos'].includes(sitioDelNegocio(industry, subrubros))
