// ─── Lo que Apariencia le cuenta a la guía de primeros pasos ─────────────────
//
// El paso 3 ("elegí una plantilla") termina cuando la persona guarda de verdad,
// y Apariencia no avisa si se sale con cambios sin guardar: la guía tiene que
// saberlo para no ofrecer un botón que se los haría perder. Va por un evento
// porque la guía vive en el layout (AyudaHost) y Apariencia no la conoce.

export type AvisoApariencia =
    /** Hay algo elegido que todavía no se guardó. */
    | 'con-cambios'
    | 'sin-cambios'
    /** Se guardó, o se activó una plantilla premium (esas quedan puestas al instante). */
    | 'guardada'

const EVENTO = 'orbita:apariencia'

export function avisarApariencia(aviso: AvisoApariencia): void {
    if (typeof window === 'undefined') return
    window.dispatchEvent(new CustomEvent<AvisoApariencia>(EVENTO, { detail: aviso }))
}

/** Escucha los avisos. Devuelve la función para dejar de escuchar. */
export function escucharApariencia(cb: (aviso: AvisoApariencia) => void): () => void {
    const alAvisar = (e: Event) => cb((e as CustomEvent<AvisoApariencia>).detail)
    window.addEventListener(EVENTO, alAvisar)
    return () => window.removeEventListener(EVENTO, alAvisar)
}
