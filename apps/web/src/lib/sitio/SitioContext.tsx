// De dónde sacan las secciones de orbita.site sus textos y su ambientación.
//
// Tres fuentes, de la más a la menos fresca:
//
//  1. La vista previa del editor (useBorradorDePrevia): lo que se está editando,
//     sin publicar. Solo adentro del iframe del superadmin.
//  2. Lo publicado, pedido a la API al entrar. Es lo último de verdad.
//  3. `inicial`: lo que venía en la página servida. La portada lo trae armado
//     desde el servidor (getStaticProps), así el primer dibujo ya sale con el
//     título y la temática que corresponden y Google lee lo mismo que la gente.
//     Las demás páginas arrancan con lo último que este navegador vio
//     (sessionStorage), para no volver al azul un instante al cambiar de página.
//
// Sin nada de eso (API caída, primera visita a una página interior) el sitio se
// dibuja como viene en el código. Nunca queda en blanco esperando.

import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { pedirSitioPublico } from './api'
import { idDeTematicaLocal, idDeTematicaLocalServida, tematicaLocal } from './local'
import { SITIO_POR_DEFECTO, normalizarGuardado, resolver, resolverCrudo } from './normalizar'
import { esPrevia, useBorradorDePrevia } from './previa'
import type { IdSeccionConEncabezado, Sitio, SitioPublico, TextoSeccion } from './tipos'

const CLAVE_CACHE = 'orbita-sitio'

interface ValorDelSitio {
    sitio: Sitio
    /** Tema forzado por el editor en la vista previa. null = el del visitante. */
    temaDePrevia: boolean | null
}

const Ctx = createContext<ValorDelSitio>({ sitio: SITIO_POR_DEFECTO, temaDePrevia: null })

// Lo último que vio este navegador, tal como quedó escrito (un texto: así React
// puede compararlo de un dibujo al otro). Se lee recién después de hidratar: en
// el servidor no hay sessionStorage y el primer dibujo tiene que coincidir con
// el HTML servido.
const sinAvisos = () => () => {}
function cacheCrudo(): string | null {
    try { return window.sessionStorage.getItem(CLAVE_CACHE) } catch { return null }
}

function leerCache(crudo: string | null): SitioPublico | null {
    if (!crudo) return null
    try {
        const datos = JSON.parse(crudo) as Partial<SitioPublico> | null
        return datos && typeof datos.revision === 'string' ? { config: datos.config ?? null, revision: datos.revision } : null
    } catch {
        return null
    }
}

function guardarCache(publico: SitioPublico): void {
    try { window.sessionStorage.setItem(CLAVE_CACHE, JSON.stringify(publico)) } catch { /* sin sessionStorage: se pide de nuevo en la próxima página */ }
}

export function SitioProvider({ inicial = null, children }: { inicial?: SitioPublico | null; children: ReactNode }) {
    // Lo que contestó la API en esta visita (null hasta que contesta).
    const [fresco, setFresco] = useState<SitioPublico | null>(null)
    const borrador = useBorradorDePrevia()
    const crudo = useSyncExternalStore(sinAvisos, cacheCrudo, () => null)
    const guardado = useMemo(() => leerCache(crudo), [crudo])

    useEffect(() => {
        // En la vista previa manda el editor: no se pide ni se guarda nada.
        if (esPrevia()) return
        let vivo = true
        pedirSitioPublico().then(respuesta => {
            if (!vivo || !respuesta) return
            guardarCache(respuesta)
            // Misma revisión que la que ya se está mostrando = mismo contenido: no se vuelve a dibujar nada.
            setFresco(actual => ((actual ?? inicial)?.revision === respuesta.revision ? actual : respuesta))
        })
        return () => { vivo = false }
    }, [inicial])

    // Lo más fresco que haya: la API, lo que trajo la página, lo último que vio el navegador.
    const publico = fresco ?? inicial ?? guardado
    const config = borrador ? borrador.config : publico?.config ?? null
    // Solo con `next dev`: la temática pedida para probar (local.ts). En la previa manda el editor.
    const idLocal = useSyncExternalStore(sinAvisos, idDeTematicaLocal, idDeTematicaLocalServida)
    const valor = useMemo<ValorDelSitio>(() => {
        const local = borrador ? null : tematicaLocal(idLocal)
        // La temática de prueba entra antes de resolver: también decide qué secciones en prueba se ven.
        const sitio = local ? resolver({ ...normalizarGuardado(config), tematica: local }) : config === null ? SITIO_POR_DEFECTO : resolverCrudo(config)
        return { sitio, temaDePrevia: borrador?.oscuro ?? null }
    }, [config, borrador, idLocal])

    return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

/** El sitio resuelto. Fuera de un SitioProvider devuelve el de fábrica. */
export function useSitio(): Sitio {
    return useContext(Ctx).sitio
}

/** Claro u oscuro forzado por el editor en la vista previa (null en una visita real). */
export function useTemaDePrevia(): boolean | null {
    return useContext(Ctx).temaDePrevia
}

/** Los textos del encabezado de una sección de la portada. */
export function useTextoSeccion(id: IdSeccionConEncabezado): TextoSeccion {
    return useContext(Ctx).sitio.contenido.secciones[id]
}
