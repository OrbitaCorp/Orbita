// ─── Lo que la ayuda recuerda en ESTE dispositivo ────────────────────────────
//
// Va en localStorage (no en la base): que alguien haya visto el aviso de
// Productos en la computadora no significa que lo haya visto en el teléfono,
// y es justo ahí donde más se necesita. Si el storage no está (modo privado,
// datos bloqueados) todo sigue andando: simplemente el aviso se repite.

import { TRAMOS, type Tramo } from './primerosPasos'

export interface EstadoAyuda {
    /** Claves de tutorial (ver claveDeAyuda) cuyo aviso ya se mostró. */
    vistos: string[]
    /** Hasta cuándo (ms epoch) dejó "Más tarde" los primeros pasos. 0 = no. */
    pospuestoHasta: number
    /** Está haciendo los primeros pasos: habilita lo que sigue cuando cree el producto. */
    enCurso: boolean
    /** Por dónde va después de crear el producto (ver primerosPasos.ts). Solo cuenta con `enCurso`. */
    tramo: Tramo
    /** Sugerencias de tutorial a las que respondió "ya sé" (ids de sugerencias.ts). */
    sabe: string[]
    /** Sugerencia → hasta cuándo (ms epoch) no se vuelve a ofrecer. */
    posponer: Record<string, number>
    /** Cuándo apareció la última sugerencia (ms epoch). 0 = ninguna. */
    ultimaSugerencia: number
    /** Modo prueba (solo en la tienda "negocio", ver acceso.ts): en qué paso va la tienda "nueva" simulada. null = datos reales. */
    prueba: 'categoria' | 'producto' | 'listo' | null
    /** La tienda de pruebas ya arrancó (sola) o eligió en el modo prueba: no se vuelve a activar de oficio. */
    pruebaElegida: boolean
    /** Sugerencias cerradas o ignoradas sin contestar, una tras otra. */
    descartadasSeguidas: number
    /** Hasta cuándo (ms epoch) no se muestra ninguna sugerencia. 0 = no. */
    silenciadoHasta: number
    /** Modo prueba: cuántas categorías y productos había al empezar el paso, para notar cuando se crea uno. */
    pruebaBase: { categorias: number; productos: number } | null
    /** IDs de novedades del panel (novedades.ts) que ya se mostraron en este dispositivo. */
    novedadesVistas: string[]
    /** Novedad → cuándo (ms epoch) se leyó en este dispositivo. Vence 3 días después (ver novedadesVigentes). */
    novedadesLeidasEn: Record<string, number>
}

export const EVENTO_CAMBIO_AYUDA = 'orbita:cambio-ayuda'

export const ESTADO_AYUDA_VACIO: EstadoAyuda = {
    vistos: [], pospuestoHasta: 0, enCurso: false, tramo: 'apariencia',
    sabe: [], posponer: {}, ultimaSugerencia: 0, prueba: null, pruebaElegida: false,
    descartadasSeguidas: 0, silenciadoHasta: 0, pruebaBase: null, novedadesVistas: [], novedadesLeidasEn: {},
}

/** "Más tarde" calla los primeros pasos un día. */
export const POSPONER_MS = 24 * 60 * 60 * 1000

const clave = (negocioId: string) => `orbita:ayuda:${negocioId}`

function soloNumeros(v: unknown): Record<string, number> {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    return Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === 'number'))
}

/** Tolerante a cualquier cosa guardada: un valor roto vuelve al estado vacío. */
export function parsear(crudo: string | null): EstadoAyuda {
    if (!crudo) return ESTADO_AYUDA_VACIO
    try {
        const o = JSON.parse(crudo) as Partial<EstadoAyuda> | null
        return {
            vistos: Array.isArray(o?.vistos) ? o.vistos.filter((s): s is string => typeof s === 'string') : [],
            pospuestoHasta: typeof o?.pospuestoHasta === 'number' ? o.pospuestoHasta : 0,
            enCurso: o?.enCurso === true,
            tramo: TRAMOS.find(t => t === o?.tramo) ?? 'apariencia',
            sabe: Array.isArray(o?.sabe) ? o.sabe.filter((x): x is string => typeof x === 'string') : [],
            posponer: soloNumeros(o?.posponer),
            ultimaSugerencia: typeof o?.ultimaSugerencia === 'number' ? o.ultimaSugerencia : 0,
            prueba: o?.prueba === 'categoria' || o?.prueba === 'producto' || o?.prueba === 'listo' ? o.prueba : null,
            pruebaElegida: o?.pruebaElegida === true,
            descartadasSeguidas: typeof o?.descartadasSeguidas === 'number' ? o.descartadasSeguidas : 0,
            silenciadoHasta: typeof o?.silenciadoHasta === 'number' ? o.silenciadoHasta : 0,
            pruebaBase: typeof o?.pruebaBase?.categorias === 'number' && typeof o.pruebaBase.productos === 'number'
                ? { categorias: o.pruebaBase.categorias, productos: o.pruebaBase.productos }
                : null,
            novedadesVistas: Array.isArray(o?.novedadesVistas) ? o.novedadesVistas.filter((s): s is string => typeof s === 'string') : [],
            novedadesLeidasEn: soloNumeros(o?.novedadesLeidasEn),
        }
    } catch {
        return ESTADO_AYUDA_VACIO
    }
}

export function leerAyuda(negocioId: string): EstadoAyuda {
    try {
        return parsear(window.localStorage.getItem(clave(negocioId)))
    } catch {
        return ESTADO_AYUDA_VACIO
    }
}

export function guardarAyuda(negocioId: string, estado: EstadoAyuda): void {
    try {
        window.localStorage.setItem(clave(negocioId), JSON.stringify(estado))
        if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_CAMBIO_AYUDA))
    } catch { /* sin storage: el aviso se repetirá, nada más */ }
}
