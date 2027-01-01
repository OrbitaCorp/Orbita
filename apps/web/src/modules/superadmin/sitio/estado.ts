// La lógica del editor del sitio, sin React: cómo se cambia un campo, qué cuenta
// como "cambios sin guardar", qué se le dice a la persona antes de publicar. Va
// aparte de las pantallas para poder probarla (estado.test.ts) y para que
// ningún componente arme a mano la config que se guarda.
//
// El editor trabaja sobre SitioGuardado: el contenido PARCIAL (solo lo que
// difiere de fábrica) y la temática completa. Un campo que nadie tocó no está en
// el contenido, y lo que se muestra en su casilla es el texto de fábrica.

import { CONTENIDO_POR_DEFECTO, NOMBRE_DE_SECCION } from '@/lib/sitio/defaults'
import { mismoGuardado, normalizarGuardado, normalizarTematica, ocultasEfectivas, ordenEfectivo } from '@/lib/sitio/normalizar'
import { TEMATICA_ORIGINAL, tematicaDeFabrica } from '@/lib/sitio/tematicas'
import { SECCIONES_EN_PRUEBA } from '@/lib/sitio/tipos'
import type { ContenidoGuardado, IdSeccion, IdSeccionConEncabezado, Pregunta, SitioGuardado, Tematica, TextoCierre, TextoHero, TextoSeccion, TextoSeo } from '@/lib/sitio/tipos'

export const SITIO_DE_FABRICA: SitioGuardado = { v: 1, contenido: {}, tematica: TEMATICA_ORIGINAL }

// ── Leer y escribir un campo del contenido ───────────────────────────────────
// `valor` null = restaurar: se borra lo guardado y vuelve el texto de fábrica.

type Grupo = 'hero' | 'cierre' | 'seo'
type CamposDe<G extends Grupo> = G extends 'hero' ? keyof TextoHero : G extends 'cierre' ? keyof TextoCierre : keyof TextoSeo

function sinClave<T extends object>(o: T | undefined, clave: string): T | undefined {
    if (!o) return undefined
    const copia = { ...o } as Record<string, unknown>
    delete copia[clave]
    return Object.keys(copia).length > 0 ? (copia as T) : undefined
}

function sinIndefinidos<T extends object>(o: T): T {
    return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
}

/** Lo que va en la casilla: lo guardado si hay, si no lo de fábrica. */
export function textoDe<G extends Grupo>(c: ContenidoGuardado, grupo: G, campo: CamposDe<G>): string {
    const guardado = (c[grupo] as Record<string, string> | undefined)?.[campo as string]
    return guardado ?? (CONTENIDO_POR_DEFECTO[grupo] as unknown as Record<string, string>)[campo as string]
}

/** Si ese campo tiene un texto propio, distinto del de fábrica (para ofrecer "Restaurar"). */
export function estaCambiado<G extends Grupo>(c: ContenidoGuardado, grupo: G, campo: CamposDe<G>): boolean {
    const guardado = (c[grupo] as Record<string, string> | undefined)?.[campo as string]
    return guardado !== undefined && guardado !== (CONTENIDO_POR_DEFECTO[grupo] as unknown as Record<string, string>)[campo as string]
}

export function conTexto<G extends Grupo>(c: ContenidoGuardado, grupo: G, campo: CamposDe<G>, valor: string | null): ContenidoGuardado {
    const actual = c[grupo] as Record<string, string> | undefined
    const nuevo = valor === null ? sinClave(actual, campo as string) : { ...actual, [campo as string]: valor }
    return sinIndefinidos({ ...c, [grupo]: nuevo })
}

export function textoDeSeccion(c: ContenidoGuardado, id: IdSeccionConEncabezado, campo: keyof TextoSeccion): string {
    return c.secciones?.[id]?.[campo] ?? CONTENIDO_POR_DEFECTO.secciones[id][campo]
}

export function seccionCambiada(c: ContenidoGuardado, id: IdSeccionConEncabezado, campo: keyof TextoSeccion): boolean {
    const guardado = c.secciones?.[id]?.[campo]
    return guardado !== undefined && guardado !== CONTENIDO_POR_DEFECTO.secciones[id][campo]
}

export function conTextoDeSeccion(c: ContenidoGuardado, id: IdSeccionConEncabezado, campo: keyof TextoSeccion, valor: string | null): ContenidoGuardado {
    const actual = c.secciones?.[id]
    const nueva = valor === null ? sinClave(actual, campo) : { ...actual, [campo]: valor }
    const secciones = sinIndefinidos({ ...c.secciones, [id]: nueva })
    return sinIndefinidos({ ...c, secciones: Object.keys(secciones).length > 0 ? secciones : undefined })
}

// ── Secciones: orden y visibilidad ───────────────────────────────────────────

export function ordenDe(c: ContenidoGuardado): IdSeccion[] {
    return ordenEfectivo(c.orden)
}

export function estaOculta(c: ContenidoGuardado, id: IdSeccion, tematica?: Tematica): boolean {
    return ocultasEfectivas(c, tematica).includes(id)
}

/** Las que están en prueba no se prenden con el ojo: vienen con la temática. */
export const estaEnPrueba = (id: IdSeccion): boolean => SECCIONES_EN_PRUEBA.includes(id)

/** Sube (-1) o baja (+1) una sección un lugar. En el borde no hace nada. */
export function moverSeccion(c: ContenidoGuardado, id: IdSeccion, hacia: -1 | 1): ContenidoGuardado {
    const orden = ordenDe(c)
    const desde = orden.indexOf(id)
    const hasta = desde + hacia
    if (desde < 0 || hasta < 0 || hasta >= orden.length) return c
    ;[orden[desde], orden[hasta]] = [orden[hasta], orden[desde]]
    return { ...c, orden }
}

export function alternarSeccion(c: ContenidoGuardado, id: IdSeccion): ContenidoGuardado {
    if (estaEnPrueba(id)) return c
    const ocultas = estaOculta(c, id) ? (c.ocultas ?? []).filter(x => x !== id) : [...(c.ocultas ?? []), id]
    return sinIndefinidos({ ...c, ocultas: ocultas.length > 0 ? ocultas : undefined })
}

// ── Preguntas frecuentes ─────────────────────────────────────────────────────

export function preguntasDe(c: ContenidoGuardado): Pregunta[] {
    return c.faq ?? CONTENIDO_POR_DEFECTO.faq
}

/** null = volver a las de fábrica. */
export function conPreguntas(c: ContenidoGuardado, preguntas: Pregunta[] | null): ContenidoGuardado {
    return sinIndefinidos({ ...c, faq: preguntas ?? undefined })
}

export function preguntasIncompletas(c: ContenidoGuardado): number {
    return preguntasDe(c).filter(p => !p.pregunta.trim() || !p.respuesta.trim()).length
}

// ── Temática ─────────────────────────────────────────────────────────────────

/**
 * Pone una temática (de fábrica o una plantilla) en el sitio. Reemplaza la
 * ambientación ENTERA: colores, efecto, adorno, anuncio y textos del hero. El
 * contenido no se toca.
 */
export function conTematica(sitio: SitioGuardado, tematica: Tematica): SitioGuardado {
    return { ...sitio, tematica: normalizarTematica(tematica) }
}

/** Una plantilla o programación guardada llega como JSON sin tipo. */
export function tematicaGuardada(cruda: unknown): Tematica {
    return normalizarTematica(cruda)
}

/** La clave del ícono de una temática: la de su base de fábrica, o la genérica. */
export function iconoDe(t: Tematica): string {
    return tematicaDeFabrica(t.base)?.icono ?? 'orbita'
}

// ── Qué cambió ───────────────────────────────────────────────────────────────

export interface Situacion {
    /** Lo que hay en pantalla no es lo último que se guardó (borrador o publicado). */
    sinGuardar: boolean
    /** Lo que hay en pantalla no es lo publicado: se puede publicar o descartar. */
    sinPublicar: boolean
}

export function situacion(enPantalla: SitioGuardado, publicado: SitioGuardado, borradorGuardado: SitioGuardado | null): Situacion {
    const limpio = normalizarGuardado(enPantalla)
    return {
        sinGuardar: !mismoGuardado(limpio, borradorGuardado ?? publicado),
        sinPublicar: !mismoGuardado(limpio, publicado),
    }
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/**
 * Lo que cambia respecto de lo publicado, en palabras, para confirmar antes de
 * publicar ("Temática: de Órbita original a Navidad", "Preguntas frecuentes").
 */
export function resumenDeCambios(enPantalla: SitioGuardado, publicado: SitioGuardado): string[] {
    const a = normalizarGuardado(enPantalla), b = normalizarGuardado(publicado)
    const cambios: string[] = []
    const ta = a.tematica, tb = b.tematica

    if (ta.base !== tb.base || ta.nombre !== tb.nombre) cambios.push(`Temática: de «${tb.nombre}» a «${ta.nombre}»`)
    else {
        if (ta.color !== tb.color || ta.color2 !== tb.color2 || ta.escena !== tb.escena) cambios.push('Colores de la temática')
        if (ta.efecto !== tb.efecto || ta.intensidad !== tb.intensidad) cambios.push('Efecto de la temática')
        if (ta.adorno !== tb.adorno) cambios.push('Adorno de la temática')
        if (ta.panel !== tb.panel) cambios.push(ta.panel ? 'Detalle en el panel de los negocios: se prende' : 'Detalle en el panel de los negocios: se apaga')
    }
    if (!igual(ta.anuncio, tb.anuncio)) cambios.push(ta.anuncio.activo ? (tb.anuncio.activo ? 'Anuncio: cambia el texto o el estilo' : 'Anuncio: se prende') : 'Anuncio: se apaga')
    if (!igual(ta.cuenta, tb.cuenta)) cambios.push(ta.cuenta.activa ? 'Cuenta regresiva' : 'Cuenta regresiva: se apaga')
    if (!igual(ta.hero, tb.hero)) cambios.push('Textos del hero de la temática')

    const ca = a.contenido, cb = b.contenido
    if (!igual(ca.hero, cb.hero)) cambios.push('Hero')
    const tocadas = (Object.keys(NOMBRE_DE_SECCION) as IdSeccion[]).filter(id =>
        id === 'cierre' ? !igual(ca.cierre, cb.cierre) : !igual(ca.secciones?.[id as IdSeccionConEncabezado], cb.secciones?.[id as IdSeccionConEncabezado]))
    if (tocadas.length > 0) cambios.push(`Textos de ${tocadas.map(id => `«${NOMBRE_DE_SECCION[id].nombre}»`).join(', ')}`)
    if (!igual(ordenEfectivo(ca.orden), ordenEfectivo(cb.orden))) cambios.push('Orden de las secciones')
    const ahora = ocultasEfectivas(ca, ta), antes = ocultasEfectivas(cb, tb)
    if (!igual([...ahora].sort(), [...antes].sort())) {
        const seOcultan = ahora.filter(id => !antes.includes(id)), vuelven = antes.filter(id => !ahora.includes(id) && !estaEnPrueba(id))
        const seSuman = antes.filter(id => !ahora.includes(id) && estaEnPrueba(id))
        if (seSuman.length > 0) cambios.push(`Se suma a la portada, en prueba: ${seSuman.map(id => NOMBRE_DE_SECCION[id].nombre).join(', ')}`)
        if (seOcultan.length > 0) cambios.push(`Se ${seOcultan.length === 1 ? 'oculta' : 'ocultan'}: ${seOcultan.map(id => NOMBRE_DE_SECCION[id].nombre).join(', ')}`)
        if (vuelven.length > 0) cambios.push(`${vuelven.length === 1 ? 'Vuelve' : 'Vuelven'} a verse: ${vuelven.map(id => NOMBRE_DE_SECCION[id].nombre).join(', ')}`)
    }
    if (!igual(ca.faq, cb.faq)) cambios.push('Preguntas frecuentes')
    if (!igual(ca.seo, cb.seo)) cambios.push('Título y descripción para Google')
    return cambios
}

// ── Recuperar lo que no se guardó ────────────────────────────────────────────
// Cambiar de sección en el superadmin desmonta el editor. Lo que estaba a medio
// escribir queda en la pestaña (sessionStorage) y se recupera al volver, siempre
// que nadie haya guardado otra cosa en el medio (misma versión).

const CLAVE_PENDIENTE = 'orbita-sitio-editor'

export function guardarPendiente(version: number, sitio: SitioGuardado): void {
    try { window.sessionStorage.setItem(CLAVE_PENDIENTE, JSON.stringify({ version, sitio })) } catch { /* sin sessionStorage: no se recupera */ }
}

export function borrarPendiente(): void {
    try { window.sessionStorage.removeItem(CLAVE_PENDIENTE) } catch { /* nada que borrar */ }
}

export function leerPendiente(version: number): SitioGuardado | null {
    try {
        const crudo = window.sessionStorage.getItem(CLAVE_PENDIENTE)
        if (!crudo) return null
        const datos = JSON.parse(crudo) as { version?: unknown; sitio?: unknown } | null
        if (!datos || datos.version !== version) return null
        // Sin normalizar a propósito: es el editor a medio escribir (un título
        // vacío mientras se tipea otro). Se sanea al guardar, como siempre.
        const sitio = datos.sitio as SitioGuardado | undefined
        if (!sitio || typeof sitio !== 'object') return null
        return { v: 1, contenido: (sitio.contenido ?? {}) as ContenidoGuardado, tematica: normalizarTematica(sitio.tematica) }
    } catch {
        return null
    }
}
