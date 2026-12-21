import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, FileText, Mail, Trash2, X } from 'lucide-react'
import { Avatar } from '@/design-system/components/Avatar'
import { Badge } from '@/design-system/components/Badge'
import { Button } from '@/design-system/components/Button'
import { fmtMoney } from '@/lib/utils'
import type { EstadoPedido, Pedido } from '../types/pedidos.types'

// Columna de estado: 184px, no 148 — "Devolución pendiente"/"Devolución
// aprobada" (lo que reemplaza al chip normal cuando aplica) no entraba en
// el ancho pensado solo para "Confirmado"/"En preparación".
const COLS = '36px 90px 1.3fr 1.6fr 112px 120px 184px 140px 96px'

const ESTADO_COLORS: Record<string, string> = {
    pendiente:   '#F59E0B',
    confirmado:  '#10B981',
    preparacion: '#8B5CF6',
    enviado:     '#3B82F6',
    entregado:   '#94A3B8',
    cancelado:   '#EF4444',
}

// Las mismas reglas del backend (y del detalle): desde cada estado, a cuáles
// se puede pasar. Hacia adelante se puede saltear pasos; nunca hacia atrás.
// Cancelar solo antes de "En preparación" — a partir de ahí, cualquier
// problema se resuelve como devolución, no como cancelación. Entregado y
// cancelado son finales.
const PERMITIDAS: Partial<Record<EstadoPedido, EstadoPedido[]>> = {
    pendiente:   ['confirmado', 'preparacion', 'enviado', 'entregado', 'cancelado'],
    confirmado:  ['preparacion', 'enviado', 'entregado', 'cancelado'],
    preparacion: ['enviado', 'entregado'],
    enviado:     ['entregado'],
}

// Retiro en el local: sin "En preparación" ni "Enviado" — pendiente →
// confirmado → retirado (mismas reglas que TRANSICIONES_RETIRO en la API).
const PERMITIDAS_RETIRO: Partial<Record<EstadoPedido, EstadoPedido[]>> = {
    pendiente:   ['confirmado', 'entregado', 'cancelado'],
    confirmado:  ['entregado', 'cancelado'],
    preparacion: ['entregado'],
    enviado:     ['entregado'],
}
const permitidasDe = (p: Pedido) => (p.retiro ? PERMITIDAS_RETIRO : PERMITIDAS)[p.estado] ?? []

const ESTADO_LABEL: Record<EstadoPedido, string> = {
    pendiente:   'Pendiente',
    confirmado:  'Confirmado',
    preparacion: 'En preparación',
    enviado:     'Enviado',
    entregado:   'Entregado',
    cancelado:   'Cancelado',
}

// Todos los chips de estado de la tabla con el MISMO ancho, para que la
// columna quede pareja (como Tienda/Manual en el canal) en vez de que cada
// chip mida según su texto. Entra "Confirmado" con punto y flechita.
// TODOS los chips de estado con el mismo ancho — incluidos los de devolución,
// que antes quedaban sin ancho fijo y se veían más grandes que el resto
// (columna serruchada). 160 hace entrar el texto más largo ("Devolución
// pendiente") y también "En preparación" con su flechita.
const ANCHO_ESTADO = 160

// Qué mostrar en el chip de estado — antes un pedido "Entregado" con
// devolución aprobada se veía IDÉNTICO a uno sin ninguna, había que abrir
// cada uno para enterarse. Con devolución, el chip pasa a decir eso en vez
// del estado (que solo puede ser Entregado/Completado para tener una
// devolución — la regla de negocio ya lo exige, así que no se pierde
// información real, solo se prioriza lo más relevante en ese momento):
// naranja "Devolución pendiente" o verde "Devolución aprobada", mismo
// tamaño/lugar que el chip de siempre. `status` solo elige el color de
// Badge (pendiente=naranja, entregado=verde); `label` pisa el texto.
function estadoBadgeProps(p: Pedido): { status: EstadoPedido; label?: string } {
    if (p.devolucionAprobada) return { status: 'entregado', label: 'Devolución aprobada' }
    if (p.devolucionPendiente) return { status: 'pendiente', label: 'Devolución pendiente' }
    if (p.cancelacionPendiente) return { status: 'pendiente', label: 'Cancelación pedida' }
    if (p.retiro && p.estado === 'entregado') return { status: p.estado, label: 'Retirado' }
    return { status: p.estado }
}

// Qué dice el tooltip del chip de cancelación — el método que pidió el
// cliente (nota de crédito / reembolso MP) de un vistazo, sin tener que
// entrar a Cancelaciones para enterarse antes de resolverla.
function tituloCancelacion(p: Pedido): string {
    if (p.cancelacionMetodo === 'CREDIT_NOTE') return 'Cancelación pedida: el cliente eligió nota de crédito. Click para resolver.'
    if (p.cancelacionMetodo === 'REFUND') return 'Cancelación pedida: el cliente eligió reembolso por Mercado Pago. Click para resolver.'
    return 'Cancelación pedida, click para resolver.'
}

function fechaCorta(iso: string): string {
    const d = new Date(iso)
    const m = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic']
    return `${d.getDate()} ${m[d.getMonth()]} · ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`
}

const canalChip = (canal: Pedido['canal']) => (
    <span style={{
        display: 'inline-flex', alignItems: 'center', height: 22, padding: '0 9px',
        borderRadius: 9999, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
        background: canal === 'Tienda' ? 'var(--color-primary-bg)' : 'var(--color-warning-bg)',
        color:      canal === 'Tienda' ? 'var(--color-primary)'    : 'var(--color-warning)',
    }}>
        {canal}
    </span>
)

interface PedidoTableProps {
    rows:          Pedido[]
    onRowClick:    (p: Pedido) => void
    onComprobante: (p: Pedido) => void
    onEmail:       (p: Pedido) => void
    // (Fase 2 — Alex) Acciones masivas: la barra de selección le avisa al padre
    // qué pedidos están tildados. Opcionales para no romper otros usos.
    onConfirmarLote?: (ids: string[]) => void
    onEmailLote?:     (ids: string[]) => void
    // Eliminar (ocultar) pedidos del listado, de a uno o en lote. Solo llega si el rol puede gestionar pedidos.
    onEliminar?:      (p: Pedido) => void
    onEliminarLote?:  (ids: string[]) => void
    // Cambio de estado directo desde la fila, sin entrar al detalle: el chip
    // de estado se vuelve un botón con menú. Solo llega si el rol puede
    // gestionar pedidos; sin esto el chip queda como siempre, de lectura.
    onCambiarEstado?:  (p: Pedido, nuevo: EstadoPedido) => void
    cambiandoEstadoId?: string | null
    // Con una devolución o cancelación PENDIENTE, el chip lleva a Postventa a
    // resolverla (se manejan ahí — rechazo con motivo, elegir el método de
    // reembolso, etc. — no con un atajo desde la fila). Recibe el pedido
    // para poder mandar a la pestaña que corresponda (Devoluciones o
    // Cancelaciones). La devolución aprobada es final: chip fijo.
    onVerPostventa?:   (p: Pedido) => void
}

// ── Card mobile ────────────────────────────────────────────────────────────────
// Panel como app (≤768): cada pedido es una tarjeta con quién, cuánto, qué
// compró y el estado como texto de color (no pastilla). Tocar el estado abre
// el mismo menú de cambio de estado de la compu; un pedido pendiente trae
// "Confirmar" a mano. Toda la tarjeta abre el detalle.
const ESTADO_TEXTO_COLOR: Record<EstadoPedido, string> = {
    pendiente:   'var(--color-warning)',
    confirmado:  'var(--color-primary)',
    preparacion: 'var(--color-primary)',
    enviado:     'var(--color-primary)',
    entregado:   'var(--color-success)',
    cancelado:   'var(--color-error)',
}
function colorEstadoMovil(p: Pedido): string {
    if (p.devolucionAprobada) return 'var(--color-success)'
    if (p.devolucionPendiente || p.cancelacionPendiente) return 'var(--color-warning)'
    return ESTADO_TEXTO_COLOR[p.estado]
}

function PedidoCard({ p, onRowClick, onComprobante, onEmail, onEliminar, onCambiarEstado, cambiandoEstadoId, onVerPostventa, onAbrirEstado }: { p: Pedido } & Omit<PedidoTableProps, 'rows'> & { onAbrirEstado?: (p: Pedido, e: React.MouseEvent<HTMLElement>) => void }) {
    const badge = estadoBadgeProps(p)
    const textoEstado = badge.label ?? ESTADO_LABEL[badge.status as EstadoPedido]
    const colorEstado = colorEstadoMovil(p)
    const conPostventa = !!(p.devolucionAprobada || p.devolucionPendiente || p.cancelacionPendiente)
    const puedeCambiar = !!onCambiarEstado && !conPostventa && permitidasDe(p).length > 0
    const cambiando = cambiandoEstadoId === p.id
    // El paso más común a un toque: confirmar el pedido que acaba de entrar.
    const confirmarDirecto = puedeCambiar && p.estado === 'pendiente' && permitidasDe(p).includes('confirmado')
    return (
        <div className="pc-card" onClick={() => onRowClick(p)}>
            <div className="pc-top">
                <div className="pc-quien">
                    <span className="pc-nombre">{p.cliente}</span>
                    <span className="pc-sub">
                        <span className="pc-mono">#{p.numero ?? p.id}</span> · {fechaCorta(p.fecha)} · {p.canal}{p.retiro ? ' · Retiro' : ''}
                    </span>
                </div>
                <span className="pc-monto">{fmtMoney(p.monto)}</span>
            </div>

            {/* Productos — con "-" cuando no hay renglones (una celda vacía
                parecía un error de carga) */}
            <div className="pc-prods">
                {p.productos.length > 0 ? p.productos.map(x => `${x.cantidad}× ${x.nombre}`).join(' · ') : '-'}
            </div>

            <div className="pc-pie" onClick={e => e.stopPropagation()}>
                {puedeCambiar ? (
                    <button
                        type="button"
                        className="pc-estado"
                        title="Cambiar estado"
                        aria-label={`Estado: ${textoEstado}. Cambiar estado`}
                        disabled={cambiando}
                        onClick={e => { e.stopPropagation(); onAbrirEstado?.(p, e) }}
                        style={{ color: colorEstado, opacity: cambiando ? 0.55 : 1 }}
                    >
                        {textoEstado}<ChevronDown size={15} aria-hidden="true" />
                    </button>
                ) : (p.devolucionPendiente || p.cancelacionPendiente) && onVerPostventa ? (
                    <button
                        type="button"
                        className="pc-estado"
                        title={p.cancelacionPendiente ? tituloCancelacion(p) : 'Resolver en Cancelaciones y devoluciones'}
                        onClick={e => { e.stopPropagation(); onVerPostventa(p) }}
                        style={{ color: colorEstado }}
                    >
                        {textoEstado}<ChevronRight size={15} aria-hidden="true" />
                    </button>
                ) : (
                    <span className="pc-estado pc-estado--fijo" style={{ color: colorEstado }}>{textoEstado}</span>
                )}
                <div className="pc-acc">
                    <button type="button" title="Email" aria-label={`Enviar un email por el pedido #${p.numero ?? p.id}`} className="pc-ico" onClick={() => onEmail(p)}><Mail size={18} /></button>
                    <button type="button" title="Comprobante" aria-label={`Comprobante del pedido #${p.numero ?? p.id}`} className="pc-ico" onClick={() => onComprobante(p)}><FileText size={18} /></button>
                    {onEliminar && <button type="button" title="Eliminar" aria-label={`Eliminar el pedido #${p.numero}`} className="pc-ico" onClick={() => onEliminar(p)}><Trash2 size={18} /></button>}
                </div>
            </div>

            {confirmarDirecto && (
                <button type="button" className="pc-btn1" disabled={cambiando} onClick={e => { e.stopPropagation(); onCambiarEstado?.(p, 'confirmado') }}>Confirmar</button>
            )}
        </div>
    )
}

// ── Tabla + Cards ──────────────────────────────────────────────────────────────
export function PedidoTable({ rows, onRowClick, onComprobante, onEmail, onEliminar, onEliminarLote, onConfirmarLote, onEmailLote, onCambiarEstado, cambiandoEstadoId, onVerPostventa }: PedidoTableProps) {
    const [sel,     setSel]     = useState<Set<string>>(new Set())
    const [hovered, setHovered] = useState<string | null>(null)
    // El menú de estado abierto: de qué fila es y dónde dibujarlo. Va con
    // position:fixed (coordenadas del chip) porque la tabla tiene
    // overflow:hidden y un menú absoluto quedaría cortado en las filas de abajo.
    const [menuEstado, setMenuEstado] = useState<{ id: string; x: number; y: number } | null>(null)

    // Al cambiar el conjunto de filas (paginar, cambiar de pestaña, buscar o
    // recargar) la selección deja de tener sentido: se limpia. Sin esto, la
    // barra de acciones en lote operaba sobre ids que ya no están en pantalla
    // (confirmar/email sobre pedidos de la vista anterior).
    const idsKey = useMemo(() => rows.map(r => r.id).join(','), [rows])
    useEffect(() => { setSel(new Set()); setMenuEstado(null) }, [idsKey])

    // Un click en cualquier otro lado o tecla Escape cierra el menú de estado.
    useEffect(() => {
        if (!menuEstado) return
        const cerrar = () => setMenuEstado(null)
        const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuEstado(null) }
        document.addEventListener('click', cerrar)
        window.addEventListener('keydown', onKeyDown)
        return () => {
            document.removeEventListener('click', cerrar)
            window.removeEventListener('keydown', onKeyDown)
        }
    }, [menuEstado])

    const abrirMenuEstado = (p: Pedido, e: React.MouseEvent<HTMLElement>) => {
        if (menuEstado?.id === p.id) {
            setMenuEstado(null)
            return
        }
        const r = e.currentTarget.getBoundingClientRect()
        const anchoMenu = 180
        const altoEstimado = 190
        const x = Math.max(12, Math.min(r.left, window.innerWidth - anchoMenu - 12))
        const haciaArriba = (window.innerHeight - r.bottom < altoEstimado) && (r.top > altoEstimado)
        const y = haciaArriba ? Math.max(12, r.top - altoEstimado) : Math.min(r.bottom + 4, window.innerHeight - altoEstimado)
        setMenuEstado({ id: p.id, x, y })
    }

    const toggle = (id: string) => setSel(s => {
        const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n
    })

    return (
        <>
            <style>{`
                .ped-table-wrap { display: block; }
                .ped-cards-wrap { display: none; }
                /* El chip-botón de estado se aviva apenas al pasar el mouse (opción
                   elegida: flecha integrada adentro del pill, siempre visible). */
                .ped-estado-btn:hover:not(:disabled) { filter: brightness(0.96) saturate(1.35); }
                @media (max-width: 768px) {
                    .ped-table-wrap { display: none !important; }
                    .ped-cards-wrap { display: grid !important; grid-template-columns: minmax(0,1fr) !important; gap: 12px !important; }
                    /* Tarjeta de pedido del celular (ver PedidoCard). */
                    .pc-card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 16px; padding: 14px 14px 12px; display: flex; flex-direction: column; gap: 8px; cursor: pointer; min-width: 0; }
                    .pc-card:active { border-color: var(--color-border-strong); }
                    .pc-top { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }
                    .pc-quien { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
                    .pc-nombre { font-size: 16px; font-weight: 600; color: var(--color-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
                    .pc-sub { font-size: 13px; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
                    .pc-mono, .pc-monto { font-family: "Geist Mono", monospace; font-variant-numeric: tabular-nums; }
                    .pc-monto { font-size: 17px; font-weight: 600; color: var(--color-text); flex-shrink: 0; }
                    .pc-prods { font-size: 14px; line-height: 1.4; color: var(--color-body); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
                    .pc-pie { display: flex; align-items: center; gap: 8px; min-width: 0; }
                    .pc-estado { min-height: 44px; display: inline-flex; align-items: center; gap: 4px; padding: 0; border: 0; background: none; font-family: inherit; font-size: 14px; font-weight: 600; cursor: pointer; white-space: nowrap; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
                    .pc-estado--fijo { cursor: inherit; }
                    .pc-acc { margin-left: auto; display: flex; align-items: center; gap: 2px; flex-shrink: 0; }
                    .pc-btn1 { height: 48px; width: 100%; padding: 0 16px; border: 0; border-radius: 12px; background: var(--color-primary); color: var(--color-on-primary); font-family: inherit; font-size: 15px; font-weight: 600; cursor: pointer; }
                    .pc-btn1:disabled { opacity: .6; cursor: wait; }
                    .pc-menu-item { min-height: 44px; font-size: 15px !important; }
                    .pc-ico { width: 44px; height: 44px; border: 0; border-radius: 12px; background: transparent; color: var(--color-muted); display: grid; place-items: center; cursor: pointer; }
                    .pc-ico:active { background: var(--color-surface-alt); }
                }
            `}</style>

            {/* ── Barra de selección masiva (solo desktop) ── */}
            {sel.size > 0 && (
                <div className="ped-table-wrap" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', background: 'var(--color-primary-bg)', border: '1px solid var(--color-border)', borderRadius: 10, marginBottom: 8 }}>
                    <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-primary)', fontFamily: '"Geist Mono", monospace' }}>{sel.size} seleccionados</span>
                    <div style={{ flex: 1 }} />
                    {onConfirmarLote && <Button variant="outline" size="sm" onClick={() => { onConfirmarLote([...sel]); setSel(new Set()) }}>Confirmar</Button>}
                    {onEmailLote && <Button variant="outline" size="sm" onClick={() => onEmailLote([...sel])}>Email masivo</Button>}
                    {onEliminarLote && <Button variant="outline" size="sm" onClick={() => { onEliminarLote([...sel]); setSel(new Set()) }}>Eliminar</Button>}
                    <button className="ds-hover" onClick={() => setSel(new Set())} style={{ width: 28, height: 28, borderRadius: 6, border: 'none', background: 'transparent', color: 'var(--color-muted)', cursor: 'pointer', display: 'grid', placeItems: 'center' }}>
                        <X size={14} strokeWidth={1.8} />
                    </button>
                </div>
            )}

            {/* ── DESKTOP: tabla ── */}
            <div className="ped-table-wrap" style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 12, overflow: 'hidden' }}>
                {/* Encabezado */}
                <div style={{ display: 'grid', gridTemplateColumns: COLS, columnGap: 16, alignItems: 'center', padding: '0 16px', height: 44, background: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)', fontSize: 11, fontWeight: 600, color: 'var(--color-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    <input
                        type="checkbox"
                        checked={sel.size === rows.length && rows.length > 0}
                        onChange={() => setSel(sel.size === rows.length ? new Set() : new Set(rows.map(r => r.id)))}
                        style={{ width: 15, height: 15, accentColor: 'var(--color-primary)' }}
                    />
                    <span># Pedido</span><span>Cliente</span><span>Productos</span><span>Canal</span><span>Monto</span><span>Estado</span><span>Fecha</span>
                    <span style={{ textAlign: 'right' }}>Acciones</span>
                </div>

                {/* Filas */}
                {rows.map((p, i) => {
                    const s = sel.has(p.id)
                    return (
                        <div
                            key={p.id}
                            onClick={() => onRowClick(p)}
                            onMouseEnter={() => setHovered(p.id)}
                            onMouseLeave={() => setHovered(null)}
                            style={{
                                display: 'grid', gridTemplateColumns: COLS, columnGap: 16, alignItems: 'center',
                                padding: '0 16px', height: 52,
                                borderBottom: i < rows.length - 1 ? '1px solid var(--color-border)' : 'none',
                                background: s ? 'var(--color-primary-bg)' : hovered === p.id ? 'var(--color-surface)' : 'transparent',
                                cursor: 'pointer', transition: 'background 150ms',
                            }}
                        >
                            <input type="checkbox" checked={s} onClick={e => e.stopPropagation()} onChange={() => toggle(p.id)} style={{ width: 15, height: 15, accentColor: 'var(--color-primary)' }} />
                            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace' }}>#{p.numero ?? p.id}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                                <Avatar name={p.cliente} size={26} />
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.cliente}</div>
                                    <div style={{ fontSize: 11, color: 'var(--color-subtle)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.email}</div>
                                </div>
                            </div>
                            <span style={{ fontSize: 12, color: 'var(--color-body)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {p.productos.length > 0 ? p.productos.map(x => `${x.cantidad}× ${x.nombre}`).join(' · ') : '-'}
                            </span>
                            {canalChip(p.canal)}
                            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace' }}>{fmtMoney(p.monto)}</span>
                            {/* Con una devolución o cancelación encima (aprobada o pendiente),
                                el chip deja de ser botón: la plata ya se devolvió (o está por
                                resolverse en Postventa) — ofrecer "En preparación/Enviado/
                                Entregado" ahí no tiene sentido y confundía. */}
                            {onCambiarEstado && !p.devolucionAprobada && !p.devolucionPendiente && !p.cancelacionPendiente && permitidasDe(p).length > 0 ? (
                                /* El chip de estado como botón: abre el menú con los saltos
                                   válidos, sin tener que entrar al detalle del pedido. */
                                <div onClick={e => e.stopPropagation()} style={{ minWidth: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                    <button
                                        className="ped-estado-btn"
                                        title="Cambiar estado"
                                        disabled={cambiandoEstadoId === p.id}
                                        onClick={e => abrirMenuEstado(p, e)}
                                        style={{ display: 'inline-flex', alignItems: 'center', background: 'none', border: 'none', padding: 0, cursor: cambiandoEstadoId === p.id ? 'wait' : 'pointer', fontFamily: 'inherit', opacity: cambiandoEstadoId === p.id ? 0.55 : 1, transition: 'filter 150ms' }}
                                    >
                                        <Badge {...estadoBadgeProps(p)} size="sm" caret width={ANCHO_ESTADO} />
                                    </button>
                                </div>
                            ) : (
                                (p.devolucionPendiente || p.cancelacionPendiente) && onVerPostventa ? (
                                    /* Devolución o cancelación pendiente: el chip lleva a
                                       Postventa a resolverla (aprobar, o rechazar con su
                                       motivo) — a la pestaña que corresponda. */
                                    /* Mismo hover que el chip-botón de estado: el velo de
                                       ds-hover no se vería debajo del Badge opaco. */
                                    <button
                                        className="ped-estado-btn"
                                        title={p.cancelacionPendiente ? tituloCancelacion(p) : 'Resolver en Cancelaciones y devoluciones'}
                                        onClick={e => { e.stopPropagation(); onVerPostventa(p) }}
                                        style={{ display: 'inline-flex', alignItems: 'center', background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit' }}
                                    >
                                        <Badge {...estadoBadgeProps(p)} size="sm" caret width={ANCHO_ESTADO} />
                                    </button>
                                ) : (
                                /* Sin permiso, estado final o devolución aprobada: mismo
                                   ancho fijo SIEMPRE, así la columna queda pareja. */
                                <span>
                                    <Badge {...estadoBadgeProps(p)} size="sm" width={ANCHO_ESTADO} />
                                </span>
                                )
                            )}
                            <span style={{ fontSize: 11, color: 'var(--color-muted)', fontFamily: '"Geist Mono", monospace' }}>{fechaCorta(p.fecha)}</span>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 2 }} onClick={e => e.stopPropagation()}>
                                <button title="Comprobante" className="ds-hover" onClick={() => onComprobante(p)} style={iconBtn}><FileText size={15} /></button>
                                <button title="Email"        className="ds-hover" onClick={() => onEmail(p)}        style={iconBtn}><Mail size={15} /></button>
                                {onEliminar && <button title="Eliminar" aria-label={`Eliminar el pedido #${p.numero}`} className="ds-hover" onClick={() => onEliminar(p)} style={iconBtn}><Trash2 size={15} /></button>}
                            </div>
                        </div>
                    )
                })}
            </div>

            {/* ── MOBILE: cards 2 columnas ── */}
            <div className="ped-cards-wrap" style={{ gridTemplateColumns: 'repeat(2,1fr)', gap: 10 }}>
                {rows.map(p => (
                    <PedidoCard
                        key={p.id} p={p}
                        onRowClick={onRowClick}
                        onComprobante={onComprobante}
                        onEmail={onEmail}
                        onEliminar={onEliminar}
                        onCambiarEstado={onCambiarEstado}
                        cambiandoEstadoId={cambiandoEstadoId}
                        onVerPostventa={onVerPostventa}
                        onAbrirEstado={abrirMenuEstado}
                    />
                ))}
            </div>

            {/* ── Menú flotante de estado (compartido desktop y mobile, posicionado sin desbordar) ── */}
            {menuEstado && (() => {
                const pedidoSel = rows.find(r => r.id === menuEstado.id)
                if (!pedidoSel) return null
                const permitidas = permitidasDe(pedidoSel)
                return (
                    <>
                        <div
                            onClick={() => setMenuEstado(null)}
                            style={{ position: 'fixed', inset: 0, zIndex: 399 }}
                            aria-hidden="true"
                        />
                        <div
                            style={{
                                position: 'fixed',
                                left: menuEstado.x,
                                top: menuEstado.y,
                                zIndex: 400,
                                minWidth: 176,
                                maxWidth: 'calc(100vw - 24px)',
                                background: 'var(--color-bg)',
                                border: '1px solid var(--color-border)',
                                borderRadius: 10,
                                boxShadow: '0 8px 24px rgba(15,23,42,.14)',
                                overflow: 'hidden',
                            }}
                        >
                            {permitidas.filter(x => x !== 'cancelado').map(x => (
                                <button key={x} className="ds-hover pc-menu-item" onClick={() => { setMenuEstado(null); onCambiarEstado?.(pedidoSel, x) }} style={menuItem}>
                                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: ESTADO_COLORS[x], flexShrink: 0 }} />
                                    {pedidoSel.retiro && x === 'entregado' ? 'Retirado' : ESTADO_LABEL[x]}
                                </button>
                            ))}
                            {permitidas.includes('cancelado') && (
                                <button className="ds-hover pc-menu-item" onClick={() => { setMenuEstado(null); onCambiarEstado?.(pedidoSel, 'cancelado') }} style={{ ...menuItem, color: 'var(--color-error)', borderTop: '1px solid var(--color-border)' }}>
                                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: ESTADO_COLORS.cancelado, flexShrink: 0 }} />
                                    Cancelar pedido
                                </button>
                            )}
                        </div>
                    </>
                )
            })()}
        </>
    )
}

const iconBtn: React.CSSProperties = {
    width: 28, height: 28, borderRadius: 6, border: 'none', background: 'transparent',
    color: 'var(--color-muted)', cursor: 'pointer', display: 'grid', placeItems: 'center',
}

const menuItem: React.CSSProperties = {
    width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px',
    border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit',
    fontSize: 13, color: 'var(--color-text)', textAlign: 'left',
}
