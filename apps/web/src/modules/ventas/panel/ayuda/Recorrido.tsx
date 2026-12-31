// ─── Recorrido: el tutorial de un módulo, sobre la pantalla real ──────────────
//
// Un paso por vez: la pantalla se oscurece, lo señalado queda iluminado (Penumbra)
// y al lado, o al pie en el celular, va una explicación de dos renglones. No
// navega, no mueve nada y se puede omitir en cualquier momento; la pantalla
// sigue usable mientras tanto.
//
// Un paso sin `donde` es solo la explicación, sin resaltar nada. Un paso
// `opcional` se salta solo si lo que señala no está en la pantalla (por ejemplo,
// un botón que solo aparece cuando hay datos).

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { ArrowLeft } from 'lucide-react'
import { ANCHO_CARTEL, ANCHO_CELULAR, lugarDelCartel } from './cartel'
import { Penumbra, useCaja } from './Penumbra'
import type { Recorrido as RecorridoDef } from './recorridos'

interface Props {
    recorrido: RecorridoDef
    onCerrar: () => void
    /** Tocó lo señalado en un paso que sigue con otra guía (ver PasoRecorrido.alTocar). */
    onAbrir?: (clave: string) => void
    /** El dibujo de un paso (PasoRecorrido.dibujo). */
    dibujar?: (clave: string) => React.ReactNode
}

/** Lo que mide el cartel hasta que se lo mide de verdad (un cuadro después de aparecer). */
const ALTO_ESTIMADO = 215

const alCambiarTamano = (avisar: () => void) => {
    window.addEventListener('resize', avisar)
    return () => window.removeEventListener('resize', avisar)
}
/** El tamaño de la pantalla, al día si se gira el teléfono o se achica la ventana. */
function usePantalla() {
    const medida = useSyncExternalStore(alCambiarTamano, () => `${window.innerWidth}x${window.innerHeight}`, () => '1280x800')
    const [ancho, alto] = medida.split('x').map(Number)
    return { ancho, alto }
}

export default function Recorrido({ recorrido, onCerrar, onAbrir, dibujar }: Props) {
    const { pasos } = recorrido
    const [i, setI] = useState(0)
    const paso = pasos[i]
    const ultimo = i === pasos.length - 1
    const pantalla = usePantalla()
    const movil = pantalla.ancho < ANCHO_CELULAR
    const { caja, noEncontrado } = useCaja(paso.donde, String(i), movil, () => { if (paso.alTocar) onAbrir?.(paso.alTocar) })

    const siguiente = useCallback(() => {
        if (i >= pasos.length - 1) onCerrar()
        else setI(i + 1)
    }, [i, pasos.length, onCerrar])

    // Un paso opcional cuyo elemento no está en la pantalla se salta solo.
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (paso.opcional && paso.donde && noEncontrado) siguiente()
    }, [paso, noEncontrado, siguiente])

    useEffect(() => {
        const alTeclear = (e: KeyboardEvent) => {
            if (e.key === 'Escape') { onCerrar(); return }
            // En un campo, las flechas mueven el cursor: no pasan de paso mientras se escribe.
            if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable="true"], [role="radiogroup"]')) return
            if (e.key === 'ArrowRight') siguiente()
            else if (e.key === 'ArrowLeft') setI(n => Math.max(0, n - 1))
        }
        window.addEventListener('keydown', alTeclear)
        return () => window.removeEventListener('keydown', alTeclear)
    }, [onCerrar, siguiente])

    // El alto depende del texto de cada paso: se mide, para ubicarlo sin tapar lo señalado (cartel.ts).
    const [alto, setAlto] = useState(ALTO_ESTIMADO)
    const medirCartel = useCallback((el: HTMLDivElement | null) => {
        if (!el) return
        const mirar = new ResizeObserver(() => setAlto(el.offsetHeight))
        mirar.observe(el)
        return () => mirar.disconnect()
    }, [])
    const lugar = lugarDelCartel(paso.donde ? caja : null, alto, pantalla)
    const posicion: React.CSSProperties =
        lugar.tipo === 'suelto' ? { top: lugar.top, left: lugar.left, width: ANCHO_CARTEL }
            : lugar.tipo === 'esquina' ? { right: 20, bottom: 20, width: ANCHO_CARTEL }
                : lugar.tipo === 'arriba' ? { left: 12, right: 12, top: 'calc(12px + env(safe-area-inset-top))' }
                    : { left: 12, right: 12, bottom: 'calc(12px + env(safe-area-inset-bottom))' }

    return (
        <>
            {caja && paso.donde && <Penumbra caja={caja} />}
            <div ref={medirCartel} className="ayu-rec" data-ayuda-ui data-esc="encima" role="dialog" aria-label={`Tutorial de ${recorrido.titulo}`} style={posicion}>
                <div className="ayu-rec-franja">
                    <span>Tutorial</span>
                    {/* Con un solo paso, "1 de 1" no dice nada. */}
                    {pasos.length > 1 && <span>Paso {i + 1} de {pasos.length}</span>}
                </div>
                {/* key: en cada paso el dibujo arranca de nuevo. */}
                {paso.dibujo && dibujar && <div key={paso.dibujo} className="ayu-rec-dibujo">{dibujar(paso.dibujo)}</div>}
                <div className="ayu-rec-cuerpo" aria-live="polite">
                    <div className="ayu-rec-titulo">{paso.titulo}</div>
                    <p className="ayu-rec-texto">{paso.texto}</p>
                </div>
                <div className="ayu-rec-pie">
                    {!ultimo && <button type="button" className="ayu-rec-omitir" onClick={onCerrar}>Omitir</button>}
                    {i > 0 && (
                        <button type="button" className="ayu-btn ayu-btn-sec ayu-rec-atras" onClick={() => setI(i - 1)} aria-label="Anterior">
                            <ArrowLeft size={18} strokeWidth={1.9} aria-hidden="true" />
                        </button>
                    )}
                    <button type="button" className="ayu-btn ayu-btn-prim ayu-btn-chico" onClick={siguiente} autoFocus>
                        {ultimo ? 'Listo' : 'Siguiente'}
                    </button>
                </div>
            </div>
        </>
    )
}
