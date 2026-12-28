// El calendario del sitio: lo que está programado y las fechas que vienen.
//
// Una programación es "del día tal al día cual, mostrar esta temática". Mientras
// dura reemplaza la temática del sitio y, al terminar, el sitio vuelve solo a la
// de siempre: nadie tiene que acordarse de sacar la nieve el 26 de diciembre.
//
// Solo dibuja y avisa: quién guarda, apaga o borra es Sitio.tsx.

import { CalendarPlus, Trash2 } from 'lucide-react'
import type { EstadoDeProgramacion } from '@/lib/platform/api'
import { diaCorto, diasHasta, fechasSinDia, proximasFechas, rangoEnPalabras, type Dia, type FechaImportante } from '@/lib/sitio/fechas'
import { tematicaDeFabrica } from '@/lib/sitio/tematicas'
import type { Tematica } from '@/lib/sitio/tipos'
import { Card, Empty, ErrorBox, Loader, Chip, btnPrimary } from '../ui'
import { MuestraTematica } from './piezas'

export interface ProgramacionLista {
    id: string
    nombre: string
    tematica: Tematica
    /** Los dos días, incluidos, en hora de Argentina. */
    desde: Dia
    hasta: Dia
    activa: boolean
    estado: EstadoDeProgramacion
    autor: string
}

type Tono = 'blue' | 'amber' | 'gray'
const ESTADO: Record<EstadoDeProgramacion, { texto: string; tono: Tono; orden: number }> = {
    en_curso: { texto: 'En curso', tono: 'blue', orden: 0 },
    programada: { texto: 'Programada', tono: 'gray', orden: 1 },
    tapada: { texto: 'Tapada por otra', tono: 'amber', orden: 2 },
    apagada: { texto: 'Apagada', tono: 'gray', orden: 3 },
    terminada: { texto: 'Terminó', tono: 'gray', orden: 4 },
}

function cuando(p: ProgramacionLista, hoy: Dia): string {
    if (p.estado === 'programada') {
        const faltan = diasHasta(hoy, p.desde)
        return faltan <= 0 ? 'Empieza hoy' : faltan === 1 ? 'Empieza mañana' : `Empieza en ${faltan} días`
    }
    if (p.estado === 'en_curso' || p.estado === 'tapada') {
        const quedan = diasHasta(hoy, p.hasta)
        return quedan <= 0 ? 'Termina hoy' : quedan === 1 ? 'Termina mañana' : `Quedan ${quedan + 1} días`
    }
    return ''
}

/** Si esa fecha ya tiene una programación viva con su temática que le pisa la ventana. */
function yaProgramada(f: FechaImportante, programaciones: ProgramacionLista[]): boolean {
    if (!f.desde || !f.hasta) return false
    return programaciones.some(p => p.estado !== 'terminada' && p.estado !== 'apagada' && p.tematica.base === f.tematica && p.desde <= f.hasta! && p.hasta >= f.desde!)
}

export function VistaCalendario({
    programaciones, cargando, error, hoy, puedeEditar, onProgramarFecha, onNueva, onEditar, onAlternar, onBorrar,
}: {
    programaciones: ProgramacionLista[] | null
    cargando: boolean
    error: boolean
    /** Qué día es hoy en Argentina. */
    hoy: Dia
    puedeEditar: boolean
    onProgramarFecha: (f: FechaImportante) => void
    onNueva: () => void
    onEditar: (p: ProgramacionLista) => void
    onAlternar: (p: ProgramacionLista) => void
    onBorrar: (p: ProgramacionLista) => void
}) {
    const lista = [...(programaciones ?? [])].sort((a, b) => ESTADO[a.estado].orden - ESTADO[b.estado].orden || (a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : 0))
    const vivas = lista.filter(p => p.estado !== 'terminada')
    const terminadas = lista.filter(p => p.estado === 'terminada')
    const proximas = proximasFechas(hoy, 8)
    const sinDia = fechasSinDia(Number(hoy.slice(0, 4)))

    const filaDeProgramacion = (p: ProgramacionLista) => {
        const e = ESTADO[p.estado]
        const nota = cuando(p, hoy)
        return (
            <li key={p.id} data-apagada={p.estado === 'terminada' || p.estado === 'apagada' ? '' : undefined}>
                <MuestraTematica tematica={p.tematica} alto={46} chica />
                <div>
                    <b>{p.nombre}<Chip dot text={e.texto} tone={e.tono} /></b>
                    <small>
                        {rangoEnPalabras(p.desde, p.hasta).replace(/^./, c => c.toUpperCase())} de {p.hasta.slice(0, 4)}
                        {nota && <> · {nota}</>}
                        {p.estado === 'tapada' && <> · otra programación que empezó después se ve en su lugar</>}
                    </small>
                </div>
                {puedeEditar && (
                    <div className="st-acciones">
                        <button type="button" onClick={() => onEditar(p)} className="pr-accion">
                            Editar
                        </button>
                        {p.estado !== 'terminada' && (
                            <button type="button" onClick={() => onAlternar(p)} className="pr-accion" data-quieta={p.activa ? '' : undefined} title={p.activa ? 'Deja de mostrarse, sin borrarla' : 'Vuelve a mostrarse en sus fechas'}>
                                {p.activa ? 'Apagar' : 'Prender'}
                            </button>
                        )}
                        <button type="button" onClick={() => onBorrar(p)} aria-label={`Borrar la programación «${p.nombre}»`} title="Borrar" className="st-ico" data-borra="">
                            <Trash2 size={15} strokeWidth={1.8} aria-hidden="true" />
                        </button>
                    </div>
                )}
            </li>
        )
    }

    const filaDeFecha = (f: FechaImportante) => {
        const hecha = yaProgramada(f, programaciones ?? [])
        const tematica = tematicaDeFabrica(f.tematica)?.tematica
        const faltan = f.dia ? diasHasta(hoy, f.dia) : null
        const enVentana = !!f.desde && f.desde <= hoy
        return (
            <li key={f.id}>
                {/* El día, como una hoja de almanaque. */}
                <div aria-hidden="true" className="st-dia">
                    {f.dia ? <><span>{diaCorto(f.dia).split(' ')[1]}</span><strong>{Number(f.dia.slice(8))}</strong></> : <em>Sin fecha fija</em>}
                </div>
                <div>
                    <b>
                        {f.nombre}
                        {faltan !== null && (
                            <span className="sa-estado" data-tono={enVentana ? 'amber' : 'gray'}>
                                {faltan === 0 ? 'Es hoy' : faltan === 1 ? 'Es mañana' : `Faltan ${faltan} días`}
                            </span>
                        )}
                    </b>
                    <small>
                        {f.desde && f.hasta
                            ? <>Temática «{tematica?.nombre ?? f.nombre}», {rangoEnPalabras(f.desde, f.hasta)} de {f.hasta.slice(0, 4)}.</>
                            : <>Temática «{tematica?.nombre ?? f.nombre}».</>}
                        {f.nota && <> {f.nota}</>}
                    </small>
                </div>
                {hecha
                    ? <Chip dot text="Ya programada" tone="green" />
                    : puedeEditar && (
                        <button type="button" onClick={() => onProgramarFecha(f)} className="pr-accion">
                            Programar
                        </button>
                    )}
            </li>
        )
    }

    return (
        <div className="sa-pantalla">
            <Card
                title="Programado"
                subtitle="Mientras una está en curso, su temática es la que se ve. Al terminar, el sitio vuelve solo a la de siempre."
                noPad
                action={puedeEditar ? (
                    <button type="button" onClick={onNueva} className="ds-hover" style={btnPrimary}>
                        <CalendarPlus size={15} aria-hidden="true" /> Programar una temática
                    </button>
                ) : undefined}
            >
                {error && <div className="st-aire"><ErrorBox msg="No se pudo cargar lo programado." /></div>}
                {!error && cargando && !programaciones && <Loader />}
                {!error && programaciones && vivas.length === 0 && <Empty text="No hay nada programado. Elegí una fecha de abajo, o programá cualquier temática." />}
                {vivas.length > 0 && <ul className="st-lista">{vivas.map(filaDeProgramacion)}</ul>}
                {terminadas.length > 0 && (
                    <details className="st-terminadas">
                        <summary className="ds-hover">
                            Ya terminaron ({terminadas.length})
                        </summary>
                        <ul className="st-lista">{terminadas.map(filaDeProgramacion)}</ul>
                    </details>
                )}
            </Card>

            <Card title="Fechas que vienen" subtitle="Las fechas que tienen temática de fábrica, con los días sugeridos. Al programar podés cambiar todo." noPad>
                <ul className="st-lista">{proximas.map(filaDeFecha)}</ul>
            </Card>

            {/* Hoy no hay ninguna: aparece sola el día que se sume una fecha sin día fijo (fechas.ts). */}
            {sinDia.length > 0 && (
                <Card title="Sin fecha fija" subtitle="Estas las anuncia la Cámara Argentina de Comercio Electrónico cada año: cuando las confirmen, programalas con sus días." noPad>
                    <ul className="st-lista">{sinDia.map(filaDeFecha)}</ul>
                </Card>
            )}
        </div>
    )
}
