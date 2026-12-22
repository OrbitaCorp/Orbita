// El editor de una temática suelta, a pantalla completa: el mismo formulario de
// Diseño (FormTematica) con la misma vista previa, para dos cosas:
//
//  · una PLANTILLA: una temática guardada con nombre, para usarla o programarla
//    cuando haga falta ("Navidad 2026", "Aniversario");
//  · una PROGRAMACIÓN: una temática con fechas. Mientras dura reemplaza a la del
//    sitio, y al terminar el sitio vuelve solo a la de siempre.
//
// La vista previa muestra el contenido publicado con ESTA temática encima: es
// como se va a ver el sitio cuando esté puesta.

import { useEffect, useId, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { platformApi } from '@/lib/platform/api'
import { diasHasta, esDia, rangoEnPalabras, ventanaDe, type Dia } from '@/lib/sitio/fechas'
import { normalizarTematica, resolverContenido } from '@/lib/sitio/normalizar'
import type { ObjetivoPrevia } from '@/lib/sitio/previa'
import { TEMATICAS_DE_FABRICA } from '@/lib/sitio/tematicas'
import type { SitioGuardado, Tematica } from '@/lib/sitio/tipos'
import { ErrorBox, btnGhost, btnPrimary, inputStyle } from '../ui'
import { FormTematica, type TarjetaDeTematica } from './FormTematica'
import { Campo, Interruptor } from './piezas'
import { VistaPrevia, type FocoDePrevia } from './VistaPrevia'

export type TematicaEnEdicion =
    | { tipo: 'plantilla'; id: string | null; nombre: string; descripcion: string; tematica: Tematica }
    | { tipo: 'programacion'; id: string | null; nombre: string; desde: Dia | ''; hasta: Dia | ''; activa: boolean; tematica: Tematica; nota?: string }

/** Una temática guardada por el equipo, ya normalizada, para ofrecerla como punto de partida. */
export interface PlantillaLista { id: string; nombre: string; tematica: Tematica }

export function EditorDeTematica({
    inicial, publicado, plantillas, onCerrar, onGuardado,
}: {
    inicial: TematicaEnEdicion
    /** Lo publicado hoy: su contenido es el que se ve en la vista previa. */
    publicado: SitioGuardado
    plantillas: PlantillaLista[]
    onCerrar: () => void
    onGuardado: (mensaje: string) => void
}) {
    const id = useId()
    const [nombre, setNombre] = useState(inicial.nombre)
    const [descripcion, setDescripcion] = useState(inicial.tipo === 'plantilla' ? inicial.descripcion : '')
    const [desde, setDesde] = useState<string>(inicial.tipo === 'programacion' ? inicial.desde : '')
    const [hasta, setHasta] = useState<string>(inicial.tipo === 'programacion' ? inicial.hasta : '')
    const [activa, setActiva] = useState(inicial.tipo === 'programacion' ? inicial.activa : true)
    const [tematica, setTematica] = useState<Tematica>(inicial.tematica)
    const [abierta, setAbierta] = useState<TarjetaDeTematica | null>('colores')
    const [foco, setFoco] = useState<FocoDePrevia | null>(null)
    const [guardando, setGuardando] = useState(false)
    const [error, setError] = useState('')
    const [intento, setIntento] = useState(false)

    const pedirFoco = (objetivo: ObjetivoPrevia) => setFoco(f => ({ objetivo, n: (f?.n ?? 0) + 1 }))

    // Se sale con Escape, y la página de atrás no scrollea mientras está abierto.
    useEffect(() => {
        const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
        const previo = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        window.addEventListener('keydown', alTeclear)
        return () => { document.body.style.overflow = previo; window.removeEventListener('keydown', alTeclear) }
    }, [onCerrar])

    const esProgramacion = inicial.tipo === 'programacion'
    const nombreMal = nombre.trim().length < 2
    const fechasMal = esProgramacion && (!esDia(desde) || !esDia(hasta) ? 'Elegí el primer día y el último.' : hasta < desde ? 'El último día tiene que ser el mismo o posterior al primero.' : '')
    const dias = esProgramacion && !fechasMal ? diasHasta(desde, hasta) + 1 : 0

    const titulo = inicial.tipo === 'plantilla'
        ? (inicial.id ? 'Editar plantilla' : 'Nueva plantilla')
        : (inicial.id ? 'Editar programación' : 'Programar una temática')

    const guardar = async () => {
        setIntento(true)
        if (nombreMal || fechasMal) return
        setGuardando(true)
        setError('')
        // Lo que se guarda es la temática saneada, con el nombre de la plantilla
        // o de la programación como nombre propio.
        const limpia = normalizarTematica({ ...tematica, nombre: nombre.trim() })
        try {
            if (inicial.tipo === 'plantilla') {
                const input = { nombre: nombre.trim(), descripcion: descripcion.trim() || null, tematica: limpia }
                if (inicial.id) await platformApi.sitioEditarPlantilla(inicial.id, input)
                else await platformApi.sitioCrearPlantilla(input)
                onGuardado(inicial.id ? 'Plantilla guardada.' : 'Plantilla creada.')
            } else {
                const input = { nombre: nombre.trim(), tematica: limpia, ...ventanaDe(desde, hasta), activa }
                if (inicial.id) await platformApi.sitioEditarProgramacion(inicial.id, input)
                else await platformApi.sitioCrearProgramacion(input)
                onGuardado(`Programada: se va a ver ${rangoEnPalabras(desde, hasta)}.`)
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : 'No se pudo guardar.')
            setGuardando(false)
        }
    }

    const heroDelContenido = resolverContenido(publicado.contenido).hero
    // Memoizado: la vista previa manda un mensaje a la página cada vez que cambia este objeto.
    const enPrevia = useMemo<SitioGuardado>(() => ({ v: 1, contenido: publicado.contenido, tematica }), [publicado.contenido, tematica])

    return (
        <div role="dialog" aria-modal="true" aria-labelledby={`${id}-titulo`} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'var(--color-surface)', display: 'flex', flexDirection: 'column' }}>
            <style>{`
                .sitio-ed { display: grid; grid-template-columns: minmax(340px, 420px) minmax(0, 1fr); gap: 18px; padding: 18px; flex: 1; min-height: 0; }
                .sitio-ed-form { overflow-y: auto; display: flex; flex-direction: column; gap: 12px; padding-right: 4px; }
                @media (max-width: 960px) {
                    .sitio-ed { grid-template-columns: minmax(0, 1fr); overflow-y: auto; }
                    .sitio-ed-form { overflow: visible; padding-right: 0; }
                }
            `}</style>
            <header style={{ flexShrink: 0, minHeight: 60, padding: '10px 18px', background: 'var(--color-bg)', borderBottom: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <h2 id={`${id}-titulo`} style={{ margin: 0, flex: 1, minWidth: 160, fontSize: 17, fontWeight: 700, color: 'var(--color-text)' }}>{titulo}</h2>
                <button type="button" onClick={onCerrar} className="ds-hover" style={btnGhost}>Cancelar</button>
                <button type="button" onClick={guardar} disabled={guardando} className="ds-hover" style={{ ...btnPrimary, opacity: guardando ? 0.7 : 1 }}>
                    {guardando ? 'Guardando…' : inicial.tipo === 'plantilla' ? 'Guardar plantilla' : inicial.id ? 'Guardar programación' : 'Programar'}
                </button>
                <button type="button" onClick={onCerrar} aria-label="Cerrar" className="ds-hover" style={{ width: 36, height: 36, borderRadius: 9, border: 'none', background: 'transparent', color: 'var(--color-muted)', display: 'grid', placeItems: 'center', fontFamily: 'inherit' }}>
                    <X size={18} aria-hidden="true" />
                </button>
            </header>

            <div className="sitio-ed">
                <div className="sitio-ed-form">
                    {error && <ErrorBox msg={error} />}
                    <section style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 14, boxShadow: 'var(--shadow-card)' }}>
                        <Campo
                            etiqueta="Nombre"
                            valor={nombre}
                            onChange={setNombre}
                            max={60}
                            placeholder={esProgramacion ? 'Navidad 2026' : 'Aniversario de Órbita'}
                            error={intento && nombreMal ? 'Ponele un nombre de al menos dos letras.' : undefined}
                        />
                        {inicial.tipo === 'plantilla' && (
                            <Campo etiqueta="Para qué es" valor={descripcion} onChange={setDescripcion} max={200} lineas={2} placeholder="Opcional. Una línea para reconocerla en la galería." />
                        )}
                        {esProgramacion && (
                            <>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                                    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>
                                        Primer día
                                        <input className="ds-field" type="date" value={desde} max={hasta || undefined} onChange={e => setDesde(e.target.value)} style={{ ...inputStyle, width: '100%' }} />
                                    </label>
                                    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>
                                        Último día
                                        <input className="ds-field" type="date" value={hasta} min={desde || undefined} onChange={e => setHasta(e.target.value)} style={{ ...inputStyle, width: '100%' }} />
                                    </label>
                                </div>
                                <p role={intento && fechasMal ? 'alert' : undefined} style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: intento && fechasMal ? 'var(--color-error)' : 'var(--color-muted)' }}>
                                    {fechasMal
                                        ? (intento ? fechasMal : 'Los dos días entran completos, en hora de Argentina.')
                                        : `Se va a ver ${rangoEnPalabras(desde, hasta)} (${dias} ${dias === 1 ? 'día' : 'días'}), de las 00:00 del primero a las 23:59 del último, hora de Argentina. Después el sitio vuelve solo a la temática de siempre.`}
                                </p>
                                {inicial.tipo === 'programacion' && inicial.nota && (
                                    <p style={{ margin: 0, padding: '9px 12px', borderRadius: 10, background: 'var(--color-info-bg)', color: 'var(--color-body)', fontSize: 12, lineHeight: 1.5 }}>{inicial.nota}</p>
                                )}
                                <Interruptor etiqueta="Prendida" ayuda="Apagada queda guardada pero no se muestra aunque llegue la fecha." activo={activa} onChange={setActiva} />
                            </>
                        )}
                        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>
                            Partir de otra temática
                            <select
                                className="ds-field"
                                value=""
                                onChange={e => {
                                    const v = e.target.value
                                    const elegida = v.startsWith('f:')
                                        ? TEMATICAS_DE_FABRICA.find(t => t.id === v.slice(2))?.tematica
                                        : plantillas.find(p => p.id === v.slice(2))?.tematica
                                    if (elegida) setTematica(elegida)
                                }}
                                style={{ ...inputStyle, width: '100%', fontWeight: 400 }}
                            >
                                <option value="">{tematica.nombre}: elegir otra…</option>
                                <optgroup label="De fábrica">
                                    {TEMATICAS_DE_FABRICA.map(t => <option key={t.id} value={`f:${t.id}`}>{t.tematica.nombre}</option>)}
                                </optgroup>
                                {plantillas.length > 0 && (
                                    <optgroup label="Guardadas por el equipo">
                                        {plantillas.map(p => <option key={p.id} value={`p:${p.id}`}>{p.nombre}</option>)}
                                    </optgroup>
                                )}
                            </select>
                            <span style={{ fontSize: 11.5, fontWeight: 400, color: 'var(--color-muted)', lineHeight: 1.45 }}>Reemplaza los colores, el efecto y el anuncio de abajo por los de la que elijas.</span>
                        </label>
                    </section>

                    <FormTematica valor={tematica} onChange={setTematica} abierta={abierta} onAbrir={setAbierta} onFoco={pedirFoco} heroDelContenido={heroDelContenido} />
                </div>

                <VistaPrevia sitio={enPrevia} foco={foco} alto="100%" />
            </div>
        </div>
    )
}
