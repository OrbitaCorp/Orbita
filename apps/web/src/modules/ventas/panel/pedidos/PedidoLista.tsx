// src/modules/ventas/panel/pedidos/PedidoLista.tsx — Vista 02 + hub del módulo
//
// Este componente es el punto de entrada del módulo `pedidos` (registrado en el
// componentMap del router admin). Funciona como HUB: según `router.query.vista`
// renderiza la sub-vista correspondiente, igual que ProductoLista en catálogo.
//
//   /admin/[negocioId]/ventas/pedidos                  → lista (esta vista, V02)
//   …/pedidos?vista=detalle&id=1284                    → PedidoDetalle (V03)
//   …/pedidos?vista=nuevo                              → PedidoNuevo (V04)
//   …/pedidos?vista=historial                          → PedidoHistorial (V05)
//   …/pedidos?vista=devoluciones                       → Devoluciones (V06)
//   …/pedidos?vista=notas                              → NotasCredito (V07)

import { useEffect, useMemo, useState } from 'react'
import { TiraScrollHint, useTiraScroll } from '@/components/TiraScroll'
import { useRouter } from 'next/router'
import { Download, Plus, Search, Clock, ChevronDown, Globe, Store, History, RotateCcw } from 'lucide-react'
import { Button } from '@/design-system/components/Button'
import { Modal } from '@/design-system/components/Modal'
import { Toast } from '@/design-system/components/Toast'
import { toastEsError } from '@/lib/utils'
import { SkeletonFilas, SkeletonText, SkeletonChip } from '@/design-system/components/Skeleton'
import { useAuth } from '@/hooks/useAuth'
import { ApiError, deleteOrder, exportOrders, getOrders, sendOrderEmail, updateOrderStatus, type ApiOrdersPage, type ApiOrderStatus, type ApiOrderSummary } from '@/lib/api'

import type { VistaPedido } from './components/PedidoTabs'
import { PedidoTable } from './components/PedidoTable'
import { ModalComprobante } from './components/ModalComprobante'
import { ModalEmail, type ClienteEmail } from './components/ModalEmail'

import PedidoDetalle from './PedidoDetalle'
import PedidoNuevo from './PedidoNuevo'
import PedidoHistorial from './PedidoHistorial'
import Devoluciones from './Devoluciones'
import NotasCredito from './NotasCredito'
import Cancelaciones from './Cancelaciones'

import type { EstadoPedido, Pedido } from './types/pedidos.types'
import { OrbiPetVacio } from '@/components/orbi/pet/OrbiPetVacio'

// ─── Lista (V02) ────────────────────────────────────────────────────────────
// (Fase 2 — Alex) Esta vista ya muestra los pedidos REALES del negocio: la
// tabla, las pestañas por estado (con contadores de verdad), el filtro por
// canal y fecha, la búsqueda y la paginación le pegan al backend. Las otras
// sub-vistas (historial, cola, devoluciones, notas) siguen con datos de
// muestra hasta sus propias tarjetas.

const ESTADO_TABS: { id: EstadoPedido | 'todos'; label: string; dot: string | null }[] = [
    { id: 'todos',       label: 'Todos',      dot: null      },
    { id: 'pendiente',   label: 'Pendientes', dot: '#F59E0B' },
    { id: 'confirmado',  label: 'Confirmados', dot: '#10B981' },
    { id: 'preparacion', label: 'En prep.',   dot: '#8B5CF6' },
    { id: 'enviado',     label: 'Enviados',   dot: '#3B82F6' },
    { id: 'entregado',   label: 'Entregados', dot: '#94A3B8' },
    { id: 'cancelado',   label: 'Cancelados', dot: '#EF4444' },
]

// Traducción entre los estados del backend (en inglés) y los de las pantallas.
// COMPLETED es la venta de mostrador ya cobrada: acá se muestra como entregado.
const API_A_UI: Record<ApiOrderStatus, EstadoPedido> = {
    PENDING: 'pendiente', CONFIRMED: 'confirmado', PREPARING: 'preparacion',
    SHIPPED: 'enviado', DELIVERED: 'entregado', COMPLETED: 'entregado', CANCELLED: 'cancelado',
}
const UI_A_API: Partial<Record<EstadoPedido | 'todos', ApiOrderStatus>> = {
    pendiente: 'PENDING', confirmado: 'CONFIRMED', preparacion: 'PREPARING',
    enviado: 'SHIPPED', entregado: 'DELIVERED', cancelado: 'CANCELLED',
}

// Colorcito estable para el dibujito de cada producto, calculado de su nombre.
const hueDe = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h }

// Convierte un pedido como viene del backend al formato que dibuja la tabla.
function apiAPedido(o: ApiOrderSummary): Pedido {
    return {
        id: o.id,
        numero: String(o.orderNumber),
        clienteId: o.customerId ?? '',
        cliente: o.customerName ?? 'Sin cliente',
        email: o.customerEmail ?? '',
        productos: o.items.map(it => ({ nombre: it.productName, cantidad: it.quantity, precio: it.unitPrice, hue: hueDe(it.productName) })),
        canal: o.origin === 'MANUAL' ? 'Manual' : 'Tienda',
        monto: o.total,
        estado: API_A_UI[o.status],
        fecha: typeof o.createdAt === 'string' ? o.createdAt : String(o.createdAt),
        devolucionPendiente: o.devolucionPendiente,
        devolucionAprobada: o.devolucionAprobada,
        cancelacionPendiente: o.cancelacionPendiente,
        cancelacionMetodo: o.cancelacionMetodo,
        retiro: o.retiro,
    }
}


// Arma un archivo CSV y lo descarga. Excel lo abre con doble click: lleva la
// marca de codificación (para las tildes) y separa con punto y coma, que es
// lo que Excel espera acá en Argentina.
// N\u00FAmero con coma decimal para que Excel es-AR lo lea como n\u00FAmero, no como texto.
function numAR(n: number): string {
    return (Math.round(n * 100) / 100).toString().replace('.', ',')
}

function descargarCsv(nombre: string, encabezados: string[], filas: (string | number)[][]) {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
    const contenido = '\uFEFF' + [encabezados, ...filas].map(f => f.map(esc).join(';')).join('\r\n')
    const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8;' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = nombre
    a.click()
    URL.revokeObjectURL(a.href)
}

const RANGOS: { id: 'todo' | 'hoy' | '7d' | '30d'; label: string }[] = [
    { id: 'todo', label: 'Todas las fechas' },
    { id: 'hoy',  label: 'Hoy' },
    { id: '7d',   label: 'Últimos 7 días' },
    { id: '30d',  label: 'Últimos 30 días' },
]

// Desde cuándo mirar según el filtro de fecha elegido.
function fromDeRango(rango: 'todo' | 'hoy' | '7d' | '30d'): string | undefined {
    if (rango === 'todo') return undefined
    const d = new Date()
    if (rango === 'hoy') d.setHours(0, 0, 0, 0)
    else d.setDate(d.getDate() - (rango === '7d' ? 7 : 30))
    return d.toISOString()
}

function PedidoCardSkeleton({ delay = 0 }: { delay?: number }) {
    return (
        <div
            style={{
                background: 'var(--color-bg)',
                border: '1px solid var(--color-border)',
                borderLeft: '3px solid var(--color-border-strong)',
                borderRadius: 10,
                padding: '12px 12px 10px',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <SkeletonText width={54} height={13} delay={delay} />
                <SkeletonChip width={56} delay={delay + 30} />
            </div>
            <SkeletonChip width={96} delay={delay + 60} />
            <SkeletonText width="70%" height={13} delay={delay + 90} />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                <SkeletonText width={64} height={14} delay={delay + 120} />
                <SkeletonText width={68} height={11} delay={delay + 150} />
            </div>
        </div>
    )
}

function ListaView({ ir, onToast }: { ir: (v: VistaPedido, id?: string) => void; onToast?: (m: string) => void }) {
    // Sesión real del panel: sin cuenta de dueño/equipo no hay pedidos que mostrar.
    const { status: authStatus, user } = useAuth()
    const esDueno = authStatus === 'authenticated' && user?.type === 'member'
    // Cada botón se muestra solo si el rol tiene el permiso (los del catálogo de F1).
    const puede = (permiso: string) => user?.type === 'member' && user.permissions.includes(permiso)

    const [tab, setTab] = useState<EstadoPedido | 'todos'>('todos')
    // Las 6 pestañas por estado no entran en 390px: tira de chips con la
    // activa centrada y la barrita de scroll (misma pieza que Configuración).
    const { scrollerRef: tabsRef, hintRef: tabsHintRef } = useTiraScroll<HTMLDivElement>(tab)
    const [canal, setCanal] = useState<'todos' | 'online' | 'presencial'>('todos')
    const [busqueda, setBusqueda] = useState('')
    const [busquedaLista, setBusquedaLista] = useState('')
    const [rango, setRango] = useState<'todo' | 'hoy' | '7d' | '30d'>('todo')
    const [rangoAbierto, setRangoAbierto] = useState(false)
    const [page, setPage] = useState(1)
    const [reintento, setReintento] = useState(0)
    const [datos, setDatos] = useState<ApiOrdersPage | null>(null)
    const [cargando, setCargando] = useState(true)
    const [errorCarga, setErrorCarga] = useState<string | null>(null)
    const [comprobante, setComprobante] = useState<string | null>(null)
    // El destinatario del modal de email + el pedido desde el que se abre
    // (el envío real sale por POST /orders/:id/email).
    const [email, setEmail] = useState<(ClienteEmail & { pedidoId: string }) | null>(null)
    const [procesandoLote, setProcesandoLote] = useState(false)
    const [exportando, setExportando] = useState(false)

    // Espero 350ms desde la última tecla antes de buscar, para no bombardear al backend.
    useEffect(() => {
        const t = setTimeout(() => setBusquedaLista(busqueda), 350)
        return () => clearTimeout(t)
    }, [busqueda])

    // Cualquier cambio de filtro vuelve a la primera página.
    useEffect(() => { setPage(1) }, [tab, canal, busquedaLista, rango])

    // Cerrar menú de rango de fechas al presionar Escape
    useEffect(() => {
        if (!rangoAbierto) return
        const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setRangoAbierto(false) }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [rangoAbierto])

    // La carga de verdad: cada cambio de filtro o de página vuelve a pedir la lista.
    useEffect(() => {
        if (authStatus === 'loading') return
        if (!esDueno) { setCargando(false); return }
        let cancelado = false
        setCargando(true)
        getOrders({
            status: UI_A_API[tab],
            origin: canal === 'todos' ? undefined : canal === 'online' ? 'STOREFRONT' : 'MANUAL',
            search: busquedaLista || undefined,
            from: fromDeRango(rango),
            page,
            limit: 10,
        })
            .then(r => { if (!cancelado) { setDatos(r); setErrorCarga(null) } })
            .catch(e => { if (!cancelado) setErrorCarga(e instanceof ApiError ? e.message : 'No se pudo cargar la lista de pedidos') })
            .finally(() => { if (!cancelado) setCargando(false) })
        return () => { cancelado = true }
    }, [authStatus, esDueno, tab, canal, busquedaLista, rango, page, reintento])

    const rows = useMemo(() => (datos?.data ?? []).map(apiAPedido), [datos])

    // Los contadores de las pestañas ya vienen contados del backend.
    const counts = useMemo(() => {
        const api = datos?.counts ?? {}
        const c: Record<string, number> = {}
        let todos = 0
        for (const clave of Object.keys(API_A_UI) as ApiOrderStatus[]) {
            const n = api[clave] ?? 0
            c[API_A_UI[clave]] = (c[API_A_UI[clave]] ?? 0) + n
            todos += n
        }
        c.todos = todos
        return c
    }, [datos])

    const sinAtender = datos?.counts?.PENDING ?? 0
    const total = datos?.total ?? 0
    const limite = datos?.limit ?? 10
    const desde = total === 0 ? 0 : (page - 1) * limite + 1
    const hasta = Math.min(page * limite, total)

    // ── Acciones masivas (tarjeta 6) ──
    // Confirmar en lote: voy pedido por pedido (así cada uno valida su stock y
    // su estado como corresponde) y al final cuento cuántos salieron y cuáles no.
    const confirmarLote = async (ids: string[]) => {
        if (procesandoLote || ids.length === 0) return
        setProcesandoLote(true)
        let ok = 0
        const fallas: string[] = []
        for (const oid of ids) {
            try {
                await updateOrderStatus(oid, 'CONFIRMED')
                ok++
            } catch (e) {
                void e
                const num = rows.find(r => r.id === oid)?.numero ?? '?'
                fallas.push('#' + num)
            }
        }
        setProcesandoLote(false)
        setReintento(n => n + 1) // recargo la lista con los estados nuevos
        onToast?.(fallas.length
            ? `${ok} confirmados · no se pudo con ${fallas.join(', ')} (revisá su estado o stock)`
            : `${ok} pedido${ok === 1 ? '' : 's'} confirmado${ok === 1 ? '' : 's'}`)
    }

    // Eliminar pedidos del listado (uno o varios). Es solo de pantalla: se ocultan (no se borran de la base) y salen de la lista y
    // de los reportes. Siempre con confirmación.
    const [porEliminar, setPorEliminar] = useState<{ ids: string[]; numeros: string[] } | null>(null)
    const [eliminando, setEliminando] = useState(false)
    const pedirEliminar = (ids: string[]) => {
        if (ids.length === 0) return
        setPorEliminar({ ids, numeros: ids.map(i => '#' + (rows.find(r => r.id === i)?.numero ?? '?')) })
    }
    const eliminarConfirmado = async () => {
        if (!porEliminar || eliminando) return
        setEliminando(true)
        let ok = 0
        const fallas: string[] = []
        for (const [i, oid] of porEliminar.ids.entries()) {
            try {
                await deleteOrder(oid)
                ok++
            } catch (e) {
                void e
                fallas.push(porEliminar.numeros[i])
            }
        }
        setEliminando(false)
        setPorEliminar(null)
        setReintento(n => n + 1) // recargo la lista y los contadores de las pestañas
        onToast?.(fallas.length
            ? `${ok} eliminado${ok === 1 ? '' : 's'} · no se pudo con ${fallas.join(', ')}`
            : ok === 1 ? `Pedido ${porEliminar.numeros[0]} eliminado del listado` : `${ok} pedidos eliminados del listado`)
    }

    // Cambio de estado directo desde la fila (el chip de estado abre un menú
    // con los saltos válidos, sin entrar al detalle). El backend valida las
    // reglas de verdad: si rechaza el cambio, su motivo sale en el toast.
    const [cambiandoEstado, setCambiandoEstado] = useState<string | null>(null)
    const cambiarEstadoFila = async (p: Pedido, nuevo: EstadoPedido) => {
        if (cambiandoEstado) return
        // Marcar como Enviado necesita elegir cómo se envía (local o con
        // transportista + código): eso vive en el detalle — se lo lleva ahí.
        if (nuevo === 'enviado') {
            onToast?.('Elegí cómo se envía el pedido: local o con transportista.')
            ir('detalle', p.id)
            return
        }
        setCambiandoEstado(p.id)
        const nombre: Record<EstadoPedido, string> = { pendiente: 'Pendiente', confirmado: 'Confirmado', preparacion: 'En preparación', enviado: 'Enviado', entregado: 'Entregado', cancelado: 'Cancelado' }
        try {
            await updateOrderStatus(p.id, UI_A_API[nuevo]!)
            onToast?.(`Pedido #${p.numero} → ${p.retiro && nuevo === 'entregado' ? 'Retirado' : nombre[nuevo]}`)
            setReintento(n => n + 1) // recargo la lista (y los contadores de las pestañas)
        } catch (e) {
            onToast?.(e instanceof ApiError ? e.message : 'No se pudo cambiar el estado.')
            // Rechazo del backend (422) = casi siempre lista desactualizada
            // (alguien cambió el pedido desde otra pantalla): se recarga para
            // mostrar los estados reales.
            if (e instanceof ApiError && e.status === 422) setReintento(n => n + 1)
        } finally {
            setCambiandoEstado(null)
        }
    }

    // ── Exportar (tarjeta 7) ──
    // Baja TODOS los pedidos que cumplen los filtros de este momento (no solo
    // la página que se ve) y arma el archivo con las mismas columnas de la tabla.
    const exportarPedidos = async () => {
        if (exportando) return
        setExportando(true)
        try {
            // Por el endpoint de exportación: pide orders.export y queda
            // registrado (auditoría interna 10/09, ítem web.panel.pedidos).
            const { data: todos, truncado } = await exportOrders({
                status: UI_A_API[tab],
                origin: canal === 'todos' ? undefined : canal === 'online' ? 'STOREFRONT' : 'MANUAL',
                search: busquedaLista || undefined,
                from: fromDeRango(rango),
            })
            const nombreEstado: Record<string, string> = { pendiente: 'Pendiente', confirmado: 'Confirmado', preparacion: 'En preparación', enviado: 'Enviado', entregado: 'Entregado', cancelado: 'Cancelado' }
            descargarCsv(
                `pedidos-${new Date().toISOString().slice(0, 10)}.csv`,
                ['# Pedido', 'Cliente', 'Email', 'Productos', 'Canal', 'Monto', 'Estado', 'Fecha'],
                todos.map(o => [
                    o.orderNumber,
                    o.customerName ?? 'Sin cliente',
                    o.customerEmail ?? '',
                    o.items.map(it => `${it.quantity}x ${it.productName}`).join(' · '),
                    o.origin === 'MANUAL' ? 'Manual' : 'Tienda',
                    numAR(o.total),
                    nombreEstado[API_A_UI[o.status]] ?? o.status,
                    new Date(o.createdAt).toLocaleString('es-AR'),
                ]),
            )
            onToast?.(`${todos.length} pedidos exportados${truncado ? ' (el máximo por archivo: acotá las fechas para el resto)' : ''}, mirá tu carpeta de descargas`)
        } catch {
            onToast?.('No se pudo exportar la lista.')
        } finally {
            setExportando(false)
        }
    }

    // Sin sesión: aviso con botón, igual que en Configuración.
    if (authStatus !== 'loading' && !esDueno) {
        return (
            <div className="ped-page" style={pageWrap}>
                <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--color-text)', margin: '0 0 16px' }}>Pedidos</h1>
                <div style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 12, padding: 24 }}>
                    <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--color-text)', marginBottom: 6 }}>No hay sesión activa</div>
                    <div style={{ fontSize: 14, color: 'var(--color-body)', lineHeight: 1.6, marginBottom: 14 }}>
                        Esta pantalla muestra los pedidos reales de tu negocio y necesita que entres con tu cuenta de propietario (o de tu equipo).
                    </div>
                    <Button variant="primary" onClick={() => { window.location.href = '/login' }}>Iniciar sesión</Button>
                </div>
            </div>
        )
    }

    return (
        <div className="ped-page" style={pageWrap}>
            <style>{`
                .ped-tabs-row { -ms-overflow-style: none; scrollbar-width: none; }
                .ped-tabs-row::-webkit-scrollbar { display: none; }
                .ped-table-wrap { display: block; }
                .ped-cards-wrap { display: none; }
                @media (max-width: 768px) {
                    .ped-table-wrap { display: none !important; }
                    .ped-cards-wrap { display: grid !important; grid-template-columns: minmax(0,1fr) !important; gap: 10px !important; }
                    .ped-page       { padding: 16px 14px 48px !important; }
                    .ped-header-btn { display: none !important; }
                    .ped-filter-row { flex-direction: column !important; align-items: stretch !important; gap: 8px !important; }
                    .ped-search     { max-width: 100% !important; flex: none !important; }
                    .ped-canal-wrap { width: 100% !important; justify-content: stretch; }
                    .ped-canal-wrap button { flex: 1 !important; }
                    .ped-date-wrap  { width: 100% !important; }
                    .ped-date-btn   { width: 100% !important; justify-content: center !important; }
                    .ped-date-menu  { width: 100% !important; left: 0 !important; right: 0 !important; box-sizing: border-box !important; }
                    /* Panel como app: sin badges junto al título (los contadores ya
                       están en las pestañas), "Nuevo pedido" vive en Crear (+) de la
                       barra de abajo, y todo lo que se toca mide 44px. */
                    .ped-page       { padding: 12px 16px 24px !important; }
                    .ped-head       { margin-bottom: 12px !important; }
                    .ped-head-badge { display: none !important; }
                    .ped-nuevo-btn  { display: none !important; }
                    .ped-accesos    { display: flex !important; }
                    .ped-tabs-row button { min-height: 44px; font-size: 14px !important; }
                    .ped-date-btn, .ped-canal-wrap { height: 44px !important; }
                    .ped-date-btn   { font-size: 14px !important; }
                    .ped-canal-wrap button { font-size: 13px !important; }
                    .ped-date-menu button { min-height: 44px; font-size: 15px !important; }
                    .ped-search input { height: 44px !important; }
                    .ped-pag        { padding: 16px 0 !important; }
                    .ped-pag button { min-height: 44px; }
                }
                .ped-accesos { display: none; }
                .ped-acceso { min-height: 40px; padding: 0 14px; display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;
                    border-radius: 9999px; border: 1px solid var(--color-border-strong); background: var(--color-surface);
                    color: var(--color-text); font-family: inherit; font-size: 14px; font-weight: 600; cursor: pointer; white-space: nowrap; }
            `}</style>

            {/* Header */}
            <div className="ped-head" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--color-text)', margin: 0 }}>Pedidos</h1>
                    <span className="ped-head-badge" style={{ display: 'inline-flex', alignItems: 'center', height: 24, padding: '0 10px', borderRadius: 9999, background: 'var(--color-surface-alt)', color: 'var(--color-muted)', fontSize: 12, fontWeight: 600, fontFamily: '"Geist Mono", monospace' }}>{cargando && !datos ? '…' : total}</span>
                    {sinAtender > 0 && (
                        <span className="ped-head-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 24, padding: '0 10px', borderRadius: 9999, background: 'var(--color-warning-bg)', color: 'var(--color-warning)', fontSize: 12, fontWeight: 600 }}>{sinAtender} sin atender</span>
                    )}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                    {puede('orders.export') && (
                        <span className="ped-header-btn"><Button variant="outline" icon={<Download size={15} />} loading={exportando} onClick={() => void exportarPedidos()}>Exportar</Button></span>
                    )}
                    {puede('orders.manage') && (
                        <span className="ped-nuevo-btn"><Button variant="primary" icon={<Plus size={16} />} onClick={() => ir('nuevo')}>Nuevo pedido</Button></span>
                    )}
                </div>
            </div>

            {/* Celular: el menú lateral no existe, así que Historial y Cancelaciones
                y devoluciones quedan a un toque desde la lista. */}
            <nav className="ped-accesos" aria-label="Más de pedidos" style={{ gap: 8, marginBottom: 12, overflowX: 'auto', scrollbarWidth: 'none' }}>
                <button type="button" className="ped-acceso" onClick={() => ir('historial')}>
                    <History size={16} aria-hidden="true" />Historial
                </button>
                <button type="button" className="ped-acceso" onClick={() => ir('devoluciones')}>
                    <RotateCcw size={16} aria-hidden="true" />Cancelaciones y devoluciones
                </button>
            </nav>

            {/* Filtros */}
            <div style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 12, marginBottom: 16 }}>
                <div ref={tabsRef} className="ped-tabs-row ds-tira" style={{ display: 'flex', gap: 2, padding: '6px 8px', overflowX: 'auto' }}>
                    {ESTADO_TABS.map(({ id, label, dot }) => {
                        const a = tab === id
                        return (
                            <button key={id} className="ds-hover ds-tira-chip" data-activa={a || undefined} onClick={() => setTab(id)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 12px', borderRadius: 8, border: 'none', background: a ? 'var(--color-primary-bg)' : 'transparent', color: a ? 'var(--color-primary)' : 'var(--color-body)', fontSize: 13, fontWeight: a ? 600 : 500, cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: 'inherit' }}>
                                {dot && <span style={{ width: 6, height: 6, borderRadius: '50%', background: dot }} />}
                                {label}
                                <span className="ds-tira-chip-n" style={{ fontSize: 11, fontWeight: 600, padding: '1px 6px', borderRadius: 9999, fontFamily: '"Geist Mono", monospace', background: a ? 'var(--color-primary-bg)' : 'var(--color-surface-alt)', color: a ? 'var(--color-primary)' : 'var(--color-muted)' }}>{counts[id] ?? 0}</span>
                            </button>
                        )
                    })}
                </div>
                {/* Los estados no entran en 390px: la barrita avisa que hay más
                    a la derecha y el hook centra el activo (ver TiraScroll). */}
                <TiraScrollHint hintRef={tabsHintRef} style={{ borderBottom: '1px solid var(--color-border)' }} />
                <div className="ped-filter-row" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', flexWrap: 'wrap' }}>
                    {/* Filtro de fecha real: hoy / 7 días / 30 días / todo */}
                    <div className="ped-date-wrap" style={{ position: 'relative' }}>
                        <button className="ds-hover ped-date-btn" onClick={() => setRangoAbierto(o => !o)} style={{ height: 36, padding: '0 12px', display: 'inline-flex', alignItems: 'center', gap: 8, background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 13, fontWeight: 500, color: 'var(--color-text)', cursor: 'pointer', fontFamily: 'inherit' }}>
                            <Clock size={15} /> {RANGOS.find(r => r.id === rango)?.label} <ChevronDown size={13} style={{ opacity: 0.6, transform: rangoAbierto ? 'rotate(180deg)' : 'none', transition: 'transform 180ms' }} />
                        </button>
                        {rangoAbierto && (
                            <>
                                <div
                                    onClick={() => setRangoAbierto(false)}
                                    style={{ position: 'fixed', inset: 0, zIndex: 299 }}
                                    aria-hidden="true"
                                />
                                <div className="ped-date-menu" style={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, zIndex: 300, minWidth: 180, maxWidth: 'calc(100vw - 28px)', background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 10, boxShadow: '0 8px 24px rgba(15,23,42,.14)', overflow: 'hidden' }}>
                                    {RANGOS.map(r => (
                                        <button key={r.id} className="ds-hover" onClick={() => { setRango(r.id); setRangoAbierto(false) }} style={{ width: '100%', padding: '9px 14px', border: 'none', background: rango === r.id ? 'var(--color-surface-alt)' : 'transparent', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, color: 'var(--color-text)', textAlign: 'left', fontWeight: rango === r.id ? 600 : 400 }}>
                                            {r.label}
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>
                    <div className="ped-canal-wrap" style={{ display: 'flex', background: 'var(--color-surface-alt)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 2, height: 36 }}>
                        {([['todos', 'Todos', null], ['online', 'Tienda', Globe], ['presencial', 'Manual', Store]] as ['todos' | 'online' | 'presencial', string, typeof Globe | null][]).map(([id, l, Icon]) => {
                            const a = canal === id
                            return (
                                <button key={id} className="ds-hover" onClick={() => { setCanal(id); setTab('todos') }} style={{ height: '100%', padding: '0 12px', borderRadius: 6, border: 'none', background: a ? 'var(--color-bg)' : 'transparent', color: a ? 'var(--color-text)' : 'var(--color-muted)', fontSize: 12, fontWeight: a ? 600 : 500, cursor: 'pointer', fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                    {Icon && <Icon size={13} />}{l}
                                </button>
                            )
                        })}
                    </div>
                    <div className="ped-search" style={{ position: 'relative', flex: 1, maxWidth: 300 }}>
                        <Search size={15} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted)' }} />
                        <input className="ds-field" value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar por # o cliente…" style={{ width: '100%', boxSizing: 'border-box', height: 36, paddingLeft: 34, paddingRight: 12, background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 13, color: 'var(--color-text)', fontFamily: 'inherit', outline: 'none' }} />
                    </div>
                </div>
            </div>

            {/* Error de carga con reintento */}
            {errorCarga && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: 'var(--color-error-bg)', border: '1px solid var(--color-border)', borderRadius: 10, marginBottom: 12 }}>
                    <span style={{ fontSize: 13, color: 'var(--color-error)', flex: 1 }}>{errorCarga}</span>
                    <Button variant="outline" size="sm" onClick={() => setReintento(n => n + 1)}>Reintentar</Button>
                </div>
            )}

            {cargando && !datos ? (
                <>
                    {/* Silueta de la tabla real: avatar, cliente, estado y monto (desktop) */}
                    <div className="ped-table-wrap" style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 12, overflow: 'hidden' }}>
                        <SkeletonFilas filas={6} />
                    </div>
                    {/* Silueta de tarjetas adaptada para celulares (mobile) */}
                    <div className="ped-cards-wrap">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <PedidoCardSkeleton key={i} delay={i * 70} />
                        ))}
                    </div>
                </>
            ) : (
            /* Al cambiar un filtro con datos ya en pantalla, la tabla se atenúa
               y no se puede clickear hasta que llega lo nuevo — sin esto, en una
               conexión lenta el click en Tienda/Manual parecía no hacer nada
               porque la lista vieja quedaba quieta sin ninguna señal de carga. */
            <div style={{ position: 'relative', opacity: cargando ? 0.45 : 1, pointerEvents: cargando ? 'none' : 'auto', transition: 'opacity 180ms ease' }} aria-busy={cargando}>
                {cargando && (
                    /* Con fondo propio: flotando pelado se pisaba con el encabezado de la tabla. */
                    <div style={{ position: 'absolute', top: 8, right: 12, zIndex: 5, fontSize: 12, fontWeight: 600, color: 'var(--color-primary)', background: 'var(--color-bg)', border: '1px solid var(--color-border)', padding: '3px 10px', borderRadius: 9999, boxShadow: '0 2px 8px rgba(15,23,42,0.10)' }}>
                        Actualizando…
                    </div>
                )}
                <PedidoTable
                    rows={rows}
                    onRowClick={(p: Pedido) => ir('detalle', p.id)}
                    onComprobante={(p) => setComprobante(p.id)}
                    onEmail={(p) => setEmail({ nombre: p.cliente, email: p.email, pedidoId: p.id })}
                    onConfirmarLote={puede('orders.manage') ? ids => void confirmarLote(ids) : undefined}
                    onEliminar={puede('orders.manage') ? (p) => pedirEliminar([p.id]) : undefined}
                    onEliminarLote={puede('orders.manage') ? pedirEliminar : undefined}
                    onCambiarEstado={puede('orders.manage') ? (p, nuevo) => void cambiarEstadoFila(p, nuevo) : undefined}
                    cambiandoEstadoId={cambiandoEstado}
                    onVerPostventa={(p: Pedido) => ir(p.cancelacionPendiente ? 'cancelaciones' : 'devoluciones')}
                />
            </div>
            )}

            {procesandoLote && (
                <div style={{ padding: '10px 4px', fontSize: 13, color: 'var(--color-muted)' }}>Confirmando pedidos…</div>
            )}

            {/* Vacío: sin filtros es que todavía no hay pedidos (va el pet); con
                filtros, que no hay coincidencias. */}
            {!cargando && !errorCarga && rows.length === 0 && (
                tab === 'todos' && canal === 'todos' && rango === 'todo' && !busquedaLista ? (
                    <OrbiPetVacio
                        modulo="pedidos"
                        titulo="Todavía no tenés pedidos"
                        descripcion="Cuando alguien compre en tu tienda, el pedido aparece acá."
                    />
                ) : (
                    <div style={{ padding: '28px 16px', textAlign: 'center', fontSize: 13.5, color: 'var(--color-muted)' }}>
                        No hay pedidos que coincidan con estos filtros.
                    </div>
                )
            )}

            {/* Paginación real */}
            <div className="ped-pag" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 4px', flexWrap: 'wrap', gap: 12 }}>
                <span style={{ fontSize: 13, color: 'var(--color-muted)' }}>
                    Mostrando <strong style={{ color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace' }}>{desde}–{hasta}</strong> de <strong style={{ color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace' }}>{total}</strong>
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                    <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>← Anterior</Button>
                    <Button variant="outline" size="sm" disabled={hasta >= total} onClick={() => setPage(p => p + 1)}>Siguiente →</Button>
                </div>
            </div>

            {/* Un click en "Comprobante" abre directo el comprobante real con su
                botón de Imprimir — sin el resumen intermedio que pedía otro click. */}
            <Modal
                isOpen={porEliminar !== null}
                onClose={() => { if (!eliminando) setPorEliminar(null) }}
                title={porEliminar && porEliminar.ids.length > 1 ? `Eliminar ${porEliminar.ids.length} pedidos` : 'Eliminar pedido'}
                variant="danger"
                maxWidth={440}
                footer={
                    <>
                        <Button variant="outline" size="sm" onClick={() => setPorEliminar(null)} disabled={eliminando}>Cancelar</Button>
                        <Button variant="danger" size="sm" loading={eliminando} onClick={() => void eliminarConfirmado()}>Eliminar</Button>
                    </>
                }
            >
                {porEliminar && (
                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: 'var(--color-body)' }}>
                        {porEliminar.ids.length === 1
                            ? <>Vas a eliminar el pedido <strong>{porEliminar.numeros[0]}</strong> del listado.</>
                            : <>Vas a eliminar {porEliminar.ids.length} pedidos del listado: <strong>{porEliminar.numeros.slice(0, 6).join(', ')}{porEliminar.numeros.length > 6 ? '…' : ''}</strong>.</>}
                        {' '}Dejan de verse en la lista y en los reportes. No se borran de forma definitiva, pero tampoco se devuelve el stock ni se anula ningún cobro. Si ya lo habías confirmado y querés que vuelva el stock, cancelalo antes de eliminarlo.
                    </p>
                )}
            </Modal>
            <ModalComprobante isOpen={comprobante !== null} onClose={() => setComprobante(null)} id={comprobante ?? undefined} onToast={onToast} abrirDirecto />
            {email && <ModalEmail isOpen onClose={() => setEmail(null)} cliente={email} onToast={onToast} onEnviar={async (a, c) => { await sendOrderEmail(email.pedidoId, a, c) }} />}
        </div>
    )
}

// ─── Hub ──────────────────────────────────────────────────────────────────────

export default function PedidoLista() {
    const router = useRouter()
    const { vista, id } = router.query
    const [toast, setToast] = useState<string | null>(null)

    useEffect(() => {
        if (!toast) return
        const t = setTimeout(() => setToast(null), 3000)
        return () => clearTimeout(t)
    }, [toast])

    const ir = (v: VistaPedido, pid?: string) => {
        // clienteId también se descarta: es el pasajero de "Nuevo pedido desde
        // el perfil del cliente" y si sobrevive a la navegación interna, TODO
        // "Nuevo pedido" posterior precarga a ese cliente (pedido equivocado).
        // `modo` (online/presencial de "Nueva venta", hoja de Crear del celular) tampoco.
        const { vista: _v, id: _i, clienteId: _c, modo: _m, ...rest } = router.query
        const q: Record<string, string | string[] | undefined> = { ...rest }
        if (v !== 'lista') q.vista = v
        if (pid) q.id = pid
        router.push({ query: q })
    }

    const sub = vista as VistaPedido | undefined
    let content
    if (sub === 'detalle')          content = <PedidoDetalle key={id as string} id={id as string} ir={ir} />
    else if (sub === 'nuevo')       content = <PedidoNuevo ir={ir} onToast={setToast} />
    else if (sub === 'historial')   content = <PedidoHistorial ir={ir} onToast={setToast} />
    else if (sub === 'devoluciones') content = <Devoluciones ir={ir} onToast={setToast} />
    else if (sub === 'notas')       content = <NotasCredito ir={ir} onToast={setToast} />
    else if (sub === 'cancelaciones') content = <Cancelaciones ir={ir} onToast={setToast} />
    else                            content = <ListaView ir={ir} onToast={setToast} />

    return (
        <>
            {content}
            {toast && (
                <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 9000 }}>
                    <Toast variant={toastEsError(toast) ? 'error' : 'success'} title={toast} onClose={() => setToast(null)} />
                </div>
            )}
        </>
    )
}

const pageWrap: React.CSSProperties = { padding: '24px 32px 64px', maxWidth: 1280, width: '100%', margin: '0 auto', boxSizing: 'border-box' }
