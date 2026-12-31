// El video de las opciones de portada: arranca solo cuando entra en pantalla y se pausa cuando sale, igual que los de la
// portada de hoy (v2/ClipLoop.tsx). Suma tres cosas que aquel no tiene:
//  · dos formatos, vertical para el celular y apaisado para la computadora, para que el texto de la pantalla se lea;
//  · respeta «reducir movimiento» y «ahorrar datos»: ahí queda la portada quieta con un botón para verlo;
//  · un botón de pausa siempre a mano (WCAG 2.2.2: lo que se mueve solo más de cinco segundos se tiene que poder parar).
//    Va al costado del video y no encima: arriba tapaba justo el botón que se toca en la pantalla grabada.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Pause, Play } from 'lucide-react'
import { rutaClip, type ClipDe, type FormatoClip } from './datos'

const CONSULTA_QUIETO = '(prefers-reduced-motion: reduce)'
const suscribirQuieto = (f: () => void) => { const m = window.matchMedia(CONSULTA_QUIETO); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }
const ahorraDatos = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
/** Si los videos arrancan solos: no, con menos movimiento o ahorro de datos pedidos. En el servidor, sí: se corrige al hidratar. */
const useArrancanSolos = () => useSyncExternalStore(suscribirQuieto, () => !window.matchMedia(CONSULTA_QUIETO).matches && !ahorraDatos(), () => true)

/** Lo que decidió la persona con el botón manda sobre lo que decide la página. */
export function useReproduccion() {
    const solos = useArrancanSolos()
    const [pedido, setPedido] = useState<boolean | null>(null)
    const quiere = pedido ?? solos
    return { quiere, cambiar: () => setPedido(!quiere) }
}
export type Reproduccion = ReturnType<typeof useReproduccion>

export function BotonPausa({ r, de }: { r: Reproduccion; de: string }) {
    return (
        <button type="button" className="lo-pausa" onClick={r.cambiar} aria-label={`${r.quiere ? 'Pausar' : 'Ver'} el video de ${de}`}>
            {r.quiere ? <Pause size={17} fill="currentColor" strokeWidth={0} aria-hidden /> : <Play size={18} fill="currentColor" strokeWidth={0} aria-hidden />}
        </button>
    )
}

export function Clip({ clip, formato, r, activo = true, loop = true, onFin, prioridad = false }: {
    clip: ClipDe; formato: FormatoClip; r: Reproduccion
    /** Con varios encimados, cuál corre. Al volverse activo arranca de cero. */
    activo?: boolean
    loop?: boolean; onFin?: () => void
    /** El primero de la página: su portada se pide enseguida. */
    prioridad?: boolean
}) {
    const ref = useRef<HTMLVideoElement>(null)
    const caja = useRef<HTMLDivElement>(null)
    const [cerca, setCerca] = useState(false)
    const [aLaVista, setALaVista] = useState(false)
    const { video, portada } = rutaClip(clip.archivo, formato)
    const corre = activo && aLaVista && r.quiere

    useEffect(() => {
        const el = caja.current
        if (!el) return
        const deCerca = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setCerca(true); deCerca.disconnect() } }, { rootMargin: '400px 0px' })
        const enVista = new IntersectionObserver(([e]) => setALaVista(e.isIntersecting), { threshold: 0.3 })
        deCerca.observe(el); enVista.observe(el)
        return () => { deCerca.disconnect(); enVista.disconnect() }
    }, [])

    const venia = useRef(false)
    useEffect(() => {
        const el = ref.current
        if (!el) return
        if (activo && !venia.current && el.readyState > 0) el.currentTime = 0
        venia.current = activo
    }, [activo])
    useEffect(() => {
        const el = ref.current
        if (!el) return
        if (!corre) { el.pause(); return }
        el.muted = true // React no siempre lo deja puesto, y sin eso el navegador no arranca solo.
        const intentar = () => { el.play().catch(() => {}) }
        intentar()
        el.addEventListener('canplay', intentar, { once: true })
        return () => el.removeEventListener('canplay', intentar)
    }, [corre, cerca])

    return (
        <div ref={caja} className="lo-clip" data-formato={formato}>
            {/* El src se pone recién cerca de la pantalla y solo se precarga lo que va a correr. Lo describe el texto oculto. */}
            <video ref={ref} src={cerca ? video : undefined} poster={cerca || prioridad ? portada : undefined} muted playsInline loop={loop} preload={corre ? 'auto' : 'none'} onEnded={activo ? onFin : undefined} aria-hidden="true" tabIndex={-1} />
            {activo && <p className="sr-only">{clip.describe}</p>}
        </div>
    )
}

/**
 * Las dos caras del negocio (quien compra y quien atiende) en un solo lugar: pasan solas al terminar cada video y también
 * se eligen con las pestañas. `activo` en false las deja quietas: en la cuadra, mientras la persiana está baja.
 */
export function DosCaras({ clips, formato, prioridad, nombre, activo = true }: { clips: [ClipDe, ClipDe]; formato: FormatoClip; prioridad?: boolean; nombre: string; activo?: boolean }) {
    const [cual, setCual] = useState(0)
    const r = useReproduccion()
    return (
        <div className="lo-caras" data-formato={formato}>
            <div className="lo-solapas" role="group" aria-label={`Qué pantalla de ${nombre} se ve`}>
                {clips.map((c, i) => <button key={c.archivo} type="button" className="lo-solapa" aria-pressed={i === cual} onClick={() => setCual(i)}>{c.rotulo}</button>)}
                <BotonPausa r={r} de={nombre} />
            </div>
            <div className="lo-pila" data-formato={formato}>
                {clips.map((c, i) => (
                    <div key={c.archivo} data-activa={i === cual} aria-hidden={i !== cual}>
                        <Clip clip={c} formato={formato} r={r} activo={activo && i === cual} loop={false} onFin={() => setCual(1 - i)} prioridad={prioridad && i === 0} />
                    </div>
                ))}
            </div>
        </div>
    )
}
