// src/modules/ventas/panel/clientes/ClienteDetalle.tsx — Vista 10
// Perfil de un cliente: KPIs, pestañas (pedidos/notas/info/actividad), acciones.
//
// (Fase 3 — Ale, 01/08) Antes era 100% maqueta. Ahora todo sale de
// GET /customers/:id: los KPIs calculados al leer, los pedidos con acceso al
// detalle, la info completa (con las direcciones guardadas) y la actividad
// real — registro, compras y los emails que le mandamos (email_logs).
//
// Dos decisiones del contrato que esta pantalla respeta:
// - Las notas internas quedaron FUERA de V1 (sin tabla ni endpoint): la
//   pestaña lo dice tal cual, en vez de mostrar notas de mentira.
// - "Segmento" y "tags" no existen en la base: el badge es la misma etiqueta
//   derivada de los números que ya usa la lista, y las tags se fueron.

import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, Mail, Plus, TrendingUp, Eye, Banknote, ShoppingBag, BarChart3, Clock, MapPin, StickyNote, Phone } from 'lucide-react'
import { Card } from '@/design-system/components/Card'
import { Badge } from '@/design-system/components/Badge'
import { Button } from '@/design-system/components/Button'
import { Avatar } from '@/design-system/components/Avatar'
import { Skeleton, SkeletonChip, SkeletonCircle, SkeletonKpis, SkeletonText } from '@/design-system/components/Skeleton'
import { fmtMoney } from '@/lib/utils'
import { StatCard } from '../_shared/StatCard'
import { ModalEmail } from '../pedidos/components/ModalEmail'
import { ApiError, getCustomer, sendCustomersEmail, type ApiCustomerDetail, type ApiOrderStatus } from '@/lib/api'
import type { EstadoPedido } from '../pedidos/types/pedidos.types'
import { Volver } from '../_shared/Volver'

type TabKey = 'pedidos' | 'notas' | 'info' | 'actividad'

// Misma traducción de estados que usa la lista.
const ESTADO_UI: Record<ApiOrderStatus, EstadoPedido> = {
    PENDING: 'pendiente', CONFIRMED: 'confirmado', PREPARING: 'preparacion',
    SHIPPED: 'enviado', DELIVERED: 'entregado', COMPLETED: 'entregado', CANCELLED: 'cancelado',
}

// En el celular el estado del pedido va como texto de color (sin pastilla).
const ESTADO_TXT: Record<ApiOrderStatus, [string, string]> = {
    PENDING:   ['Pendiente', 'var(--color-warning)'],
    CONFIRMED: ['Confirmado', 'var(--color-primary)'],
    PREPARING: ['En preparación', 'var(--color-primary)'],
    SHIPPED:   ['Enviado', 'var(--color-primary)'],
    DELIVERED: ['Entregado', 'var(--color-success)'],
    COMPLETED: ['Entregado', 'var(--color-success)'],
    CANCELLED: ['Cancelado', 'var(--color-error)'],
}

function iniciales(nombre: string): string {
    return nombre.trim().split(/\s+/).slice(0, 2).map(p => p[0] ?? '').join('').toUpperCase()
}

// (Los segmentos VIP/recurrente/nuevo/inactivo quedaron fuera de V1 — el
// badge derivado se quitó del perfil para no mostrar una función que no existe.)

function relTime(iso: string | null): string {
    if (!iso) return 'Sin compras'
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
    if (days <= 0) return 'Hoy'
    if (days === 1) return 'Ayer'
    if (days < 30) return `Hace ${days} días`
    const meses = Math.floor(days / 30)
    return `Hace ${meses} ${meses === 1 ? 'mes' : 'meses'}`
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
function fechaCorta(iso: string) {
    const d = new Date(iso)
    return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() : ''}`.trim()
}

interface ClienteDetalleProps {
    id:         string
    onVolver:   () => void
    irPedido:   (id: string) => void
    irNuevo:    () => void
    irReportes: () => void
}

export default function ClienteDetalle({ id, onVolver, irPedido, irNuevo, irReportes }: ClienteDetalleProps) {
    const [datos, setDatos]           = useState<ApiCustomerDetail | null>(null)
    const [cargando, setCargando]     = useState(true)
    const [errorCarga, setErrorCarga] = useState<string | null>(null)
    const [reintento, setReintento]   = useState(0)
    const [tab, setTab]               = useState<TabKey>('pedidos')
    const [emailOpen, setEmailOpen]   = useState(false)

    useEffect(() => {
        let cancelado = false
        setCargando(true)
        // Sin esto, al pasar de un cliente a otro se seguía viendo el nombre,
        // los KPIs y los pedidos del anterior hasta que llegaba el fetch (el
        // componente no se remonta: cambia la prop id, nada más).
        setDatos(null)
        getCustomer(id)
            .then(r => {
                if (cancelado) return
                // Guardia de forma: si el backend responde con otra forma (versión
                // vieja o a medio desplegar), mejor el cartel con "Reintentar" que
                // una pantalla rota a mitad de render.
                if (!r || !r.orders || !r.emails) {
                    throw new ApiError(0, 'La respuesta del servidor llegó incompleta. Reintentá en un momento.')
                }
                setDatos(r); setErrorCarga(null)
            })
            .catch(e => { if (!cancelado) setErrorCarga(e instanceof ApiError ? e.message : 'No se pudo cargar el cliente') })
            .finally(() => { if (!cancelado) setCargando(false) })
        return () => { cancelado = true }
    }, [id, reintento])

    // La línea de tiempo real: registro + cada pedido + cada email enviado,
    // todo mezclado y ordenado del más nuevo al más viejo.
    const actividad = useMemo(() => {
        if (!datos) return []
        const eventos: { fecha: string; color: string; texto: string; detalle?: string }[] = [
            ...datos.orders.map(o => ({
                fecha: o.createdAt,
                color: o.status === 'CANCELLED' ? 'var(--color-error)' : 'var(--color-primary)',
                texto: o.status === 'CANCELLED' ? `Canceló el pedido #${o.orderNumber}` : `Realizó el pedido #${o.orderNumber}`,
                // Con QUÉ compró, no solo el monto: "$10.000 — 1× Remera Oversize · S".
                detalle: [
                    fmtMoney(o.total),
                    o.items && o.items.length > 0
                        ? o.items.map(it => `${it.quantity}× ${it.productName}${it.variantLabel ? ` · ${it.variantLabel}` : ''}`).join(' · ')
                        : null,
                ].filter(Boolean).join(' · '),
            })),
            ...datos.emails.map(e => ({
                fecha: e.createdAt,
                color: e.status === 'FAILED' ? 'var(--color-error)' : 'var(--color-success)',
                texto: e.status === 'FAILED' ? `Falló el envío de "${e.subject}"` : `Le enviamos "${e.subject}"`,
                detalle: e.status === 'SIMULATED' ? 'simulado (sin mail configurado)' : undefined,
            })),
            { fecha: datos.createdAt, color: 'var(--color-success)', texto: 'Se registró como cliente' },
        ]
        return eventos.sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
    }, [datos])

    // ── Cargando / error ──
    if (cargando && !datos) {
        // Carga por skeleton, como en Descuentos: la silueta de la pantalla
        // (header + 4 KPIs + tarjetas) en gris mientras llega el dato.
        return (
            <div className="clidet-page" style={pageWrap}>
                <style>{CSS_DET}</style>
                {/* Migas */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                    <SkeletonText width={38} height={11} />
                    <SkeletonText width={110} height={11} delay={40} />
                </div>
                {/* Encabezado: avatar, nombre, segmento y contacto */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
                    <SkeletonCircle size={56} delay={60} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <SkeletonText width={190} height={22} delay={90} />
                            <SkeletonChip width={72} delay={120} />
                        </div>
                        <SkeletonText width={260} height={12} delay={150} />
                    </div>
                </div>
                {/* Las cuatro métricas */}
                <div className="clidet-kpis" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12, marginBottom: 20 }}>
                    <SkeletonKpis cantidad={4} />
                </div>
                {/* Pestañas + barra lateral */}
                <div className="clidet-cols" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 280px', gap: 16, alignItems: 'start' }}>
                    <div style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 12, overflow: 'hidden' }}>
                        <div style={{ display: 'flex', gap: 22, padding: '14px 20px', borderBottom: '1px solid var(--color-border)' }}>
                            {[62, 48, 40, 74].map((w, i) => <SkeletonText key={i} width={w} height={12} delay={200 + i * 50} />)}
                        </div>
                        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 18 }}>
                            {Array.from({ length: 4 }).map((_, i) => (
                                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                                    <SkeletonText width={54} height={12} delay={400 + i * 90} />
                                    <SkeletonText width={64} height={10} delay={400 + i * 90 + 30} />
                                    <SkeletonChip width={84} delay={400 + i * 90 + 60} />
                                    <span style={{ flex: 1 }} />
                                    <SkeletonText width={70} height={12} delay={400 + i * 90 + 90} />
                                </div>
                            ))}
                        </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                        <div style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 12, padding: 16 }}>
                            <SkeletonText width={110} height={12} delay={300} style={{ marginBottom: 14 }} />
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {[0, 1, 2].map(i => <Skeleton key={i} height={36} radius={8} delay={340 + i * 60} />)}
                            </div>
                        </div>
                        <div style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 12, padding: 16 }}>
                            <SkeletonText width={88} height={12} delay={520} style={{ marginBottom: 12 }} />
                            <SkeletonText width="90%" height={10} delay={560} style={{ marginBottom: 7 }} />
                            <SkeletonText width="64%" height={10} delay={600} />
                        </div>
                    </div>
                </div>
            </div>
        )
    }
    if (errorCarga || !datos) {
        return (
            <div style={pageWrap}>
                <div style={{ border: '1px dashed var(--color-error)', borderRadius: 12, padding: '32px 16px', textAlign: 'center' }}>
                    <div style={{ fontSize: 13, color: 'var(--color-error)', marginBottom: 12 }}>{errorCarga ?? 'No se pudo cargar el cliente'}</div>
                    <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                        <Button variant="outline" size="sm" onClick={onVolver}>← Volver a la lista</Button>
                        <Button variant="primary" size="sm" onClick={() => setReintento(n => n + 1)}>Reintentar</Button>
                    </div>
                </div>
            </div>
        )
    }

    const c = datos
    const nombre = `${c.firstName}${c.lastName ? ' ' + c.lastName : ''}`
    const contacto = [c.email, c.phone].filter(Boolean).join(' · ') || 'Sin datos de contacto'

    const filasInfo: [string, string][] = [
        ['Nombre', nombre],
        ['Email', c.email ?? 'Sin email'],
        ['Teléfono', c.phone ?? 'Sin teléfono'],
        ['Cuenta', c.hasAccount ? 'Con cuenta en la tienda online' : 'Creado desde el panel (sin cuenta)'],
        ['Cliente desde', fechaCorta(c.createdAt)],
    ]

    return (
        <div className="clidet-page" style={pageWrap}>
            <style>{CSS_DET}</style>

            <div className="clidet-compu">
            <Volver a="Clientes" onClick={onVolver} />

            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <Avatar name={nombre} size={56} />
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <h1 style={{ fontSize: 26, fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>{nombre}</h1>
                        </div>
                        <div style={{ fontSize: 13, color: 'var(--color-muted)', fontFamily: '"Geist Mono", monospace', marginTop: 2 }}>{contacto}</div>
                    </div>
                </div>
                <Button variant="outline" icon={<Mail size={15} />} onClick={() => setEmailOpen(true)}>Email</Button>
            </div>

            {/* KPIs reales (calculados por el backend al leer) */}
            <div className="clidet-kpis" style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12, marginBottom: 20 }}>
                <StatCard label="Total gastado" value={fmtMoney(c.totalSpent)} icon={Banknote} accent="#3B82F6" />
                <StatCard label="Pedidos" value={c.orderCount} icon={ShoppingBag} accent="#10B981" />
                <StatCard label="Ticket prom" value={fmtMoney(c.avgTicket)} icon={BarChart3} accent="#8B5CF6" />
                <StatCard label="Última compra" value={relTime(c.lastOrderAt)} icon={Clock} accent="#F59E0B" />
            </div>

            <div className="clidet-cols" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 280px', gap: 16, alignItems: 'start' }}>
                {/* Pestañas */}
                <Card padding="md" style={{ padding: 0 }}>
                    <div role="tablist" aria-label="Secciones del cliente" style={{ display: 'flex', gap: 4, padding: '0 20px', borderBottom: '1px solid var(--color-border)' }}>
                        {([['pedidos', 'Pedidos'], ['notas', 'Notas'], ['info', 'Info'], ['actividad', 'Actividad']] as [TabKey, string][]).map(([k, l]) => {
                            const a = tab === k
                            return (
                                <button key={k} onClick={() => setTab(k)} className="ds-hover clidet-tab" role="tab" aria-selected={a} style={{ padding: '12px 4px', minHeight: 44, marginRight: 16, border: 'none', background: 'transparent', color: a ? 'var(--color-primary)' : 'var(--color-muted)', fontSize: 13.5, fontWeight: a ? 600 : 500, fontFamily: 'inherit', borderBottom: `2px solid ${a ? 'var(--color-primary)' : 'transparent'}`, marginBottom: -1, transition: 'color 150ms, border-color 150ms', borderRadius: '6px 6px 0 0' }}>{l}</button>
                            )
                        })}
                    </div>
                    <div style={{ padding: 20 }}>
                        {/* ── Pedidos reales, con acceso al detalle ── */}
                        {tab === 'pedidos' && (c.orders.length === 0 ? (
                            <div style={{ padding: '20px 0', textAlign: 'center', fontSize: 13, color: 'var(--color-muted)' }}>Todavía no tiene pedidos.</div>
                        ) : c.orders.map((o, i) => (
                            /* Con QUÉ compró en cada fila — antes solo se veía estado y
                               monto, y el chip estirado ocupaba toda la columna del medio. */
                            <div key={o.id} className="clidet-pedrow" style={{ display: 'grid', gridTemplateColumns: '70px 90px minmax(0,1fr) auto auto auto', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: i < c.orders.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
                                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-primary)', fontFamily: '"Geist Mono", monospace' }}>#{o.orderNumber}</span>
                                <span style={{ fontSize: 12, color: 'var(--color-muted)', fontFamily: '"Geist Mono", monospace' }}>{fechaCorta(o.createdAt)}</span>
                                <span style={{ fontSize: 12.5, color: 'var(--color-body)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {o.items && o.items.length > 0
                                        ? o.items.map(it => `${it.quantity}× ${it.productName}${it.variantLabel ? ` · ${it.variantLabel}` : ''}`).join(' · ')
                                        : '-'}
                                </span>
                                <Badge status={ESTADO_UI[o.status]} size="sm" />
                                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace' }}>{fmtMoney(o.total)}</span>
                                <button onClick={() => irPedido(o.id)} aria-label={`Ver pedido #${o.orderNumber}`} className="clidet-iconbtn" style={iconBtn}><Eye size={15} /></button>
                            </div>
                        )))}

                        {/* ── Notas: fuera de V1 por contrato — se dice, no se inventa ── */}
                        {tab === 'notas' && (
                            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '8px 0' }}>
                                <div style={{ width: 34, height: 34, borderRadius: 8, background: 'var(--color-surface-alt)', color: 'var(--color-muted)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                                    <StickyNote size={16} />
                                </div>
                                <div>
                                    <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)', marginBottom: 4 }}>Las notas internas llegan más adelante</div>
                                    <div style={{ fontSize: 13, color: 'var(--color-muted)', lineHeight: 1.6 }}>
                                        Todavía no se guardan en el sistema (quedaron fuera de esta versión).
                                        Cuando estén, el equipo va a poder dejar acá comentarios como
                                        «paga siempre por transferencia» o «prefiere envíos a la mañana».
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ── Info completa ── */}
                        {tab === 'info' && filasInfo.map(([k, v], i) => (
                            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, padding: '12px 0', borderBottom: i < filasInfo.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
                                <span style={{ fontSize: 13, color: 'var(--color-muted)', flexShrink: 0 }}>{k}</span>
                                <span style={{ fontSize: 13, color: 'var(--color-text)', textAlign: 'right', fontFamily: /Email|Teléfono|desde/.test(k) ? '"Geist Mono", monospace' : 'inherit' }}>{v}</span>
                            </div>
                        ))}

                        {/* ── Actividad real ── */}
                        {tab === 'actividad' && (actividad.length === 0 ? (
                            <div style={{ padding: '20px 0', textAlign: 'center', fontSize: 13, color: 'var(--color-muted)' }}>Sin actividad todavía.</div>
                        ) : actividad.map((ev, i) => (
                            <div key={i} style={{ display: 'flex', gap: 12, paddingBottom: i < actividad.length - 1 ? 16 : 0 }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: ev.color, marginTop: 3, flexShrink: 0 }} />
                                    {i < actividad.length - 1 && <span style={{ width: 2, flex: 1, background: 'var(--color-border)', marginTop: 4 }} />}
                                </div>
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ fontSize: 13, color: 'var(--color-text)' }}>
                                        {ev.texto}
                                        {ev.detalle && <span style={{ color: 'var(--color-muted)' }}> · {ev.detalle}</span>}
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--color-muted)', fontFamily: '"Geist Mono", monospace', marginTop: 2 }}>{fechaCorta(ev.fecha)}</div>
                                </div>
                            </div>
                        )))}
                    </div>
                </Card>

                {/* Sidebar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <Card>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', marginBottom: 12 }}>Acciones rápidas</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <Button variant="primary" icon={<Plus size={15} />} onClick={irNuevo} style={{ justifyContent: 'center' }}>Nuevo pedido</Button>
                            <Button variant="outline" icon={<Mail size={15} />} onClick={() => setEmailOpen(true)} style={{ justifyContent: 'center' }}>Enviar email</Button>
                            <Button variant="outline" icon={<TrendingUp size={15} />} onClick={irReportes} style={{ justifyContent: 'center' }}>Ver en reportes</Button>
                        </div>
                    </Card>
                    <Card>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', marginBottom: 12 }}>Direcciones</div>
                        {c.addresses.length === 0 ? (
                            <div style={{ fontSize: 12.5, color: 'var(--color-muted)', lineHeight: 1.5 }}>
                                Sin direcciones guardadas — se cargan solas cuando el cliente compra online con envío.
                            </div>
                        ) : c.addresses.map((a, i) => (
                            <div key={a.id} style={{ display: 'flex', gap: 10, padding: '8px 0', borderBottom: i < c.addresses.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
                                <MapPin size={15} style={{ color: 'var(--color-muted)', flexShrink: 0, marginTop: 2 }} />
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ fontSize: 13, color: 'var(--color-text)' }}>
                                        {a.street}{a.floor ? `, ${a.floor}` : ''}
                                        {a.isDefault && <span style={{ marginLeft: 6, fontSize: 10.5, fontWeight: 600, color: 'var(--color-primary)', background: 'var(--color-primary-bg)', borderRadius: 9999, padding: '1px 7px' }}>Predeterminada</span>}
                                    </div>
                                    <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>{a.city}{a.zip ? ` (${a.zip})` : ''}{a.alias ? ` · ${a.alias}` : ''}</div>
                                </div>
                            </div>
                        ))}
                    </Card>
                </div>
            </div>

            </div>

            {/* ── Celular: ficha apilada ── */}
            <div className="clidet-movil">
                <div className="cdm-cab">
                    <span className="cdm-av" aria-hidden="true">{iniciales(nombre)}</span>
                    <h2 className="cdm-nombre">{nombre}</h2>
                    <p className="cdm-sub">{c.hasAccount ? 'Con cuenta en la tienda' : 'Creado desde el panel'} · cliente desde el {fechaCorta(c.createdAt)}</p>
                </div>

                <div className="cdm-acciones">
                    {c.phone && (
                        <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`} className="cdm-accion"><Phone size={20} strokeWidth={1.8} aria-hidden="true" />Llamar</a>
                    )}
                    <button type="button" className="cdm-accion" onClick={() => setEmailOpen(true)}><Mail size={20} strokeWidth={1.8} aria-hidden="true" />Email</button>
                </div>

                <section className="cdm-kpis" aria-label="Números">
                    <div className="cdm-kpi"><span className="cdm-kl">Total gastado</span><span className="cdm-kv cdm-mono">{fmtMoney(c.totalSpent)}</span></div>
                    <div className="cdm-kpi"><span className="cdm-kl">Pedidos</span><span className="cdm-kv cdm-mono">{c.orderCount}</span></div>
                    <div className="cdm-kpi"><span className="cdm-kl">Ticket prom</span><span className="cdm-kv cdm-mono">{fmtMoney(c.avgTicket)}</span></div>
                    <div className="cdm-kpi"><span className="cdm-kl">Última compra</span><span className="cdm-kv">{relTime(c.lastOrderAt)}</span></div>
                </section>

                <section className="cdm-grupo">
                    <h3 className="cdm-gt">Pedidos</h3>
                    <div className="cdm-lista">
                        {c.orders.length === 0 ? (
                            <p className="cdm-vacio">Todavía no tiene pedidos.</p>
                        ) : c.orders.map(o => {
                            const [estado, color] = ESTADO_TXT[o.status] ?? [o.status, 'var(--color-muted)']
                            return (
                                <button key={o.id} type="button" className="cdm-fila" style={{ minHeight: 76 }} onClick={() => irPedido(o.id)} aria-label={`Ver pedido #${o.orderNumber}`}>
                                    <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                                        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                                            <span className="cdm-mono" style={{ fontSize: 15, fontWeight: 600 }}>#{o.orderNumber}</span>
                                            <span style={{ fontSize: 13, color: 'var(--color-muted)' }}>{fechaCorta(o.createdAt)}</span>
                                            <span style={{ fontSize: 13, fontWeight: 500, color }}>{estado}</span>
                                        </span>
                                        {o.items && o.items.length > 0 && (
                                            <span style={{ fontSize: 13, color: 'var(--color-body)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {o.items.map(it => `${it.quantity}× ${it.productName}${it.variantLabel ? ` · ${it.variantLabel}` : ''}`).join(' · ')}
                                            </span>
                                        )}
                                    </span>
                                    <span className="cdm-mono" style={{ flex: 'none', fontSize: 15, fontWeight: 600 }}>{fmtMoney(o.total)}</span>
                                    <ChevronRight size={18} strokeWidth={1.8} className="cdm-chev" aria-hidden="true" />
                                </button>
                            )
                        })}
                    </div>
                </section>

                <section className="cdm-grupo">
                    <h3 className="cdm-gt">Info</h3>
                    <div className="cdm-lista">
                        {filasInfo.slice(1).map(([k, v]) => (
                            <div key={k} className="cdm-fila cdm-dato">
                                <span>{k}</span>
                                <span className={/Email|Teléfono|desde/.test(k) ? 'cdm-mono' : undefined}>{v}</span>
                            </div>
                        ))}
                    </div>
                </section>

                <section className="cdm-grupo">
                    <h3 className="cdm-gt">Direcciones</h3>
                    <div className="cdm-lista">
                        {c.addresses.length === 0 ? (
                            <p className="cdm-vacio">Sin direcciones guardadas — se cargan solas cuando el cliente compra online con envío.</p>
                        ) : c.addresses.map(a => (
                            <div key={a.id} className="cdm-fila" style={{ alignItems: 'flex-start', padding: '14px 12px 14px 14px' }}>
                                <MapPin size={20} strokeWidth={1.8} style={{ color: 'var(--color-body)', flex: 'none' }} aria-hidden="true" />
                                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                                    <span>{a.street}{a.floor ? `, ${a.floor}` : ''}</span>
                                    <span style={{ fontSize: 13, color: 'var(--color-muted)' }}>
                                        {a.city}{a.zip ? ` (${a.zip})` : ''}{a.alias ? ` · ${a.alias}` : ''}{a.isDefault ? ' · Predeterminada' : ''}
                                    </span>
                                </span>
                            </div>
                        ))}
                    </div>
                </section>

                <section className="cdm-grupo">
                    <h3 className="cdm-gt">Actividad</h3>
                    {actividad.length === 0 ? (
                        <div className="cdm-lista"><p className="cdm-vacio">Sin actividad todavía.</p></div>
                    ) : (
                        <ol style={{ margin: 0, padding: '14px 16px', listStyle: 'none', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
                            {actividad.map((ev, i) => (
                                <li key={i} style={{ display: 'flex', gap: 12 }}>
                                    <span aria-hidden="true" style={{ width: 8, height: 8, marginTop: 6, flex: 'none', borderRadius: '50%', background: ev.color }} />
                                    <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                                        <span style={{ fontSize: 14, color: 'var(--color-text)', overflowWrap: 'anywhere' }}>{ev.texto}</span>
                                        <span style={{ fontSize: 13, color: 'var(--color-muted)', overflowWrap: 'anywhere' }}>
                                            {fechaCorta(ev.fecha)}{ev.detalle ? ` · ${ev.detalle}` : ''}
                                        </span>
                                    </span>
                                </li>
                            ))}
                        </ol>
                    )}
                </section>

                <div className="cdm-lista">
                    <button type="button" className="cdm-fila" onClick={irReportes}>
                        <BarChart3 size={20} strokeWidth={1.8} style={{ color: 'var(--color-body)', flex: 'none' }} aria-hidden="true" />
                        <span style={{ flex: 1 }}>Ver en reportes</span>
                        <ChevronRight size={18} strokeWidth={1.8} className="cdm-chev" aria-hidden="true" />
                    </button>
                </div>

                <div className="cdm-pie">
                    <button type="button" onClick={irNuevo}><Plus size={20} strokeWidth={2.2} aria-hidden="true" />Nuevo pedido</button>
                </div>
            </div>

            {/* Email real: reusa el endpoint del envío a clientes */}
            <ModalEmail
                isOpen={emailOpen}
                onClose={() => setEmailOpen(false)}
                cliente={{ nombre, email: c.email ?? '' }}
                onEnviar={async (a, b) => {
                    const r = await sendCustomersEmail([c.id], a, b)
                    if (!r.sent) throw new Error('El proveedor de email rechazó el envío. Probá de nuevo en un rato.')
                }}
            />
        </div>
    )
}

const CSS_DET = `
                .clidet-linkbtn:hover  { color: var(--color-primary); }
                .clidet-iconbtn:hover  { background: var(--color-surface-alt); color: var(--color-text); }
                .clidet-linkbtn:focus-visible, .clidet-iconbtn:focus-visible, .clidet-tab:focus-visible {
                    outline: 2px solid var(--color-primary);
                    outline-offset: 2px;
                }
                @media (max-width: 900px) {
                    .clidet-page  { padding: 16px 14px 48px !important; }
                    .clidet-kpis  { grid-template-columns: repeat(2,1fr) !important; }
                    .clidet-cols  { grid-template-columns: minmax(0,1fr) !important; }
                }
                .clidet-movil { display: none; }
                @media (max-width: 768px) {
                    /* En el celular: todo apilado, como una ficha de contacto,
                       con "Nuevo pedido" pegado abajo. El título y la flecha de
                       volver ya están en el encabezado del celular. */
                    .clidet-page  { padding: 20px 16px 0 !important; }
                    .clidet-compu { display: none; }
                    .clidet-movil { display: flex; flex-direction: column; gap: 20px; }
                }
                .cdm-cab   { display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center; }
                .cdm-av    { width: 64px; height: 64px; margin-bottom: 8px; border-radius: 50%; background: var(--color-surface-alt); border: 1px solid var(--color-border-strong); color: var(--color-body); display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: 600; }
                .cdm-nombre { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.01em; color: var(--color-text); overflow-wrap: anywhere; }
                .cdm-sub   { margin: 0; font-size: 13px; color: var(--color-muted); }
                .cdm-acciones { display: flex; gap: 10px; }
                .cdm-acciones > * { flex: 1 1 0; min-width: 0; }
                .cdm-accion { min-height: 64px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; border-radius: 14px; background: var(--color-surface); border: 1px solid var(--color-border); color: var(--color-text); font-family: inherit; font-size: 13px; font-weight: 500; text-decoration: none; cursor: pointer; }
                .cdm-accion svg { color: var(--color-body); }
                .cdm-kpis  { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
                .cdm-kpi   { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 14px; padding: 12px 14px; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
                .cdm-kl    { font-size: 13px; color: var(--color-muted); }
                .cdm-kv    { font-size: 19px; font-weight: 600; color: var(--color-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .cdm-mono  { font-family: "Geist Mono", monospace; font-variant-numeric: tabular-nums; }
                .cdm-grupo { display: flex; flex-direction: column; gap: 8px; }
                .cdm-gt    { margin: 0 0 0 4px; font-size: 13px; font-weight: 600; color: var(--color-muted); }
                .cdm-lista { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; }
                .cdm-fila  { min-height: 52px; padding: 0 12px 0 14px; display: flex; align-items: center; gap: 12px; border: 0; border-top: 1px solid var(--color-border); background: transparent; color: var(--color-text); font-family: inherit; font-size: 15px; text-align: left; width: 100%; box-sizing: border-box; }
                .cdm-fila:first-child { border-top: 0; }
                button.cdm-fila { cursor: pointer; -webkit-tap-highlight-color: transparent; }
                button.cdm-fila:active { background: var(--color-surface-alt); }
                .cdm-fila:focus-visible, .cdm-accion:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
                .cdm-dato  { justify-content: space-between; }
                .cdm-dato > span:first-child { color: var(--color-muted); font-size: 14px; flex: none; }
                .cdm-dato > span:last-child { font-size: 14px; text-align: right; min-width: 0; overflow-wrap: anywhere; }
                .cdm-chev  { flex: none; color: var(--color-muted); }
                .cdm-vacio { margin: 0; padding: 14px 16px; font-size: 14px; color: var(--color-muted); line-height: 1.5; }
                .cdm-pie   { position: sticky; bottom: 0; margin: 4px -16px 0; padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px)); background: var(--color-bg); border-top: 1px solid var(--color-border); }
                .cdm-pie button { width: 100%; min-height: 52px; border: 0; border-radius: 12px; background: var(--color-primary); color: var(--color-on-primary); font-family: inherit; font-size: 16px; font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 8px; cursor: pointer; }
                .cdm-pie button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
                @media (max-width: 560px) {
                    /* La fila de pedidos necesita 419px y a 375px hay 307: se
                       apila en vez de desbordar. */
                    .clidet-pedrow {
                        grid-template-columns: 1fr auto !important;
                        row-gap: 4px !important;
                    }
                }
            `

const pageWrap: React.CSSProperties = { padding: '24px 32px 64px', maxWidth: 1280, width: '100%', margin: '0 auto', boxSizing: 'border-box' }
const iconBtn: React.CSSProperties = { width: 44, height: 44, borderRadius: 6, border: 'none', background: 'transparent', color: 'var(--color-muted)', cursor: 'pointer', display: 'grid', placeItems: 'center', transition: 'background 150ms ease, color 150ms ease' }
