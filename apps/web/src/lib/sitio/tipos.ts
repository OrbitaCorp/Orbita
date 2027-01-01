// El sitio web de Órbita (orbita.site) como DATOS: lo que el equipo edita desde
// Superadmin → Sitio web sin desplegar.
//
// Dos partes, y la separación importa:
//
//  · CONTENIDO: los textos de siempre (hero, encabezado de cada sección,
//    preguntas frecuentes, cierre, SEO) y qué secciones se ven y en qué orden.
//  · TEMÁTICA: la ambientación (colores, efecto, adorno, anuncio, cuenta
//    regresiva). Es lo que cambia en Navidad o en un Hot Sale y lo que se guarda
//    como plantilla y se programa por fechas. Una programación vigente reemplaza
//    la temática y no toca el contenido.
//
// Este archivo es el esquema. La API guarda estos JSON como documentos y no
// conoce los campos (apps/api/src/sitio/documento.ts): todo lo que entra a la
// web pasa por normalizar.ts antes de dibujarse.

// ── Secciones de la portada ──────────────────────────────────────────────────
// El hero no está: es siempre lo primero y no se oculta (lleva el <h1>).
export const SECCIONES = ['acercate', 'whatsapp', 'modulos', 'como-funciona', 'demo', 'orbita', 'comparativa', 'rubros', 'avanzado', 'precios', 'faq', 'cierre'] as const
export type IdSeccion = typeof SECCIONES[number]

/**
 * Las que todavía se están probando: vienen APAGADAS. Aunque el código esté publicado no se ven en el sitio hasta que alguien
 * pone una temática que las trae (`Tematica.secciones`; de fábrica, «Acercate»). Cuando una queda aprobada para siempre, se saca de acá.
 */
export const SECCIONES_EN_PRUEBA: readonly IdSeccion[] = ['acercate']

/** Las que llevan el encabezado común (etiqueta, título en dos partes y bajada). */
export const SECCIONES_CON_ENCABEZADO = ['acercate', 'whatsapp', 'modulos', 'como-funciona', 'demo', 'orbita', 'comparativa', 'rubros', 'avanzado', 'precios', 'faq'] as const
export type IdSeccionConEncabezado = typeof SECCIONES_CON_ENCABEZADO[number]

export interface TextoSeccion {
    /** La etiqueta chica de arriba ("Qué incluye"). */
    eyebrow: string
    titulo: string
    /** La segunda mitad del título, en color. */
    resalte: string
    bajada: string
}

export interface TextoHero {
    /** La pastilla de arriba del título. */
    insignia: string
    titulo: string
    resalte: string
    bajada: string
    /** Botón principal (lleva al alta). */
    cta: string
    /** Botón secundario (lleva a la demo). */
    ctaDemo: string
    /** El texto de arriba de la tira de rubros. */
    rubros: string
}

export interface TextoCierre {
    titulo: string
    resalte: string
    bajada: string
    cta: string
}

export interface Pregunta {
    pregunta: string
    respuesta: string
}

export interface TextoSeo {
    titulo: string
    descripcion: string
}

/** El contenido completo, ya resuelto: lo que dibuja la landing. */
export interface Contenido {
    hero: TextoHero
    secciones: Record<IdSeccionConEncabezado, TextoSeccion>
    cierre: TextoCierre
    faq: Pregunta[]
    seo: TextoSeo
    /** Todas las secciones, en el orden en que se ven. */
    orden: IdSeccion[]
    /** Las que no se ven: las que ocultó el equipo y las que están en prueba y la temática no trae. */
    ocultas: IdSeccion[]
}

/**
 * Lo que se GUARDA del contenido: solo lo que el equipo cambió. Lo que no está
 * sale del código (defaults.ts), así un texto que alguien corrige en el código
 * se ve en el sitio salvo que acá lo hayan pisado a propósito.
 */
export interface ContenidoGuardado {
    hero?: Partial<TextoHero>
    secciones?: Partial<Record<IdSeccionConEncabezado, Partial<TextoSeccion>>>
    cierre?: Partial<TextoCierre>
    faq?: Pregunta[]
    seo?: Partial<TextoSeo>
    orden?: IdSeccion[]
    ocultas?: IdSeccion[]
}

// ── Temática ─────────────────────────────────────────────────────────────────
export const EFECTOS = ['ninguno', 'nieve', 'confeti', 'corazones', 'destellos', 'petalos', 'fuegos'] as const
export type Efecto = typeof EFECTOS[number]

export const INTENSIDADES = ['suave', 'media', 'fuerte'] as const
export type Intensidad = typeof INTENSIDADES[number]

export const ADORNOS = ['ninguno', 'luces', 'banderines', 'colgantes'] as const
export type Adorno = typeof ADORNOS[number]

export const ESTILOS_ANUNCIO = ['sutil', 'solido', 'degrade'] as const
export type EstiloAnuncio = typeof ESTILOS_ANUNCIO[number]

export interface Anuncio {
    activo: boolean
    texto: string
    /** Texto del enlace ("Ver planes"). Vacío = sin enlace. */
    enlaceTexto: string
    /** Una ruta del sitio ("/planes"), un ancla ("#precios") o una dirección https. */
    enlaceUrl: string
    estilo: EstiloAnuncio
    /** Si el visitante lo puede cerrar. */
    cerrable: boolean
}

export interface CuentaRegresiva {
    activa: boolean
    /** Instante al que se cuenta (ISO). Pasado ese momento, deja de mostrarse sola. */
    hasta: string
    /** Lo que va antes de los números ("Termina en"). */
    etiqueta: string
}

export interface Tematica {
    /** De qué temática de fábrica salió (tematicas.ts): define el ícono y el nombre por defecto. */
    base: string
    nombre: string
    /** Color de acento (#rrggbb). null = el azul de Órbita. */
    color: string | null
    /** Segundo color: degradés, luces, banderines y confeti. null = sale del acento. */
    color2: string | null
    /** Teñir el planeta y su resplandor con el color de acento. */
    escena: boolean
    efecto: Efecto
    intensidad: Intensidad
    adorno: Adorno
    /**
     * Llevar un detalle de la temática al panel de los negocios: una tirita de esferas y estrellas en
     * el borde de arriba, quieta. Nada más: el panel es una herramienta de trabajo y ahí no van ni el
     * efecto de fondo ni el anuncio.
     */
    panel: boolean
    /**
     * Mostrar el efecto en la portada de las tiendas de los negocios, unos segundos al entrar
     * (landing/components/v2/tematica/EfectoEnTiendas.tsx). Apagado de fábrica: es el sitio de
     * ellos, así que prenderlo es una decisión del equipo.
     */
    tiendas: boolean
    /** Las secciones en prueba (SECCIONES_EN_PRUEBA) que se ven mientras dure la temática. Al sacarla, se van con ella. */
    secciones: IdSeccion[]
    anuncio: Anuncio
    cuenta: CuentaRegresiva
    /** Textos del hero SOLO mientras dure la temática. Vacío = el del contenido. */
    hero: { insignia: string; titulo: string; resalte: string; bajada: string }
}

// ── Lo que viaja ─────────────────────────────────────────────────────────────

/** La config tal como se guarda: contenido parcial + temática completa. */
export interface SitioGuardado {
    v: 1
    contenido: ContenidoGuardado
    tematica: Tematica
}

/** La config resuelta: todo lo que la landing necesita para dibujarse. */
export interface Sitio {
    contenido: Contenido
    tematica: Tematica
}

/** Respuesta de GET /sitio. `config` llega sin revisar: pasa por normalizar.ts. */
export interface SitioPublico {
    config: unknown
    revision: string
}
