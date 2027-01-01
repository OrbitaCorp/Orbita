// Las temáticas de fábrica de orbita.site: la ambientación lista para una
// fecha. El equipo las usa tal cual, las ajusta, las guarda como plantilla
// propia o las programa por fechas (Superadmin → Sitio web).
//
// Tres son el sitio de siempre, Navidad y Año Nuevo (decisión de Ale del
// 22/12/2026: las de las demás fechas se sacaron). Las dos fiestas siguen el
// mismo criterio: NO traen color propio, así que el título, el planeta y los
// botones quedan en el azul de Órbita, y la fecha va solo en el ambiente (el
// efecto de fondo, las esferas y estrellas colgando y el saludo). Tampoco traen
// anuncio arriba del header (ver ANUNCIOS_RETIRADOS).
// La marca no cambia de color por unos días.
//
// La cuarta, «Acercate», no es de una fecha: es el sitio de siempre con una sección
// en prueba (Tematica.secciones), para mirarla en la vista previa y publicarla o
// sacarla como a cualquier otra. Cuando se apruebe para siempre, la sección sale de
// SECCIONES_EN_PRUEBA y esta temática se borra.
//
// Una temática nunca toca el contenido de siempre (ver Tematica en tipos.ts), así
// que ponerla y sacarla no le pisa el trabajo a nadie.
//
// Para sumar una: agregarla a TEMATICAS_DE_FABRICA con un `id` nuevo (no se
// reusan ni se renombran: las plantillas y programaciones guardadas lo llevan en
// `base`), con ese mismo criterio de marca, y si es de una fecha, sumar la fecha
// en fechas.ts. El test (__tests__/sitio.test.ts) revisa que cada una pase por
// normalizar sin cambios.

import type { Anuncio, CuentaRegresiva, Tematica } from './tipos'

const SIN_ANUNCIO: Anuncio = { activo: false, texto: '', enlaceTexto: '', enlaceUrl: '', estilo: 'sutil', cerrable: true }
const SIN_CUENTA: CuentaRegresiva = { activa: false, hasta: '', etiqueta: 'Termina en' }
const SIN_HERO = { insignia: '', titulo: '', resalte: '', bajada: '' }

/** El sitio de siempre: sin color propio, sin efecto, sin anuncio. */
export const TEMATICA_ORIGINAL: Tematica = {
    base: 'original',
    nombre: 'Órbita original',
    color: null,
    color2: null,
    escena: true,
    efecto: 'ninguno',
    intensidad: 'media',
    adorno: 'ninguno',
    panel: false,
    tiendas: false,
    secciones: [],
    anuncio: SIN_ANUNCIO,
    cuenta: SIN_CUENTA,
    hero: SIN_HERO,
}

export interface TematicaDeFabrica {
    id: string
    /** Clave del ícono; el dibujo lo pone el editor (así la landing no carga íconos que no usa). */
    icono: string
    /** Una línea para la galería: cuándo conviene. */
    cuando: string
    tematica: Tematica
}

/**
 * Los anuncios que las dos fiestas traían de fábrica hasta el 22/12/2026. Se sacaron
 * porque la portada ya tiene muchos botones para crear la tienda (pedido de Mateo).
 * Quedaron guardados con lo publicado y lo programado, así que normalizar.ts los trata
 * como si no estuvieran. Un anuncio escrito por el equipo se sigue mostrando.
 */
export const ANUNCIOS_RETIRADOS: readonly string[] = [
    'Feliz Navidad de parte de Órbita. Empezá el año con tu tienda online lista.',
    'Feliz año nuevo de parte de Órbita. Arrancalo con tu negocio vendiendo online.',
]

const de = (id: string, nombre: string, cambios: Partial<Tematica>): Tematica => ({ ...TEMATICA_ORIGINAL, ...cambios, base: id, nombre })

// Lo que comparten las dos fiestas: sin color propio, las esferas y estrellas colgando (que salen en
// azul y plata) y un detalle en el panel de los negocios. Cambia el efecto de fondo y lo que dicen.
const DE_FIESTA: Partial<Tematica> = { intensidad: 'suave', adorno: 'colgantes', panel: true }

export const TEMATICAS_DE_FABRICA: TematicaDeFabrica[] = [
    { id: 'original', icono: 'orbita', cuando: 'El sitio de siempre, sin ambientación.', tematica: TEMATICA_ORIGINAL },
    {
        id: 'navidad', icono: 'arbol', cuando: 'Del 8 al 25 de diciembre. No cambia los colores de la marca.',
        tematica: de('navidad', 'Navidad', {
            ...DE_FIESTA, efecto: 'nieve',
            hero: { ...SIN_HERO, insignia: 'Feliz Navidad' },
        }),
    },
    {
        id: 'anio-nuevo', icono: 'fuegos', cuando: 'Del 26 de diciembre al 1 de enero. No cambia los colores de la marca.',
        tematica: de('anio-nuevo', 'Año Nuevo', {
            ...DE_FIESTA, efecto: 'fuegos',
            hero: { ...SIN_HERO, insignia: 'Feliz año nuevo' },
        }),
    },
    {
        id: 'acercate', icono: 'ciudad', cuando: 'En prueba. Suma a la portada una ciudad con siete negocios que se recorren por dentro.',
        tematica: de('acercate', 'Acercate', { secciones: ['acercate'] }),
    },
]

/**
 * Si van los detalles de Año Nuevo de la portada (los globos con el año, el contador
 * y el brindis: landing/components/v2/tematica/DetallesAnioNuevo.tsx). Mismo criterio
 * que los de Navidad, acá abajo.
 */
export const conDetallesDeAnioNuevo = (t: Pick<Tematica, 'base' | 'adorno'>): boolean => t.base === 'anio-nuevo' && t.adorno !== 'ninguno'

/**
 * Si van los detalles de Navidad de la portada (el trineo, los gorros del título y
 * los regalos: landing/components/v2/tematica/DetallesNavidad.tsx). Salen de la
 * temática «Navidad» y de las plantillas hechas a partir de ella; con el adorno en
 * «ninguno» tampoco van, así el equipo los puede sacar desde el editor.
 */
export const conDetallesDeNavidad = (t: Pick<Tematica, 'base' | 'adorno'>): boolean => t.base === 'navidad' && t.adorno !== 'ninguno'

const POR_ID = new Map(TEMATICAS_DE_FABRICA.map(t => [t.id, t]))

export function tematicaDeFabrica(id: string): TematicaDeFabrica | null {
    return POR_ID.get(id) ?? null
}

// ── Etiquetas para el editor ─────────────────────────────────────────────────

export const NOMBRE_DE_EFECTO: Record<Tematica['efecto'], string> = {
    ninguno: 'Sin efecto',
    nieve: 'Nieve',
    confeti: 'Confeti',
    corazones: 'Corazones',
    destellos: 'Destellos',
    petalos: 'Pétalos',
    fuegos: 'Fuegos artificiales',
}

export const NOMBRE_DE_INTENSIDAD: Record<Tematica['intensidad'], string> = { suave: 'Suave', media: 'Media', fuerte: 'Fuerte' }

export const NOMBRE_DE_ADORNO: Record<Tematica['adorno'], string> = {
    ninguno: 'Sin adorno',
    luces: 'Luces',
    banderines: 'Banderines',
    colgantes: 'Esferas y estrellas',
}

export const NOMBRE_DE_ESTILO_ANUNCIO: Record<Anuncio['estilo'], string> = { sutil: 'Sutil', solido: 'Color pleno', degrade: 'Degradé' }
