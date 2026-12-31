// Ver una temática en la computadora de quien programa, sin publicarla ni tocar
// la base de dev (que la usa todo el equipo). SOLO con `next dev`: en un build de
// producción estas funciones devuelven siempre "nada" y la hora de verdad.
//
//   ?tematica=anio-nuevo              la temática de fábrica con ese id
//   ?hora=2026-12-31T23:59:50         como si fuera esa hora (de Argentina)
//   NEXT_PUBLIC_TEMATICA_LOCAL=…      la misma temática en todas las páginas

import { tematicaDeFabrica } from './tematicas'
import type { Tematica } from './tipos'

const EN_DEV = process.env.NODE_ENV === 'development'

/** La de la variable de entorno: la única que conoce el servidor, así el primer dibujo coincide con su HTML. */
export const idDeTematicaLocalServida = (): string | null => (EN_DEV ? process.env.NEXT_PUBLIC_TEMATICA_LOCAL ?? null : null)

/** El id pedido, o null. Es un texto para que React lo compare de un dibujo al otro. */
export function idDeTematicaLocal(): string | null {
    if (!EN_DEV) return null
    return new URLSearchParams(window.location.search).get('tematica') ?? idDeTematicaLocalServida()
}

/** La temática para probar, con las tiendas prendidas: en local interesa verla en todos lados. */
export function tematicaLocal(id: string | null): Tematica | null {
    const t = EN_DEV && id ? tematicaDeFabrica(id)?.tematica : null
    return t ? { ...t, tiendas: t.efecto !== 'ninguno' } : null
}

let corrimiento: number | null = null

/** La hora. En local se puede correr con ?hora=, para ver la medianoche sin esperarla. */
export function ahora(): number {
    if (!EN_DEV || typeof window === 'undefined') return Date.now()
    if (corrimiento === null) {
        const pedida = Date.parse(`${new URLSearchParams(window.location.search).get('hora') ?? ''}-03:00`)
        corrimiento = Number.isFinite(pedida) ? pedida - Date.now() : 0
    }
    return Date.now() + corrimiento
}
