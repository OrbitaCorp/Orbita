// La galería de temáticas: las de fábrica (una por cada fecha del año) y las que
// guardó el equipo. Desde acá se pone una en el sitio, se programa por fechas o
// se arma una propia.
//
// Solo dibuja y avisa: quién guarda, borra o abre el editor es Sitio.tsx.

import { CalendarClock, Copy, Pencil, Plus, Trash2, Wand2 } from 'lucide-react'
import { NOMBRE_DE_ADORNO, NOMBRE_DE_EFECTO, TEMATICAS_DE_FABRICA } from '@/lib/sitio/tematicas'
import type { Tematica } from '@/lib/sitio/tipos'
import { Empty, ErrorBox, Loader, Pill, btnGhostSm, btnPrimary, date } from '../ui'
import { iconoDe } from '@/modules/superadmin/sitio/estado'
import { IconoTematica, MuestraTematica } from './piezas'

export interface PlantillaGuardada { id: string; nombre: string; descripcion: string | null; tematica: Tematica; autor: string; updatedAt: string }

function Tarjeta({
    tematica, nombre, linea, pie, enUso, puedeEditar, onUsar, onProgramar, extras,
}: {
    tematica: Tematica
    nombre: string
    linea: string
    pie?: string
    /** Es la que está puesta hoy en el editor. */
    enUso: boolean
    puedeEditar: boolean
    onUsar: () => void
    onProgramar: () => void
    extras?: React.ReactNode
}) {
    return (
        <article style={{ background: 'var(--color-bg)', border: `1px solid ${enUso ? 'var(--color-primary)' : 'var(--color-border)'}`, borderRadius: 14, padding: 12, display: 'flex', flexDirection: 'column', gap: 12, boxShadow: 'var(--shadow-card)' }}>
            <MuestraTematica tematica={tematica} />
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <span style={{ width: 32, height: 32, borderRadius: 9, flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--color-surface)', color: 'var(--color-body)' }}>
                    <IconoTematica clave={iconoDe(tematica)} />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <h4 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--color-text)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        {nombre}
                        {enUso && <Pill text="En el editor" tone="blue" />}
                    </h4>
                    <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--color-muted)', lineHeight: 1.45 }}>{linea}</p>
                </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, minHeight: 24 }}>
                {tematica.efecto !== 'ninguno' && <Pill text={NOMBRE_DE_EFECTO[tematica.efecto]} tone="gray" />}
                {tematica.adorno !== 'ninguno' && <Pill text={NOMBRE_DE_ADORNO[tematica.adorno]} tone="gray" />}
                {tematica.anuncio.activo && <Pill text="Con anuncio" tone="gray" />}
                {tematica.cuenta.activa && <Pill text="Cuenta regresiva" tone="gray" />}
            </div>
            {pie && <p style={{ margin: 0, fontSize: 11.5, color: 'var(--color-subtle)' }}>{pie}</p>}
            {puedeEditar && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 'auto' }}>
                    <button type="button" onClick={onUsar} className="ds-hover" style={{ ...btnGhostSm, height: 34 }} title="Carga esta temática en el editor. No se publica hasta que toques Publicar.">
                        <Wand2 size={14} aria-hidden="true" /> Usar
                    </button>
                    <button type="button" onClick={onProgramar} className="ds-hover" style={{ ...btnGhostSm, height: 34 }} title="Elegí desde qué día y hasta cuál se ve.">
                        <CalendarClock size={14} aria-hidden="true" /> Programar
                    </button>
                    {extras}
                </div>
            )}
        </article>
    )
}

const grilla: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 14 }
const tituloDeGrupo: React.CSSProperties = { margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-text)' }

export function VistaPlantillas({
    guardadas, cargando, error, baseEnUso, puedeEditar, onUsar, onProgramar, onNueva, onPersonalizar, onEditar, onBorrar,
}: {
    guardadas: PlantillaGuardada[] | null
    cargando: boolean
    error: boolean
    /** La `base` de la temática que hay hoy en el editor, para marcarla. */
    baseEnUso: string
    puedeEditar: boolean
    onUsar: (t: Tematica) => void
    onProgramar: (t: Tematica, nombre: string) => void
    onNueva: () => void
    /** Abre el editor con una copia de una de fábrica, para guardarla como propia. */
    onPersonalizar: (t: Tematica) => void
    onEditar: (p: PlantillaGuardada) => void
    onBorrar: (p: PlantillaGuardada) => void
}) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
            <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                        <h3 style={tituloDeGrupo}>Guardadas por el equipo</h3>
                        <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--color-muted)', lineHeight: 1.45, maxWidth: 620 }}>
                            Temáticas propias, con su nombre, para tener a mano. Editar o borrar una no cambia lo que ya está programado: cada programación guarda su copia.
                        </p>
                    </div>
                    {puedeEditar && (
                        <button type="button" onClick={onNueva} className="ds-hover" style={btnPrimary}>
                            <Plus size={16} aria-hidden="true" /> Nueva plantilla
                        </button>
                    )}
                </div>
                {error && <ErrorBox msg="No se pudieron cargar las plantillas guardadas." />}
                {!error && cargando && !guardadas && <Loader />}
                {!error && guardadas && guardadas.length === 0 && (
                    <div style={{ border: '1px dashed var(--color-border-strong)', borderRadius: 14 }}>
                        <Empty text={puedeEditar ? 'Todavía no hay plantillas propias. Armá una desde cero o personalizá una de fábrica.' : 'Todavía no hay plantillas propias.'} />
                    </div>
                )}
                {guardadas && guardadas.length > 0 && (
                    <div style={grilla}>
                        {guardadas.map(p => (
                            <Tarjeta
                                key={p.id}
                                tematica={p.tematica}
                                nombre={p.nombre}
                                linea={p.descripcion || 'Sin descripción.'}
                                pie={`${p.autor} · ${date(p.updatedAt)}`}
                                enUso={false}
                                puedeEditar={puedeEditar}
                                onUsar={() => onUsar(p.tematica)}
                                onProgramar={() => onProgramar(p.tematica, p.nombre)}
                                extras={
                                    <>
                                        <button type="button" onClick={() => onEditar(p)} className="ds-hover" style={{ ...btnGhostSm, height: 34 }}>
                                            <Pencil size={13} aria-hidden="true" /> Editar
                                        </button>
                                        <button type="button" onClick={() => onBorrar(p)} aria-label={`Borrar la plantilla «${p.nombre}»`} title="Borrar" className="ds-hover" style={{ ...btnGhostSm, height: 34, width: 34, padding: 0, color: 'var(--color-error)' }}>
                                            <Trash2 size={14} aria-hidden="true" />
                                        </button>
                                    </>
                                }
                            />
                        ))}
                    </div>
                )}
            </section>

            <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                    <h3 style={tituloDeGrupo}>De fábrica</h3>
                    <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--color-muted)', lineHeight: 1.45, maxWidth: 620 }}>
                        Una para cada fecha del año. Cambian solo la ambientación (colores, efecto, anuncio): los textos de siempre del sitio no se tocan.
                    </p>
                </div>
                <div style={grilla}>
                    {TEMATICAS_DE_FABRICA.map(t => (
                        <Tarjeta
                            key={t.id}
                            tematica={t.tematica}
                            nombre={t.tematica.nombre}
                            linea={t.cuando}
                            enUso={t.id === baseEnUso}
                            puedeEditar={puedeEditar}
                            onUsar={() => onUsar(t.tematica)}
                            onProgramar={() => onProgramar(t.tematica, t.tematica.nombre)}
                            extras={t.id === 'original' ? undefined : (
                                <button type="button" onClick={() => onPersonalizar(t.tematica)} className="ds-hover" style={{ ...btnGhostSm, height: 34 }} title="Abre una copia para ajustarla y guardarla como plantilla propia.">
                                    <Copy size={13} aria-hidden="true" /> Personalizar
                                </button>
                            )}
                        />
                    ))}
                </div>
            </section>
        </div>
    )
}
