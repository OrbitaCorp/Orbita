// ─── Penumbra: oscurece todo menos lo señalado ───────────────────────────────
//
// Es el "foco" de la ayuda: la pantalla se oscurece pareja y queda iluminado, con
// su forma y un borde, solo el elemento. Estática (solo un fundido de entrada) y sin capturar clics: la
// persona puede tocar lo que quiera mientras la ayuda está abierta.

import { useEffect, useRef, useState } from 'react'
import { traerAVista, type Donde, ubicar } from './ubicar'

export interface Caja { top: number; left: number; width: number; height: number }

/**
 * Sigue a un elemento de la pantalla: lo busca (la pantalla puede tardar en
 * armarse), lo trae a la vista y vuelve a medirlo cada tanto por si se mueve.
 * `noEncontrado` pasa a true si después de un rato no apareció.
 */
export function useCaja(donde: Donde | null | undefined, clave: string, movil: boolean, alTocar?: () => void) {
    const [caja, setCaja] = useState<Caja | null>(null)
    const [noEncontrado, setNoEncontrado] = useState(false)
    const dondeRef = useRef(donde)
    const alTocarRef = useRef(alTocar)
    useEffect(() => { dondeRef.current = donde; alTocarRef.current = alTocar })

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCaja(null)
        setNoEncontrado(false)
        if (!dondeRef.current) return
        let el: HTMLElement | null = null
        let intentos = 0
        const tocado = () => alTocarRef.current?.()
        const medir = () => {
            const d = dondeRef.current
            const actual = d ? ubicar(d) : null
            if (actual !== el) {
                el?.removeEventListener('click', tocado, true)
                el = actual
                if (el) {
                    el.addEventListener('click', tocado, true)
                    traerAVista(el, movil)
                }
            }
            if (!el) {
                intentos += 1
                if (intentos >= 6) setNoEncontrado(true)
                setCaja(prev => (prev ? null : prev))
                return
            }
            setNoEncontrado(false)
            const r = el.getBoundingClientRect()
            setCaja(prev => (
                prev && prev.top === r.top && prev.left === r.left && prev.width === r.width && prev.height === r.height
                    ? prev
                    : { top: r.top, left: r.left, width: r.width, height: r.height }
            ))
        }
        medir()
        const t = setInterval(medir, 250)
        window.addEventListener('resize', medir)
        return () => {
            clearInterval(t)
            window.removeEventListener('resize', medir)
            el?.removeEventListener('click', tocado, true)
        }
    }, [clave, movil])

    return { caja, noEncontrado }
}

export function Penumbra({ caja }: { caja: Caja }) {
    // El borde siempre entra en la pantalla: algo de lado a lado en el celular, o más alto que ella, no lo pierde.
    const left = Math.max(caja.left - 6, 4)
    const top = Math.max(caja.top - 6, 4)
    const width = Math.max(Math.min(caja.left + caja.width + 6, window.innerWidth - 4) - left, 0)
    const height = Math.max(Math.min(caja.top + caja.height + 6, window.innerHeight - 4) - top, 0)
    return (
        <div aria-hidden="true" data-ayuda-ui className="ayu-penumbra">
            <style>{CSS_PENUMBRA}</style>
            <div className="ayu-recorte" style={{ top, left, width, height }} />
        </div>
    )
}

// Aparece con un fundido corto (no se mueve): el foco entra suave y se queda quieto.
const CSS_PENUMBRA = `
.ayu-penumbra { position: fixed; inset: 0; z-index: 220; pointer-events: none; overflow: hidden; animation: ayuFoco 280ms ease-out; }
@keyframes ayuFoco { from { opacity: 0 } to { opacity: 1 } }
.ayu-recorte {
    position: absolute; border-radius: 14px;
    box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--color-primary) 55%, transparent), 0 0 0 200vmax rgba(15, 23, 42, 0.5);
    transition: top 200ms ease, left 200ms ease, width 200ms ease, height 200ms ease;
}
.dark .ayu-recorte { box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--color-primary) 45%, transparent), 0 0 0 200vmax rgba(2, 6, 23, 0.55); }
@media (prefers-reduced-motion: reduce) { .ayu-penumbra { animation: none; } .ayu-recorte { transition: none; } }
`
