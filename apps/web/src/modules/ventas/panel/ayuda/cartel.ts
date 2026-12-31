// ─── Dónde va el cartel de un paso, según la pantalla y lo que se señala ─────
//
// La regla es una sola: que no tape lo que está explicando. En el celular va al
// pie, o arriba si lo señalado está abajo (la barra del panel, el botón de
// guardar). En tablet y compu, pegado a lo señalado del lado donde entre.

import type { Caja } from './Penumbra'

/** Menos de esto se trata como celular: el cartel ocupa el ancho. */
export const ANCHO_CELULAR = 640
export const ANCHO_CARTEL = 340
/** Aire entre lo señalado y el cartel, y entre el cartel y el borde de la pantalla. */
const AIRE = 18
const BORDE = 12

export type Lugar =
    | { tipo: 'pie' | 'arriba' }
    | { tipo: 'suelto'; top: number; left: number }
    /** Sin nada al lado de qué ponerse: la esquina de abajo a la derecha. */
    | { tipo: 'esquina' }

const acotar = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))

export function lugarDelCartel(caja: Caja | null, alto: number, pantalla: { ancho: number; alto: number }): Lugar {
    const celular = pantalla.ancho < ANCHO_CELULAR
    if (!caja) return { tipo: celular ? 'pie' : 'esquina' }

    // Solo cuenta lo que se ve: una tarjeta larga sigue más allá de la pantalla.
    const arriba = Math.max(caja.top, 0)
    const abajo = Math.min(caja.top + caja.height, pantalla.alto)
    const lugarArriba = arriba - AIRE - BORDE
    const lugarAbajo = pantalla.alto - abajo - AIRE - BORDE

    if (celular) {
        if (lugarAbajo >= alto) return { tipo: 'pie' }
        // No entra en ningún lado (algo muy alto): se tapa el final y no el principio, que es donde está el título.
        return { tipo: lugarArriba >= alto ? 'arriba' : 'pie' }
    }

    const left = acotar(caja.left + caja.width / 2 - ANCHO_CARTEL / 2, BORDE, pantalla.ancho - ANCHO_CARTEL - BORDE)
    if (lugarAbajo >= alto) return { tipo: 'suelto', top: abajo + AIRE, left }
    if (lugarArriba >= alto) return { tipo: 'suelto', top: arriba - AIRE - alto, left }
    // Algo alto (una tarjeta, el menú): al costado, a la altura de lo señalado.
    const top = Math.max(BORDE, Math.min(arriba, pantalla.alto - alto - BORDE))
    const derecha = caja.left + caja.width + AIRE
    if (derecha + ANCHO_CARTEL + BORDE <= pantalla.ancho) return { tipo: 'suelto', top, left: derecha }
    if (caja.left - AIRE - ANCHO_CARTEL >= BORDE) return { tipo: 'suelto', top, left: caja.left - AIRE - ANCHO_CARTEL }
    return { tipo: 'esquina' }
}
