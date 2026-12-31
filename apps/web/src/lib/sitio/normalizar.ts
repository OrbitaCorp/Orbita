// La aduana del sitio: todo JSON que llega de la API (lo publicado, un borrador,
// una plantilla, una programación, o el borrador que manda el editor a la vista
// previa) pasa por acá antes de dibujarse o de guardarse.
//
// La API guarda documentos sin conocer los campos, así que ESTE archivo es el
// esquema de verdad. Las funciones nunca tiran: con basura devuelven lo de
// fábrica, campo por campo. Una config vieja, una a medio escribir o una
// manipulada no pueden romper la portada ni meter nada raro en un <style> o en
// un href.

import { CONTENIDO_POR_DEFECTO, LIMITES, ORDEN_POR_DEFECTO } from './defaults'
import { ANUNCIOS_RETIRADOS, TEMATICA_ORIGINAL, tematicaDeFabrica } from './tematicas'
import {
    ADORNOS, EFECTOS, ESTILOS_ANUNCIO, INTENSIDADES, SECCIONES, SECCIONES_CON_ENCABEZADO,
    type Contenido, type ContenidoGuardado, type IdSeccion, type Pregunta, type Sitio, type SitioGuardado, type Tematica, type TextoHero,
    SECCIONES_EN_PRUEBA,
} from './tipos'

type Dic = Record<string, unknown>

const esDic = (v: unknown): v is Dic => typeof v === 'object' && v !== null && !Array.isArray(v)
const dic = (v: unknown): Dic => (esDic(v) ? v : {})

// Sin caracteres de control (por código, no con una expresión regular con
// escapes), sin espacios en las puntas y cortado al tope. En una sola línea
// salvo que se pida lo contrario: un salto de línea en un título no se dibuja.
function texto(v: unknown, max: number, multilinea = false): string | undefined {
    if (typeof v !== 'string') return undefined
    let salida = ''
    for (const letra of v) {
        const codigo = letra.codePointAt(0) ?? 0
        if (codigo === 10 || codigo === 13 || codigo === 9) { salida += multilinea && codigo === 10 ? '\n' : ' '; continue }
        if (codigo < 32 || codigo === 127) continue
        salida += letra
    }
    return salida.trim().slice(0, max)
}

/** Texto que no puede quedar vacío: vacío es "no lo cambié". */
const obligatorio = (v: unknown, max: number) => texto(v, max) || undefined

const HEX3 = /^#[0-9a-fA-F]{3}$/
const HEX6 = /^#[0-9a-fA-F]{6}$/

export function color(v: unknown): string | null {
    if (typeof v !== 'string') return null
    const c = v.trim()
    if (HEX6.test(c)) return c.toLowerCase()
    if (HEX3.test(c)) return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}`.toLowerCase()
    return null
}

/**
 * A dónde puede llevar el enlace del anuncio: una ruta del sitio ("/planes"), un
 * ancla ("#precios") o una dirección https. Cualquier otra cosa (javascript:,
 * data:, //otro-sitio, http sin s) queda en vacío.
 */
export function enlace(v: unknown): string {
    const t = texto(v, LIMITES.enlaceUrl)
    if (!t || t.includes(' ') || t.includes('\\')) return ''
    if (t.startsWith('#') && t.length > 1) return t
    if (t.startsWith('/') && !t.startsWith('//')) return t
    if (t.startsWith('https://') && t.length > 'https://'.length) {
        try { return new URL(t).protocol === 'https:' ? t : '' } catch { return '' }
    }
    return ''
}

function instante(v: unknown): string {
    if (typeof v !== 'string' || v.length > 40) return ''
    const t = Date.parse(v)
    if (!Number.isFinite(t)) return ''
    const anio = new Date(t).getUTCFullYear()
    return anio >= 2020 && anio <= 2100 ? new Date(t).toISOString() : ''
}

const elegir = <T extends string>(v: unknown, opciones: readonly T[], porDefecto: T): T =>
    (typeof v === 'string' && (opciones as readonly string[]).includes(v) ? (v as T) : porDefecto)

const siNo = (v: unknown, porDefecto: boolean) => (typeof v === 'boolean' ? v : porDefecto)

// ── Temática ─────────────────────────────────────────────────────────────────

/** Siempre devuelve una temática completa y válida. */
export function normalizarTematica(crudo: unknown): Tematica {
    const t = dic(crudo)
    const base = texto(t.base, 40) || 'original'
    // Lo que falte sale de su temática de fábrica (o de la original si ya no existe).
    const fabrica = tematicaDeFabrica(base)?.tematica ?? TEMATICA_ORIGINAL
    const guardado = dic(t.anuncio), c = dic(t.cuenta), h = dic(t.hero)
    // Un anuncio de fábrica que ya no va, aunque haya quedado guardado: como si no estuviera.
    const a = ANUNCIOS_RETIRADOS.includes(texto(guardado.texto, LIMITES.anuncio) ?? '') ? {} : guardado

    const anuncioTexto = texto(a.texto, LIMITES.anuncio) ?? fabrica.anuncio.texto
    const enlaceUrl = a.enlaceUrl === undefined ? fabrica.anuncio.enlaceUrl : enlace(a.enlaceUrl)
    const enlaceTexto = texto(a.enlaceTexto, LIMITES.enlaceTexto) ?? fabrica.anuncio.enlaceTexto
    const hasta = c.hasta === undefined ? fabrica.cuenta.hasta : instante(c.hasta)

    return {
        base,
        nombre: texto(t.nombre, LIMITES.nombreTematica) || fabrica.nombre,
        color: t.color === undefined ? fabrica.color : color(t.color),
        color2: t.color2 === undefined ? fabrica.color2 : color(t.color2),
        escena: siNo(t.escena, fabrica.escena),
        efecto: elegir(t.efecto, EFECTOS, fabrica.efecto),
        intensidad: elegir(t.intensidad, INTENSIDADES, fabrica.intensidad),
        adorno: elegir(t.adorno, ADORNOS, fabrica.adorno),
        panel: siNo(t.panel, fabrica.panel),
        tiendas: siNo(t.tiendas, fabrica.tiendas),
        anuncio: {
            // Un anuncio prendido sin texto no se dibuja: se guarda apagado.
            activo: siNo(a.activo, fabrica.anuncio.activo) && anuncioTexto.length > 0,
            texto: anuncioTexto,
            // Enlace con texto pero sin destino válido (o al revés) = sin enlace.
            enlaceTexto: enlaceUrl ? enlaceTexto : '',
            enlaceUrl: enlaceTexto ? enlaceUrl : '',
            estilo: elegir(a.estilo, ESTILOS_ANUNCIO, fabrica.anuncio.estilo),
            cerrable: siNo(a.cerrable, fabrica.anuncio.cerrable),
        },
        cuenta: {
            activa: siNo(c.activa, fabrica.cuenta.activa) && hasta.length > 0,
            hasta,
            etiqueta: texto(c.etiqueta, LIMITES.etiquetaCuenta) || fabrica.cuenta.etiqueta || 'Termina en',
        },
        hero: {
            insignia: texto(h.insignia, LIMITES.insignia) ?? fabrica.hero.insignia,
            titulo: texto(h.titulo, LIMITES.titulo) ?? fabrica.hero.titulo,
            resalte: texto(h.resalte, LIMITES.resalte) ?? fabrica.hero.resalte,
            bajada: texto(h.bajada, LIMITES.bajada) ?? fabrica.hero.bajada,
        },
    }
}

// ── Contenido ────────────────────────────────────────────────────────────────

const sinVacios = <T extends object>(o: T): Partial<T> | undefined => {
    const limpio = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>
    return Object.keys(limpio).length > 0 ? limpio : undefined
}

function idsDeSeccion(v: unknown): IdSeccion[] | undefined {
    if (!Array.isArray(v)) return undefined
    const vistos = new Set<IdSeccion>()
    for (const x of v) if ((SECCIONES as readonly unknown[]).includes(x)) vistos.add(x as IdSeccion)
    return [...vistos]
}

function preguntas(v: unknown): Pregunta[] | undefined {
    if (!Array.isArray(v)) return undefined
    const lista: Pregunta[] = []
    for (const x of v) {
        const p = dic(x)
        const pregunta = texto(p.pregunta, LIMITES.pregunta)
        const respuesta = texto(p.respuesta, LIMITES.respuesta, true)
        if (pregunta && respuesta) lista.push({ pregunta, respuesta })
        if (lista.length >= LIMITES.preguntas) break
    }
    return lista
}

/** Lo que se guarda del contenido: solo campos conocidos, saneados. No compara con lo de fábrica (eso es `podar`). */
export function normalizarContenido(crudo: unknown): ContenidoGuardado {
    const c = dic(crudo)
    const h = dic(c.hero), ci = dic(c.cierre), s = dic(c.seo), secs = dic(c.secciones)

    const secciones: NonNullable<ContenidoGuardado['secciones']> = {}
    for (const id of SECCIONES_CON_ENCABEZADO) {
        const x = dic(secs[id])
        const limpia = sinVacios({
            eyebrow: texto(x.eyebrow, LIMITES.eyebrow),
            titulo: obligatorio(x.titulo, LIMITES.titulo),
            resalte: texto(x.resalte, LIMITES.resalte),
            bajada: texto(x.bajada, LIMITES.bajada),
        })
        if (limpia) secciones[id] = limpia
    }

    // Una en prueba ya viene apagada: lo que se guarda es que la prendieron, no que está oculta.
    const ocultas = idsDeSeccion(c.ocultas)?.filter(id => !SECCIONES_EN_PRUEBA.includes(id))
    const prendidas = idsDeSeccion(c.prendidas)?.filter(id => SECCIONES_EN_PRUEBA.includes(id))
    const salida: ContenidoGuardado = {
        hero: sinVacios({
            insignia: texto(h.insignia, LIMITES.insignia),
            titulo: obligatorio(h.titulo, LIMITES.titulo),
            resalte: texto(h.resalte, LIMITES.resalte),
            bajada: texto(h.bajada, LIMITES.bajada),
            cta: obligatorio(h.cta, LIMITES.boton),
            ctaDemo: obligatorio(h.ctaDemo, LIMITES.boton),
            rubros: texto(h.rubros, LIMITES.rubros),
        }),
        secciones: Object.keys(secciones).length > 0 ? secciones : undefined,
        cierre: sinVacios({
            titulo: obligatorio(ci.titulo, LIMITES.titulo),
            resalte: texto(ci.resalte, LIMITES.resalte),
            bajada: texto(ci.bajada, LIMITES.bajada),
            cta: obligatorio(ci.cta, LIMITES.boton),
        }),
        faq: preguntas(c.faq),
        seo: sinVacios({
            titulo: obligatorio(s.titulo, LIMITES.seoTitulo),
            descripcion: obligatorio(s.descripcion, LIMITES.seoDescripcion),
        }),
        orden: idsDeSeccion(c.orden),
        ocultas: ocultas && ocultas.length > 0 ? ocultas : undefined,
        prendidas: prendidas && prendidas.length > 0 ? prendidas : undefined,
    }
    return sinVacios(salida) ?? {}
}

/**
 * El orden en que se ven las secciones: el guardado, más las que no estaban en
 * lo guardado (una sección que se sumó al código después), cada una detrás de
 * la que la precede de fábrica.
 */
export function ordenEfectivo(guardado: IdSeccion[] | undefined): IdSeccion[] {
    // Sin repetidas ni inventadas, venga de donde venga.
    const orden = idsDeSeccion(guardado) ?? []
    if (orden.length === 0) return [...ORDEN_POR_DEFECTO]
    ORDEN_POR_DEFECTO.forEach((id, i) => {
        if (orden.includes(id)) return
        const anteriores = ORDEN_POR_DEFECTO.slice(0, i)
        const ancla = [...anteriores].reverse().find(a => orden.includes(a))
        orden.splice(ancla ? orden.indexOf(ancla) + 1 : 0, 0, id)
    })
    return orden
}

/** Las que no se ven: las que ocultó el equipo, más las que están en prueba y nadie prendió. */
export function ocultasEfectivas(guardado: ContenidoGuardado): IdSeccion[] {
    return [...(guardado.ocultas ?? []), ...SECCIONES_EN_PRUEBA.filter(id => !guardado.prendidas?.includes(id))]
}

/** Contenido guardado + lo de fábrica = el contenido completo que dibuja la landing. */
export function resolverContenido(guardado: ContenidoGuardado): Contenido {
    const d = CONTENIDO_POR_DEFECTO
    const secciones = { ...d.secciones }
    for (const id of SECCIONES_CON_ENCABEZADO) secciones[id] = { ...d.secciones[id], ...guardado.secciones?.[id] }
    return {
        hero: { ...d.hero, ...guardado.hero },
        secciones,
        cierre: { ...d.cierre, ...guardado.cierre },
        // Una lista de preguntas vacía es "las de fábrica": la sección se oculta desde Secciones, no borrándolas todas.
        faq: guardado.faq && guardado.faq.length > 0 ? guardado.faq : d.faq,
        seo: { ...d.seo, ...guardado.seo },
        orden: ordenEfectivo(guardado.orden),
        ocultas: ocultasEfectivas(guardado),
        prendidas: guardado.prendidas ?? [],
    }
}

const mismaLista = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x, i) => JSON.stringify(x) === JSON.stringify(b[i]))

/**
 * Deja solo lo que difiere de fábrica. Es lo que se manda a guardar: así un
 * texto que nadie tocó sigue saliendo del código (y recibe sus correcciones) en
 * vez de quedar congelado en la base.
 */
export function podar(contenido: ContenidoGuardado | Contenido): ContenidoGuardado {
    const limpio = normalizarContenido(contenido)
    const d = CONTENIDO_POR_DEFECTO
    const distintos = <T extends object>(valor: Partial<T> | undefined, fabrica: T) =>
        valor ? sinVacios(Object.fromEntries(Object.entries(valor).filter(([k, v]) => v !== (fabrica as Dic)[k])) as Partial<T>) : undefined

    const secciones: NonNullable<ContenidoGuardado['secciones']> = {}
    for (const id of SECCIONES_CON_ENCABEZADO) {
        const s = distintos(limpio.secciones?.[id], d.secciones[id])
        if (s) secciones[id] = s
    }
    const orden = limpio.orden ? ordenEfectivo(limpio.orden) : undefined
    const salida: ContenidoGuardado = {
        hero: distintos(limpio.hero, d.hero),
        secciones: Object.keys(secciones).length > 0 ? secciones : undefined,
        cierre: distintos(limpio.cierre, d.cierre),
        faq: limpio.faq && limpio.faq.length > 0 && !mismaLista(limpio.faq, d.faq) ? limpio.faq : undefined,
        seo: distintos(limpio.seo, d.seo),
        orden: orden && !mismaLista(orden, ORDEN_POR_DEFECTO) ? orden : undefined,
        ocultas: limpio.ocultas,
        prendidas: limpio.prendidas,
    }
    return sinVacios(salida) ?? {}
}

// ── La config entera ─────────────────────────────────────────────────────────

/** Lo que se guarda: contenido podado + temática completa. */
export function normalizarGuardado(crudo: unknown): SitioGuardado {
    const c = dic(crudo)
    return { v: 1, contenido: podar(normalizarContenido(c.contenido)), tematica: normalizarTematica(c.tematica) }
}

export function resolver(guardado: SitioGuardado): Sitio {
    return { contenido: resolverContenido(guardado.contenido), tematica: guardado.tematica }
}

/** De lo que venga de la API (o null) al sitio completo, listo para dibujar. */
export function resolverCrudo(crudo: unknown): Sitio {
    return resolver(normalizarGuardado(crudo))
}

export const SITIO_POR_DEFECTO: Sitio = { contenido: CONTENIDO_POR_DEFECTO, tematica: TEMATICA_ORIGINAL }

/** El hero que se ve: el del contenido, con lo que la temática pise mientras dure. */
export function heroVigente(sitio: Sitio): TextoHero {
    const c = sitio.contenido.hero, t = sitio.tematica.hero
    return {
        ...c,
        insignia: t.insignia || c.insignia,
        titulo: t.titulo || c.titulo,
        resalte: t.titulo ? t.resalte : (t.resalte || c.resalte),
        bajada: t.bajada || c.bajada,
    }
}

/** Las secciones que se ven, en orden. */
export function seccionesVisibles(contenido: Contenido): IdSeccion[] {
    return contenido.orden.filter(id => !contenido.ocultas.includes(id))
}

/** Si dos configs guardadas son la misma (para saber si hay cambios sin guardar). */
export function mismoGuardado(a: SitioGuardado, b: SitioGuardado): boolean {
    return JSON.stringify(ordenar(a)) === JSON.stringify(ordenar(b))
}

// JSON con las claves ordenadas: dos objetos iguales con las claves en otro
// orden (lo que vuelve de la base contra lo que arma el editor) dan lo mismo.
function ordenar(v: unknown): unknown {
    if (Array.isArray(v)) return v.map(ordenar)
    if (esDic(v)) return Object.fromEntries(Object.keys(v).sort().map(k => [k, ordenar(v[k])]))
    return v
}
