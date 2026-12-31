// La barra de abajo de los paneles en el celular (≤768 px) y la hoja del botón
// "+": lo que comparten Tienda (layouts/components/BarraInferior.tsx) y los
// paneles de reservas (design-system/reservas/LayoutPanel.tsx, `app`). Acá solo
// se dibuja; qué pestañas hay, qué se puede crear y en qué pantallas se ve lo
// decide cada panel.

import { useEffect, useRef, useState } from 'react'
import type { ComponentType } from 'react'
import { Plus, X } from 'lucide-react'
import { MEDIA_APP } from '@/layouts/components/appMovil'

export type IconoApp = ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>

export interface PestanaBarra {
    id: string
    label: string
    Icon: IconoApp
    badge?: number
    /** Qué cuenta el número, para el lector de pantalla ("por confirmar"). */
    badgeTxt?: string
}

export interface OpcionCrearApp {
    id: string
    label: string
    detalle?: string
    Icon: IconoApp
    onElegir: () => void
}

export function useEsCelular() {
    const [celular, setCelular] = useState(false)
    useEffect(() => {
        const mq = window.matchMedia(MEDIA_APP)
        const actualizar = () => setCelular(mq.matches)
        actualizar()
        mq.addEventListener('change', actualizar)
        return () => mq.removeEventListener('change', actualizar)
    }, [])
    return celular
}

// Con el teclado abierto (buscando un producto, por ejemplo) la barra se corre:
// en Android quedaría pegada arriba del teclado tapando lo que se escribe.
export function useEscribiendo() {
    const [escribiendo, setEscribiendo] = useState(false)
    useEffect(() => {
        const esCampo = (el: EventTarget | null) => {
            if (!(el instanceof HTMLElement)) return false
            if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true
            if (el.tagName !== 'INPUT') return false
            const tipo = (el as HTMLInputElement).type
            return !['checkbox', 'radio', 'button', 'submit', 'range', 'file', 'color'].includes(tipo)
        }
        const entra = (e: FocusEvent) => { if (esCampo(e.target)) setEscribiendo(true) }
        const sale = () => setTimeout(() => setEscribiendo(esCampo(document.activeElement)), 0)
        document.addEventListener('focusin', entra)
        document.addEventListener('focusout', sale)
        return () => {
            document.removeEventListener('focusin', entra)
            document.removeEventListener('focusout', sale)
        }
    }, [])
    return escribiendo
}

/** Mientras la barra está a la vista, el contenido le deja lugar abajo (globals.css, "Panel como app"). */
export function useLugarParaLaBarra(visible: boolean) {
    useEffect(() => {
        const html = document.documentElement
        if (visible) html.dataset.appBarra = '1'
        else delete html.dataset.appBarra
        return () => { delete html.dataset.appBarra }
    }, [visible])
}

interface PropsBarra {
    pestanas: PestanaBarra[]
    activa: string
    onIr: (id: string) => void
    /** Hay algo para crear: el "+" va en el medio. */
    conCrear: boolean
    crearAbierto: boolean
    onCrear: () => void
    /** Con esto los tutoriales pueden señalar el "+" (data-ayuda). */
    ayudaCrear?: string
}

export function BarraApp({ pestanas, activa, onIr, conCrear, crearAbierto, onCrear, ayudaCrear }: PropsBarra) {
    // El "+" va en el medio: con cuatro pestañas, dos de cada lado.
    const mitad = Math.ceil(pestanas.length / 2)
    const pestana = (p: PestanaBarra) => {
        const sel = activa === p.id
        const badge = p.badge ?? 0
        return (
            <button
                key={p.id}
                type="button"
                className="app-tab"
                aria-current={sel ? 'page' : undefined}
                aria-label={badge ? `${p.label}, ${badge} ${p.badgeTxt ?? 'pendientes'}` : p.label}
                onClick={() => onIr(p.id)}
                style={{ color: sel ? 'var(--color-primary)' : 'var(--color-muted)' }}
            >
                <span style={{ position: 'relative', display: 'grid', placeItems: 'center' }}>
                    <p.Icon size={23} strokeWidth={sel ? 2 : 1.7} aria-hidden />
                    {badge > 0 && <span className="app-tab-badge">{badge > 99 ? '99+' : badge}</span>}
                </span>
                <span className="app-tab-label" style={{ fontWeight: sel ? 600 : 500 }}>{p.label}</span>
            </button>
        )
    }
    return (
        <nav className="app-barra" aria-label="Navegación principal">
            <div className="app-barra-fila" style={{ gridTemplateColumns: `repeat(${pestanas.length + (conCrear ? 1 : 0)}, 1fr)` }}>
                {pestanas.slice(0, mitad).map(pestana)}
                {conCrear && (
                    <div className="app-crear-celda">
                        <button
                            type="button"
                            className="app-crear"
                            aria-label={crearAbierto ? 'Cerrar' : 'Crear'}
                            aria-expanded={crearAbierto}
                            aria-haspopup="dialog"
                            onClick={onCrear}
                            data-abierto={crearAbierto || undefined}
                            data-ayuda={ayudaCrear}
                        >
                            {crearAbierto ? <X size={24} strokeWidth={2.2} aria-hidden /> : <Plus size={26} strokeWidth={2.2} aria-hidden />}
                        </button>
                    </div>
                )}
                {pestanas.slice(mitad).map(pestana)}
            </div>
        </nav>
    )
}

/** Lo que se abre con el "+": lo que más se crea, grande arriba, y el resto en dos columnas. */
export function HojaCrear({ principal, opciones, onCerrar }: { principal?: OpcionCrearApp; opciones: OpcionCrearApp[]; onCerrar: () => void }) {
    const refHoja = useRef<HTMLDivElement>(null)
    const refCerrar = useRef(onCerrar)
    useEffect(() => { refCerrar.current = onCerrar })
    useEffect(() => {
        const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') refCerrar.current() }
        window.addEventListener('keydown', tecla)
        refHoja.current?.querySelector<HTMLElement>('button')?.focus()
        return () => window.removeEventListener('keydown', tecla)
    }, [])

    return (
        <>
            <div className="app-hoja-fondo" onClick={onCerrar} aria-hidden="true" />
            <div ref={refHoja} className="app-hoja" role="dialog" aria-modal="true" aria-labelledby="app-hoja-titulo">
                <div className="app-hoja-tirador" aria-hidden="true"><span /></div>
                <h2 id="app-hoja-titulo" className="app-hoja-titulo">¿Qué querés crear?</h2>
                {principal && (
                    <button type="button" className="app-hoja-principal" onClick={principal.onElegir}>
                        <span className="app-hoja-principal-icono"><principal.Icon size={24} strokeWidth={1.8} aria-hidden /></span>
                        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, textAlign: 'left' }}>
                            <span style={{ fontSize: 17, fontWeight: 700 }}>{principal.label}</span>
                            {principal.detalle && <span style={{ fontSize: 13.5, opacity: 0.85 }}>{principal.detalle}</span>}
                        </span>
                    </button>
                )}
                {opciones.length > 0 && (
                    <div className="app-hoja-grilla">
                        {opciones.map(o => (
                            <button key={o.id} type="button" className="app-hoja-op" onClick={o.onElegir}>
                                <o.Icon size={21} strokeWidth={1.7} aria-hidden />
                                <span>{o.label}</span>
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </>
    )
}

export const CSS_BARRA_APP = `
.app-barra {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 45;
    background: color-mix(in srgb, var(--color-surface) 86%, transparent);
    -webkit-backdrop-filter: saturate(180%) blur(18px); backdrop-filter: saturate(180%) blur(18px);
    border-top: 0.5px solid var(--color-border);
    padding-bottom: env(safe-area-inset-bottom, 0px);
}
.app-barra-fila { display: grid; height: 58px; align-items: stretch; max-width: 560px; margin: 0 auto; }
.app-tab {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
    border: none; background: transparent; font-family: inherit; cursor: pointer; padding: 0;
    -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; user-select: none;
    transition: color 150ms ease;
}
.app-tab:focus-visible, .app-crear:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 12px; }
.app-tab-label { font-size: 10.5px; line-height: 1; letter-spacing: 0.01em; }
.app-tab-badge {
    position: absolute; top: -5px; left: 14px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px;
    background: var(--color-warning); color: #05080F; font-size: 10.5px; font-weight: 700; line-height: 18px; text-align: center;
    font-family: "Geist Mono", monospace; border: 2px solid var(--color-surface); box-sizing: content-box;
}
/* Crear: un botón entero dentro de la barra, sin texto abajo. */
.app-crear-celda { display: flex; align-items: center; justify-content: center; }
.app-crear {
    width: 56px; height: 42px; border-radius: 14px; border: none; cursor: pointer;
    display: grid; place-items: center; background: var(--color-primary); color: var(--color-on-primary);
    transition: background-color 150ms ease, transform 120ms ease;
    -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; user-select: none;
}
.app-crear:active { transform: scale(0.94); }
.app-crear[data-abierto] { background: var(--color-surface-alt); color: var(--color-text); }
.app-hoja-fondo { position: fixed; inset: 0; z-index: 43; background: rgba(2,4,10,.55); animation: app-fade 180ms ease; }
.app-hoja {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 44; max-width: 560px; margin: 0 auto;
    padding: 6px 16px calc(58px + 20px + env(safe-area-inset-bottom, 0px));
    background: var(--color-surface); border: 1px solid var(--color-border); border-bottom: none;
    border-radius: 22px 22px 0 0; animation: app-subir 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.app-hoja-tirador { display: flex; justify-content: center; padding: 6px 0 10px; }
.app-hoja-tirador span { width: 36px; height: 5px; border-radius: 3px; background: var(--color-border-strong); }
.app-hoja-titulo { margin: 0 0 14px; font-size: 18px; font-weight: 700; color: var(--color-text); }
.app-hoja-principal {
    width: 100%; display: flex; align-items: center; gap: 14px; padding: 16px; margin-bottom: 10px;
    border: none; border-radius: 16px; background: var(--color-primary); color: var(--color-on-primary);
    font-family: inherit; cursor: pointer; min-height: 76px;
}
.app-hoja-principal-icono { width: 48px; height: 48px; border-radius: 14px; display: grid; place-items: center; background: rgba(0,0,0,.12); flex-shrink: 0; }
.app-hoja-grilla { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.app-hoja-op {
    display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 14px; min-height: 84px;
    border: 1px solid var(--color-border); border-radius: 14px; background: var(--color-bg); color: var(--color-text);
    font-family: inherit; font-size: 14.5px; font-weight: 600; cursor: pointer; text-align: left;
    transition: background-color 150ms ease, border-color 150ms ease;
}
.app-hoja-op svg { color: var(--color-body); }
.app-hoja-op:active { background: var(--color-surface-alt); }
.app-hoja-principal:focus-visible, .app-hoja-op:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
@keyframes app-subir { from { transform: translateY(100%); } to { transform: translateY(0); } }
@keyframes app-fade { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .app-hoja, .app-hoja-fondo { animation: none; } }
`
