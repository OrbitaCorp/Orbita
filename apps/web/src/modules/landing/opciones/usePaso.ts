// El hilo entre el scroll y lo que se ve. Una sola escucha por página, en el próximo cuadro, y sin volver a dibujar React:
// quien lo usa mueve sus elementos con transform o con una variable de CSS.
import { useEffect, useEffectEvent } from 'react'

export function useAlScrollear(alMover: () => void) {
    const mover = useEffectEvent(alMover)
    useEffect(() => {
        let pedido = 0
        const pedir = () => { if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; mover() }) }
        mover()
        window.addEventListener('scroll', pedir, { passive: true })
        window.addEventListener('resize', pedir)
        return () => { cancelAnimationFrame(pedido); window.removeEventListener('scroll', pedir); window.removeEventListener('resize', pedir) }
    }, [])
}

export const entre = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n))
