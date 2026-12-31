// La cámara: mueve el dibujo entero para que un pedazo de la ciudad llene el recuadro. Es un solo dibujo vectorial, así que se
// puede bajar del planeta a una almohada sin cambiar de imagen y sin que nada se pixele.
import { useCallback, useEffect, useRef, type RefObject } from 'react'

export interface Encuadre { x: number; y: number; w: number; h: number }
interface Camara { x: number; y: number; s: number }

const suave = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

const medir = (caja: HTMLDivElement | null) => caja?.getBoundingClientRect() ?? { width: 1, height: 1 }

/** `libreDerecha`: los píxeles que tapa la ficha, para que lo que se mira quede en el hueco que sobra. */
function calcular(caja: HTMLDivElement | null, e: Encuadre, libreDerecha: number): Camara {
    const { width, height } = medir(caja)
    const s = Math.min((width - libreDerecha) / e.w, height / e.h)
    // El centro del encuadre va al centro del hueco: la cámara apunta un poco más a la derecha.
    return { x: e.x + e.w / 2 + libreDerecha / 2 / s, y: e.y + e.h / 2, s }
}
function poner(caja: HTMLDivElement | null, mundo: SVGGElement | null, c: Camara) {
    const { width, height } = medir(caja)
    mundo?.setAttribute('transform', `translate(${(width / 2 - c.x * c.s).toFixed(2)} ${(height / 2 - c.y * c.s).toFixed(2)}) scale(${c.s.toFixed(5)})`)
}

export function useCamara(caja: RefObject<HTMLDivElement | null>, mundo: RefObject<SVGGElement | null>) {
    const ahora = useRef<Camara | null>(null)
    const meta = useRef<{ e: Encuadre; libreDerecha: number } | null>(null)
    const pedido = useRef(0)

    const ir = useCallback((e: Encuadre, libreDerecha: number, ms: number) => {
        meta.current = { e, libreDerecha }
        cancelAnimationFrame(pedido.current)
        const mover = (c: Camara) => { ahora.current = c; poner(caja.current, mundo.current, c) }
        const desde = ahora.current, hasta = calcular(caja.current, e, libreDerecha)
        // Los carteles del mapa se leen igual de cerca que de lejos: se agrandan lo que la cámara se aleja. Una vez por viaje.
        caja.current?.style.setProperty('--ac-pin', (1 / hasta.s).toFixed(3))
        if (!desde || ms <= 0) { mover(hasta); caja.current?.removeAttribute('data-viaja'); return }
        // Lo que se mueve solo (los jugadores, la van) se congela durante el viaje: el navegador guarda esas piezas como imagen y, al
        // llegar, quedaban borrosas. Arrancan de nuevo, nítidas, cuando la cámara se frena.
        caja.current?.setAttribute('data-viaja', '')
        const t0 = performance.now()
        const cuadro = (t: number) => {
            const u = suave(Math.min(1, (t - t0) / ms))
            // El zoom parejo es exponencial, y el centro acompaña al zoom: así se cae hacia el lugar en vez de pasar de largo.
            const s = desde.s * (hasta.s / desde.s) ** u
            const k = Math.abs(hasta.s / desde.s - 1) < 0.01 ? u : (1 / desde.s - 1 / s) / (1 / desde.s - 1 / hasta.s)
            mover({ x: desde.x + (hasta.x - desde.x) * k, y: desde.y + (hasta.y - desde.y) * k, s })
            if (t - t0 < ms) pedido.current = requestAnimationFrame(cuadro)
            else caja.current?.removeAttribute('data-viaja')
        }
        pedido.current = requestAnimationFrame(cuadro)
    }, [caja, mundo])

    useEffect(() => {
        const el = caja.current
        if (!el) return
        const ro = new ResizeObserver(() => {
            if (!meta.current) return
            cancelAnimationFrame(pedido.current)
            ahora.current = calcular(el, meta.current.e, meta.current.libreDerecha)
            el.style.setProperty('--ac-pin', (1 / ahora.current.s).toFixed(3))
            poner(el, mundo.current, ahora.current)
            el.removeAttribute('data-viaja')
        })
        ro.observe(el)
        return () => { ro.disconnect(); cancelAnimationFrame(pedido.current) }
    }, [caja, mundo])
    return ir
}
