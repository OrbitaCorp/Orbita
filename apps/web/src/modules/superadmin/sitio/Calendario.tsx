// El calendario del sitio: lo que está programado y las fechas que vienen.
//
// Una programación es "del día tal al día cual, mostrar esta temática". Mientras
// dura reemplaza la temática del sitio y, al terminar, el sitio vuelve solo a la
// de siempre: nadie tiene que acordarse de sacar la nieve el 26 de diciembre.
//
// Solo dibuja y avisa: quién guarda, apaga o borra es Sitio.tsx.

import { CalendarClock, CalendarPlus, Pencil, Power, Trash2 } from 'lucide-react'
import type { EstadoDeProgramacion } from '@/lib/platform/api'
import { diaCorto, diasHasta, fechasSinDia, proximasFechas, rangoEnPalabras, type Dia, type FechaImportante } from '@/lib/sitio/fechas'
import { tematicaDeFabrica } from '@/lib/sitio/tematicas'
import type { Tematica } from '@/lib/sitio/tipos'
import { Card, Empty, ErrorBox, Loader, Pill, btnGhostSm, btnPrimary } from '../ui'
import { ParDeColores } from './piezas'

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

type Tono = 'green' | 'blue' | 'amber' | 'gray'
const ESTADO: Record<EstadoDeProgramacion, { texto: string; tono: Tono; orden: number }> = {
    en_curso: { texto: 'En curso', tono: 'green', orden: 0 },
    programada: { texto: 'Programada', tono: 'blue', orden: 1 },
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

const fila: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', flexWrap: 'wrap' }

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

    const filaDeProgramacion = (p: ProgramacionLista, ultima: boolean) => {
        const e = ESTADO[p.estado]
        const nota = cuando(p, hoy)
        return (
            <li key={p.id} style={{ ...fila, borderBottom: ultima ? 'none' : '1px solid var(--color-border)', opacity: p.estado === 'terminada' || p.estado === 'apagada' ? 0.72 : 1 }}>
                <ParDeColores tematica={p.tematica} size={22} />
                <div style={{ flex: 1, minWidth: 180 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>{p.nombre}</span>
                        <Pill text={e.texto} tone={e.tono} />
                    </div>
                    <div style={{ marginTop: 3, fontSize: 12.5, color: 'var(--color-muted)', lineHeight: 1.45 }}>
                        {rangoEnPalabras(p.desde, p.hasta).replace(/^./, c => c.toUpperCase())} de {p.hasta.slice(0, 4)}
                        {nota && <> · <span style={{ color: 'var(--color-body)', fontWeight: 500 }}>{nota}</span></>}
                        {p.estado === 'tapada' && <> · otra programación que empezó después se ve en su lugar</>}
                    </div>
                </div>
                {puedeEditar && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" onClick={() => onEditar(p)} className="ds-hover" style={{ ...btnGhostSm, height: 34 }}>
                            <Pencil size={13} aria-hidden="true" /> Editar
                        </button>
                        {p.estado !== 'terminada' && (
                            <button type="button" onClick={() => onAlternar(p)} className="ds-hover" style={{ ...btnGhostSm, height: 34 }} title={p.activa ? 'Deja de mostrarse, sin borrarla' : 'Vuelve a mostrarse en sus fechas'}>
                                <Power size={13} aria-hidden="true" /> {p.activa ? 'Apagar' : 'Prender'}
                            </button>
                        )}
                        <button type="button" onClick={() => onBorrar(p)} aria-label={`Borrar la programación «${p.nombre}»`} title="Borrar" className="ds-hover" style={{ ...btnGhostSm, height: 34, width: 34, padding: 0, color: 'var(--color-error)' }}>
                            <Trash2 size={14} aria-hidden="true" />
                        </button>
                    </div>
                )}
            </li>
        )
    }

    const filaDeFecha = (f: FechaImportante, ultima: boolean) => {
        const hecha = yaProgramada(f, programaciones ?? [])
        const tematica = tematicaDeFabrica(f.tematica)?.tematica
        const faltan = f.dia ? diasHasta(hoy, f.dia) : null
        const enVentana = !!f.desde && f.desde <= hoy
        return (
            <li key={f.id} style={{ ...fila, borderBottom: ultima ? 'none' : '1px solid var(--color-border)' }}>
                {/* El día, como una hoja de almanaque. */}
                <div aria-hidden="true" style={{ width: 52, flexShrink: 0, textAlign: 'center', borderRadius: 10, border: '1px solid var(--color-border)', overflow: 'hidden', background: 'var(--color-bg)' }}>
                    {f.dia ? (
                        <>
                            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', padding: '3px 0', background: 'var(--color-surface)', color: 'var(--color-muted)' }}>{diaCorto(f.dia).split(' ')[1]}</div>
                            <div style={{ fontSize: 19, fontWeight: 700, fontFamily: '"Geist Mono", monospace', color: 'var(--color-text)', padding: '4px 0 5px', lineHeight: 1 }}>{Number(f.dia.slice(8))}</div>
                        </>
                    ) : (
                        <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted)', padding: '11px 2px', lineHeight: 1.25 }}>Sin fecha fija</div>
                    )}
                </div>
                <div style={{ flex: 1, minWidth: 180 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>{f.nombre}</span>
                        {faltan !== null && (
                            <span style={{ fontSize: 12, fontWeight: 500, color: enVentana ? 'var(--color-warning)' : 'var(--color-muted)' }}>
                                {faltan === 0 ? 'Es hoy' : faltan === 1 ? 'Es mañana' : `Faltan ${faltan} días`}
                            </span>
                        )}
                    </div>
                    <div style={{ marginTop: 3, fontSize: 12.5, color: 'var(--color-muted)', lineHeight: 1.45, display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        {tematica && <ParDeColores tematica={tematica} size={14} />}
                        <span>
                            {f.desde && f.hasta
                                ? <>Temática «{tematica?.nombre ?? f.nombre}», {rangoEnPalabras(f.desde, f.hasta)} de {f.hasta.slice(0, 4)}.</>
                                : <>Temática «{tematica?.nombre ?? f.nombre}».</>}
                            {f.nota && <> {f.nota}</>}
                        </span>
                    </div>
                </div>
                {hecha
                    ? <Pill text="Ya programada" tone="green" />
                    : puedeEditar && (
                        <button type="button" onClick={() => onProgramarFecha(f)} className="ds-hover" style={{ ...btnGhostSm, height: 34 }}>
                            <CalendarClock size={14} aria-hidden="true" /> Programar
                        </button>
                    )}
            </li>
        )
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <Card
                title="Programado"
                subtitle="Mientras una está en curso, su temática es la que se ve. Al terminar, el sitio vuelve solo a la de siempre."
                noPad
                action={puedeEditar ? (
                    <button type="button" onClick={onNueva} className="ds-hover" style={{ ...btnPrimary, height: 36 }}>
                        <CalendarPlus size={15} aria-hidden="true" /> Programar una temática
                    </button>
                ) : undefined}
            >
                {error && <div style={{ padding: 16 }}><ErrorBox msg="No se pudo cargar lo programado." /></div>}
                {!error && cargando && !programaciones && <Loader />}
                {!error && programaciones && vivas.length === 0 && <Empty text="No hay nada programado. Elegí una fecha de abajo, o programá cualquier temática." />}
                {vivas.length > 0 && <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{vivas.map((p, i) => filaDeProgramacion(p, i === vivas.length - 1 && terminadas.length === 0))}</ul>}
                {terminadas.length > 0 && (
                    <details style={{ borderTop: vivas.length > 0 ? '1px solid var(--color-border)' : 'none' }}>
                        <summary className="ds-hover" style={{ padding: '12px 16px', fontSize: 12.5, fontWeight: 600, color: 'var(--color-muted)', cursor: 'pointer', listStyle: 'none' }}>
                            Ya terminaron ({terminadas.length})
                        </summary>
                        <ul style={{ listStyle: 'none', margin: 0, padding: 0, borderTop: '1px solid var(--color-border)' }}>{terminadas.map((p, i) => filaDeProgramacion(p, i === terminadas.length - 1))}</ul>
                    </details>
                )}
            </Card>

            <Card title="Fechas que vienen" subtitle="Las fechas que tienen temática de fábrica, con los días sugeridos. Al programar podés cambiar todo." noPad>
                <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{proximas.map((f, i) => filaDeFecha(f, i === proximas.length - 1))}</ul>
            </Card>

            {/* Hoy no hay ninguna: aparece sola el día que se sume una fecha sin día fijo (fechas.ts). */}
            {sinDia.length > 0 && (
                <Card title="Sin fecha fija" subtitle="Estas las anuncia la Cámara Argentina de Comercio Electrónico cada año: cuando las confirmen, programalas con sus días." noPad>
                    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{sinDia.map((f, i) => filaDeFecha(f, i === sinDia.length - 1))}</ul>
                </Card>
            )}
        </div>
    )
}
