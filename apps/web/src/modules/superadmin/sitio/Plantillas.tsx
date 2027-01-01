// La galería de temáticas: las de fábrica (una por cada fecha del año) y las que
// guardó el equipo. Desde acá se pone una en el sitio, se programa por fechas o
// se arma una propia.
//
// Solo dibuja y avisa: quién guarda, borra o abre el editor es Sitio.tsx.

import { Plus, Trash2 } from 'lucide-react'
import { NOMBRE_DE_SECCION } from '@/lib/sitio/defaults'
import { NOMBRE_DE_ADORNO, NOMBRE_DE_EFECTO, TEMATICAS_DE_FABRICA } from '@/lib/sitio/tematicas'
import type { Tematica } from '@/lib/sitio/tipos'
import { Chip, Empty, ErrorBox, Loader, btnPrimary, date } from '../ui'
import { MuestraTematica } from './piezas'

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
        <article className="st-tarjeta" data-en-uso={enUso ? '' : undefined}>
            <MuestraTematica tematica={tematica} />
            <div>
                <h4>{nombre}{enUso && <Chip dot text="En el editor" tone="blue" />}</h4>
                <p>{linea}</p>
                <p>
                    {[
                        tematica.efecto !== 'ninguno' && NOMBRE_DE_EFECTO[tematica.efecto],
                        tematica.adorno !== 'ninguno' && NOMBRE_DE_ADORNO[tematica.adorno],
                        tematica.anuncio.activo && 'Con anuncio',
                        tematica.cuenta.activa && 'Cuenta regresiva',
                        ...tematica.secciones.map(s => `Suma la sección «${NOMBRE_DE_SECCION[s].nombre}»`),
                    ].filter(Boolean).join(' · ')}
                </p>
                {pie && <p>{pie}</p>}
            </div>
            {puedeEditar && (
                <div className="st-acciones">
                    <button type="button" onClick={onUsar} className="pr-accion" title="Carga esta temática en el editor. No se publica hasta que toques Publicar.">
                        Usar
                    </button>
                    <button type="button" onClick={onProgramar} className="pr-accion" title="Elegí desde qué día y hasta cuál se ve.">
                        Programar
                    </button>
                    {extras}
                </div>
            )}
        </article>
    )
}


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
        <div className="sa-pantalla st-galeria">
            <section>
                <div className="st-cabeza">
                    <div>
                        <h3 className="sa-titulo">Guardadas por el equipo</h3>
                        <p className="sa-nota">
                            Editar o borrar una no cambia lo que ya está programado: cada programación guarda su copia.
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
                    <Empty text={puedeEditar ? 'Todavía no hay plantillas propias. Armá una desde cero o personalizá una de fábrica.' : 'Todavía no hay plantillas propias.'} />
                )}
                {guardadas && guardadas.length > 0 && (
                    <div className="st-grilla">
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
                                        <button type="button" onClick={() => onEditar(p)} className="pr-accion" data-quieta="">
                                            Editar
                                        </button>
                                        <button type="button" onClick={() => onBorrar(p)} aria-label={`Borrar la plantilla «${p.nombre}»`} title="Borrar" className="st-ico" data-borra="">
                                            <Trash2 size={15} strokeWidth={1.8} aria-hidden="true" />
                                        </button>
                                    </>
                                }
                            />
                        ))}
                    </div>
                )}
            </section>

            <section>
                <div className="st-cabeza">
                    <div>
                        <h3 className="sa-titulo">De fábrica</h3>
                        <p className="sa-nota">
                            Cambian la ambientación (colores, efecto, anuncio) y «Acercate» suma una sección en prueba: los textos de siempre del sitio no se tocan.
                        </p>
                    </div>
                </div>
                <div className="st-grilla">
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
                                <button type="button" onClick={() => onPersonalizar(t.tematica)} className="pr-accion" data-quieta="" title="Abre una copia para ajustarla y guardarla como plantilla propia.">
                                    Personalizar
                                </button>
                            )}
                        />
                    ))}
                </div>
            </section>
        </div>
    )
}
