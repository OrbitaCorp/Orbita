// Controles del editor del sitio. Mismas medidas y tokens que el resto del
// superadmin (ui.tsx): acá solo vive lo que esa caja no tenía y esta pantalla
// usa varias veces (una tarjeta plegable, un campo con contador y "Restaurar",
// un interruptor, un selector de color, la muestra de una temática).

import { useId, type CSSProperties, type ReactNode } from 'react'
import { ChevronDown, Orbit, RotateCcw, Sparkles, TreePine, type LucideIcon } from 'lucide-react'
import { AZUL_ORBITA, coloresDeAnuncio, coloresDeFiesta, tono, variablesDeAcento } from '@/lib/sitio/color'
import { color as colorValido } from '@/lib/sitio/normalizar'
import type { Tematica } from '@/lib/sitio/tipos'
import { inputStyle } from '../ui'

// ── Íconos de las temáticas ──────────────────────────────────────────────────
// La clave la pone lib/sitio/tematicas.ts (así la landing no carga estos íconos).
const ICONOS: Record<string, LucideIcon> = { orbita: Orbit, arbol: TreePine, fuegos: Sparkles }

export function IconoTematica({ clave, size = 16 }: { clave: string; size?: number }) {
    const Icono = ICONOS[clave] ?? Orbit
    return <Icono size={size} strokeWidth={1.7} aria-hidden="true" />
}

// ── Tarjeta plegable ─────────────────────────────────────────────────────────

export function Plegable({
    titulo, resumen, Icono, abierta, onAlternar, children, aviso,
}: {
    titulo: string
    /** Una línea de lo que hay adentro, para no tener que abrirla. */
    resumen?: string
    Icono: LucideIcon
    abierta: boolean
    onAlternar: () => void
    children: ReactNode
    /** Punto de aviso al lado del título (hay algo que mirar adentro). */
    aviso?: boolean
}) {
    const id = useId()
    return (
        <section style={{ background: 'var(--color-bg)', border: `1px solid ${abierta ? 'var(--color-border-strong)' : 'var(--color-border)'}`, borderRadius: 14, boxShadow: 'var(--shadow-card)' }}>
            <h3 style={{ margin: 0 }}>
                <button
                    type="button"
                    onClick={onAlternar}
                    aria-expanded={abierta}
                    aria-controls={id}
                    className="ds-hover"
                    style={{
                        width: '100%', minHeight: 56, padding: '10px 14px', border: 'none', background: 'transparent', borderRadius: 14,
                        display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', fontFamily: 'inherit', color: 'var(--color-text)',
                    }}
                >
                    <span style={{ width: 34, height: 34, borderRadius: 10, flexShrink: 0, display: 'grid', placeItems: 'center', background: abierta ? 'var(--color-primary-bg)' : 'var(--color-surface)', color: abierta ? 'var(--color-primary)' : 'var(--color-muted)' }}>
                        <Icono size={17} strokeWidth={1.7} aria-hidden="true" />
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 14, fontWeight: 600 }}>
                            {titulo}
                            {aviso && <span aria-label="Hay algo para revisar" style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--color-warning)' }} />}
                        </span>
                        {resumen && !abierta && (
                            <span style={{ display: 'block', marginTop: 2, fontSize: 12, color: 'var(--color-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{resumen}</span>
                        )}
                    </span>
                    <ChevronDown size={17} aria-hidden="true" style={{ color: 'var(--color-muted)', flexShrink: 0, transition: 'transform 200ms ease', transform: abierta ? 'rotate(180deg)' : 'none' }} />
                </button>
            </h3>
            {abierta && <div id={id} style={{ padding: '4px 16px 18px', display: 'flex', flexDirection: 'column', gap: 16 }}>{children}</div>}
        </section>
    )
}

/** Un subtítulo adentro de una tarjeta, para separar grupos de campos. */
export function Grupo({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: ReactNode }) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 14, borderTop: '1px solid var(--color-border)' }}>
            <div>
                <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--color-subtle)' }}>{titulo}</div>
                {ayuda && <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--color-muted)', lineHeight: 1.45 }}>{ayuda}</p>}
            </div>
            {children}
        </div>
    )
}

// ── Campo de texto ───────────────────────────────────────────────────────────

export function Campo({
    etiqueta, valor, onChange, max, ayuda, lineas = 1, cambiado = false, onRestaurar, placeholder, deshabilitado = false, onFoco, error,
}: {
    etiqueta: string
    valor: string
    onChange: (v: string) => void
    max: number
    ayuda?: string
    /** Más de una = caja de varias líneas. */
    lineas?: number
    /** Tiene un texto propio, distinto del de fábrica: se ofrece "Restaurar". */
    cambiado?: boolean
    onRestaurar?: () => void
    placeholder?: string
    deshabilitado?: boolean
    onFoco?: () => void
    error?: string
}) {
    const id = useId()
    const estilo: CSSProperties = { ...inputStyle, width: '100%', ...(lineas > 1 ? { height: 'auto', padding: '10px 13px', lineHeight: 1.5, resize: 'vertical' } : {}), ...(error ? { borderColor: 'var(--color-error)' } : {}) }
    const cerca = valor.length >= max * 0.9
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
                <label htmlFor={id} style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>{etiqueta}</label>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                    {cambiado && onRestaurar && !deshabilitado && (
                        <button type="button" onClick={onRestaurar} className="ds-link" title="Volver al texto de fábrica" style={{ border: 'none', background: 'transparent', padding: 0, fontFamily: 'inherit', fontSize: 11.5, fontWeight: 600, color: 'var(--color-primary)', display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                            <RotateCcw size={11} aria-hidden="true" /> Restaurar
                        </button>
                    )}
                    <span aria-hidden="true" style={{ fontSize: 11, fontFamily: '"Geist Mono", monospace', color: cerca ? 'var(--color-warning)' : 'var(--color-subtle)' }}>{valor.length}/{max}</span>
                </span>
            </div>
            {lineas > 1
                ? <textarea id={id} className="ds-field" value={valor} rows={lineas} maxLength={max} placeholder={placeholder} disabled={deshabilitado} onFocus={onFoco} onChange={e => onChange(e.target.value)} style={estilo} aria-invalid={!!error} aria-describedby={error || ayuda ? `${id}-nota` : undefined} />
                : <input id={id} className="ds-field" type="text" value={valor} maxLength={max} placeholder={placeholder} disabled={deshabilitado} onFocus={onFoco} onChange={e => onChange(e.target.value)} style={estilo} aria-invalid={!!error} aria-describedby={error || ayuda ? `${id}-nota` : undefined} />}
            {(error || ayuda) && <span id={`${id}-nota`} role={error ? 'alert' : undefined} style={{ fontSize: 11.5, color: error ? 'var(--color-error)' : 'var(--color-muted)', lineHeight: 1.45 }}>{error ?? ayuda}</span>}
        </div>
    )
}

// ── Interruptor ──────────────────────────────────────────────────────────────

export function Interruptor({ etiqueta, ayuda, activo, onChange, deshabilitado = false }: { etiqueta: string; ayuda?: string; activo: boolean; onChange: (v: boolean) => void; deshabilitado?: boolean }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={activo}
            disabled={deshabilitado}
            onClick={() => onChange(!activo)}
            className="ds-hover"
            style={{ width: '100%', minHeight: 44, padding: '6px 8px', margin: '0 -8px', border: 'none', background: 'transparent', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', fontFamily: 'inherit', opacity: deshabilitado ? 0.55 : 1, boxSizing: 'content-box' }}
        >
            <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>{etiqueta}</span>
                {ayuda && <span style={{ display: 'block', marginTop: 2, fontSize: 11.5, color: 'var(--color-muted)', lineHeight: 1.4 }}>{ayuda}</span>}
            </span>
            <span aria-hidden="true" style={{ width: 38, height: 22, borderRadius: 999, flexShrink: 0, padding: 2, background: activo ? 'var(--color-primary)' : 'var(--color-border-strong)', transition: 'background 160ms ease' }}>
                <span style={{ display: 'block', width: 18, height: 18, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 2px rgba(15,23,42,.3)', transform: activo ? 'translateX(16px)' : 'none', transition: 'transform 160ms ease' }} />
            </span>
        </button>
    )
}

// ── Elegir una de pocas ──────────────────────────────────────────────────────

export function Segmentado<T extends string>({ etiqueta, opciones, valor, onChange, deshabilitado = false }: {
    etiqueta: string
    opciones: readonly (readonly [T, string])[]
    valor: T
    onChange: (v: T) => void
    deshabilitado?: boolean
}) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>{etiqueta}</span>
            <div role="radiogroup" aria-label={etiqueta} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {opciones.map(([id, nombre]) => {
                    const activa = id === valor
                    return (
                        <button
                            key={id}
                            type="button"
                            role="radio"
                            aria-checked={activa}
                            disabled={deshabilitado}
                            onClick={() => onChange(id)}
                            className="ds-hover"
                            data-selected={activa}
                            style={{
                                height: 34, padding: '0 13px', borderRadius: 9, fontFamily: 'inherit', fontSize: 12.5, fontWeight: activa ? 600 : 500,
                                border: `1px solid ${activa ? 'var(--color-primary)' : 'var(--color-border)'}`,
                                background: activa ? 'var(--color-primary-bg)' : 'var(--color-bg)',
                                color: activa ? 'var(--color-primary)' : 'var(--color-body)',
                                opacity: deshabilitado ? 0.55 : 1,
                            }}
                        >
                            {nombre}
                        </button>
                    )
                })}
            </div>
        </div>
    )
}

// ── Color ────────────────────────────────────────────────────────────────────

// Los acentos de las temáticas de fábrica, para elegir de un toque.
const SUGERIDOS = ['#ef4444', '#f97316', '#f59e0b', '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#38bdf8', '#8b5cf6', '#a855f7', '#db2777', '#f43f5e']

export function EntradaColor({ etiqueta, ayuda, valor, onChange, vacio, deshabilitado = false }: {
    etiqueta: string
    ayuda?: string
    valor: string | null
    onChange: (v: string | null) => void
    /** Cómo se llama no elegir ninguno ("Azul de Órbita"). */
    vacio: string
    deshabilitado?: boolean
}) {
    const id = useId()
    const efectivo = valor ?? AZUL_ORBITA
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <label htmlFor={id} style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>{etiqueta}</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {/* El selector nativo del navegador, vestido de muestra. */}
                <span style={{ position: 'relative', width: 40, height: 40, borderRadius: 10, border: '1px solid var(--color-border)', background: efectivo, flexShrink: 0, overflow: 'hidden' }}>
                    <input id={id} type="color" value={efectivo} disabled={deshabilitado} onChange={e => onChange(colorValido(e.target.value))} aria-label={`${etiqueta}: abrir el selector`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: deshabilitado ? 'default' : 'pointer', border: 'none', padding: 0 }} />
                </span>
                <span style={{ fontSize: 12.5, fontFamily: '"Geist Mono", monospace', color: 'var(--color-body)', minWidth: 68 }}>{valor ?? vacio}</span>
                {valor !== null && !deshabilitado && (
                    <button type="button" onClick={() => onChange(null)} className="ds-link" style={{ border: 'none', background: 'transparent', padding: 0, fontFamily: 'inherit', fontSize: 12, fontWeight: 600, color: 'var(--color-primary)', cursor: 'pointer' }}>
                        Volver a «{vacio}»
                    </button>
                )}
            </div>
            <div role="group" aria-label={`${etiqueta}: colores sugeridos`} style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {SUGERIDOS.map(c => (
                    <button
                        key={c}
                        type="button"
                        disabled={deshabilitado}
                        onClick={() => onChange(c)}
                        aria-label={`Usar ${c}`}
                        aria-pressed={valor === c}
                        title={c}
                        style={{
                            width: 24, height: 24, borderRadius: '50%', background: c, cursor: deshabilitado ? 'default' : 'pointer', padding: 0,
                            border: valor === c ? '2px solid var(--color-bg)' : '1px solid rgba(15,23,42,.12)',
                            boxShadow: valor === c ? '0 0 0 2px var(--color-text)' : 'none',
                        }}
                    />
                ))}
            </div>
            {ayuda && <span style={{ fontSize: 11.5, color: 'var(--color-muted)', lineHeight: 1.45 }}>{ayuda}</span>}
        </div>
    )
}

// ── La muestra de una temática ───────────────────────────────────────────────
// Una miniatura dibujada con sus propios colores: el arco del planeta, el título
// en dos tonos, el anuncio si lo tiene y una pista del efecto y del adorno. No
// es una captura: es lo justo para reconocerla en la galería sin abrirla.

// Los colgantes en miniatura: el largo de cada hilo, más cortos en el medio (como en la portada).
const HILOS_DE_LA_MUESTRA = [17, 13, 15, 9, 6, 8, 12, 16, 14]

const PUNTOS: [number, number, number][] = [[14, 30, 2.2], [31, 58, 1.6], [47, 22, 2.6], [63, 46, 1.8], [78, 28, 2.4], [90, 60, 1.6], [22, 74, 2], [70, 76, 2.2], [55, 66, 1.4], [8, 54, 1.5]]

export function MuestraTematica({ tematica, alto = 104 }: { tematica: Tematica; alto?: number }) {
    const acento = tematica.color ?? AZUL_ORBITA
    const v = variablesDeAcento(acento).oscuro
    const fiesta = coloresDeFiesta(tematica)
    const anuncio = tematica.anuncio.activo ? coloresDeAnuncio(tematica) : null
    const conAnuncio = tematica.anuncio.activo
    const nieve = tematica.efecto === 'nieve'
    return (
        <div aria-hidden="true" style={{ position: 'relative', height: alto, borderRadius: 10, overflow: 'hidden', background: '#04060c' }}>
            {/* El arco del planeta, con el resplandor del color (si la temática tiñe la escena). */}
            <div style={{
                position: 'absolute', left: '50%', bottom: -alto * 1.62, width: alto * 3.4, height: alto * 2, transform: 'translateX(-50%)', borderRadius: '50%', background: '#000',
                boxShadow: `0 0 0 1px ${tono(tematica.escena ? acento : AZUL_ORBITA, 88)}, 0 0 18px 2px ${tono(tematica.escena ? acento : AZUL_ORBITA, 70)}, 0 0 60px 14px ${tematica.escena ? acento : AZUL_ORBITA}`,
            }} />
            {conAnuncio && (
                <div style={{ position: 'absolute', inset: '0 0 auto 0', height: 9, background: anuncio ? anuncio.fondo : 'rgba(255,255,255,.07)', borderBottom: anuncio ? 'none' : `1px solid ${v['--oc-accent-bd']}` }} />
            )}
            {tematica.adorno === 'colgantes' ? (
                // Hilos más cortos en el medio, con una esfera en la punta.
                <div style={{ position: 'absolute', left: 0, right: 0, top: conAnuncio ? 9 : 0, display: 'flex', justifyContent: 'space-around', alignItems: 'flex-start', padding: '0 6px' }}>
                    {HILOS_DE_LA_MUESTRA.map((largo, i) => {
                        const c = fiesta[i % fiesta.length]
                        return (
                            <span key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                <span style={{ width: 1, height: largo, background: 'rgba(255,255,255,.3)' }} />
                                <span style={{ width: 5, height: 5, borderRadius: '50%', background: c, boxShadow: `0 0 6px ${c}` }} />
                            </span>
                        )
                    })}
                </div>
            ) : tematica.adorno !== 'ninguno' && (
                <div style={{ position: 'absolute', left: 0, right: 0, top: conAnuncio ? 14 : 6, display: 'flex', justifyContent: 'space-around', padding: '0 6px' }}>
                    {Array.from({ length: 9 }, (_, i) => (
                        tematica.adorno === 'luces'
                            ? <span key={i} style={{ width: 5, height: 7, borderRadius: '50%', background: fiesta[i % fiesta.length], boxShadow: `0 0 6px ${fiesta[i % fiesta.length]}`, marginTop: i % 2 ? 3 : 0 }} />
                            : <span key={i} style={{ width: 0, height: 0, borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderTop: `9px solid ${fiesta[i % fiesta.length]}`, marginTop: i % 2 ? 2 : 0 }} />
                    ))}
                </div>
            )}
            {tematica.efecto !== 'ninguno' && PUNTOS.map(([x, y, r], i) => (
                <span key={i} style={{
                    position: 'absolute', left: `${x}%`, top: `${y}%`, width: r * 2, height: tematica.efecto === 'confeti' ? r * 3 : r * 2,
                    borderRadius: tematica.efecto === 'confeti' ? 1 : '50%', transform: tematica.efecto === 'confeti' ? `rotate(${i * 37}deg)` : undefined,
                    background: nieve ? '#fff' : fiesta[i % fiesta.length], opacity: nieve ? 0.75 : 0.85,
                }} />
            ))}
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', paddingBottom: alto * 0.2 }}>
                <span style={{ fontSize: Math.round(alto * 0.17), fontWeight: 900, letterSpacing: '-0.04em', lineHeight: 1, whiteSpace: 'nowrap' }}>
                    <span style={{ color: '#fff' }}>Tu negocio, </span>
                    <span style={{ color: v['--oc-title-2'] }}>en órbita.</span>
                </span>
            </div>
        </div>
    )
}

/** Los dos colores de una temática, como dos círculos encimados. */
export function ParDeColores({ tematica, size = 18 }: { tematica: Tematica; size?: number }) {
    const a = tematica.color ?? AZUL_ORBITA
    const b = tematica.color2 ?? tono(a, 82)
    // El anillo interno hace visible un blanco (Fecha patria, Selección) sobre la tarjeta blanca.
    const circulo: CSSProperties = { width: size, height: size, borderRadius: '50%', border: '2px solid var(--color-bg)', boxShadow: 'inset 0 0 0 1px rgba(15,23,42,.16)', flexShrink: 0 }
    return (
        <span aria-hidden="true" style={{ display: 'inline-flex' }}>
            <span style={{ ...circulo, background: a }} />
            <span style={{ ...circulo, background: b, marginLeft: -size * 0.35 }} />
        </span>
    )
}
