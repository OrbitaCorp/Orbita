// src/modules/ventas/panel/reportes/Dashboard.tsx — Vista 01
//
// (Fase 4 — Ale) Antes era 100% maqueta: KPIs escritos a mano, alertas
// inventadas, el gráfico con una serie de muestra y la actividad con pedidos
// falsos. Ahora todo sale del nuevo GET /reports/dashboard: los KPIs del
// período elegido (hoy / semana / mes / personalizado) con su variación contra
// el período anterior, las alertas reales con link a la sección donde se
// resuelven, la serie de ventas de la semana, los rankings del Top y los
// últimos pedidos. El saludo usa el nombre real del usuario logueado y el
// botón "Publicar tienda" publica de verdad (POST /business/publish).

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import { Banknote, ShoppingBag, BarChart3, Users, Globe, Bell, X, Check, Maximize2, CalendarDays, ChevronDown, Receipt, ExternalLink, PauseCircle, Eye, ChevronRight, Copy, Share2 } from 'lucide-react'
import { DateRangePicker, fmtChip } from './components/DateRangePicker'
import { Card } from '@/design-system/components/Card'
import { Button } from '@/design-system/components/Button'
import { Avatar } from '@/design-system/components/Avatar'
import { Badge } from '@/design-system/components/Badge'
import { Modal } from '@/design-system/components/Modal'
import { Toast } from '@/design-system/components/Toast'
import { KpiCard } from '@/design-system/components/KpiCard'
import { Skeleton, SkeletonFilas, SkeletonBarras } from '@/design-system/components/Skeleton'
import { LineChart, BarChart, DonutChart } from '@/design-system/components/Chart'
import { fmtMoney, saludoHora, fechaLarga, toastEsError } from '@/lib/utils'
import { adminPath, currentSlug, tenantUrl } from '@/lib/tenant'
import { useAuth } from '@/hooks/useAuth'
import { esTiendaDemo } from '@/lib/demo/modo'
import {
    ApiError, panelGetDashboardReport, panelGetBusiness, publishBusiness, pauseBusiness,
    type ApiDashboardReport, type ApiOrderStatus,
} from '@/lib/api'

import { TopProductos } from './components/TopProductos'
import { MetricasAvanzadas } from './components/MetricasAvanzadas'
import { ManejaPorWhatsapp } from './components/ManejaPorWhatsapp'
import { useMediaQuery } from '@/components/orbi/useMediaQuery'
import { MEDIA_APP } from '@/layouts/components/appMovil'
import { useEnApp } from '@/lib/app/enApp'
import type { Pedido } from '../pedidos/types/pedidos.types'

// Misma traducción de estados que usan las pantallas de pedidos.
const API_A_UI: Record<ApiOrderStatus, Pedido['estado']> = {
    PENDING: 'pendiente', CONFIRMED: 'confirmado', PREPARING: 'preparacion',
    SHIPPED: 'enviado', DELIVERED: 'entregado', COMPLETED: 'entregado', CANCELLED: 'cancelado',
}

// Celular: el estado de cada pedido como texto de color (sin pastillas).
const ESTADO_MOVIL: Record<Pedido['estado'], { label: string; color: string }> = {
    pendiente:   { label: 'Pendiente',      color: 'var(--color-warning)' },
    confirmado:  { label: 'Confirmado',     color: 'var(--color-primary)' },
    preparacion: { label: 'En preparación', color: 'var(--color-primary)' },
    enviado:     { label: 'Enviado',        color: 'var(--color-primary)' },
    entregado:   { label: 'Entregado',      color: 'var(--color-success)' },
    cancelado:   { label: 'Cancelado',      color: 'var(--color-error)' },
}

interface Alerta { id: string; nivel: 'danger' | 'warning'; titulo: string; desc?: string; seccion: string; extra?: Record<string, string> }

const PERIODOS = ['Hoy', 'Semana', 'Mes']
const money = (v: number) => fmtMoney(v)

// Fecha local → YYYY-MM-DD (sin pasar por UTC, que corre el día).
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// Colorcito estable para el ranking de productos, calculado del nombre.
const hueDe = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h }

// "hoy 02:56", "ayer 21:10" o "18 ago" — la hora sola no decía de qué día era.
function fechaRelativa(iso: string): string {
    const d = new Date(iso)
    const hoy = new Date()
    const ayer = new Date(hoy.getTime() - 24 * 60 * 60 * 1000)
    const hora = d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })
    if (d.toDateString() === hoy.toDateString()) return `hoy ${hora}`
    if (d.toDateString() === ayer.toDateString()) return `ayer ${hora}`
    const m = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
    return `${d.getDate()} ${m[d.getMonth()]}`
}

export default function Dashboard() {
    const router = useRouter()
    const celular = useMediaQuery(MEDIA_APP)
    const { user } = useAuth()
    const nombreUsuario = user?.type === 'member' ? user.member.name.split(' ')[0] : ''

    // En la demo pública arranca en "7 días": "Hoy" depende de la hora a la
    // que se entre (a las 00:30 no hay casi nada) y el visitante lo leería
    // como un panel vacío.
    const [periodo, setPeriodo] = useState(() => (esTiendaDemo() ? 1 : 0))
    const [topView, setTopView] = useState<'productos' | 'categorias' | 'canal'>('productos')
    const [descartadas, setDescartadas] = useState<string[]>([])
    const [publicada, setPublicada] = useState(false)
    const [publicando, setPublicando] = useState(false)
    const [subdominio, setSubdominio] = useState<string | null>(null)
    const [tiendaMenuOpen, setTiendaMenuOpen] = useState(false)
    const [modalPausar, setModalPausar] = useState(false)
    const [pausando, setPausando] = useState(false)
    const [expand, setExpand] = useState<null | 'ventas' | 'top'>(null)
    const [toast, setToast] = useState<string | null>(null)
    const [calendarOpen, setCalendarOpen] = useState(false)
    const enLaApp = useEnApp()
    const [customRange, setCustomRange] = useState<{ start: Date; end: Date | null } | null>(null)
    const calendarRef = useRef<HTMLDivElement>(null)
    const tiendaMenuRef = useRef<HTMLDivElement>(null)

    const [datos, setDatos] = useState<ApiDashboardReport | null>(null)
    const [cargando, setCargando] = useState(true)
    const [errorCarga, setErrorCarga] = useState<string | null>(null)
    const [reintento, setReintento] = useState(0)

    useEffect(() => {
        if (!toast) return
        const t = setTimeout(() => setToast(null), 3000)
        return () => clearTimeout(t)
    }, [toast])

    useEffect(() => {
        function handleClick(e: MouseEvent) {
            if (calendarRef.current && !calendarRef.current.contains(e.target as Node)) {
                setCalendarOpen(false)
            }
            if (tiendaMenuRef.current && !tiendaMenuRef.current.contains(e.target as Node)) {
                setTiendaMenuOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClick)
        return () => document.removeEventListener('mousedown', handleClick)
    }, [])

    // El rango que se le pide al backend según el período elegido.
    const rango = useMemo(() => {
        const hoy = new Date()
        if (periodo === 0) return { from: ymd(hoy), to: ymd(hoy) }
        if (periodo === 1) return { from: ymd(new Date(hoy.getTime() - 6 * 24 * 60 * 60 * 1000)), to: ymd(hoy) }
        if (periodo === 2) return { from: ymd(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), to: ymd(hoy) }
        if (customRange) return { from: ymd(customRange.start), to: ymd(customRange.end ?? customRange.start) }
        return { from: ymd(hoy), to: ymd(hoy) }
    }, [periodo, customRange])

    // Los datos del dashboard: cada cambio de período vuelve a pedirlos.
    useEffect(() => {
        let cancelado = false
        setCargando(true)
        panelGetDashboardReport(rango.from, rango.to)
            .then(r => {
                if (cancelado) return
                // Guardia de forma: si la API responde algo incompleto (típico
                // cuando el backend está caído/desincronizado y devuelve un
                // cuerpo raro), no renderizamos con datos a medias — pasa al
                // estado de error con "Reintentar" en vez de romper la pantalla.
                if (!r || !r.kpis || !r.alertas || !r.serieSemana || !r.top || !r.actividad) {
                    throw new ApiError(0, 'La respuesta del servidor llegó incompleta. Reintentá en un momento.')
                }
                setDatos(r); setErrorCarga(null); setDescartadas([])
            })
            .catch(e => { if (!cancelado) setErrorCarga(e instanceof ApiError ? e.message : 'No se pudo cargar el dashboard') })
            .finally(() => { if (!cancelado) setCargando(false) })
        return () => { cancelado = true }
    }, [rango, reintento])

    // Estado real de publicación de la tienda (para el botón de arriba).
    useEffect(() => {
        let cancelado = false
        panelGetBusiness()
            .then(b => { if (!cancelado) { setPublicada(b.isActive && !b.isPaused); setSubdominio(b.subdomain) } })
            .catch(() => { /* sin dato: el botón queda en "Publicar tienda" */ })
        return () => { cancelado = true }
    }, [])

    // Navega a una sección con el PATH real (mismo criterio que el Sidebar):
    // antes armaba la URL con query.seccion/moduloPadre, que dejaron de
    // existir con el catch-all [...slug] — el "Ir →" de las alertas quedaba
    // apuntando a la nada y no navegaba.
    const goSeccion = (seccion: string, extra?: Record<string, string>) => {
        const negocioId = currentSlug() ?? (router.query.negocioId as string) ?? 'rama-tienda'
        void router.push({ pathname: adminPath(negocioId, 'ventas', seccion), query: extra && Object.keys(extra).length > 0 ? extra : undefined })
    }
    // «Ver qué incluye» del plan Avanzado (ManejaPorWhatsapp). Dentro de la app de celular no se invita a pagar
    // (lib/app/enApp.ts): sin esta acción, a quien no tiene el plan la tarjeta no se le dibuja.
    const verPlan = enLaApp ? undefined : () => goSeccion('configuracion', { vista: 'suscripcion' })

    const publicar = async () => {
        if (publicada || publicando) return
        setPublicando(true)
        try {
            const r = await publishBusiness()
            setPublicada(true)
            setToast(`¡Tu tienda está online en ${r.url}!`)
        } catch (e) {
            setToast(e instanceof ApiError ? e.message : 'No se pudo publicar la tienda')
        } finally {
            setPublicando(false)
        }
    }

    const pausarTienda = async () => {
        setModalPausar(false)
        setPausando(true)
        try {
            await pauseBusiness(true)
            setPublicada(false)
            setToast('Tienda pausada: dejó de verse para tus clientes')
        } catch (e) {
            setToast(e instanceof ApiError ? e.message : 'No se pudo pausar la tienda')
        } finally {
            setPausando(false)
        }
    }

    // ── Celular: tarjeta de la tienda (link, Copiar, Compartir, Ver tienda) ──
    const linkTienda = subdominio ? tenantUrl(subdominio, '/') : null
    const linkTiendaCorto = linkTienda ? linkTienda.replace(/^https?:\/\//, '').replace(/\/$/, '') : ''
    const copiarLink = async () => {
        if (!linkTienda) return
        try {
            await navigator.clipboard.writeText(linkTienda)
            setToast('Link copiado')
        } catch {
            setToast('No se pudo copiar el link')
        }
    }
    // El menú de compartir del teléfono (WhatsApp, Instagram…); donde no
    // existe, copia el link.
    const compartirTienda = async () => {
        if (!linkTienda) return
        if (typeof navigator.share !== 'function') { void copiarLink(); return }
        try {
            await navigator.share({ url: linkTienda })
        } catch { /* la persona cerró el menú: nada que avisar */ }
    }

    // Las alertas del backend, convertidas a tarjetas accionables. Descartar
    // una alerta es solo visual (vuelve si el problema sigue al recargar).
    const alertas = useMemo<Alerta[]>(() => {
        if (!datos) return []
        const a = datos.alertas
        const lista: Alerta[] = []
        if (a.pedidosPendientes > 0) lista.push({ id: 'atencion', nivel: 'danger', titulo: `${a.pedidosPendientes} pedido${a.pedidosPendientes === 1 ? ' necesita' : 's necesitan'} tu atención`, desc: 'Confirmá pagos y movelos a preparación', seccion: 'pedidos' })
        if (a.pedidosSinAtender > 0) lista.push({ id: 'sin-atender', nivel: 'danger', titulo: `${a.pedidosSinAtender} pedido${a.pedidosSinAtender === 1 ? '' : 's'} sin atender +2hs`, seccion: 'pedidos' })
        if (a.stockCritico > 0) lista.push({ id: 'stock', nivel: 'warning', titulo: `${a.stockCritico} producto${a.stockCritico === 1 ? '' : 's'} con stock crítico`, seccion: 'catalogo' })
        if (a.pagosPorConfirmar > 0) lista.push({ id: 'pagos', nivel: 'warning', titulo: `${a.pagosPorConfirmar} pago${a.pagosPorConfirmar === 1 ? '' : 's'} por confirmar`, desc: 'Transferencias pendientes de validación', seccion: 'pedidos' })
        return lista.filter(x => !descartadas.includes(x.id))
    }, [datos, descartadas])

    // Celular: las mismas alertas, como filas de "Para atender" (número + qué es).
    const paraAtender = useMemo(() => {
        if (!datos) return []
        const a = datos.alertas
        const s = (n: number) => (n === 1 ? '' : 's')
        const filas: { id: string; n: number; texto: string; color: string; seccion: string }[] = []
        if (a.pedidosPendientes > 0) filas.push({ id: 'atencion', n: a.pedidosPendientes, texto: `pedido${s(a.pedidosPendientes)} para confirmar`, color: 'var(--color-warning)', seccion: 'pedidos' })
        if (a.pedidosSinAtender > 0) filas.push({ id: 'sin-atender', n: a.pedidosSinAtender, texto: `pedido${s(a.pedidosSinAtender)} sin atender hace más de 2 h`, color: 'var(--color-error)', seccion: 'pedidos' })
        if (a.stockCritico > 0) filas.push({ id: 'stock', n: a.stockCritico, texto: `producto${s(a.stockCritico)} con stock crítico`, color: 'var(--color-error)', seccion: 'catalogo' })
        if (a.pagosPorConfirmar > 0) filas.push({ id: 'pagos', n: a.pagosPorConfirmar, texto: `pago${s(a.pagosPorConfirmar)} por confirmar`, color: 'var(--color-warning)', seccion: 'pedidos' })
        return filas
    }, [datos])

    const k = datos?.kpis
    const d = datos?.kpis.deltas
    const cargandoKpis = cargando && !datos

    // Ranking de productos en el formato que dibuja TopProductos.
    const topProductos = useMemo(() =>
        (datos?.top.productos ?? []).map(p => ({ sku: p.id, nombre: p.name, img: p.img ?? null, unidades: p.unidades, monto: p.importe, hue: hueDe(p.name) })),
    [datos])

    // Comparación de la semana contra la anterior (para el subtítulo del gráfico).
    const totalSemana = useMemo(() => (datos?.serieSemana.valores ?? []).reduce((s, v) => s + v, 0), [datos])
    const deltaSemana = datos && datos.serieSemana.totalAnterior > 0
        ? Math.round(((totalSemana - datos.serieSemana.totalAnterior) / datos.serieSemana.totalAnterior) * 100)
        : null

    const sinVentasEnCanal = (datos?.top.canal ?? []).every(c => c.value === 0)

    // El dashboard es facturación: sin reports.view (empleado raso) no se
    // muestra la plata — aviso amable con el camino a su trabajo real. El
    // backend igual rechaza el pedido (autoridad); esto evita el cartel de
    // error crudo para quien entra por URL directa o aterriza acá al loguear.
    // El dueño NUNCA entra acá: su acceso no depende de ticks en la base.
    if (user?.type === 'member' && user.role !== 'owner' && !user.permissions.includes('reports.dashboard')) {
        return (
            <div style={{ ...pageWrap, display: 'grid', placeItems: 'center', minHeight: '60vh' }}>
                <div style={{ textAlign: 'center', maxWidth: 420 }}>
                    <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--color-text)', marginBottom: 8 }}>Hola{user.member.name ? `, ${user.member.name.split(' ')[0]}` : ''} 👋</div>
                    <div style={{ fontSize: 13.5, color: 'var(--color-muted)', lineHeight: 1.6, marginBottom: 20 }}>
                        Tu rol no tiene acceso a los números del negocio. Tu trabajo vive en Pedidos, Clientes y Productos.
                    </div>
                    <button className="ds-hover" onClick={() => goSeccion('pedidos')} style={{ height: 44, padding: '0 22px', borderRadius: 10, background: 'var(--color-primary)', color: '#fff', fontSize: 13.5, fontWeight: 600, border: 'none' }}>
                        Ir a Pedidos →
                    </button>
                </div>
            </div>
        )
    }

    return (
        <div className="dash-page" style={pageWrap}>
            <style>{`
                @media (max-width: 1100px) {
                    .dash-kpis   { grid-template-columns: repeat(3,1fr) !important; }
                }
                @media (max-width: 960px) {
                    .dash-charts { grid-template-columns: minmax(0,1fr) !important; }
                }
                @media (max-width: 760px) {
                    .dash-page   { padding: 16px 14px 48px !important; }
                    .dash-kpis   { grid-template-columns: repeat(2,1fr) !important; }
                    .dash-alerts { grid-template-columns: repeat(2, 1fr) !important; }
                    .dash-act-hide { display: none !important; }
                    .dash-act-row  { grid-template-columns: 90px 1fr auto !important; gap: 8px !important; }
                    /* Los desplegables del encabezado van pegados a la derecha de su
                       botón, pero en el celular los botones bajan a la izquierda y
                       se salían de la pantalla (reportado con captura 29/09). El
                       menú de la tienda se ancla a la izquierda del botón; el
                       calendario, de 700px, pasa a una hoja centrada que ocupa el
                       ancho de la pantalla y se desplaza si no entra en alto. */
                    .dash-pop-tienda { right: auto !important; left: 0 !important; }
                    .dash-pop-cal {
                        position: fixed !important; left: 12px !important; right: 12px !important; top: 76px !important;
                        max-height: calc(100vh - 92px); max-height: calc(100dvh - 92px);
                        overflow-y: auto; border-radius: 16px;
                    }
                }
                @media (max-width: 560px) {
                    /* Dos alertas por fila a ~170px partían el título en cuatro
                       renglones y dejaban cards altísimas y desparejas. Ahora
                       van una abajo de la otra, alargadas: todo el ancho y solo
                       el alto que pide su texto (sin el mínimo de 80px ni el
                       espaciador que empujaba el "Ir →" al fondo). */
                    .dash-alerts   { grid-template-columns: minmax(0,1fr) !important; }
                    .dash-alert    { min-height: 0 !important; }
                    .dash-alert-sp { display: none !important; }
                }
                @media (max-width: 460px) {
                    .dash-page { padding: 14px 12px 40px !important; }
                    /* Antes acá caía a UNA columna: cinco cards de ~140px de
                       alto, una por fila, eran 700px de scroll para ver los
                       números de arriba. Se quedan en dos y la card se compacta
                       (clases ds-kpi-* en globals.css). */
                    .dash-kpis { gap: 8px !important; }
                    /* Con 6 cards en dos columnas se distribuyen exactamente 3 filas de 2 sin huérfanos */
                    .dash-act-row { grid-template-columns: 52px minmax(0,1fr) auto !important; padding: 12px 14px !important; }
                    .dash-charts { gap: 12px !important; }
                }

                /* ── Celular como app (≤768): Inicio propio. La compu no cambia:
                   todo lo de abajo vive dentro del media query. ── */
                .dm { display: none; }
                @media (max-width: 768px) {
                    .dash-page { padding: 16px 16px 32px !important; }
                    .dash-solo-compu { display: none !important; }
                    .dash-saludo h1 { font-size: 26px !important; }
                    .dm { display: flex; flex-direction: column; gap: 24px; margin-bottom: 24px; }
                    .dm-sec { display: flex; flex-direction: column; gap: 10px; }
                    .dm-h2 { margin: 0; font-size: 17px; font-weight: 600; color: var(--color-text); }
                    .dm-cab { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
                    .dm-lista { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; }
                    .dm-fila { min-height: 52px; width: 100%; box-sizing: border-box; padding: 0 12px 0 14px; display: flex; align-items: center; gap: 14px;
                        border: 0; border-top: 1px solid var(--color-border); background: transparent; color: var(--color-text);
                        font-family: inherit; font-size: 15px; text-align: left; cursor: pointer; }
                    .dm-fila:first-child { border-top: 0; }
                    .dm-fila:active { background: var(--color-surface-alt); }
                    .dm-num { min-width: 26px; font-family: "Geist Mono", monospace; font-variant-numeric: tabular-nums; font-size: 20px; font-weight: 600; }
                    .dm-chev { color: var(--color-muted); flex-shrink: 0; }
                    .dm-tienda { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 16px; padding: 8px 8px 16px 16px; display: flex; flex-direction: column; gap: 10px; }
                    .dm-link { display: flex; align-items: center; gap: 10px; color: var(--color-body); min-width: 0; }
                    .dm-link-txt { flex: 1; min-width: 0; font-family: "Geist Mono", monospace; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
                    .dm-icono { width: 44px; height: 44px; flex-shrink: 0; border: 0; border-radius: 12px; background: transparent; color: var(--color-body); display: grid; place-items: center; cursor: pointer; }
                    .dm-btns { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 10px; padding-right: 8px; }
                    .dm-btn1, .dm-btn2 { height: 48px; box-sizing: border-box; border-radius: 12px; display: flex; align-items: center; justify-content: center; gap: 8px;
                        font-family: inherit; font-size: 15px; font-weight: 600; text-decoration: none; cursor: pointer; }
                    .dm-btn1 { border: 0; background: var(--color-primary); color: var(--color-on-primary); }
                    .dm-btn2 { border: 1px solid var(--color-border-strong); background: var(--color-surface-alt); color: var(--color-text); }
                    .dm-btn1:disabled { opacity: .6; }
                    .dm-pausar { align-self: flex-start; min-height: 44px; padding: 0; border: 0; background: none; font-family: inherit; font-size: 14px; color: var(--color-muted); cursor: pointer; }
                    .dm-seg { display: flex; gap: 2px; background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 10px; padding: 3px; }
                    .dm-seg button { height: 38px; padding: 0 12px; border: 0; border-radius: 8px; background: transparent; color: var(--color-muted); font-family: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
                    .dm-seg button[aria-pressed="true"] { background: var(--color-surface-alt); color: var(--color-text); }
                    .dm-grilla { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 10px; }
                    .dm-kpi { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
                    .dm-kpi-l { font-size: 13px; color: var(--color-muted); }
                    .dm-kpi-v { font-family: "Geist Mono", monospace; font-variant-numeric: tabular-nums; font-size: 21px; font-weight: 600; color: var(--color-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
                    .dm-kpi-d { font-size: 12px; }
                    .dm-vinculo { align-self: flex-start; min-height: 44px; display: flex; align-items: center; gap: 4px; padding: 0; border: 0; background: none;
                        font-family: inherit; font-size: 14px; font-weight: 600; color: var(--color-primary); cursor: pointer; }
                    .dm-ped { min-height: 66px; }
                    .dm-ped-izq { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
                    .dm-ped-nom { font-size: 15px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
                    .dm-ped-sub { font-size: 13px; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
                    .dm-ped-der { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; flex-shrink: 0; }
                    .dm-ped-monto { font-family: "Geist Mono", monospace; font-variant-numeric: tabular-nums; font-size: 15px; font-weight: 600; }
                    .dm-ped-est { font-size: 12px; font-weight: 600; }
                    .dm-vacio { padding: 16px 14px; font-size: 14px; color: var(--color-muted); }
                }
            `}</style>

            {/* 1. Header */}
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
                <div className="dash-saludo">
                    <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', margin: 0, color: 'var(--color-text)' }}>
                        {saludoHora()}{nombreUsuario ? <>, <span style={{ color: 'var(--color-primary)' }}>{nombreUsuario}</span></> : ''}
                    </h1>
                    <div style={{ fontSize: 14, color: 'var(--color-muted)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span>{fechaLarga()}</span>
                        {/* Al cambiar de período con datos ya en pantalla, avisa que se
                            están actualizando (si no, se veían los números viejos sin señal). */}
                        {cargando && datos && <span style={{ fontSize: 12, color: 'var(--color-primary)' }}>· actualizando…</span>}
                    </div>
                </div>
                <div className="dash-solo-compu" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    {/* Segmented: Hoy / Semana / Mes */}
                    <div style={{ display: 'inline-flex', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 3 }}>
                        {PERIODOS.map((p, i) => (
                            <button key={p} className="ds-hover" onClick={() => { setPeriodo(i); setCalendarOpen(false) }} style={{ height: 30, padding: '0 12px', borderRadius: 6, border: 'none', background: i === periodo ? 'var(--color-bg)' : 'transparent', color: i === periodo ? 'var(--color-text)' : 'var(--color-muted)', fontSize: 13, fontWeight: i === periodo ? 600 : 500, fontFamily: 'inherit', boxShadow: i === periodo ? '0 1px 2px rgba(0,0,0,0.06)' : 'none' }}>{p}</button>
                        ))}
                    </div>

                    {/* Personalizado con calendario */}
                    <div style={{ position: 'relative' }} ref={calendarRef}>
                        <button
                            className="ds-hover"
                            onClick={() => { setPeriodo(-1); setCalendarOpen(o => !o) }}
                            style={{
                                height: 36, padding: '0 12px', borderRadius: 8,
                                border: `1px solid ${periodo === -1 ? 'var(--color-primary)' : 'var(--color-border)'}`,
                                background: periodo === -1 ? 'var(--color-primary-bg)' : 'var(--color-surface)',
                                color: periodo === -1 ? 'var(--color-primary)' : 'var(--color-muted)',
                                fontSize: 13, fontWeight: 500, fontFamily: 'inherit',
                                display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap',
                            }}
                        >
                            <CalendarDays size={14} />
                            {customRange && periodo === -1
                                ? `${fmtChip(customRange.start)}${customRange.end ? ` – ${fmtChip(customRange.end)}` : ''}`
                                : 'Personalizado'
                            }
                            <ChevronDown size={12} style={{ transform: calendarOpen ? 'rotate(180deg)' : 'none', transition: 'transform 150ms ease' }} />
                        </button>

                        {calendarOpen && (
                            <div className="dash-pop-cal" style={{ position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 500 }}>
                                <DateRangePicker
                                    onApply={(start, end) => {
                                        setCustomRange({ start, end })
                                        setPeriodo(-1)
                                        setCalendarOpen(false)
                                    }}
                                    onClose={() => setCalendarOpen(false)}
                                    initStart={customRange?.start}
                                    initEnd={customRange?.end ?? null}
                                />
                            </div>
                        )}
                    </div>

                    {publicada ? (
                        <div style={{ position: 'relative' }} ref={tiendaMenuRef}>
                            <Button variant="secondary" icon={<Globe size={15} />} loading={pausando} onClick={() => setTiendaMenuOpen(o => !o)} style={{ color: 'var(--color-success)' }}>
                                ✓ Tienda online
                            </Button>
                            {tiendaMenuOpen && (
                                <div className="dash-pop-tienda" style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, width: 200, zIndex: 200, background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 10, boxShadow: '0 6px 24px rgba(0,0,0,.12)', overflow: 'hidden' }}>
                                    <div style={{ padding: '9px 12px', borderBottom: '1px solid var(--color-border)', fontSize: 11.5, color: 'var(--color-muted)' }}>
                                        <div style={{ fontWeight: 600, color: 'var(--color-text)' }}>{k?.visitasTotal ?? k?.visitas ?? 0} visitas a la tienda</div>
                                        {(k?.visitasTotalDominio ?? 0) > 0 ? (
                                            <div style={{ marginTop: 2 }}>{k?.visitasTotalSubdominio ?? 0} subdom. · {k?.visitasTotalDominio} propio</div>
                                        ) : (
                                            <div style={{ marginTop: 2 }}>subdominio y dominio propio</div>
                                        )}
                                    </div>
                                    <a
                                        href={subdominio ? tenantUrl(subdominio, '/') : undefined}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="ds-hover"
                                        onClick={() => setTiendaMenuOpen(false)}
                                        style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', fontSize: 13, color: 'var(--color-text)', textDecoration: 'none' }}
                                    >
                                        <ExternalLink size={14} />
                                        Ver tienda
                                    </a>
                                    <button
                                        className="ds-hover"
                                        onClick={() => { setTiendaMenuOpen(false); setModalPausar(true) }}
                                        style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', padding: '9px 12px', fontSize: 13, color: 'var(--color-text)', border: 'none', borderTop: '1px solid var(--color-border)', background: 'transparent', fontFamily: 'inherit' }}
                                    >
                                        <PauseCircle size={14} />
                                        Pausar tienda
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <Button variant="outline" icon={<Globe size={15} />} loading={publicando} onClick={() => void publicar()}>
                            Publicar tienda
                        </Button>
                    )}
                </div>
            </div>

            <Modal
                isOpen={modalPausar}
                onClose={() => setModalPausar(false)}
                title="¿Pausar la tienda?"
                variant="danger"
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setModalPausar(false)}>Cancelar</Button>
                        <Button variant="danger" onClick={() => void pausarTienda()}>Sí, pausar</Button>
                    </>
                }
            >
                <div style={{ fontSize: 14, color: 'var(--color-body)', lineHeight: 1.6 }}>
                    Tu tienda deja de estar visible para tus clientes. Los datos se conservan y podés reactivarla cuando quieras.
                </div>
            </Modal>

            {/* Error de carga, con reintento */}
            {errorCarga && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: 'var(--color-error-bg)', border: '1px solid var(--color-border)', borderRadius: 10, marginBottom: 12 }}>
                    <span style={{ fontSize: 13, color: 'var(--color-error)', flex: 1 }}>{errorCarga}</span>
                    <Button variant="outline" size="sm" onClick={() => setReintento(n => n + 1)}>Reintentar</Button>
                </div>
            )}

            {/* ── Celular (≤768): Inicio como app. Tienda, Para atender, Tus
                números y Últimos pedidos, con los mismos datos de arriba. ── */}
            <div className="dm">
                {celular && <ManejaPorWhatsapp onToast={setToast} onVerPlan={verPlan} compacto />}
                {linkTienda && (
                    <section aria-label="Tu tienda" className="dm-tienda">
                        <div className="dm-link">
                            <Globe size={20} aria-hidden="true" style={{ flexShrink: 0 }} />
                            <span className="dm-link-txt">{linkTiendaCorto}</span>
                            <button type="button" className="dm-icono" aria-label="Copiar link" onClick={() => void copiarLink()}>
                                <Copy size={20} aria-hidden="true" />
                            </button>
                        </div>
                        {publicada ? (
                            <>
                                <div className="dm-btns">
                                    <button type="button" className="dm-btn1" onClick={() => void compartirTienda()}>
                                        <Share2 size={18} aria-hidden="true" />Compartir
                                    </button>
                                    <a className="dm-btn2" href={linkTienda} target="_blank" rel="noopener noreferrer">
                                        <ExternalLink size={18} aria-hidden="true" />Ver tienda
                                    </a>
                                </div>
                                <button type="button" className="dm-pausar" disabled={pausando} onClick={() => setModalPausar(true)}>Pausar tienda</button>
                            </>
                        ) : (
                            <div className="dm-btns">
                                <button type="button" className="dm-btn1" disabled={publicando} onClick={() => void publicar()}>
                                    <Globe size={18} aria-hidden="true" />{publicando ? 'Publicando…' : 'Publicar tienda'}
                                </button>
                                <a className="dm-btn2" href={linkTienda} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink size={18} aria-hidden="true" />Ver tienda
                                </a>
                            </div>
                        )}
                    </section>
                )}

                <section className="dm-sec">
                    <h2 className="dm-h2">Para atender</h2>
                    <div className="dm-lista">
                        {cargandoKpis ? (
                            <div className="dm-fila" aria-hidden="true"><Skeleton width={26} height={20} /><Skeleton width="60%" height={13} delay={60} /></div>
                        ) : paraAtender.length === 0 ? (
                            <div className="dm-fila" style={{ cursor: 'default', color: 'var(--color-success)', fontWeight: 600 }}>
                                <Check size={18} strokeWidth={2.2} aria-hidden="true" /> Sin alertas activas
                            </div>
                        ) : paraAtender.map(f => (
                            <button key={f.id} type="button" className="dm-fila" onClick={() => goSeccion(f.seccion)}>
                                <span className="dm-num" style={{ color: f.color }}>{f.n}</span>
                                <span style={{ flex: 1, minWidth: 0 }}>{f.texto}</span>
                                <ChevronRight size={18} className="dm-chev" aria-hidden="true" />
                            </button>
                        ))}
                    </div>
                </section>

                <section className="dm-sec" style={{ gap: 12 }}>
                    <div className="dm-cab">
                        <h2 className="dm-h2">Tus números</h2>
                        <div className="dm-seg" role="group" aria-label="Período">
                            {PERIODOS.map((p, i) => (
                                <button key={p} type="button" aria-pressed={i === periodo} onClick={() => { setPeriodo(i); setCalendarOpen(false) }}>{p}</button>
                            ))}
                        </div>
                    </div>
                    <div className="dm-grilla">
                        {([
                            { l: 'Ventas', v: k ? fmtMoney(k.ventas) : '', dl: d?.ventas },
                            { l: 'Pedidos', v: k ? String(k.pedidos) : '', dl: d?.pedidos },
                            { l: 'Visitas', v: k ? String(k.visitas ?? 0) : '', dl: d?.visitas },
                            { l: 'Ticket promedio', v: k ? fmtMoney(k.ticketPromedio) : '', dl: d?.ticketPromedio },
                        ] as { l: string; v: string; dl?: number }[]).map(t => (
                            <div key={t.l} className="dm-kpi">
                                <span className="dm-kpi-l">{t.l}</span>
                                {cargandoKpis ? <Skeleton width="70%" height={22} /> : <span className="dm-kpi-v">{t.v}</span>}
                                {!cargandoKpis && t.dl != null && (
                                    <span className="dm-kpi-d" style={{ color: t.dl > 0 ? 'var(--color-success)' : 'var(--color-muted)' }}>
                                        {t.dl === 0 ? 'Igual que antes' : `${t.dl > 0 ? '+' : '−'}${Math.abs(t.dl) > 999 ? '>999' : Math.round(Math.abs(t.dl))}% vs. anterior`}
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                    <button type="button" className="dm-vinculo" onClick={() => goSeccion('reportes')}>
                        Ver reportes completos <ChevronRight size={16} aria-hidden="true" />
                    </button>
                </section>

                <section className="dm-sec">
                    <div className="dm-cab">
                        <h2 className="dm-h2">Últimos pedidos</h2>
                        <button type="button" className="dm-vinculo" style={{ alignSelf: 'center' }} onClick={() => goSeccion('pedidos')}>Ver todos</button>
                    </div>
                    <div className="dm-lista">
                        {cargandoKpis ? (
                            [0, 1, 2].map(i => (
                                <div key={i} className="dm-fila dm-ped" aria-hidden="true">
                                    <div className="dm-ped-izq"><Skeleton width="55%" height={13} delay={i * 80} /><Skeleton width="40%" height={11} delay={i * 80 + 40} /></div>
                                    <Skeleton width={70} height={13} delay={i * 80 + 60} />
                                </div>
                            ))
                        ) : (datos?.actividad.length ?? 0) === 0 ? (
                            <div className="dm-vacio">Todavía no hay pedidos. Cuando entre el primero, lo vas a ver acá.</div>
                        ) : (datos?.actividad ?? []).slice(0, 5).map(p => {
                            const est = ESTADO_MOVIL[API_A_UI[p.status]]
                            return (
                                <button key={p.id} type="button" className="dm-fila dm-ped" onClick={() => goSeccion('pedidos', { vista: 'detalle', id: p.id })}>
                                    <span className="dm-ped-izq">
                                        <span className="dm-ped-nom">{p.customerName ?? 'Sin cliente'}</span>
                                        <span className="dm-ped-sub">#{p.orderNumber} · {fechaRelativa(p.createdAt)}</span>
                                    </span>
                                    <span className="dm-ped-der">
                                        <span className="dm-ped-monto">{fmtMoney(p.total)}</span>
                                        <span className="dm-ped-est" style={{ color: est.color }}>{est.label}</span>
                                    </span>
                                </button>
                            )
                        })}
                    </div>
                </section>
            </div>

            {/* 2. KPIs */}
            <div className="dash-kpis dash-solo-compu" style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 12, marginBottom: 16 }}>
                {/* "Ganancias": ingresos de los productos con costo cargado − su costo − devoluciones aprobadas (ver
                    kpisDe() en reports.service.ts). Los productos sin costo no entran, y se avisa abajo cuánto cubre. */}
                <KpiCard
                    label="Ganancias"
                    value={k?.ganancias ?? 0}
                    delta={d?.ganancias ?? 0}
                    prefix="$"
                    accent="#3B82F6"
                    icon={Banknote}
                    loading={cargandoKpis}
                    footnote={
                        <>
                            <span style={{ display: 'block', fontSize: 11, color: 'var(--color-muted)' }}>neta de costos y devoluciones</span>
                            {k?.gananciaCoberturaPct != null && k.gananciaCoberturaPct < 100 && (
                                <span
                                    style={{ display: 'block', fontSize: 11, color: 'var(--color-muted)', marginTop: 2 }}
                                    title="Los productos sin costo cargado no se cuentan: cargá el campo Costo en Productos para que la ganancia los incluya."
                                >
                                    {k.gananciaCoberturaPct <= 0 ? 'ningún producto tiene costo cargado' : `solo el ${Math.round(k.gananciaCoberturaPct)}% de lo vendido tiene costo`}
                                </span>
                            )}
                        </>
                    }
                />
                <KpiCard label="Pedidos" value={k?.pedidos ?? 0} delta={d?.pedidos ?? 0} accent="#10B981" icon={ShoppingBag} loading={cargandoKpis} footnote={k && k.pedidosPendientes > 0 ? <span style={{ fontSize: 11, color: 'var(--color-muted)' }}>{k.pedidosPendientes} pendiente{k.pedidosPendientes === 1 ? '' : 's'}</span> : undefined} />
                <KpiCard label="Ticket promedio" value={k?.ticketPromedio ?? 0} delta={d?.ticketPromedio ?? 0} prefix="$" accent="#8B5CF6" icon={BarChart3} loading={cargandoKpis} />
                <KpiCard label="Clientes nuevos" value={k?.clientesNuevos ?? 0} delta={d?.clientesNuevos ?? 0} accent="#F59E0B" icon={Users} loading={cargandoKpis} />
                {/* Contador de visitas a la tienda: subdominio y dominio propio */}
                <KpiCard
                    label="Visitas"
                    value={k?.visitas ?? 0}
                    delta={d?.visitas ?? 0}
                    accent="#06B6D4"
                    icon={Eye}
                    loading={cargandoKpis}
                    footnote={
                        k ? (
                            <span style={{ fontSize: 11, color: 'var(--color-muted)' }} title={`Total acumulado: ${k.visitasTotal ?? k.visitas ?? 0} visitas`}>
                                {(k.visitasDominio ?? 0) > 0
                                    ? `${k.visitasSubdominio ?? 0} subdom. · ${k.visitasDominio} propio`
                                    : `${k.visitasTotal ?? k.visitas ?? 0} en total`}
                            </span>
                        ) : undefined
                    }
                />
                {/* Comisión real que Mercado Pago le cobró al negocio en el período
                    (suma de fee_details de cada pago aprobado, no una tasa
                    estimada) — invertirColor porque acá "subió" es lo malo. */}
                <KpiCard label="Comisión MP" value={k?.comisionMp ?? 0} delta={d?.comisionMp ?? 0} prefix="$" accent="#EF4444" icon={Receipt} loading={cargandoKpis} invertirColor footnote={<span style={{ fontSize: 11, color: 'var(--color-muted)' }}>sobre pagos con MP</span>} />
            </div>

            {/* 3. Alertas */}
            <div className="dash-solo-compu">
            {cargandoKpis ? (
                <Card padding="sm" style={{ marginBottom: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <Skeleton width={16} height={16} radius={5} />
                        <Skeleton width={120} height={12} delay={60} />
                    </div>
                </Card>
            ) : alertas.length > 0 ? (
                <Card padding="sm" style={{ marginBottom: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                        <Bell size={15} style={{ color: 'var(--color-warning)' }} />
                        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>{alertas.length} alerta{alertas.length === 1 ? '' : 's'}</span>
                        <div style={{ flex: 1 }} />
                        <button className="ds-link" onClick={() => setDescartadas(alertas.map(a => a.id))} style={{ background: 'none', border: 'none', color: 'var(--color-muted)', fontSize: 12, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit' }}>Limpiar todas</button>
                    </div>
                    <div className="dash-alerts" style={{ display: 'grid', gridTemplateColumns: `repeat(${alertas.length}, 1fr)`, gap: 10 }}>
                        {alertas.map(a => {
                            const col = a.nivel === 'danger' ? 'var(--color-error)' : 'var(--color-warning)'
                            const bg  = a.nivel === 'danger' ? 'var(--color-error-bg)' : 'var(--color-warning-bg)'
                            return (
                                <div key={a.id} className="dash-alert" style={{ background: bg, borderLeft: `3px solid ${col}`, borderRadius: 8, padding: '10px 12px 10px 14px', display: 'flex', flexDirection: 'column', gap: 0, minHeight: 80 }}>
                                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-text)', lineHeight: 1.4 }}>{a.titulo}</div>
                                            {a.desc && <div style={{ fontSize: 11.5, color: 'var(--color-muted)', marginTop: 2, lineHeight: 1.35 }}>{a.desc}</div>}
                                        </div>
                                        <button className="ds-hover" onClick={() => setDescartadas(ds => [...ds, a.id])} style={{ width: 20, height: 20, borderRadius: 4, border: 'none', background: 'transparent', color: 'var(--color-muted)', display: 'grid', placeItems: 'center', flexShrink: 0, marginTop: 1 }}><X size={12} strokeWidth={2} /></button>
                                    </div>
                                    <div className="dash-alert-sp" style={{ flex: 1 }} />
                                    <button className="ds-link" onClick={() => goSeccion(a.seccion, a.extra)} style={{ marginTop: 8, background: 'none', border: 'none', color: 'var(--color-primary)', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', padding: 0, textAlign: 'left', alignSelf: 'flex-start' }}>Ir →</button>
                                </div>
                            )
                        })}
                    </div>
                </Card>
            ) : (
                <Card padding="sm" style={{ marginBottom: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--color-success)', fontSize: 13, fontWeight: 600 }}>
                        <Check size={16} strokeWidth={2.2} /> Sin alertas activas
                    </div>
                </Card>
            )}
            </div>

            {/* Manejar la tienda escribiéndole a Orbi por WhatsApp (solo si está disponible).
                En el celular va compacta, arriba de todo (bloque .dm). */}
            {!celular && <ManejaPorWhatsapp onToast={setToast} onVerPlan={verPlan} />}

            {/* 4. Ventas semana + Top */}
            <div className="dash-charts dash-solo-compu" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.7fr) minmax(0,1fr)', gap: 16, marginBottom: 16 }}>
                <Card>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                        <div>
                            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>Ventas de la semana</div>
                            <div style={{ fontSize: 12, color: deltaSemana === null ? 'var(--color-muted)' : deltaSemana >= 0 ? 'var(--color-success)' : 'var(--color-error)' }}>
                                {deltaSemana === null ? 'vs semana anterior' : `${deltaSemana >= 0 ? '▲ +' : '▼ -'}${Math.abs(deltaSemana) > 999 ? '>999' : Math.abs(deltaSemana)}% vs semana anterior`}
                            </div>
                        </div>
                        <button className="ds-hover" onClick={() => setExpand('ventas')} style={iconBtn}><Maximize2 size={15} /></button>
                    </div>
                    {cargandoKpis ? (
                        <SkeletonBarras height={280} />
                    ) : (
                        <LineChart data={datos?.serieSemana.valores ?? []} labels={datos?.serieSemana.labels ?? []} height={280} formatValue={money} />
                    )}
                </Card>
                <Card>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>Top</div>
                        <button className="ds-hover" onClick={() => setExpand('top')} style={iconBtn}><Maximize2 size={15} /></button>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
                        {([['productos', 'Productos'], ['categorias', 'Categorías'], ['canal', 'Canal']] as ['productos' | 'categorias' | 'canal', string][]).map(([id, l]) => {
                            const a = topView === id
                            return <button key={id} className="ds-hover" onClick={() => setTopView(id)} style={{ height: 26, padding: '0 10px', borderRadius: 9999, border: 'none', background: a ? 'var(--color-primary-bg)' : 'var(--color-surface-alt)', color: a ? 'var(--color-primary)' : 'var(--color-muted)', fontSize: 12, fontWeight: a ? 600 : 500, fontFamily: 'inherit' }}>{l}</button>
                        })}
                    </div>
                    {cargandoKpis ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }} aria-hidden="true">
                            {[0, 1, 2, 3, 4].map(i => (
                                <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                        <Skeleton width={22} height={22} radius={6} delay={i * 90} />
                                        <Skeleton width={`${[62, 48, 70, 44, 56][i]}%`} height={11} delay={i * 90 + 40} />
                                    </div>
                                    <Skeleton width="100%" height={6} radius={9999} delay={i * 90 + 80} />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <>
                            {topView === 'productos' && (topProductos.length > 0
                                ? <TopProductos productos={topProductos} />
                                : <VacioTop texto="Sin ventas en el período elegido." />)}
                            {topView === 'categorias' && ((datos?.top.categorias.length ?? 0) > 0
                                ? <BarChart color="#8B5CF6" data={datos?.top.categorias ?? []} />
                                : <VacioTop texto="Sin ventas por categoría en el período." />)}
                            {topView === 'canal' && (!sinVentasEnCanal
                                ? <DonutChart size={140} data={(datos?.top.canal ?? []).map((c, i) => ({ label: c.label, value: c.value, color: i === 0 ? '#3B82F6' : '#10B981' }))} />
                                : <VacioTop texto="Sin ventas en el período elegido." />)}
                        </>
                    )}
                </Card>
            </div>

            {/* 4b. Métricas avanzadas — desplegable, carga recién al abrirse. Usa el
                mismo rango que el selector de período de arriba. */}
            <div className="dash-solo-compu">
                <MetricasAvanzadas from={rango.from} to={rango.to} onIrACatalogo={() => goSeccion('catalogo')} />
            </div>

            {/* 5. Actividad reciente */}
            <div className="dash-solo-compu">
            <Card padding="md" style={{ padding: 0, marginBottom: 16 }}>
                <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>Actividad reciente</span>
                    <button className="ds-link" onClick={() => goSeccion('pedidos')} style={{ background: 'none', border: 'none', color: 'var(--color-primary)', fontSize: 12, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit' }}>Ver todos →</button>
                </div>
                {cargandoKpis ? (
                    <SkeletonFilas filas={5} />
                ) : (datos?.actividad.length ?? 0) === 0 ? (
                    <div style={{ padding: '28px 16px', textAlign: 'center', fontSize: 13.5, color: 'var(--color-muted)' }}>
                        Todavía no hay pedidos. Cuando entre el primero, lo vas a ver acá.
                    </div>
                ) : (
                    (datos?.actividad ?? []).map((p, i, arr) => (
                        <div key={p.id} className="ds-hover dash-act-row" onClick={() => goSeccion('pedidos', { vista: 'detalle', id: p.id })} style={{ display: 'grid', gridTemplateColumns: '90px 1fr auto 130px 70px', alignItems: 'center', gap: 12, padding: '12px 20px', borderBottom: i < arr.length - 1 ? '1px solid var(--color-border)' : 'none' }}>
                            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-primary)', fontFamily: '"Geist Mono", monospace' }}>#{p.orderNumber}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                                <Avatar name={p.customerName ?? 'Sin cliente'} size={24} />
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ fontSize: 13, color: 'var(--color-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.customerName ?? 'Sin cliente'}</div>
                                    {/* Qué compró: la actividad cuenta la venta, no solo un monto */}
                                    {p.productos && (
                                        <div style={{ fontSize: 11, color: 'var(--color-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.productos}</div>
                                    )}
                                </div>
                            </div>
                            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', fontFamily: '"Geist Mono", monospace' }}>{fmtMoney(p.total)}</span>
                            <span className="dash-act-hide"><Badge status={API_A_UI[p.status]} size="sm" /></span>
                            <span className="dash-act-hide" style={{ fontSize: 11, color: 'var(--color-muted)', fontFamily: '"Geist Mono", monospace', textAlign: 'right' }}>{fechaRelativa(p.createdAt)}</span>
                        </div>
                    ))
                )}
            </Card>
            </div>

            {/* Modales de expandir */}
            <Modal isOpen={expand === 'ventas'} onClose={() => setExpand(null)} title="Ventas de la semana" maxWidth={760}>
                <LineChart data={datos?.serieSemana.valores ?? []} labels={datos?.serieSemana.labels ?? []} height={340} formatValue={money} />
            </Modal>
            <Modal isOpen={expand === 'top'} onClose={() => setExpand(null)} title="Top productos" maxWidth={760}>
                {topProductos.length > 0 ? <TopProductos productos={topProductos} /> : <VacioTop texto="Sin ventas en el período elegido." />}
            </Modal>

            {toast && (
                <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 9000 }}>
                    <Toast variant={toastEsError(toast) ? 'error' : 'success'} title={toast} onClose={() => setToast(null)} />
                </div>
            )}
        </div>
    )
}

function VacioTop({ texto }: { texto: string }) {
    return <div style={{ padding: '28px 8px', textAlign: 'center', fontSize: 13, color: 'var(--color-muted)' }}>{texto}</div>
}

const pageWrap: React.CSSProperties = { padding: '24px 32px 64px', maxWidth: 1280, width: '100%', margin: '0 auto', boxSizing: 'border-box' }
const iconBtn: React.CSSProperties = { width: 28, height: 28, borderRadius: 6, border: 'none', background: 'transparent', color: 'var(--color-muted)', cursor: 'pointer', display: 'grid', placeItems: 'center' }
