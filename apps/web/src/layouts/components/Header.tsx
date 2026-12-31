import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/router'
import { ArrowLeftRight, Bell, Moon, Plus, Sun, Search, LogOut, User, AlertCircle, AlertTriangle, Clock, X, Menu, ArrowLeft, ShoppingBag, Users, Package, Tag, LayoutGrid, Store, Check, MessageSquare } from 'lucide-react'
import { conFundidoDeTema, esOscuro, useDarkMode, type TemaPreferencia } from '@/hooks/useDarkMode'
import { useAuth } from '@/hooks/useAuth'
import { nombreConversacion } from '@/modules/ventas/panel/mensajes/mock/mensajes.mock'
import {
    ApiError, getUnreadConversationsCount, panelSearch, panelGetProfile, panelUpdateTheme, panelGetSubscription,
    panelGetUnreadNotificationsCount, panelGetNotifications, panelMarkNotificationRead, panelMarkAllNotificationsRead,
    type ApiSearchResults, type ApiNotification, type ApiSubscription, type MemberProfile,
} from '@/lib/api'
import { estadoCortesiaDe, EVENTO_SUSCRIPCION_ACTUALIZADA } from '@/lib/cortesia'
import { useEnApp } from '@/lib/app/enApp'
import dynamic from 'next/dynamic'
import { Skeleton, SkeletonText } from '@/design-system/components/Skeleton'
import { fmtMoney } from '@/lib/utils'
import { adminPath, currentSlug } from '@/lib/tenant'
import { esVisitanteDemo } from '@/lib/demo/modo'
import { useEspacios } from '@/components/cuenta/useEspacios'
import { detalleDe } from '@/lib/auth/espacios'
import { useOrbiStore } from '@/components/orbi/useOrbiStore'
import { OrbiPet } from '@/components/orbi/pet/OrbiPet'
import AyudaBoton from '@/modules/ventas/panel/ayuda/AyudaBoton'
import NovedadesBoton from '@/modules/ventas/panel/ayuda/NovedadesBoton'
import BotonWhatsappOrbi from '@/modules/ventas/panel/whatsapp/BotonWhatsappOrbi'
import { ID_PANEL_ORBI } from '@/components/orbi/types'
import { esRubroTurismo } from '@/modules/turismo/tipos'
import { destinoDeVolver, esRaiz, tituloMovil, MEDIA_APP } from './appMovil'

// El detalle de temporada (la tirita de esferas y estrellas de Navidad y Año Nuevo): se carga después
// de que el panel ya está en pantalla, y solo se dibuja si la temática vigente de orbita.site lo pide.
const DetalleDeTemporada = dynamic(() => import('@/design-system/temporada/DetalleDeTemporada'), { ssr: false })

const seccionLabels: Record<string, string> = {
    dashboard: 'Inicio',
    pedidos: 'Pedidos',
    catalogo: 'Catálogo',
    clientes: 'Clientes',
    reportes: 'Reportes',
    inventario: 'Inventario',
    descuentos: 'Descuentos',
    cupones: 'Cupones',
    mensajes: 'Mensajes',
    difusion: 'Difusión',
    configuracion: 'Configuración',
    perfil: 'Mi perfil',
    manual: 'Manual',
}

const DESCUENTOS_VISTA_LABELS: Record<string, string> = {
    crear: 'Crear descuento',
    editar: 'Editar descuento',
    detalle: 'Detalle',
    metricas: 'Rendimiento',
}

const CUPONES_VISTA_LABELS: Record<string, string> = {
    crear: 'Crear cupón',
    editar: 'Editar cupón',
}

type BcItem = { label: string; onClick?: () => void }

interface Notif { id: string; nivel: 'danger' | 'warning' | 'info'; titulo: string; desc: string; tiempo: string; leida: boolean }

// (RBT-645) La campana conecta contra el motor de notificaciones real: cuenta
// no leídas por polling cada 15s (mismo patrón que el contador de mensajes
// del Sidebar) y trae la lista al abrir el popover.
const nivelDe = (level: ApiNotification['level']): Notif['nivel'] =>
    level === 'DANGER' ? 'danger' : level === 'WARNING' ? 'warning' : 'info'

const tiempoRelativo = (iso: string): string => {
    const diffMs = Date.now() - new Date(iso).getTime()
    const min = Math.floor(diffMs / 60000)
    if (min < 1) return 'ahora'
    if (min < 60) return `hace ${min} min`
    const h = Math.floor(min / 60)
    if (h < 24) return `hace ${h} h`
    return `hace ${Math.floor(h / 24)} d`
}

// Los roles de fábrica llegan con el nombre técnico en inglés; se muestran en
// español. Un rol custom se muestra tal cual lo nombró el negocio.
// "Propietario" en TODOS lados (acá, Mi Perfil, Equipo, invitaciones): una
// sola palabra por rol, y owner/admin son el mismo rol (acceso total).
const NOMBRES_ROL: Record<string, string> = { owner: 'Propietario', admin: 'Propietario', empleado: 'Empleado' }
const iniciales = (nombre: string) =>
    nombre.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? '').join('') || '·'

interface Props { onMenuClick: () => void }

export default function Header({ onMenuClick }: Props) {
    const { isDark, tema, setTema } = useDarkMode()

    // (Alex) El botón "Cerrar sesión" ya andaba; ahora además los datos del menú
    // (nombre, rol, email, iniciales) salen de la sesión real en vez de estar
    // hardcodeados.
    const { logout, user } = useAuth()
    const esTurismo = user?.type === 'member' && esRubroTurismo(user.business.industry)

    // Orbi en la barra, al lado de la búsqueda (en escritorio y en el celular,
    // donde el trigger del menú lateral queda dentro del drawer cerrado). Mismo
    // store que el del sidebar y que Ctrl+K: abren y cierran el mismo panel.
    const orbiAbierto = useOrbiStore(s => s.isOpen)
    const alternarOrbi = useOrbiStore(s => s.toggle)

    // RBT-646: al entrar al panel, si el member tiene una preferencia de tema
    // guardada distinta a la de este navegador (por ejemplo, la cambió desde
    // otro dispositivo), se aplica la del servidor. Solo para member — no
    // tiene sentido para platform_admin/customer, que no tienen esta pantalla.
    //
    // `eligioAhora`: si la persona ya tocó el botón de acá al lado mientras el
    // perfil venía en camino, gana lo que acaba de elegir — si no, la
    // respuesta del servidor le pisaba el cambio recién hecho.
    const eligioAhora = useRef(false)
    useEffect(() => {
        if (user?.type !== 'member') return
        let cancelado = false
        panelGetProfile().then((p) => {
            if (cancelado || eligioAhora.current) return
            const t = p.themePreference.toLowerCase() as TemaPreferencia
            if (t !== tema) setTema(t)
        }).catch(() => {})
        return () => { cancelado = true }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.type])

    // El botón de tema del header tiene que guardar la preferencia en el
    // servidor, igual que el selector de Mi Perfil (handleCambiarTema ahí).
    // Sin esto el cambio quedaba SOLO en localStorage y, al recargar, el
    // efecto de arriba leía el valor viejo del perfil y lo revertía: "pongo
    // tema blanco y cuando reinicio vuelve al oscuro" (Ale, 20/09).
    const cambiarTema = (t: TemaPreferencia) => {
        eligioAhora.current = true
        // Con fundido, como los paneles de reservas (pedido de Ale, 04/11: "modo
        // oscuro y claro para todo … con ese efecto"): la noche baja desde arriba
        // y el día sube desde abajo (globals.css, "Cambio de tema con fundido").
        conFundidoDeTema(esOscuro(t), () => setTema(t))
        if (user?.type !== 'member') return
        // Falla de red: el tema igual quedó aplicado y guardado en este
        // navegador — mismo criterio que Mi Perfil, no se interrumpe a nadie.
        panelUpdateTheme(t.toUpperCase() as MemberProfile['themePreference']).catch(() => {})
    }

    // (RBT-645) Polling del contador de no leídas — solo para member, cada
    // 15s (mismo intervalo que usa el Sidebar para mensajes). Corta el
    // intervalo en 403/401 en vez de reintentar para siempre — mismo
    // criterio que getUnreadConversationsCount() en Sidebar.tsx (ver el
    // comentario ahí: negocio en SHOWCASE, o sesión que no logra refrescar).
    useEffect(() => {
        if (user?.type !== 'member') return
        let cancelado = false
        const cargar = () => {
            panelGetUnreadNotificationsCount()
                .then(r => { if (!cancelado) setUnreadCount(r.count) })
                .catch(err => { if (err instanceof ApiError && (err.status === 403 || err.status === 401)) clearInterval(interval) })
        }
        cargar()
        const interval = setInterval(cargar, 15000)
        return () => { cancelado = true; clearInterval(interval) }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.type])

    const cerrarSesion = async () => {
        await logout()
        window.location.href = '/login'   // con recarga completa: así maneja el equipo la vuelta al login
    }
    const nombreUsuario = user?.type === 'member' ? user.member.name
        : user?.type === 'platform_admin' ? user.admin.name
        : user?.type === 'customer' ? [user.customer.firstName, user.customer.lastName].filter(Boolean).join(' ')
        : ''
    const emailUsuario = user?.type === 'member' ? user.member.email
        : user?.type === 'platform_admin' ? user.admin.email
        : user?.type === 'customer' ? (user.customer.email ?? '')
        : ''
    const rolUsuario = user?.type === 'member' ? (NOMBRES_ROL[user.role] ?? user.role)
        : user?.type === 'platform_admin' ? 'Super Admin'
        : ''
    const router = useRouter()
    const { query } = router
    const negocioId   = currentSlug() ?? (query.negocioId as string) ?? 'rama-tienda'
    // Con el catch-all [...slug], módulo y sección son los últimos dos
    // segmentos de la URL (query.moduloPadre/query.seccion ya no existen):
    // sin esto el breadcrumb quedaba "Ventas ›" colgado, sin la pantalla actual.
    const partesSlug  = query.slug
    const ultimoSeg   = Array.isArray(partesSlug) ? partesSlug[partesSlug.length - 1] : undefined
    const anteultimo  = Array.isArray(partesSlug) ? partesSlug[partesSlug.length - 2] : undefined
    const moduloPadre = (anteultimo ?? (query.moduloPadre as string)) ?? 'ventas'
    const seccion     = (ultimoSeg ?? (query.seccion as string)) ?? ''
    const vista       = (query.vista       as string) ?? ''

    const [userMenuAbierto, setUserMenuAbierto] = useState(false)
    const espacios = useEspacios(userMenuAbierto)
    const [notifOpen,       setNotifOpen]       = useState(false)
    const [notifs,          setNotifs]           = useState<Notif[]>([])
    // La campana pide las notificaciones recién al abrirse y la API puede
    // tardar unos segundos: sin este flag el panel mostraba "Todo en orden ✓"
    // mientras todavía estaba cargando — parecía vacío teniendo 6 sin leer.
    const [notifsCargando,  setNotifsCargando]   = useState(false)
    const [notifsError,     setNotifsError]      = useState(false)
    const [limpiarFallo,    setLimpiarFallo]     = useState(false)
    const [unreadCount,     setUnreadCount]       = useState(0)
    const [sub,             setSub]               = useState<ApiSubscription | null>(null)
    const puedeGestionarSuscripcion = user?.type === 'member' && (user.role === 'owner' || user.role === 'admin') && !esVisitanteDemo()

    useEffect(() => {
        if (!puedeGestionarSuscripcion) return
        let cancelado = false
        const cargar = () => {
            panelGetSubscription()
                .then(s => { if (!cancelado) setSub(s) })
                .catch(() => {})
        }
        cargar()
        window.addEventListener('focus', cargar)
        window.addEventListener(EVENTO_SUSCRIPCION_ACTUALIZADA, cargar)
        return () => {
            cancelado = true
            window.removeEventListener('focus', cargar)
            window.removeEventListener(EVENTO_SUSCRIPCION_ACTUALIZADA, cargar)
        }
    }, [puedeGestionarSuscripcion])

    const cortesia = estadoCortesiaDe(puedeGestionarSuscripcion ? sub : null)
    // Dentro de la app de celular el aviso de cortesía informa, pero no invita
    // a pagar: las tiendas de apps no lo permiten (lib/app/enApp.ts).
    const enLaApp = useEnApp()

    // Panel como app en el celular (solo rubro tienda; turismo sigue con su
    // menú lateral): sin hamburguesa ni avatar —eso vive en Más— y con un
    // acceso a Mensajes al lado de la campana.
    const [celular, setCelular] = useState(false)
    useEffect(() => {
        const mq = window.matchMedia(MEDIA_APP)
        const actualizar = () => setCelular(mq.matches)
        actualizar()
        mq.addEventListener('change', actualizar)
        return () => mq.removeEventListener('change', actualizar)
    }, [])
    const appMovil = user?.type === 'member' && !esTurismo
    const veMensajes = user?.type === 'member' && (user.role === 'owner' || user.permissions.includes('messages.view'))
    const [mensajesNoLeidos, setMensajesNoLeidos] = useState(0)
    useEffect(() => {
        if (!celular || !appMovil || !veMensajes) return
        let cancelado = false
        let intervalo: ReturnType<typeof setInterval> | undefined
        const cargar = () => getUnreadConversationsCount()
            .then(r => { if (!cancelado) setMensajesNoLeidos(r.count) })
            .catch(err => { if (err instanceof ApiError && (err.status === 403 || err.status === 401)) clearInterval(intervalo) })
        cargar()
        intervalo = setInterval(cargar, 30000)
        return () => { cancelado = true; clearInterval(intervalo) }
    }, [celular, appMovil, veMensajes])

    const menuRef  = useRef<HTMLDivElement>(null)
    const notifRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            if (menuRef.current  && !menuRef.current.contains(e.target  as Node)) setUserMenuAbierto(false)
            if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false)
        }
        // Escape cierra los dos desplegables, como cualquier menú. Es también lo
        // que manda el botón atrás de Android en la app de celular (apps/mobile,
        // README § El contrato con la web).
        function handleEscape(e: KeyboardEvent) {
            if (e.key !== 'Escape') return
            setUserMenuAbierto(false)
            setNotifOpen(false)
        }
        document.addEventListener('mousedown', handleClickOutside)
        document.addEventListener('keydown', handleEscape)
        return () => {
            document.removeEventListener('mousedown', handleClickOutside)
            document.removeEventListener('keydown', handleEscape)
        }
    }, [])

    const irA = (sec: string, v?: string) => {
        router.push({ pathname: adminPath(negocioId, moduloPadre, sec), query: v ? { vista: v } : undefined })
    }

    const buildBreadcrumb = (): BcItem[] => {
        if (esTurismo) {
            if (seccion === 'catalogo') return [{ label: 'Destinos' }]
            if (seccion === 'categorias') return [{ label: 'Zonas y categorías' }]
            if (seccion === 'vehiculos') return [{ label: 'Vehículos' }]
            if (seccion === 'blog') return [{ label: 'Blog' }]
            if (seccion === 'google-ads') return [{ label: 'Google Ads' }]
            if (seccion === 'testimonios') return [{ label: 'Testimonios' }]
            if (seccion === 'configuracion') {
                if (vista === 'apariencia') return [{ label: 'Mi Página' }]
                if (vista === 'negocio' || !vista) return [{ label: 'Mi negocio y WhatsApp' }]
            }
        }
        if (seccion === 'mensajes') {
            // Conversación abierta: "← <nombre del cliente>", la flecha vuelve a la lista.
            const conv = query.conv as string | undefined
            const nombreConv = conv ? nombreConversacion(conv) : undefined
            if (nombreConv) {
                return [
                    { label: 'Mensajes', onClick: () => irA('mensajes') },
                    { label: nombreConv },
                ]
            }
            if (vista === 'plantillas') {
                return [
                    { label: 'Mensajes', onClick: () => irA('mensajes') },
                    { label: 'Plantillas' },
                ]
            }
            return [{ label: 'Mensajes' }]
        }
        if (seccion === 'descuentos') {
            const subLabel = DESCUENTOS_VISTA_LABELS[vista]
            if (subLabel) {
                return [
                    { label: 'Descuentos', onClick: () => irA('descuentos') },
                    { label: subLabel },
                ]
            }
            return [{ label: 'Descuentos' }]
        }
        if (seccion === 'cupones') {
            const subLabel = CUPONES_VISTA_LABELS[vista]
            if (subLabel) {
                return [
                    { label: 'Descuentos', onClick: () => irA('descuentos') },
                    { label: 'Cupones', onClick: () => irA('cupones') },
                    { label: subLabel },
                ]
            }
            return [
                { label: 'Descuentos', onClick: () => irA('descuentos') },
                { label: 'Cupones' },
            ]
        }
        if (seccion === 'configuracion' && vista === 'soporte') {
            // Soporte es la única pantalla de Configuración con miga propia:
            // se llega desde el manual y desde el menú del avatar, y sin el
            // "Configuración ›" adelante no se entiende dónde quedó uno.
            return [
                { label: 'Configuración', onClick: () => irA('configuracion') },
                { label: 'Soporte' },
            ]
        }
        return [{ label: seccionLabels[seccion] ?? seccion }]
    }

    const bcItems = buildBreadcrumb()
    const bcActual = bcItems[bcItems.length - 1]
    const bcPadre  = bcItems.length > 1 ? bcItems[bcItems.length - 2] : null

    // Celular (panel como app): en la entrada de cada pestaña va el nombre de la
    // tienda; adentro, la flecha de volver al "padre" y el título de la pantalla.
    const raizMovil = appMovil && esRaiz(seccion, vista)
    const volverMovil = appMovil ? destinoDeVolver(seccion, vista, query) : null
    // Volver dentro de la misma sección conserva los filtros de la lista
    // (página, búsqueda, categoría…), como el "← Productos" de la compu.
    const volverAlPadre = (destino: { seccion: string; vista?: string }) => {
        if (destino.seccion !== seccion) return irA(destino.seccion, destino.vista)
        const { slug: _s, vista: _v, editar: _e, id: _i, conv: _c, modo: _m, clienteId: _cl, ...resto } = query
        void router.push({ pathname: adminPath(negocioId, moduloPadre, destino.seccion), query: { ...resto, ...(destino.vista ? { vista: destino.vista } : {}) } })
    }
    const alVolverMovil = bcPadre?.onClick
        ?? (volverMovil ? () => volverAlPadre(volverMovil) : undefined)
    const tituloEnCelular = (appMovil ? tituloMovil(seccion, vista, query) : null) ?? bcActual.label
    const nombreTienda = user?.type === 'member' ? user.business.name : ''

    return (
        <>
            <style>{`
                .admin-menu-btn    { display: none; }
                .admin-search-wrap { display: flex; }
                .admin-bc-full     { display: flex; }
                .admin-header-bar button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
                .admin-orbi-btn { display: flex; align-items: center; gap: 4px; height: 36px; padding: 0 12px 0 1px; border-radius: 9999px; cursor: pointer; transition: background 150ms ease, border-color 150ms ease; }
                .admin-orbi-btn:hover { border-color: var(--color-primary) !important; }
                .admin-cortesia-pill { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 11px; border-radius: 9999px; font-size: 12px; font-weight: 600; font-family: inherit; cursor: pointer; white-space: nowrap; flex-shrink: 0; transition: border-color 150ms ease, background 150ms ease; }
                .admin-cortesia-pill:hover { border-color: var(--color-primary) !important; }
                .admin-bc-mobile   { display: none; }
                @media (max-width: 1120px) {
                    .admin-cortesia-extra { display: none; }
                }
                @media (max-width: 768px) {
                    .admin-cortesia-pill { display: none !important; }
                    .admin-header-bar {
                        height: auto !important;
                        min-height: calc(56px + env(safe-area-inset-top, 0px)) !important;
                        padding-top: max(6px, env(safe-area-inset-top, 0px)) !important;
                        padding-bottom: 6px !important;
                    }
                    /* La campana vive a ~90px del borde derecho, asi que un
                       panel de 340px anclado a ella (right:0) se salia por la
                       IZQUIERDA de la pantalla: el titulo "Notificaciones"
                       quedaba cortado y aparecia scroll horizontal. En celular
                       se despega del boton y se ancla al viewport, de borde a
                       borde con 12px de aire, como cualquier hoja del panel. */
                    .admin-notif-pop {
                        position: fixed !important;
                        top: calc(64px + env(safe-area-inset-top, 0px)) !important;
                        left: 12px !important;
                        right: 12px !important;
                        width: auto !important;
                    }
                    .admin-notif-list { max-height: calc(100vh - 140px) !important; }
                    .admin-menu-btn    { display: flex !important; }
                    /* En el celular: solo la mascota, con 44px de área táctil. */
                    .admin-orbi-btn    { width: 44px; height: 44px; padding: 0; justify-content: center; border-radius: 8px; }
                    .admin-orbi-label  { display: none; }
                    .admin-header-sep  { display: none; }
                    .admin-search-wrap { display: none !important; }
                    .admin-bc-full     { display: none !important; }
                    .admin-bc-mobile   { display: flex !important; }
                    .dcto-page-head    { display: none !important; }
                    .admin-solo-compu  { display: none !important; }
                    /* Tienda en el celular (Safari/iPhone): íconos sueltos, sin cajas, para
                       que entre el nombre de la tienda. Solo los botones de la barra (hijos
                       directos), no los de las ventanas que abren (notificaciones). */
                    .admin-header-app { gap: 8px !important; padding-left: 16px !important; padding-right: 8px !important; border-bottom-width: 0.5px !important; }
                    .admin-header-app .admin-acciones { gap: 0 !important; }
                    .admin-header-app .admin-acciones > button,
                    .admin-header-app .admin-acciones > div > button {
                        border-color: transparent !important; background: transparent !important;
                        width: 40px !important; height: 40px !important; border-radius: 12px !important;
                        -webkit-tap-highlight-color: transparent;
                    }
                    .admin-header-app .admin-acciones > button:active,
                    .admin-header-app .admin-acciones > div > button:active { background: var(--color-surface-alt) !important; }
                }
                /* Con el botón de Orbi (44px) la barra de 320px dejaba ~38px
                   para el título de la pantalla: quedaba en "C…". Se baja el
                   de tema, que también se cambia desde Mi perfil. */
                @media (max-width: 360px) {
                    .admin-theme-btn   { display: none !important; }
                }
            `}</style>

            <div
                className={`admin-header-bar flex items-center px-4 shrink-0${appMovil ? ' admin-header-app' : ''}`}
                style={{
                    // relative: de acá cuelga el detalle de temporada (DetalleDeTemporada).
                    position: 'relative',
                    background: 'var(--color-bg)',
                    borderBottom: '1px solid var(--color-border)',
                    gap: 12,
                    height: 'calc(64px + env(safe-area-inset-top, 0px))',
                    minHeight: 'calc(64px + env(safe-area-inset-top, 0px))',
                    paddingTop: 'env(safe-area-inset-top, 0px)',
                }}
            >
                {/* Con una temática de fiesta puesta en orbita.site (Navidad, Año Nuevo): una tirita
                    de esferas y estrellas en el borde de arriba, quieta. No ocupa lugar ni recibe clics. */}
                <DetalleDeTemporada />

                {/* Hamburger — solo mobile, y solo en turismo: la tienda navega con la barra de abajo. */}
                {!appMovil && <button
                    onClick={onMenuClick}
                    aria-label="Abrir menú"
                    style={{
                        width: 36, height: 36, borderRadius: 8,
                        border: '1px solid var(--color-border)',
                        background: 'transparent',
                        color: 'var(--color-body)',
                        cursor: 'pointer',
                        alignItems: 'center', justifyContent: 'center',
                        flexShrink: 0,
                    }}
                    className="ds-hover admin-menu-btn"
                >
                    <Menu size={18} strokeWidth={1.8} />
                </button>}

                {/* Breadcrumb completo — solo desktop */}
                <div className="admin-bc-full items-center gap-2 text-sm" style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ color: 'var(--color-muted)', whiteSpace: 'nowrap' }} className="capitalize">{esTurismo ? 'Traslados' : moduloPadre}</span>
                    {bcItems.map((item, i) => (
                        <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ color: 'var(--color-muted)' }}>›</span>
                            {item.onClick ? (
                                <button
                                    onClick={item.onClick}
                                    className="ds-link"
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: 'inherit', fontSize: 14, color: 'var(--color-muted)', whiteSpace: 'nowrap' }}
                                >
                                    {item.label}
                                </button>
                            ) : (
                                <span className="font-medium" style={{ color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
                            )}
                        </span>
                    ))}
                </div>

                {/* Header simplificado — solo mobile: nombre de la tienda en la entrada de
                    cada pestaña; adentro, flecha de volver + título de la vista actual */}
                <div className="admin-bc-mobile items-center" style={{ flex: 1, minWidth: 0, gap: 10 }}>
                    {raizMovil ? (
                        <>
                            <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: 10, flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--color-surface-alt)', border: '1px solid var(--color-border)', color: 'var(--color-text)', fontSize: 15, fontWeight: 700 }}>
                                {(nombreTienda.trim()[0] ?? '·').toUpperCase()}
                            </span>
                            <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {nombreTienda || tituloEnCelular}
                            </span>
                        </>
                    ) : (
                        <>
                            {alVolverMovil && (
                                <button
                                    onClick={alVolverMovil}
                                    aria-label="Volver"
                                    className="ds-hover"
                                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 40, height: 40, marginLeft: -6, borderRadius: 10, border: 'none', background: 'transparent', color: 'var(--color-text)', flexShrink: 0 }}
                                >
                                    <ArrowLeft size={20} strokeWidth={1.9} />
                                </button>
                            )}
                            <span style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {tituloEnCelular}
                            </span>
                        </>
                    )}
                </div>

                {/* Acciones */}
                <div className="admin-acciones flex items-center" style={{ gap: 8, flexShrink: 0 }}>

                    {cortesia?.mostrarContador && (
                        <button
                            type="button"
                            onClick={() => irA('configuracion', 'suscripcion')}
                            className="admin-cortesia-pill"
                            title={enLaApp
                                ? (cortesia.vencida
                                    ? 'Tu período de cortesía terminó'
                                    : cortesia.porVencer
                                        ? 'Tu cortesía está a punto de vencer'
                                        : 'Ver detalles de tu cortesía')
                                : cortesia.vencida
                                    ? 'Tu período de cortesía terminó — ejecutá el pago para seguir'
                                    : cortesia.porVencer
                                        ? 'Tu cortesía está a punto de vencer — ya podés ejecutar el pago'
                                        : 'Ver detalles de tu cortesía y elegir plan'}
                            style={{
                                background: cortesia.vencida
                                    ? 'var(--color-error-bg)'
                                    : cortesia.porVencer
                                        ? 'var(--color-warning-bg, rgba(245, 158, 11, 0.14))'
                                        : 'var(--color-surface)',
                                border: `1px solid ${cortesia.vencida ? 'var(--color-error)' : cortesia.porVencer ? 'var(--color-warning, #d97706)' : 'var(--color-border)'}`,
                                color: cortesia.vencida
                                    ? 'var(--color-error)'
                                    : cortesia.porVencer
                                        ? 'var(--color-warning, #b45309)'
                                        : 'var(--color-body)',
                            }}
                        >
                            {cortesia.vencida
                                ? <AlertTriangle size={13} strokeWidth={2} />
                                : <Clock size={13} strokeWidth={2} />}
                            {cortesia.vencida ? (
                                <span>Cortesía vencida{!enLaApp && <span className="admin-cortesia-extra"> · Ejecutar pago</span>}</span>
                            ) : cortesia.porVencer ? (
                                <span>
                                    Cortesía por vencer ({cortesia.tiempoRestante})
                                    {!enLaApp && <span className="admin-cortesia-extra"> · Ya podés pagar</span>}
                                </span>
                            ) : (
                                <span>Cortesía · {cortesia.tiempoRestante}</span>
                            )}
                        </button>
                    )}

                    {/* Buscador global (oculto en mobile) — Fase 4, Ale */}
                    <BusquedaGlobal />

                    {/* Orbi — al lado de la búsqueda: la mascota del menú lateral, que toma
                        la forma del módulo en el que estás. En su propia página no va: ahí
                        el chat ya es la pantalla, y se sale con el botón del encabezado. */}
                    {seccion !== 'orbi' && (
                        <button
                            type="button"
                            onClick={alternarOrbi}
                            aria-label={orbiAbierto ? 'Cerrar Orbi AI' : 'Abrir Orbi AI'}
                            aria-expanded={orbiAbierto}
                            // Solo con el panel abierto: cerrado no está en el DOM y
                            // un aria-controls a un id inexistente es inválido.
                            aria-controls={orbiAbierto ? ID_PANEL_ORBI : undefined}
                            title="Orbi AI"
                            data-ayuda="orbi"
                            className="admin-orbi-btn"
                            style={{
                                flexShrink: 0, fontFamily: 'inherit',
                                background: orbiAbierto ? 'var(--color-primary-bg)' : 'transparent',
                                border: `1px solid ${orbiAbierto ? 'var(--color-primary)' : 'var(--color-border)'}`,
                                color: 'var(--color-text)',
                            }}
                        >
                            <OrbiPet size={34} animated={false} />
                            <span className="admin-orbi-label" style={{ fontSize: 13, fontWeight: 600 }}>Orbi AI</span>
                        </button>
                    )}

                    <span className="admin-header-sep" aria-hidden style={{ width: 1, height: 20, background: 'var(--color-border)', flexShrink: 0, margin: '0 2px' }} />

                    {/* Manejar la tienda por WhatsApp con Orbi: abre el chat en el número de Órbita. */}
                    {!(appMovil && celular) && <BotonWhatsappOrbi />}

                    {/* Tutorial de la pantalla en la que estás (solo donde hay uno). */}
                    <AyudaBoton />

                    {/* Novedades del panel (botón compacto solo de ícono). */}
                    <NovedadesBoton />

                    {/* Dark mode toggle */}
                    <button
                        onClick={() => cambiarTema(isDark ? 'light' : 'dark')}
                        aria-label={isDark ? 'Modo claro' : 'Modo oscuro'}
                        className={`admin-theme-btn tema-boton ds-hover grid place-items-center rounded-lg${appMovil ? ' admin-solo-compu' : ''}`}
                        style={{ width: 36, height: 36, background: 'transparent', border: '1px solid var(--color-border)', color: 'var(--color-body)', flexShrink: 0 }}
                    >
                        {isDark ? <Sun size={17} strokeWidth={1.5} /> : <Moon size={17} strokeWidth={1.5} />}
                    </button>

                    {/* Mensajes — solo en el celular (en la compu está en el menú lateral). */}
                    {appMovil && celular && veMensajes && seccion !== 'mensajes' && (
                        <button
                            type="button"
                            onClick={() => irA('mensajes')}
                            aria-label={mensajesNoLeidos > 0 ? `Mensajes, ${mensajesNoLeidos} sin leer` : 'Mensajes'}
                            className="ds-hover grid place-items-center rounded-lg"
                            style={{ width: 36, height: 36, position: 'relative', background: 'transparent', border: '1px solid var(--color-border)', color: 'var(--color-body)', flexShrink: 0 }}
                        >
                            <MessageSquare size={17} strokeWidth={1.5} />
                            {mensajesNoLeidos > 0 && (
                                <span style={{
                                    position: 'absolute', top: -4, right: -4,
                                    minWidth: 17, height: 17, borderRadius: 9,
                                    background: 'var(--color-primary)', color: 'var(--color-on-primary)',
                                    fontSize: 10, fontWeight: 700, fontFamily: '"Geist Mono", monospace',
                                    display: 'grid', placeItems: 'center', padding: '0 3px',
                                    border: '2px solid var(--color-bg)', lineHeight: 1,
                                }}>
                                    {mensajesNoLeidos > 99 ? '99+' : mensajesNoLeidos}
                                </span>
                            )}
                        </button>
                    )}

                    {/* Notificaciones */}
                    <div className="relative" ref={notifRef} style={{ flexShrink: 0 }}>
                        <button
                            type="button"
                            aria-label={unreadCount > 0 ? `Notificaciones: ${unreadCount} sin leer` : 'Notificaciones'}
                            aria-haspopup="dialog"
                            aria-expanded={notifOpen}
                            onClick={() => {
                                setNotifOpen(o => {
                                    const next = !o
                                    if (next) {
                                        // Solo las NO leídas: la campana es "lo que falta ver",
                                        // así el contador de arriba y la lista dicen siempre lo
                                        // mismo, y "Limpiar todas" vacía de verdad el panel.
                                        setNotifsCargando(true)
                                        setNotifsError(false)
                                        panelGetNotifications({ limit: 20, unreadOnly: true })
                                            .then(r => {
                                                setNotifs(r.data.map(n => ({
                                                    id: n.id, nivel: nivelDe(n.level), titulo: n.title, desc: n.body,
                                                    tiempo: tiempoRelativo(n.createdAt), leida: n.isRead,
                                                })))
                                                setUnreadCount(r.total)
                                            })
                                            .catch(() => setNotifsError(true))
                                            .finally(() => setNotifsCargando(false))
                                    }
                                    return next
                                })
                            }}
                            className="ds-hover grid place-items-center rounded-lg"
                            style={{
                                width: 36, height: 36, position: 'relative',
                                background: notifOpen ? 'var(--color-surface-alt)' : 'transparent',
                                border: `1px solid ${notifOpen ? 'var(--color-border-strong)' : 'var(--color-border)'}`,
                                color: 'var(--color-body)',
                            }}
                        >
                            <Bell size={17} strokeWidth={1.5} />
                            {unreadCount > 0 && (
                                <span style={{
                                    position: 'absolute', top: -4, right: -4,
                                    minWidth: 17, height: 17, borderRadius: 9,
                                    background: 'var(--color-error)', color: 'var(--color-on-primary)',
                                    fontSize: 10, fontWeight: 700, fontFamily: '"Geist Mono", monospace',
                                    display: 'grid', placeItems: 'center', padding: '0 3px',
                                    border: '2px solid var(--color-bg)', lineHeight: 1,
                                }}>
                                    {unreadCount}
                                </span>
                            )}
                        </button>

                        {notifOpen && (
                            /* Sobre --color-surface y con sombra de verdad: con
                               --color-bg y sombra oscura el panel se fundía con el
                               fondo en tema oscuro — "se veía horrible" (Ale 24/08). */
                            <div className="admin-notif-pop" style={{
                                position: 'absolute', top: 'calc(100% + 8px)', right: 0,
                                width: 'min(340px, calc(100vw - 24px))', borderRadius: 12, zIndex: 1000,
                                background: 'var(--color-surface)', border: '1px solid var(--color-border-strong)',
                                boxShadow: '0 12px 36px rgba(0,0,0,0.30)', overflow: 'hidden',
                            }}>
                                <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>Notificaciones</span>
                                        {unreadCount > 0 && (
                                            <span style={{ fontSize: 10.5, fontWeight: 700, fontFamily: '"Geist Mono", monospace', color: 'var(--color-primary)', background: 'var(--color-primary-bg)', borderRadius: 9999, padding: '2px 7px', lineHeight: 1.4 }}>
                                                {unreadCount}
                                            </span>
                                        )}
                                    </div>
                                    {notifs.length > 0 && !notifsCargando && (
                                        <button onClick={() => {
                                            // Limpiar = marcarlas leídas Y sacarlas del panel. Antes
                                            // las dejaba en la lista (solo cambiaba el flag) y parecía
                                            // que el botón no hacía nada.
                                            setLimpiarFallo(false)
                                            panelMarkAllNotificationsRead().then(() => {
                                                setNotifs([])
                                                setUnreadCount(0)
                                            }).catch(() => setLimpiarFallo(true))
                                        }}
                                        style={{ fontSize: 11, fontWeight: 500, color: 'var(--color-muted)', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', padding: '3px 6px', borderRadius: 5, transition: 'color 140ms, background 140ms' }}
                                        onMouseEnter={e => { e.currentTarget.style.color = 'var(--color-primary)'; e.currentTarget.style.background = 'var(--color-primary-bg)' }}
                                        onMouseLeave={e => { e.currentTarget.style.color = 'var(--color-muted)'; e.currentTarget.style.background = 'transparent' }}
                                        >
                                            Limpiar todas
                                        </button>
                                    )}
                                </div>
                                {limpiarFallo && (
                                    <p role="alert" style={{ margin: 0, padding: '8px 16px', fontSize: 12, color: 'var(--color-error)', borderBottom: '1px solid var(--color-border)' }}>
                                        No se pudieron limpiar. Probá de nuevo en un rato.
                                    </p>
                                )}
                                <div className="admin-notif-list" style={{ maxHeight: 320, overflowY: 'auto' }}>
                                    {notifsCargando ? (
                                        /* Silueta mientras responde la API — antes acá se veía
                                           "Todo en orden ✓" aunque hubiera avisos sin leer. */
                                        <div aria-hidden="true">
                                            {[0, 1, 2].map(i => (
                                                <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 11, padding: '12px 16px', borderBottom: i < 2 ? '1px solid var(--color-border)' : 'none' }}>
                                                    <Skeleton width={30} height={30} radius={8} delay={i * 90} />
                                                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                                                        <SkeletonText width={`${[62, 48, 55][i]}%`} height={11} delay={i * 90} />
                                                        <SkeletonText width="88%" height={9} delay={i * 90 + 40} />
                                                        <SkeletonText width="26%" height={8} delay={i * 90 + 80} />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : notifsError ? (
                                        <div style={{ padding: '28px 16px', textAlign: 'center', fontSize: 12.5, color: 'var(--color-muted)' }}>No se pudieron cargar los avisos.</div>
                                    ) : notifs.length === 0 ? (
                                        <div style={{ padding: '28px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                                            <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--color-success-bg)', display: 'grid', placeItems: 'center' }}>
                                                <Check size={17} strokeWidth={2.2} color="var(--color-success)" />
                                            </div>
                                            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>Todo en orden</div>
                                            <div style={{ fontSize: 11.5, color: 'var(--color-muted)', marginTop: -6 }}>No tenés avisos pendientes.</div>
                                        </div>
                                    ) : notifs.map((n, idx) => {
                                        const Icon = n.nivel === 'danger' ? AlertCircle : n.nivel === 'warning' ? AlertTriangle : Bell
                                        const col  = n.nivel === 'danger' ? 'var(--color-error)' : n.nivel === 'warning' ? 'var(--color-warning)' : 'var(--color-primary)'
                                        const bg   = n.nivel === 'danger' ? 'var(--color-error-bg)' : n.nivel === 'warning' ? 'var(--color-warning-bg)' : 'var(--color-primary-bg)'
                                        return (
                                            <div key={n.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 11, padding: '12px 16px', borderBottom: idx < notifs.length - 1 ? '1px solid var(--color-border)' : 'none', cursor: 'default', transition: 'background 120ms' }}
                                                onMouseEnter={e => (e.currentTarget.style.background = 'var(--color-surface-alt)')}
                                                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                                            >
                                                {/* Chip por nivel — mismo lenguaje que la pantalla de
                                                    Configuración → Notificaciones, en vez del ícono suelto. */}
                                                <div style={{ width: 30, height: 30, borderRadius: 8, flexShrink: 0, display: 'grid', placeItems: 'center', background: bg }}>
                                                    <Icon size={14} style={{ color: col }} />
                                                </div>
                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                    <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-text)', lineHeight: 1.4 }}>{n.titulo}</div>
                                                    <div style={{ fontSize: 11.5, color: 'var(--color-muted)', marginTop: 1 }}>{n.desc}</div>
                                                    <div style={{ fontSize: 10.5, color: 'var(--color-subtle)', marginTop: 3, fontFamily: '"Geist Mono", monospace' }}>{n.tiempo}</div>
                                                </div>
                                                <button onClick={() => {
                                                    panelMarkNotificationRead(n.id).then(() => {
                                                        setNotifs(ns => ns.filter(x => x.id !== n.id))
                                                        setUnreadCount(c => Math.max(0, c - (n.leida ? 0 : 1)))
                                                    }).catch(() => {})
                                                }}
                                                title="Marcar como leída"
                                                className="ds-hover"
                                                style={{ width: 20, height: 20, borderRadius: 4, border: 'none', background: 'transparent', color: 'var(--color-muted)', display: 'grid', placeItems: 'center', flexShrink: 0 }}
                                                >
                                                    <X size={11} strokeWidth={2} />
                                                </button>
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Usuario — en el celular de la tienda va en Más. */}
                    <div className={`relative${appMovil ? ' admin-solo-compu' : ''}`} ref={menuRef} style={{ flexShrink: 0 }}>
                        {/* Solo el avatar: el nombre y el rol van adentro del menú. */}
                        <button
                            type="button"
                            onClick={() => setUserMenuAbierto(!userMenuAbierto)}
                            aria-label={`Tu cuenta${nombreUsuario ? `: ${nombreUsuario}` : ''}`}
                            aria-haspopup="menu"
                            aria-expanded={userMenuAbierto}
                            title={nombreUsuario || 'Tu cuenta'}
                            className="grid place-items-center rounded-full"
                            style={{
                                width: 36, height: 36, padding: 0, cursor: 'pointer',
                                background: 'transparent',
                                border: `2px solid ${userMenuAbierto ? 'var(--color-primary)' : 'transparent'}`,
                                transition: 'border-color 150ms ease',
                            }}
                        >
                            <span className="grid place-items-center w-8 h-8 rounded-full text-xs font-semibold" style={{ background: 'var(--color-primary)', color: 'var(--color-on-primary)' }}>
                                {iniciales(nombreUsuario)}
                            </span>
                        </button>

                        {userMenuAbierto && (
                            <div className="absolute right-0 mt-1 w-52 rounded-xl overflow-hidden z-50" style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', boxShadow: '0 8px 24px rgba(15,23,42,0.10)' }}>
                                <div className="px-4 py-3" style={{ borderBottom: '1px solid var(--color-border)' }}>
                                    <div className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{nombreUsuario || 'Usuario'}</div>
                                    {rolUsuario && <div className="text-xs mt-0.5" style={{ color: 'var(--color-body)' }}>{rolUsuario}</div>}
                                    <div className="text-xs mt-0.5" style={{ color: 'var(--color-muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{emailUsuario}</div>
                                </div>
                                <div className="p-1">
                                    <button className="ds-hover flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm text-left" style={{ background: 'transparent', border: 'none', color: 'var(--color-body)' }}
                                        onClick={() => { setUserMenuAbierto(false); irA('perfil') }}
                                    >
                                        <User size={16} strokeWidth={1.5} /> Mi perfil
                                    </button>
                                    <button className="ds-hover flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm text-left" style={{ background: 'transparent', border: 'none', color: 'var(--color-body)' }}
                                        onClick={() => { window.location.href = '/' }}
                                    >
                                        <Store size={16} strokeWidth={1.5} /> Ir a la tienda
                                    </button>
                                </div>
                                {/* Sus otros negocios en Órbita, con la misma cuenta (lib/auth/espacios.ts). */}
                                {(espacios.otros.length > 0 || espacios.crear) && (
                                <div className="p-1" style={{ borderTop: '1px solid var(--color-border)' }}>
                                    {espacios.otros.length > 0 && <div className="px-3 pt-2 pb-1 text-xs" style={{ color: 'var(--color-muted)' }}>Cambiar de espacio</div>}
                                    <div style={{ maxHeight: 220, overflowY: 'auto' }}>
                                        {espacios.otros.map(e => (
                                            <button key={e.id} type="button" className="ds-hover flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm text-left" style={{ background: 'transparent', border: 'none', color: 'var(--color-body)' }}
                                                title={detalleDe(e)} disabled={espacios.abriendo !== null} aria-busy={espacios.abriendo === e.id} onClick={() => espacios.abrir(e.id)}
                                            >
                                                <ArrowLeftRight size={16} strokeWidth={1.5} style={{ flexShrink: 0 }} />
                                                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{espacios.abriendo === e.id ? 'Abriendo…' : e.nombre}</span>
                                            </button>
                                        ))}
                                    </div>
                                    {espacios.error && <p role="alert" className="px-3 py-1 text-xs" style={{ margin: 0, color: 'var(--color-error)' }}>{espacios.error}</p>}
                                    {espacios.crear && (
                                        <a href={espacios.crear} className="ds-hover flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm text-left" style={{ color: 'var(--color-body)', textDecoration: 'none', boxSizing: 'border-box' }}>
                                            <Plus size={16} strokeWidth={1.5} /> Crear otro espacio
                                        </a>
                                    )}
                                </div>
                                )}
                                {/* El visitante de la demo no tiene una cuenta de la que salir. */}
                                {!esVisitanteDemo() && (
                                <div className="p-1" style={{ borderTop: '1px solid var(--color-border)' }}>
                                    {/* El velo de .ds-hover usa currentColor: acá el texto es
                                        --color-error, así que el hover tinta rojo suave solo,
                                        igual que el --color-error-bg manual que reemplaza. */}
                                    <button className="ds-hover flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm text-left" style={{ background: 'transparent', border: 'none', color: 'var(--color-error)' }}
                                        onClick={cerrarSesion}
                                    >
                                        <LogOut size={16} strokeWidth={1.5} /> Cerrar sesión
                                    </button>
                                </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </>
    )
}

// ─── Búsqueda global del panel (Fase 4 — Ale) ────────────────────────────────
// El buscador del header, ahora de verdad: manda lo tipeado al nuevo
// GET /search (con debounce y bandera de cancelado para descartar respuestas
// viejas) y muestra los resultados agrupados por tipo — pedidos, clientes,
// productos, descuentos/cupones y secciones del panel — cada uno con su link
// directo. El backend ya filtra los grupos según los permisos del miembro.

const SECCIONES_PANEL: { label: string; seccion: string; vista?: string; alias: string[] }[] = [
    { label: 'Inicio',               seccion: 'dashboard',     alias: ['inicio', 'dashboard', 'resumen'] },
    { label: 'Pedidos',              seccion: 'pedidos',       alias: ['pedidos', 'ventas', 'ordenes', 'órdenes'] },
    { label: 'Historial de pedidos', seccion: 'pedidos',       vista: 'historial', alias: ['historial'] },
    { label: 'Cancelaciones y devoluciones', seccion: 'pedidos', vista: 'devoluciones', alias: ['postventa', 'cancelaciones', 'devoluciones', 'notas de credito', 'notas de crédito'] },
    { label: 'Catálogo',             seccion: 'catalogo',      alias: ['catalogo', 'catálogo', 'productos'] },
    { label: 'Categorías',           seccion: 'categorias',    alias: ['categorias', 'categorías'] },
    { label: 'Clientes',             seccion: 'clientes',      alias: ['clientes'] },
    { label: 'Reportes',             seccion: 'reportes',      alias: ['reportes', 'reporte', 'metricas', 'métricas'] },
    { label: 'Descuentos',           seccion: 'descuentos',    alias: ['descuentos', 'promociones'] },
    { label: 'Cupones',              seccion: 'cupones',       alias: ['cupones', 'cupon', 'cupón'] },
    { label: 'Mensajes',             seccion: 'mensajes',      alias: ['mensajes', 'chat', 'conversaciones'] },
    { label: 'Difusión',             seccion: 'difusion',      alias: ['difusion', 'difusión', 'instagram', 'publicar', 'publicaciones', 'redes'] },
    { label: 'Píxel de Meta',        seccion: 'difusion',      vista: 'anuncios', alias: ['pixel', 'píxel', 'meta', 'facebook', 'anuncios', 'publicidad', 'conversiones'] },
    { label: 'Configuración',       seccion: 'configuracion', alias: ['configuracion', 'configuración', 'ajustes', 'equipo', 'apariencia', 'notificaciones'] },
]

function BusquedaGlobal() {
    const router = useRouter()
    const [q, setQ] = useState('')
    const [abierto, setAbierto] = useState(false)
    const [buscando, setBuscando] = useState(false)
    const [resultados, setResultados] = useState<ApiSearchResults | null>(null)
    const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null)
    const wrapRef = useRef<HTMLDivElement>(null)

    // Cerrar al clickear afuera.
    useEffect(() => {
        const c = (e: MouseEvent) => { if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setAbierto(false) }
        document.addEventListener('mousedown', c)
        return () => document.removeEventListener('mousedown', c)
    }, [])

    // Debounce + bandera de cancelado: si el usuario sigue tipeando, la
    // respuesta vieja se descarta y no pisa a la nueva.
    useEffect(() => {
        const query = q.trim()
        if (query.length < 2) { setResultados(null); setBuscando(false); setErrorBusqueda(null); return }
        let cancelado = false
        setBuscando(true)
        const t = setTimeout(() => {
            panelSearch(query)
                .then(r => {
                    if (cancelado) return
                    // Los 4 grupos siempre como arrays, venga lo que venga del
                    // backend — el dropdown los mapea directo y una respuesta
                    // incompleta rompía el render.
                    setResultados({
                        query: r?.query ?? query,
                        pedidos: r?.pedidos ?? [], clientes: r?.clientes ?? [],
                        productos: r?.productos ?? [], descuentos: r?.descuentos ?? [],
                    })
                    setErrorBusqueda(null)
                })
                .catch(e => { if (!cancelado) { setResultados(null); setErrorBusqueda(e instanceof ApiError ? e.message : 'No se pudo buscar') } })
                .finally(() => { if (!cancelado) setBuscando(false) })
        }, 300)
        return () => { cancelado = true; clearTimeout(t) }
    }, [q])

    const irYCerrar = (seccion: string, extra?: Record<string, string>) => {
        const negocioIdActual = currentSlug() ?? (router.query.negocioId as string) ?? 'rama-tienda'
        const moduloPadreActual = (router.query.moduloPadre as string) ?? 'ventas'
        setAbierto(false)
        setQ('')
        router.push({ pathname: adminPath(negocioIdActual, moduloPadreActual, seccion), query: extra })
    }

    const query = q.trim().toLowerCase()
    const secciones = query.length >= 2
        ? SECCIONES_PANEL.filter(s => s.label.toLowerCase().includes(query) || s.alias.some(a => a.includes(query))).slice(0, 3)
        : []

    const hayResultados = resultados && (
        resultados.pedidos.length > 0 || resultados.clientes.length > 0 ||
        resultados.productos.length > 0 || resultados.descuentos.length > 0 || secciones.length > 0
    )
    const sinNada = !buscando && resultados && !hayResultados && secciones.length === 0

    return (
        <div className="admin-search-wrap relative" ref={wrapRef}>
            <Search size={15} strokeWidth={1.5} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--color-subtle)' }} />
            <input
                type="text"
                value={q}
                onChange={e => { setQ(e.target.value); setAbierto(true) }}
                onFocus={() => setAbierto(true)}
                onKeyDown={e => { if (e.key === 'Escape') { setAbierto(false); (e.target as HTMLInputElement).blur() } }}
                placeholder="Buscar en Orbita..."
                className="ds-field h-9 pl-9 pr-3 text-sm rounded-lg outline-none"
                // Se ensancha mientras está en uso: el desplegable calza con el
                // input (pedido de Ale), y a 220px los resultados no entraban.
                style={{ width: abierto ? 300 : 220, background: 'var(--color-surface)', border: '1px solid var(--color-border-strong)', color: 'var(--color-text)', transition: 'width 180ms ease' }}
            />

            {abierto && q.trim().length >= 2 && (
                <div style={{
                    // Mismo ancho que el input (left+right en 0): más ancho que
                    // la caja de búsqueda se veía desprolijo — pedido de Ale.
                    // Sobre --color-surface y con sombra visible en tema oscuro,
                    // igual que el panel de la campana.
                    position: 'absolute', top: 'calc(100% + 8px)', left: 0, right: 0,
                    borderRadius: 12, zIndex: 1000,
                    background: 'var(--color-surface)', border: '1px solid var(--color-border-strong)',
                    boxShadow: '0 12px 36px rgba(0,0,0,0.30)', overflow: 'hidden',
                }}>
                    <div style={{ maxHeight: 420, overflowY: 'auto' }}>
                        {buscando && (
                            /* Silueta mientras responde /search — mismo criterio
                               que el buscador del sidebar. */
                            <div aria-hidden="true" style={{ padding: '6px 4px' }}>
                                {[0, 1, 2].map(i => (
                                    <div key={i} style={{ padding: '9px 12px' }}>
                                        <SkeletonText width={`${[74, 58, 66][i]}%`} height={11} delay={i * 90} />
                                    </div>
                                ))}
                            </div>
                        )}
                        {errorBusqueda && !buscando && (
                            <div style={{ padding: '14px 16px', fontSize: 12.5, color: 'var(--color-error)' }}>{errorBusqueda}</div>
                        )}
                        {sinNada && !errorBusqueda && (
                            <div style={{ padding: '18px 16px', fontSize: 13, color: 'var(--color-muted)', textAlign: 'center' }}>
                                Sin resultados para “{q.trim()}”
                            </div>
                        )}

                        {!buscando && resultados && resultados.pedidos.length > 0 && (
                            <GrupoBusqueda titulo="Pedidos" icon={<ShoppingBag size={12} strokeWidth={1.8} />}>
                                {resultados.pedidos.map(p => (
                                    <FilaBusqueda key={p.id} onClick={() => irYCerrar('pedidos', { vista: 'detalle', id: p.id })}>
                                        <ChipResultado bg="var(--color-primary-bg)"><ShoppingBag size={14} color="var(--color-primary)" /></ChipResultado>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={filaTitulo}>{p.customerName ?? 'Sin cliente'}</div>
                                            <div style={{ ...filaSub, fontFamily: '"Geist Mono", monospace' }}>#{p.orderNumber}</div>
                                        </div>
                                        <span style={{ fontFamily: '"Geist Mono", monospace', fontSize: 12, color: 'var(--color-muted)', flexShrink: 0 }}>{fmtMoney(p.total)}</span>
                                    </FilaBusqueda>
                                ))}
                            </GrupoBusqueda>
                        )}

                        {!buscando && resultados && resultados.clientes.length > 0 && (
                            <GrupoBusqueda titulo="Clientes" icon={<Users size={12} strokeWidth={1.8} />}>
                                {resultados.clientes.map(c => (
                                    <FilaBusqueda key={c.id} onClick={() => irYCerrar('clientes', { vista: 'detalle', id: c.id })}>
                                        {/* Sin foto de cliente en el modelo: iniciales, como el
                                            avatar del usuario en este mismo header. */}
                                        <div style={{ width: 32, height: 32, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 11, fontWeight: 600 }}>
                                            {iniciales(c.nombre)}
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={filaTitulo}>{c.nombre}</div>
                                            {(c.email ?? c.phone) && <div style={filaSub}>{c.email ?? c.phone}</div>}
                                        </div>
                                    </FilaBusqueda>
                                ))}
                            </GrupoBusqueda>
                        )}

                        {!buscando && resultados && resultados.productos.length > 0 && (
                            <GrupoBusqueda titulo="Productos" icon={<Package size={12} strokeWidth={1.8} />}>
                                {resultados.productos.map(p => (
                                    <FilaBusqueda key={p.id} onClick={() => irYCerrar('catalogo', { vista: 'nuevo', editar: p.id })}>
                                        {p.imageUrl ? (
                                            <img src={p.imageUrl} alt="" style={{ width: 32, height: 32, borderRadius: 8, objectFit: 'cover', flexShrink: 0, border: '1px solid var(--color-border)', background: 'var(--color-surface-alt)' }} />
                                        ) : (
                                            <ChipResultado bg="var(--color-surface-alt)"><Package size={14} color="var(--color-muted)" /></ChipResultado>
                                        )}
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={filaTitulo}>{p.name}</div>
                                            <div style={{ ...filaSub, fontFamily: '"Geist Mono", monospace' }}>{fmtMoney(p.basePrice)}</div>
                                        </div>
                                        {p.status !== 'PUBLISHED' && <span style={pillApagado}>Borrador</span>}
                                    </FilaBusqueda>
                                ))}
                            </GrupoBusqueda>
                        )}

                        {!buscando && resultados && resultados.descuentos.length > 0 && (
                            <GrupoBusqueda titulo="Descuentos y cupones" icon={<Tag size={12} strokeWidth={1.8} />}>
                                {resultados.descuentos.map(dt => (
                                    <FilaBusqueda key={dt.id} onClick={() => dt.esCupon ? irYCerrar('cupones') : irYCerrar('descuentos', { vista: 'detalle', id: dt.id })}>
                                        <ChipResultado bg="var(--color-success-bg)"><Tag size={14} color="var(--color-success)" /></ChipResultado>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={filaTitulo}>{dt.name}</div>
                                            <div style={{ ...filaSub, ...(dt.code ? { fontFamily: '"Geist Mono", monospace', color: 'var(--color-primary)' } : {}) }}>
                                                {dt.code ?? 'Descuento automático'}
                                            </div>
                                        </div>
                                        {!dt.isActive && <span style={pillApagado}>Inactivo</span>}
                                    </FilaBusqueda>
                                ))}
                            </GrupoBusqueda>
                        )}

                        {secciones.length > 0 && !buscando && (
                            <GrupoBusqueda titulo="Secciones" icon={<LayoutGrid size={12} strokeWidth={1.8} />}>
                                {secciones.map(s => (
                                    <FilaBusqueda key={`${s.seccion}-${s.vista ?? ''}`} onClick={() => irYCerrar(s.seccion, s.vista ? { vista: s.vista } : undefined)}>
                                        <ChipResultado bg="var(--color-surface-alt)"><LayoutGrid size={14} color="var(--color-muted)" /></ChipResultado>
                                        <span style={{ flex: 1, fontSize: 13, fontWeight: 500 }}>{s.label}</span>
                                        <span style={{ fontSize: 11, color: 'var(--color-muted)', flexShrink: 0 }}>Ir →</span>
                                    </FilaBusqueda>
                                ))}
                            </GrupoBusqueda>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}

function GrupoBusqueda({ titulo, icon, children }: { titulo: string; icon: React.ReactNode; children: React.ReactNode }) {
    return (
        <div style={{ borderBottom: '1px solid var(--color-border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px 4px', fontSize: 10.5, fontWeight: 700, color: 'var(--color-subtle)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                {icon} {titulo}
            </div>
            {children}
        </div>
    )
}

// Cuadradito de ícono de 32px para las filas de resultado — mismo lenguaje
// que los chips por nivel de la campana y de Configuración → Notificaciones.
function ChipResultado({ bg, children }: { bg: string; children: React.ReactNode }) {
    return (
        <div style={{ width: 32, height: 32, borderRadius: 8, flexShrink: 0, display: 'grid', placeItems: 'center', background: bg }}>
            {children}
        </div>
    )
}

const filaTitulo: React.CSSProperties = { fontSize: 13, fontWeight: 500, color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: 1.35 }
const filaSub:    React.CSSProperties = { fontSize: 11.5, color: 'var(--color-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 1 }
const pillApagado: React.CSSProperties = { fontSize: 10, fontWeight: 600, padding: '1px 6px', borderRadius: 9999, background: 'var(--color-surface-alt)', color: 'var(--color-muted)', flexShrink: 0 }

function FilaBusqueda({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            // Hover con --color-surface-alt: el anterior (--color-surface) era el
            // mismo color del panel, así que no se veía cuál estabas por elegir.
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '8px 16px', border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', color: 'var(--color-text)', transition: 'background 120ms' }}
            onMouseEnter={e => (e.currentTarget.style.background = 'var(--color-surface-alt)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >
            {children}
        </button>
    )
}
