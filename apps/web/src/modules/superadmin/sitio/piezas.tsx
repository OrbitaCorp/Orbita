// Controles del editor del sitio. Mismas medidas y tokens que el resto del
// superadmin (ui.tsx): acá solo vive lo que esa caja no tenía y esta pantalla
// usa varias veces (un renglón que se abre, un campo con contador y "Restaurar",
// un interruptor, un selector de color, la muestra de una temática).

import { useId, type CSSProperties, type ReactNode } from 'react'
import { Building2, ChevronDown, Orbit, RotateCcw, Sparkles, TreePine, type LucideIcon } from 'lucide-react'
import { AZUL_ORBITA, coloresDeAnuncio, coloresDeFiesta, tono, variablesDeAcento } from '@/lib/sitio/color'
import { color as colorValido } from '@/lib/sitio/normalizar'
import type { Tematica } from '@/lib/sitio/tipos'
import { inputStyle } from '../ui'

// ── Íconos de las temáticas ──────────────────────────────────────────────────
// La clave la pone lib/sitio/tematicas.ts (así la landing no carga estos íconos).
const ICONOS: Record<string, LucideIcon> = { orbita: Orbit, arbol: TreePine, fuegos: Sparkles, ciudad: Building2 }

export function IconoTematica({ clave, size = 16 }: { clave: string; size?: number }) {
    const Icono = ICONOS[clave] ?? Orbit
    return <Icono size={size} strokeWidth={1.7} aria-hidden="true" />
}

// ── Un renglón que se abre ───────────────────────────────────────────────────

export function Plegable({
    titulo, resumen, abierta, onAlternar, children, aviso,
}: {
    titulo: string
    /** Una línea de lo que hay adentro, para no tener que abrirla. */
    resumen?: string
    abierta: boolean
    onAlternar: () => void
    children: ReactNode
    /** Punto de aviso al lado del título (hay algo que mirar adentro). */
    aviso?: boolean
}) {
    const id = useId()
    return (
        <section className="st-plegable" data-abierta={abierta ? '' : undefined}>
            <h3>
                <button type="button" onClick={onAlternar} aria-expanded={abierta} aria-controls={id}>
                    <span>
                        <b>
                            {titulo}
                            {aviso && <i aria-label="Hay algo para revisar" className="sa-punto" data-tono="amber" />}
                        </b>
                        {resumen && !abierta && <small>{resumen}</small>}
                    </span>
                    <ChevronDown className="st-flecha" size={16} aria-hidden="true" />
                </button>
            </h3>
            {abierta && <div id={id} className="sa-formulario">{children}</div>}
        </section>
    )
}

/** Un subtítulo adentro de un renglón abierto, para separar grupos de campos. */
export function Grupo({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: ReactNode }) {
    return (
        <div className="st-grupo">
            <div>
                <b className="sa-subtitulo">{titulo}</b>
                {ayuda && <p className="sa-nota">{ayuda}</p>}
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
        <div className="st-campo">
            <div className="st-campo-cab">
                <label htmlFor={id}>{etiqueta}</label>
                <span>
                    {cambiado && onRestaurar && !deshabilitado && (
                        <button type="button" onClick={onRestaurar} className="st-enlace" title="Volver al texto de fábrica">
                            <RotateCcw size={11} aria-hidden="true" /> Restaurar
                        </button>
                    )}
                    <span aria-hidden="true" data-cerca={cerca ? '' : undefined}>{valor.length}/{max}</span>
                </span>
            </div>
            {lineas > 1
                ? <textarea id={id} className="ds-field" value={valor} rows={lineas} maxLength={max} placeholder={placeholder} disabled={deshabilitado} onFocus={onFoco} onChange={e => onChange(e.target.value)} style={estilo} aria-invalid={!!error} aria-describedby={error || ayuda ? `${id}-nota` : undefined} />
                : <input id={id} className="ds-field" type="text" value={valor} maxLength={max} placeholder={placeholder} disabled={deshabilitado} onFocus={onFoco} onChange={e => onChange(e.target.value)} style={estilo} aria-invalid={!!error} aria-describedby={error || ayuda ? `${id}-nota` : undefined} />}
            {(error || ayuda) && <span id={`${id}-nota`} role={error ? 'alert' : undefined} className="st-ayuda" data-error={error ? '' : undefined}>{error ?? ayuda}</span>}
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
            className="st-interruptor"
        >
            <span>
                <b>{etiqueta}</b>
                {ayuda && <small>{ayuda}</small>}
            </span>
            <i aria-hidden="true" />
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
        <div className="st-campo">
            <span className="st-etiqueta">{etiqueta}</span>
            <div role="radiogroup" aria-label={etiqueta} className="st-opciones">
                {opciones.map(([id, nombre]) => {
                    const activa = id === valor
                    return (
                        <button key={id} type="button" role="radio" aria-checked={activa} disabled={deshabilitado} onClick={() => onChange(id)}>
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
        <div className="st-campo">
            <label htmlFor={id} className="st-etiqueta">{etiqueta}</label>
            <div className="st-color">
                {/* El selector nativo del navegador, vestido de muestra. */}
                <span className="st-color-muestra" style={{ background: efectivo }}>
                    <input id={id} type="color" value={efectivo} disabled={deshabilitado} onChange={e => onChange(colorValido(e.target.value))} aria-label={`${etiqueta}: abrir el selector`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: deshabilitado ? 'default' : 'pointer', border: 'none', padding: 0 }} />
                </span>
                <span>{valor ?? vacio}</span>
                {valor !== null && !deshabilitado && (
                    <button type="button" onClick={() => onChange(null)} className="st-enlace">
                        Volver a «{vacio}»
                    </button>
                )}
            </div>
            <div role="group" aria-label={`${etiqueta}: colores sugeridos`} className="st-sugeridos">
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
                            width: 'var(--st-color, 24px)', height: 'var(--st-color, 24px)', borderRadius: '50%', background: c, cursor: deshabilitado ? 'default' : 'pointer', padding: 0,
                            border: valor === c ? '2px solid var(--color-bg)' : '1px solid rgba(15,23,42,.12)',
                            boxShadow: valor === c ? '0 0 0 2px var(--color-text)' : 'none',
                        }}
                    />
                ))}
            </div>
            {ayuda && <span className="st-ayuda">{ayuda}</span>}
        </div>
    )
}

// ── La muestra de una temática ───────────────────────────────────────────────
// Una miniatura dibujada con sus propios colores: el arco del planeta, el título
// en dos tonos, el anuncio si lo tiene y una pista del efecto y del adorno. No
// es una captura: es lo justo para reconocerla en la galería sin abrirla.

// Los colgantes en miniatura: el largo de cada hilo, más cortos en el medio (como en la portada).
const HILOS_DE_LA_MUESTRA = [17, 13, 15, 9, 6, 8, 12, 16, 14]

// La ciudad de «Acercate» en miniatura: ancho y alto de cada edificio, apoyados en el arco del planeta.
const EDIFICIOS: [number, number][] = [[13, 12], [10, 20], [16, 15], [11, 27], [15, 18], [10, 23], [14, 13]]

const PUNTOS: [number, number, number][] = [[14, 30, 2.2], [31, 58, 1.6], [47, 22, 2.6], [63, 46, 1.8], [78, 28, 2.4], [90, 60, 1.6], [22, 74, 2], [70, 76, 2.2], [55, 66, 1.4], [8, 54, 1.5]]

export function MuestraTematica({ tematica, alto = 104, chica = false }: { tematica: Tematica; alto?: number; /** Al lado de un nombre: sin el título, que a ese tamaño no se lee. */ chica?: boolean }) {
    // El resplandor se achica con la muestra: si no, en una chica tapa todo.
    const brillo = (px: number) => Math.round(px * Math.min(1, alto / 104))
    const acento = tematica.color ?? AZUL_ORBITA
    const v = variablesDeAcento(acento).oscuro
    const fiesta = coloresDeFiesta(tematica)
    const anuncio = tematica.anuncio.activo ? coloresDeAnuncio(tematica) : null
    const conAnuncio = tematica.anuncio.activo
    const nieve = tematica.efecto === 'nieve'
    return (
        <div aria-hidden="true" className="st-muestra" data-chica={chica ? '' : undefined} style={{ position: 'relative', height: alto, overflow: 'hidden', background: '#04060c' }}>
            {/* El arco del planeta, con el resplandor del color (si la temática tiñe la escena). */}
            <div style={{
                position: 'absolute', left: '50%', bottom: -alto * 1.62, width: alto * 3.4, height: alto * 2, transform: 'translateX(-50%)', borderRadius: '50%', background: '#000',
                boxShadow: `0 0 0 1px ${tono(tematica.escena ? acento : AZUL_ORBITA, 88)}, 0 0 ${brillo(18)}px ${brillo(2)}px ${tono(tematica.escena ? acento : AZUL_ORBITA, 70)}, 0 0 ${brillo(60)}px ${brillo(14)}px ${tematica.escena ? acento : AZUL_ORBITA}`,
            }} />
            {conAnuncio && (
                <div style={{ position: 'absolute', inset: '0 0 auto 0', height: 9, background: anuncio ? anuncio.fondo : 'rgba(255,255,255,.07)', borderBottom: anuncio ? 'none' : `1px solid ${v['--oc-accent-bd']}` }} />
            )}
            {chica ? null : tematica.adorno === 'colgantes' ? (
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
            {!chica && tematica.efecto !== 'ninguno' && PUNTOS.map(([x, y, r], i) => (
                <span key={i} style={{
                    position: 'absolute', left: `${x}%`, top: `${y}%`, width: r * 2, height: tematica.efecto === 'confeti' ? r * 3 : r * 2,
                    borderRadius: tematica.efecto === 'confeti' ? 1 : '50%', transform: tematica.efecto === 'confeti' ? `rotate(${i * 37}deg)` : undefined,
                    background: nieve ? '#fff' : fiesta[i % fiesta.length], opacity: nieve ? 0.75 : 0.85,
                }} />
            ))}
            {tematica.secciones.includes('acercate') && (
                <div style={{ position: 'absolute', left: 0, right: 0, bottom: alto * 0.34, display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 2 }}>
                    {EDIFICIOS.map(([ancho, altura], i) => (
                        <span key={i} style={{ width: ancho * alto / 104, height: altura * alto / 104, background: '#0b1426', border: `1px solid ${tono(acento, 70)}`, borderBottom: 'none', borderRadius: '2px 2px 0 0' }} />
                    ))}
                </div>
            )}
            {!chica && (
                <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', paddingBottom: alto * 0.2 }}>
                    <span style={{ fontSize: Math.round(alto * 0.17), fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1, whiteSpace: 'nowrap' }}>
                        <span style={{ color: '#fff' }}>Tu negocio, </span>
                        <span style={{ color: v['--oc-title-2'] }}>en órbita.</span>
                    </span>
                </div>
            )}
        </div>
    )
}
