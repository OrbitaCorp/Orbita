// ─── Puente de la vista previa del sitio ─────────────────────────────────────
//
// La vista previa de Superadmin → Sitio web es orbita.site DE VERDAD dentro de
// un iframe (mismo criterio que la de Apariencia de las tiendas, ver
// lib/storefront/previewBridge.ts): no una maqueta que haya que mantener a la
// par. Lo único que la página no puede saber sola es lo que se está editando y
// todavía no se publicó: eso se lo manda el editor por postMessage.
//
// Mismo origen siempre (el superadmin y la landing viven los dos en el apex).
// Igual se valida `event.origin` y se manda con targetOrigin explícito. Lo que
// llega pasa por normalizar.ts antes de dibujarse, como todo lo demás.
//
// El modo previa se prende con `?previa-sitio=1`, que solo agrega el editor al
// src del iframe, y se mantiene mientras se navegue adentro de ese marco (por su
// nombre, MARCO_DE_PREVIA). Una visita real nunca escucha mensajes.

import { useEffect, useState } from 'react'
import { SECCIONES, type IdSeccion } from './tipos'

export const PREVIA_QUERY = 'previa-sitio'
export const MSG_LISTA = 'orbita-sitio-previa:lista'
export const MSG_BORRADOR = 'orbita-sitio-previa:borrador'
export const MSG_FOCO = 'orbita-sitio-previa:foco'

/** A qué parte de la portada llevar la mirada. */
export type ObjetivoPrevia = 'inicio' | 'anuncio' | 'hero' | IdSeccion

const OBJETIVOS: readonly string[] = ['inicio', 'anuncio', 'hero', ...SECCIONES]
export const esObjetivoPrevia = (v: unknown): v is ObjetivoPrevia => typeof v === 'string' && OBJETIVOS.includes(v)

/** Marca con la que la portada señala el hero y el anuncio (las secciones ya tienen su `id`). */
export const ATRIBUTO_PREVIA = 'data-sitio-sec'

export interface BorradorDePrevia {
    /** La config en edición, sin revisar. */
    config: unknown
    /** Claro u oscuro, elegido en el editor. null = el que tenga guardado el navegador. */
    oscuro: boolean | null
}

/**
 * El nombre que el editor le pone al marco de la vista previa. Con él la página
 * sigue sabiendo que está en la previa aunque adentro se navegue a otra (tocar
 * «Crear tu espacio» y volver): el nombre de un marco no se pierde al cambiar
 * de página, y el `?previa-sitio=1` de la dirección sí. Sin esto, al volver se
 * veía el sitio publicado en vez de lo que se estaba editando.
 */
export const MARCO_DE_PREVIA = 'orbita-sitio-previa'

export function esPrevia(): boolean {
    if (typeof window === 'undefined') return false
    if (new URLSearchParams(window.location.search).get(PREVIA_QUERY) === '1') return true
    // Solo adentro de un marco: una pestaña suelta que se llame igual no cuenta.
    return window.name === MARCO_DE_PREVIA && window.parent !== window
}

// ── Foco ─────────────────────────────────────────────────────────────────────

const reducido = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const ID_MARCO = 'orbita-sitio-previa-marco'
// Mientras se tipea, cada letra pide foco sobre la misma parte: el marco se
// muestra una vez y no se reinicia a cada tecla.
const PAUSA_MARCO_MS = 4000
let ultimo: { objetivo: ObjetivoPrevia; t: number } | null = null
let pendiente = 0

function buscar(objetivo: ObjetivoPrevia): HTMLElement | null {
    if (objetivo === 'inicio') return document.body
    const el = objetivo === 'hero' || objetivo === 'anuncio' || objetivo === 'cierre'
        ? document.querySelector<HTMLElement>(`[${ATRIBUTO_PREVIA}="${objetivo}"]`)
        : document.getElementById(objetivo)
    return el && el.getBoundingClientRect().height > 0 ? el : null
}

function marcar(el: HTMLElement): void {
    document.getElementById(ID_MARCO)?.remove()
    const marco = document.createElement('div')
    marco.id = ID_MARCO
    marco.setAttribute('aria-hidden', 'true')
    const quieto = reducido()
    // Neutro (oscuro + blanco): se lee sobre cualquier fondo y no compite con el
    // color que se está eligiendo.
    marco.style.cssText = [
        'position:fixed', 'pointer-events:none', 'z-index:2147483000', 'box-sizing:border-box', 'border-radius:10px', 'opacity:0',
        'box-shadow:inset 0 0 0 2px rgba(15,23,42,0.55), inset 0 0 0 4px rgba(255,255,255,0.65)',
        quieto ? '' : 'transition:opacity 220ms ease',
    ].filter(Boolean).join(';')
    document.body.appendChild(marco)

    const inicio = performance.now()
    let saliendo = false
    const seguir = () => {
        if (!marco.isConnected) return
        const r = el.getBoundingClientRect()
        marco.style.top = `${r.top}px`
        marco.style.left = `${r.left}px`
        marco.style.width = `${r.width}px`
        marco.style.height = `${r.height}px`
        const t = performance.now() - inicio
        if (t > 1500 && !saliendo) { saliendo = true; marco.style.opacity = '0' }
        if (t > 1500 + (quieto ? 0 : 500)) { marco.remove(); return }
        requestAnimationFrame(seguir)
    }
    requestAnimationFrame(() => { marco.style.opacity = '1'; seguir() })
}

function enfocar(objetivo: ObjetivoPrevia): void {
    window.clearTimeout(pendiente)
    const intentar = (n: number) => {
        const el = buscar(objetivo)
        if (!el) {
            // Una sección recién prendida tarda un instante en dibujarse (varias cargan aparte).
            if (n < 30) pendiente = window.setTimeout(() => intentar(n + 1), 100)
            return
        }
        if (objetivo === 'inicio') { window.scrollTo({ top: 0, behavior: reducido() ? 'auto' : 'smooth' }); return }
        const r = el.getBoundingClientRect()
        const alto = window.innerHeight
        const visible = Math.max(0, Math.min(r.bottom, alto) - Math.max(r.top, 80))
        // Si ya se ve (al menos el 60 % de lo que entra en pantalla) no se mueve nada.
        if (visible < Math.min(r.height, alto - 80) * 0.6) {
            window.scrollTo({ top: Math.max(0, window.scrollY + r.top - 96), behavior: reducido() ? 'auto' : 'smooth' })
        }
        const ahora = Date.now()
        if (ultimo && ultimo.objetivo === objetivo && ahora - ultimo.t < PAUSA_MARCO_MS) return
        ultimo = { objetivo, t: ahora }
        marcar(el)
    }
    intentar(0)
}

// ── El hook de la landing ────────────────────────────────────────────────────

/**
 * En la vista previa, devuelve lo que manda el editor (null hasta que llega el
 * primer mensaje). Fuera de la vista previa devuelve siempre null y no escucha
 * nada.
 *
 * Arranca en null en el servidor y en el cliente, y recién se llena después de
 * montar: la portada se sirve armada de antemano y el primer dibujo del
 * navegador tiene que coincidir con ese HTML.
 */
export function useBorradorDePrevia(): BorradorDePrevia | null {
    const [borrador, setBorrador] = useState<BorradorDePrevia | null>(null)

    useEffect(() => {
        if (!esPrevia()) return
        const alMensaje = (e: MessageEvent) => {
            if (e.origin !== window.location.origin) return
            const datos = e.data as { type?: string; config?: unknown; oscuro?: unknown; objetivo?: unknown } | null
            if (!datos) return
            if (datos.type === MSG_FOCO) {
                if (esObjetivoPrevia(datos.objetivo)) enfocar(datos.objetivo)
                return
            }
            if (datos.type !== MSG_BORRADOR) return
            setBorrador({ config: datos.config ?? null, oscuro: typeof datos.oscuro === 'boolean' ? datos.oscuro : null })
        }
        window.addEventListener('message', alMensaje)
        // El editor espera este aviso para mandar el primer borrador: un mensaje
        // enviado antes de que exista el listener se pierde sin error.
        window.parent?.postMessage({ type: MSG_LISTA }, window.location.origin)
        return () => { window.removeEventListener('message', alMensaje); window.clearTimeout(pendiente) }
    }, [])

    return borrador
}
