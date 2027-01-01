// El contenido de siempre de orbita.site: el hero, el encabezado de cada
// sección (y cuáles se ven, en qué orden), las preguntas frecuentes y el título
// y la descripción para Google.
//
// Cada casilla muestra el texto de fábrica hasta que alguien escribe otro; con
// un texto propio aparece "Restaurar", que vuelve al de fábrica. Lo que no se
// toca no se guarda (ver estado.ts y lib/sitio/normalizar.ts → podar).

import { useState } from 'react'
import { ArrowDown, ArrowUp, ChevronDown, Eye, EyeOff, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { CONTENIDO_POR_DEFECTO, LIMITES, NOMBRE_DE_SECCION } from '@/lib/sitio/defaults'
import type { ObjetivoPrevia } from '@/lib/sitio/previa'
import type { ContenidoGuardado, IdSeccion, IdSeccionConEncabezado, Pregunta, Tematica, TextoCierre, TextoHero, TextoSeccion } from '@/lib/sitio/tipos'
import { Campo, Grupo, Plegable } from './piezas'
import {
    alternarSeccion, conPreguntas, conTexto, conTextoDeSeccion, estaCambiado, estaEnPrueba, estaOculta, moverSeccion, ordenDe, preguntasDe, preguntasIncompletas,
    seccionCambiada, textoDe, textoDeSeccion,
} from './estado'

export type TarjetaDeContenido = 'hero' | 'secciones' | 'faq' | 'seo'

export function FormContenido({
    valor, tematica, onChange, abierta, onAbrir, soloLectura = false, onFoco,
}: {
    valor: ContenidoGuardado
    /** La que está puesta en el editor: decide si se ven las secciones en prueba. */
    tematica: Tematica
    onChange: (c: ContenidoGuardado) => void
    abierta: string | null
    onAbrir: (id: TarjetaDeContenido | null) => void
    soloLectura?: boolean
    onFoco?: (objetivo: ObjetivoPrevia) => void
}) {
    const c = valor
    const [seccionAbierta, setSeccionAbierta] = useState<IdSeccion | null>(null)
    const alternar = (id: TarjetaDeContenido, objetivo: ObjetivoPrevia | null) => () => {
        const abrir = abierta !== id
        onAbrir(abrir ? id : null)
        if (abrir && objetivo) onFoco?.(objetivo)
    }

    const campoHero = (campo: keyof TextoHero, etiqueta: string, max: number, extra: { lineas?: number; ayuda?: string } = {}) => (
        <Campo
            etiqueta={etiqueta}
            valor={textoDe(c, 'hero', campo)}
            onChange={v => onChange(conTexto(c, 'hero', campo, v))}
            max={max}
            cambiado={estaCambiado(c, 'hero', campo)}
            onRestaurar={() => onChange(conTexto(c, 'hero', campo, null))}
            deshabilitado={soloLectura}
            onFoco={() => onFoco?.('hero')}
            {...extra}
        />
    )

    const campoSeccion = (id: IdSeccionConEncabezado, campo: keyof TextoSeccion, etiqueta: string, max: number, extra: { lineas?: number; ayuda?: string } = {}) => (
        <Campo
            etiqueta={etiqueta}
            valor={textoDeSeccion(c, id, campo)}
            onChange={v => onChange(conTextoDeSeccion(c, id, campo, v))}
            max={max}
            cambiado={seccionCambiada(c, id, campo)}
            onRestaurar={() => onChange(conTextoDeSeccion(c, id, campo, null))}
            deshabilitado={soloLectura}
            onFoco={() => onFoco?.(id)}
            {...extra}
        />
    )

    const campoCierre = (campo: keyof TextoCierre, etiqueta: string, max: number, extra: { lineas?: number; ayuda?: string } = {}) => (
        <Campo
            etiqueta={etiqueta}
            valor={textoDe(c, 'cierre', campo)}
            onChange={v => onChange(conTexto(c, 'cierre', campo, v))}
            max={max}
            cambiado={estaCambiado(c, 'cierre', campo)}
            onRestaurar={() => onChange(conTexto(c, 'cierre', campo, null))}
            deshabilitado={soloLectura}
            onFoco={() => onFoco?.('cierre')}
            {...extra}
        />
    )

    const orden = ordenDe(c)
    const ocultas = orden.filter(id => estaOculta(c, id, tematica)).length
    const preguntas = preguntasDe(c)
    const incompletas = preguntasIncompletas(c)
    const preguntasPropias = c.faq !== undefined
    const cambiarPregunta = (i: number, cambios: Partial<Pregunta>) => onChange(conPreguntas(c, preguntas.map((p, j) => (j === i ? { ...p, ...cambios } : p))))
    const moverPregunta = (i: number, hacia: -1 | 1) => {
        const lista = [...preguntas]
        const j = i + hacia
        if (j < 0 || j >= lista.length) return
        ;[lista[i], lista[j]] = [lista[j], lista[i]]
        onChange(conPreguntas(c, lista))
    }

    const seoTitulo = textoDe(c, 'seo', 'titulo')
    const seoDescripcion = textoDe(c, 'seo', 'descripcion')

    return (
        <div className="st-plegables">
            <Plegable titulo="Hero" abierta={abierta === 'hero'} onAlternar={alternar('hero', 'hero')} resumen={`${textoDe(c, 'hero', 'titulo')} ${textoDe(c, 'hero', 'resalte')}`}>
                {campoHero('insignia', 'Insignia', LIMITES.insignia, { ayuda: 'La pastilla de arriba del título. Vacía, no se muestra.' })}
                {campoHero('titulo', 'Título', LIMITES.titulo)}
                {campoHero('resalte', 'Título, parte en color', LIMITES.resalte)}
                {campoHero('bajada', 'Bajada', LIMITES.bajada, { lineas: 3 })}
                <Grupo titulo="Botones" ayuda="A dónde llevan no se cambia desde acá: el primero va al alta y el segundo a la demo.">
                    {campoHero('cta', 'Botón principal', LIMITES.boton)}
                    {campoHero('ctaDemo', 'Botón de la demo', LIMITES.boton)}
                </Grupo>
                <Grupo titulo="Tira de rubros">
                    {campoHero('rubros', 'Texto de arriba de la tira', LIMITES.rubros)}
                </Grupo>
            </Plegable>

            <Plegable
                titulo="Secciones"
                abierta={abierta === 'secciones'}
                onAlternar={alternar('secciones', null)}
                resumen={ocultas === 0 ? `${orden.length} secciones, todas a la vista` : `${orden.length - ocultas} a la vista, ${ocultas} ${ocultas === 1 ? 'oculta' : 'ocultas'}`}
            >
                <p className="sa-nota">
                    El orden de arriba hacia abajo es el de la portada, después del hero. Una sección oculta también sale del menú.
                </p>
                <ol className="st-orden">
                    {orden.map((id, i) => {
                        const oculta = estaOculta(c, id, tematica)
                        const enPrueba = estaEnPrueba(id)
                        const abiertaAca = seccionAbierta === id
                        const { nombre, que } = NOMBRE_DE_SECCION[id]
                        return (
                            <li key={id} data-oculta={oculta ? '' : undefined}>
                                <div className="st-seccion">
                                    <div className="st-mover">
                                        <button type="button" disabled={soloLectura || i === 0} onClick={() => onChange(moverSeccion(c, id, -1))} aria-label={`Subir «${nombre}»`} title="Subir" className="st-ico">
                                            <ArrowUp size={14} aria-hidden="true" />
                                        </button>
                                        <button type="button" disabled={soloLectura || i === orden.length - 1} onClick={() => onChange(moverSeccion(c, id, 1))} aria-label={`Bajar «${nombre}»`} title="Bajar" className="st-ico">
                                            <ArrowDown size={14} aria-hidden="true" />
                                        </button>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => { setSeccionAbierta(abiertaAca ? null : id); if (!abiertaAca && !oculta) onFoco?.(id) }}
                                        aria-expanded={abiertaAca}
                                        className="st-seccion-abrir"
                                    >
                                        <span>
                                            <b>{nombre}</b>
                                            <small>{enPrueba ? (oculta ? 'En prueba: se ve con la plantilla «Acercate»' : `En prueba: la trae la temática «${tematica.nombre}»`) : oculta ? 'Oculta: no se ve en el sitio' : que}</small>
                                        </span>
                                        <ChevronDown className="st-flecha" size={15} aria-hidden="true" />
                                    </button>
                                    {!enPrueba && <button
                                        type="button"
                                        disabled={soloLectura}
                                        onClick={() => onChange(alternarSeccion(c, id))}
                                        aria-pressed={!oculta}
                                        aria-label={oculta ? `Mostrar «${nombre}»` : `Ocultar «${nombre}»`}
                                        title={oculta ? 'Mostrar en el sitio' : 'Ocultar del sitio'}
                                        className="st-ico"
                                    >
                                        {oculta ? <EyeOff size={16} strokeWidth={1.8} aria-hidden="true" /> : <Eye size={16} strokeWidth={1.8} aria-hidden="true" />}
                                    </button>}
                                </div>
                                {abiertaAca && (
                                    <div className="st-seccion-campos">
                                        {id === 'cierre' ? (
                                            <>
                                                {campoCierre('titulo', 'Título', LIMITES.titulo)}
                                                {campoCierre('resalte', 'Título, parte en color', LIMITES.resalte)}
                                                {campoCierre('bajada', 'Bajada', LIMITES.bajada, { lineas: 2 })}
                                                {campoCierre('cta', 'Botón principal', LIMITES.boton)}
                                            </>
                                        ) : (
                                            <>
                                                {campoSeccion(id, 'eyebrow', 'Etiqueta', LIMITES.eyebrow, { ayuda: 'El texto chico de arriba del título.' })}
                                                {campoSeccion(id, 'titulo', 'Título', LIMITES.titulo)}
                                                {campoSeccion(id, 'resalte', 'Título, parte en color', LIMITES.resalte)}
                                                {campoSeccion(id, 'bajada', 'Bajada', LIMITES.bajada, { lineas: 3 })}
                                                {id === 'faq' && <p className="sa-nota">Las preguntas se editan en la tarjeta «Preguntas frecuentes».</p>}
                                            </>
                                        )}
                                    </div>
                                )}
                            </li>
                        )
                    })}
                </ol>
            </Plegable>

            <Plegable
                titulo="Preguntas frecuentes"
                abierta={abierta === 'faq'}
                onAlternar={alternar('faq', 'faq')}
                resumen={`${preguntas.length} ${preguntas.length === 1 ? 'pregunta' : 'preguntas'}${preguntasPropias ? '' : ' (las de fábrica)'}`}
                aviso={incompletas > 0}
            >
                {incompletas > 0 && (
                    <p role="status" className="sa-aviso" data-tono="amber" style={{ margin: 0, display: 'block' }}>
                        {incompletas === 1 ? 'Hay una pregunta incompleta' : `Hay ${incompletas} preguntas incompletas`}: las que no tengan pregunta y respuesta no se guardan.
                    </p>
                )}
                <ol className="st-orden" data-preguntas="">
                    {preguntas.map((p, i) => (
                        <li key={i}>
                            <div className="st-pregunta-cab">
                                <b>Pregunta {i + 1}</b>
                                <button type="button" disabled={soloLectura || i === 0} onClick={() => moverPregunta(i, -1)} aria-label={`Subir la pregunta ${i + 1}`} title="Subir" className="st-ico"><ArrowUp size={14} aria-hidden="true" /></button>
                                <button type="button" disabled={soloLectura || i === preguntas.length - 1} onClick={() => moverPregunta(i, 1)} aria-label={`Bajar la pregunta ${i + 1}`} title="Bajar" className="st-ico"><ArrowDown size={14} aria-hidden="true" /></button>
                                <button type="button" disabled={soloLectura || preguntas.length <= 1} onClick={() => onChange(conPreguntas(c, preguntas.filter((_, j) => j !== i)))} aria-label={`Quitar la pregunta ${i + 1}`} title="Quitar" className="st-ico" data-borra=""><Trash2 size={14} aria-hidden="true" /></button>
                            </div>
                            <Campo etiqueta="Pregunta" valor={p.pregunta} onChange={pregunta => cambiarPregunta(i, { pregunta })} max={LIMITES.pregunta} deshabilitado={soloLectura} onFoco={() => onFoco?.('faq')} />
                            <Campo etiqueta="Respuesta" valor={p.respuesta} onChange={respuesta => cambiarPregunta(i, { respuesta })} max={LIMITES.respuesta} lineas={3} deshabilitado={soloLectura} onFoco={() => onFoco?.('faq')} />
                        </li>
                    ))}
                </ol>
                {!soloLectura && (
                    <div className="st-acciones">
                        <button
                            type="button"
                            disabled={preguntas.length >= LIMITES.preguntas}
                            onClick={() => onChange(conPreguntas(c, [...preguntas, { pregunta: '', respuesta: '' }]))}
                            className="pr-accion"
                        >
                            <Plus size={14} aria-hidden="true" /> Agregar una pregunta
                        </button>
                        {preguntasPropias && (
                            <button type="button" onClick={() => onChange(conPreguntas(c, null))} className="pr-accion" data-quieta="">
                                <RotateCcw size={13} aria-hidden="true" /> Volver a las de fábrica
                            </button>
                        )}
                    </div>
                )}
                {preguntas.length >= LIMITES.preguntas && <p className="sa-nota">Hasta {LIMITES.preguntas} preguntas: con más, nadie llega a leer las últimas.</p>}
            </Plegable>

            <Plegable titulo="Google y redes" abierta={abierta === 'seo'} onAlternar={alternar('seo', null)} resumen={seoTitulo}>
                <Campo
                    etiqueta="Título de la página"
                    valor={seoTitulo}
                    onChange={v => onChange(conTexto(c, 'seo', 'titulo', v))}
                    max={LIMITES.seoTitulo}
                    cambiado={estaCambiado(c, 'seo', 'titulo')}
                    onRestaurar={() => onChange(conTexto(c, 'seo', 'titulo', null))}
                    deshabilitado={soloLectura}
                    ayuda="Es el de la pestaña del navegador y el que Google muestra en azul."
                />
                <Campo
                    etiqueta="Descripción"
                    valor={seoDescripcion}
                    onChange={v => onChange(conTexto(c, 'seo', 'descripcion', v))}
                    max={LIMITES.seoDescripcion}
                    lineas={3}
                    cambiado={estaCambiado(c, 'seo', 'descripcion')}
                    onRestaurar={() => onChange(conTexto(c, 'seo', 'descripcion', null))}
                    deshabilitado={soloLectura}
                    ayuda="La que aparece debajo del título en Google y al compartir el link."
                />
                {/* Cómo se vería en un resultado de Google. Con sus colores fijos: es una
                    imitación de otra pantalla, no parte del panel. */}
                <div aria-label="Así se ve en Google" style={{ padding: 14, borderRadius: 11, background: '#fff', border: '1px solid var(--color-border)' }}>
                    <div style={{ fontSize: 13, color: '#4d5156' }}>orbita.site</div>
                    <div style={{ marginTop: 3, fontSize: 17, lineHeight: 1.3, color: '#1a0dab', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{seoTitulo || CONTENIDO_POR_DEFECTO.seo.titulo}</div>
                    <div style={{ marginTop: 4, fontSize: 13.5, lineHeight: 1.45, color: '#4d5156', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{seoDescripcion || CONTENIDO_POR_DEFECTO.seo.descripcion}</div>
                </div>
            </Plegable>
        </div>
    )
}
