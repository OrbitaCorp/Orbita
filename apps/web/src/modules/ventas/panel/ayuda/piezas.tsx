// ─── Piezas visuales de la ayuda ─────────────────────────────────────────────
//
// La tarjeta de los primeros pasos y la sugerencia flotante. Criterio: lindo
// sin ser recargado — botones con hover y foco visibles, una entrada suave de
// pocas décimas, y nada que se mueva de forma rara. Todo el movimiento se
// apaga con "reducir movimiento" del sistema.

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

export function EstilosAyuda() {
    return <style>{CSS_AYUDA}</style>
}

interface PropsTarjeta {
    etiqueta: string
    titulo: string
    texto: string
    /** Lista corta debajo del texto: qué es y para qué sirve. */
    puntos?: readonly { nombre: string; texto: string }[]
    boton: string
    onBoton: () => void
    secundario?: string
    onSecundario: () => void
    /** Un tercer botón de texto, para "Ahora no" cuando el secundario es otra opción real. */
    terciario?: string
    onTerciario?: () => void
    /** Qué hace tocar afuera o la X. Si se pasa, el secundario es una opción más (no un "después"). */
    cerrar?: () => void
    /** Avance del flujo: "Categoría" → "Producto". */
    pasos?: { actual: number; nombres: readonly string[] }
}

/** Tarjeta central (hoja desde abajo en el celular) para pedir una acción. */
export function Tarjeta(p: PropsTarjeta) {
    const principal = useRef<HTMLButtonElement>(null)
    // Sin mover el scroll: en una tarjeta más alta que la pantalla, el botón está al final.
    useEffect(() => { principal.current?.focus({ preventScroll: true }) }, [])
    const alCerrar = p.cerrar ?? p.onSecundario
    // Escape cierra, como la X y tocar afuera: es lo que se espera de un cuadro de
    // diálogo con el teclado, y es lo que hace el botón atrás de Android en la app
    // de celular (le manda un Escape a la página).
    useEffect(() => {
        const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') alCerrar() }
        window.addEventListener('keydown', alTeclear)
        return () => window.removeEventListener('keydown', alTeclear)
    }, [alCerrar])
    return (
        <div className="ayu-velo" onClick={alCerrar}>
            <div
                className="ayu-tarjeta"
                role="dialog"
                aria-modal="true"
                aria-label={p.titulo}
                onClick={e => e.stopPropagation()}
            >
                <button type="button" onClick={alCerrar} aria-label="Cerrar" className="ayu-cerrar">
                    <X size={18} strokeWidth={2} aria-hidden="true" />
                </button>
                {p.pasos && (
                    <div className="ayu-pasos" aria-hidden="true">
                        {p.pasos.nombres.map((n, i) => (
                            <div key={n} className={i < p.pasos!.actual ? 'ayu-paso ayu-paso-on' : 'ayu-paso'}>
                                <span />
                                <small>{n}</small>
                            </div>
                        ))}
                    </div>
                )}
                <div className="ayu-etiqueta">{p.etiqueta}</div>
                <h2 className="ayu-h2">{p.titulo}</h2>
                <p className="ayu-p">{p.texto}</p>
                {p.puntos && (
                    <dl className="ayu-puntos">
                        {p.puntos.map(x => (
                            <div key={x.nombre}>
                                <dt>{x.nombre}</dt>
                                <dd>{x.texto}</dd>
                            </div>
                        ))}
                    </dl>
                )}
                <div className="ayu-botones">
                    <button ref={principal} type="button" onClick={p.onBoton} className="ayu-btn ayu-btn-prim ayu-btn-grande">
                        {p.boton}
                    </button>
                    {p.secundario && (
                        <button type="button" onClick={p.onSecundario} className={p.cerrar ? 'ayu-btn ayu-btn-sec' : 'ayu-btn ayu-btn-txt'}>
                            {p.secundario}
                        </button>
                    )}
                    {p.terciario && p.onTerciario && (
                        <button type="button" onClick={p.onTerciario} className="ayu-btn ayu-btn-txt">{p.terciario}</button>
                    )}
                </div>
            </div>
        </div>
    )
}

/** Aviso chico que entra de derecha a izquierda: arriba en el celular, abajo a la derecha en la compu. */
export function AvisoChico(p: {
    texto: string
    /** Acción principal (en azul) y, opcional, la que dice "ya lo sé / ahora no" (en gris). */
    principal: string
    onPrincipal: () => void
    secundaria?: string
    onSecundaria?: () => void
    /** La X: cierra sin contestar. */
    onCerrar: () => void
    /** Se ignoró un rato: se va sola. */
    onExpira?: () => void
    region: string
}) {
    // Si nadie la toca, se retira sola; con el mouse encima espera.
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const { onExpira } = p
    const armar = () => {
        if (!onExpira) return
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(onExpira, 20_000)
    }
    useEffect(() => {
        armar()
        return () => { if (timer.current) clearTimeout(timer.current) }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
    return (
        <div
            className="ayu-sug"
            role="region"
            aria-label={p.region}
            onMouseEnter={() => { if (timer.current) clearTimeout(timer.current) }}
            onMouseLeave={armar}
        >
            <div className="ayu-sug-fila">
                <div className="ayu-sug-titulo">{p.texto}</div>
                <button type="button" onClick={p.onCerrar} aria-label="Cerrar" className="ayu-sug-x">
                    <X size={14} strokeWidth={2} aria-hidden="true" />
                </button>
            </div>
            <div className="ayu-sug-acciones">
                <button type="button" onClick={p.onPrincipal} className="ayu-link">{p.principal}</button>
                {p.secundaria && p.onSecundaria && (
                    <button type="button" onClick={p.onSecundaria} className="ayu-link ayu-link-sec">{p.secundaria}</button>
                )}
            </div>
        </div>
    )
}

const CSS_AYUDA = `
.ayu-btn {
    min-height: 44px; padding: 0 18px; border-radius: 10px; cursor: pointer;
    font-family: inherit; font-size: 14.5px; font-weight: 600; line-height: 1;
    border: 1px solid transparent; display: inline-flex; align-items: center; justify-content: center;
    transition: background-color 150ms ease, border-color 150ms ease, box-shadow 150ms ease, transform 150ms ease, color 150ms ease;
}
.ayu-btn:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.ayu-btn-grande { min-height: 50px; font-size: 16px; }
.ayu-btn-prim { flex: 1; background: var(--color-primary); color: #fff; }
.ayu-btn-prim:hover { transform: translateY(-1px); filter: brightness(1.07); box-shadow: 0 6px 16px color-mix(in srgb, var(--color-primary) 38%, transparent); }
.ayu-btn-prim:active { transform: none; box-shadow: none; }
.ayu-btn-sec { background: var(--color-bg); color: var(--color-text); border-color: var(--color-border); }
.ayu-btn-sec:hover { background: var(--color-surface-alt); border-color: var(--color-border-strong); }
.ayu-btn-txt { background: none; color: var(--color-muted); }
.ayu-btn-txt:hover { background: var(--color-surface-alt); color: var(--color-text); }

.ayu-velo {
    position: fixed; inset: 0; z-index: 250; display: flex; align-items: flex-end; justify-content: center;
    padding: 12px; background: rgba(15, 23, 42, 0.5);
    -webkit-backdrop-filter: blur(2px); backdrop-filter: blur(2px);
    animation: ayuVelo 200ms ease-out;
}
@media (min-width: 640px) { .ayu-velo { align-items: center; } }
.ayu-tarjeta {
    position: relative; width: 100%; max-width: 440px; box-sizing: border-box;
    max-height: calc(100dvh - 24px); overflow-y: auto;
    background: var(--color-bg); color: var(--color-text);
    border: 1px solid var(--color-border); border-radius: 18px;
    padding: 22px 20px calc(20px + env(safe-area-inset-bottom));
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.26);
    animation: ayuEntra 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.ayu-cerrar {
    position: absolute; top: 10px; right: 10px; width: 40px; height: 40px; border: none; border-radius: 10px;
    background: none; color: var(--color-muted); cursor: pointer; display: flex; align-items: center; justify-content: center;
    transition: background-color 150ms ease, color 150ms ease;
}
.ayu-cerrar:hover { background: var(--color-surface-alt); color: var(--color-text); }
.ayu-cerrar:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.ayu-etiqueta { font-size: 13px; font-weight: 500; color: var(--color-muted); margin-bottom: 6px; padding-right: 36px; }
.ayu-h2 { margin: 0 0 8px; font-size: 21px; font-weight: 650; letter-spacing: -0.02em; line-height: 1.3; }
.ayu-p { margin: 0 0 20px; font-size: 15px; line-height: 1.6; color: var(--color-body); }
.ayu-botones { display: flex; flex-direction: column; gap: 8px; }

/* Lista del cierre: renglones separados por una línea, sin íconos ni cajas. */
.ayu-puntos { margin: -6px 0 18px; }
.ayu-puntos > div { display: grid; grid-template-columns: 108px 1fr; gap: 12px; padding: 9px 0; border-top: 1px solid var(--color-border); }
.ayu-puntos > div:first-child { border-top: none; }
.ayu-puntos dt { font-size: 14px; font-weight: 600; line-height: 1.45; }
.ayu-puntos dd { margin: 0; font-size: 14px; line-height: 1.45; color: var(--color-body); }

.ayu-pasos { display: flex; gap: 8px; margin: 0 36px 16px 0; }
.ayu-paso { flex: 1; display: flex; flex-direction: column; gap: 5px; }
.ayu-paso > span { height: 4px; border-radius: 2px; background: var(--color-border); transition: background-color 250ms ease; }
.ayu-paso-on > span { background: var(--color-primary); }
.ayu-paso > small { font-size: 12px; font-weight: 500; color: var(--color-muted); }
.ayu-paso-on > small { color: var(--color-text); }

.ayu-btn-chico { flex: none; min-height: 38px; padding: 0 18px; font-size: 14px; }

/* Recorrido: la explicación de un paso. Chica y quieta; al pie en el celular. */
.ayu-rec {
    position: fixed; z-index: 230; box-sizing: border-box; max-width: calc(100vw - 24px);
    background: var(--color-bg); color: var(--color-text);
    border: 1px solid var(--color-border-strong); border-radius: 14px; padding: 12px 14px 12px;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
    animation: ayuEntra 200ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.ayu-rec-cab { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
.ayu-rec-n { font-size: 12px; font-weight: 500; color: var(--color-muted); font-variant-numeric: tabular-nums; }
.ayu-rec-omitir {
    display: inline-flex; align-items: center; gap: 3px; min-height: 28px; padding: 0 8px; margin-right: -8px;
    border: none; border-radius: 8px; background: none; cursor: pointer; font-family: inherit;
    font-size: 12.5px; font-weight: 500; color: var(--color-muted);
    transition: background-color 150ms ease, color 150ms ease;
}
.ayu-rec-omitir:hover { background: var(--color-surface-alt); color: var(--color-text); }
.ayu-rec-omitir:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.ayu-rec-titulo { font-size: 15.5px; font-weight: 650; letter-spacing: -0.01em; line-height: 1.35; }
.ayu-rec-texto { margin: 4px 0 12px; font-size: 14px; line-height: 1.55; color: var(--color-body); }
.ayu-rec-pie { display: flex; align-items: center; justify-content: flex-end; gap: 16px; }

/* La versión destacada: franja de color arriba, y Omitir / volver / seguir al pie. */
.ayu-rec-dest { padding: 0; border: none; border-radius: 18px; overflow: hidden; box-shadow: 0 16px 44px rgba(0, 0, 0, 0.34); }
.ayu-rec-franja {
    display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 18px;
    background: var(--color-primary); color: #fff; font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums;
}
.ayu-rec-cuerpo { padding: 15px 18px 0; }
.ayu-rec-dest .ayu-rec-titulo { font-size: 17px; }
.ayu-rec-dest .ayu-rec-texto { margin-bottom: 14px; }
.ayu-rec-dest .ayu-rec-pie { gap: 8px; padding: 0 14px 14px; }
.ayu-rec-dest .ayu-rec-omitir { min-height: 44px; margin: 0 auto 0 -4px; font-size: 13.5px; font-weight: 600; color: var(--color-text); }
.ayu-rec-dest .ayu-btn { min-height: 44px; border-radius: 12px; }
.ayu-rec-atras { width: 44px; padding: 0; }

.ayu-sug {
    position: fixed; z-index: 160; box-sizing: border-box;
    background: var(--color-bg); color: var(--color-text);
    border: 1px solid var(--color-border); border-radius: 12px; padding: 10px 10px 8px 14px;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);
    animation: ayuDesliza 280ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
@media (max-width: 639px) { .ayu-sug { top: 68px; left: 12px; right: 12px; } }
@media (min-width: 640px) { .ayu-sug { bottom: 20px; right: 20px; width: 300px; } }
.ayu-sug-fila { display: flex; align-items: flex-start; gap: 6px; }
.ayu-sug-titulo { flex: 1; font-size: 13.5px; font-weight: 500; line-height: 1.45; padding-top: 3px; }
.ayu-sug-x {
    flex-shrink: 0; width: 28px; height: 28px; border: none; border-radius: 8px; background: none; cursor: pointer;
    color: var(--color-muted); display: flex; align-items: center; justify-content: center;
    transition: background-color 150ms ease, color 150ms ease;
}
.ayu-sug-x:hover { background: var(--color-surface-alt); color: var(--color-text); }
.ayu-sug-acciones { display: flex; gap: 16px; padding: 0 4px 2px 0; }
.ayu-link {
    min-height: 32px; padding: 0; border: none; background: none; cursor: pointer; font-family: inherit;
    font-size: 13px; font-weight: 600; color: var(--color-primary);
}
.ayu-link:hover { text-decoration: underline; text-underline-offset: 3px; }
.ayu-link-sec { font-weight: 500; color: var(--color-muted); }
.ayu-link-sec:hover { color: var(--color-text); }
.ayu-sug-x:focus-visible, .ayu-link:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 4px; }

@keyframes ayuVelo { from { opacity: 0 } to { opacity: 1 } }
@keyframes ayuEntra { from { opacity: 0; transform: translateY(14px) scale(0.98) } to { opacity: 1; transform: none } }
@keyframes ayuDesliza { from { opacity: 0; transform: translateX(36px) } to { opacity: 1; transform: none } }
@media (prefers-reduced-motion: reduce) {
    .ayu-velo, .ayu-tarjeta, .ayu-sug, .ayu-rec { animation: none; }
    .ayu-btn, .ayu-paso > span { transition: none; }
    .ayu-btn-prim:hover { transform: none; }
}
`
