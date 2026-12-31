// Barra de abajo del panel en el celular (≤768 px), con el botón de Crear en el
// medio. Reemplaza al menú lateral: Inicio, Productos, Crear, Pedidos y Más.
// Qué pestaña está activa y en qué pantallas se ve: appMovil.ts.
//
// El dibujo (la barra, el botón y la hoja) está en design-system/app/barraApp.tsx,
// compartido con los paneles de reservas.
//
// Crear abre una hoja con lo que se puede dar de alta (producto primero, que es
// lo que más se hace). Cada opción respeta los permisos del rol, igual que el
// menú lateral: nada visible que la persona no pueda usar.

import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { Home, Package, ShoppingBag, LayoutGrid, Store, ClipboardList, Percent, Ticket, FolderPlus, FileSpreadsheet, Camera } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { getOrders, ApiError } from '@/lib/api'
import { adminPath, currentSlug } from '@/lib/tenant'
import { esVidriera } from '@/modules/ventas/panel/vidriera'
import { esRubroTurismo } from '@/modules/turismo/tipos'
import { BarraApp, CSS_BARRA_APP, HojaCrear, useEsCelular, useEscribiendo, useLugarParaLaBarra, type IconoApp } from '@/design-system/app/barraApp'
import { PERMISOS_MODULO } from './permisosDelMenu'
import { conBarra, pestanaDe, type PestanaApp } from './appMovil'

interface OpcionCrear {
    id: string
    label: string
    Icon: IconoApp
    seccion: string
    query?: Record<string, string>
    permiso: string
    soloCheckout?: boolean
}

const OPCIONES_CREAR: OpcionCrear[] = [
    { id: 'venta', label: 'Venta en mostrador', Icon: Store, seccion: 'pedidos', query: { vista: 'nuevo' }, permiso: 'orders.manage' },
    { id: 'pedido', label: 'Pedido manual', Icon: ClipboardList, seccion: 'pedidos', query: { vista: 'nuevo', modo: 'online' }, permiso: 'orders.manage' },
    { id: 'descuento', label: 'Descuento', Icon: Percent, seccion: 'descuentos', query: { vista: 'crear' }, permiso: 'discounts.manage' },
    { id: 'cupon', label: 'Cupón', Icon: Ticket, seccion: 'cupones', query: { vista: 'crear' }, permiso: 'discounts.manage', soloCheckout: true },
    { id: 'categoria', label: 'Categoría', Icon: FolderPlus, seccion: 'categorias', query: { nueva: '1' }, permiso: 'catalog.manage' },
    { id: 'importar', label: 'Importar Excel', Icon: FileSpreadsheet, seccion: 'catalogo', query: { importar: '1' }, permiso: 'catalog.manage' },
]

const PESTANAS: { id: PestanaApp; label: string; Icon: IconoApp; seccion: string; modulo: string }[] = [
    { id: 'inicio', label: 'Inicio', Icon: Home, seccion: 'dashboard', modulo: 'dashboard' },
    { id: 'productos', label: 'Productos', Icon: Package, seccion: 'catalogo', modulo: 'productos' },
    { id: 'pedidos', label: 'Pedidos', Icon: ShoppingBag, seccion: 'pedidos', modulo: 'pedidos' },
    { id: 'mas', label: 'Más', Icon: LayoutGrid, seccion: 'mas', modulo: '' },
]

export default function BarraInferior() {
    const router = useRouter()
    const { user } = useAuth()
    const celular = useEsCelular()
    const escribiendo = useEscribiendo()
    const [crearAbierto, setCrearAbierto] = useState(false)
    const [pendientes, setPendientes] = useState(0)

    const negocioId = currentSlug() ?? (user?.type === 'member' ? user.business.subdomain : '')
    const partes = Array.isArray(router.query.slug) ? router.query.slug : []
    const seccion = partes[partes.length - 1] ?? 'dashboard'
    const vista = typeof router.query.vista === 'string' ? router.query.vista : ''
    const activa = pestanaDe(seccion)

    const permisos = user?.type === 'member' && user.role !== 'owner' ? user.permissions : null
    const puede = (p: string) => !permisos || permisos.includes(p)
    const veModulo = (modulo: string) => {
        if (!permisos || !modulo) return true
        const req = PERMISOS_MODULO[modulo]
        return !req || req.some(p => permisos.includes(p))
    }
    const vidriera = user?.type === 'member' && esVidriera(user.business?.mode)
    const opciones = OPCIONES_CREAR.filter(o => puede(o.permiso) && !(vidriera && o.soloCheckout))
    const puedeProducto = puede('catalog.manage')
    const conCrear = puedeProducto || opciones.length > 0

    // Pedidos por confirmar, para el número de la pestaña. Solo en el celular:
    // en la compu la barra no se dibuja y el pedido sobra.
    const veoPedidos = veModulo('pedidos')
    useEffect(() => {
        if (!celular || !veoPedidos || user?.type !== 'member') return
        let cancelado = false
        let intervalo: ReturnType<typeof setInterval> | undefined
        const cargar = () => getOrders({ status: 'PENDING', limit: 1 })
            .then(r => { if (!cancelado) setPendientes(r.total) })
            .catch(err => { if (err instanceof ApiError && (err.status === 403 || err.status === 401)) clearInterval(intervalo) })
        cargar()
        intervalo = setInterval(cargar, 60000)
        const alVolver = () => { if (document.visibilityState === 'visible') cargar() }
        document.addEventListener('visibilitychange', alVolver)
        return () => {
            cancelado = true
            clearInterval(intervalo)
            document.removeEventListener('visibilitychange', alVolver)
        }
    }, [celular, veoPedidos, user?.type, seccion])

    // Navegar cierra la hoja (también con el botón atrás del teléfono).
    useEffect(() => {
        const cerrar = () => setCrearAbierto(false)
        router.events.on('routeChangeStart', cerrar)
        return () => router.events.off('routeChangeStart', cerrar)
    }, [router.events])

    const ir = (sec: string, query?: Record<string, string>) => {
        setCrearAbierto(false)
        void router.push({ pathname: adminPath(negocioId, 'ventas', sec), query })
    }

    // Turismo sigue con su menú lateral: la app es la del rubro tienda.
    const esTienda = user?.type === 'member' && !esRubroTurismo(user.business.industry)
    const visible = celular && esTienda && conBarra(seccion, vista, router.query) && !escribiendo

    useLugarParaLaBarra(visible)

    if (!celular || !esTienda) return null
    const pestanas = PESTANAS.filter(p => veModulo(p.modulo))
    const alIr = (id: string) => { const p = pestanas.find(x => x.id === id); if (p) ir(p.seccion) }

    return (
        <>
            <style>{CSS_BARRA_APP}</style>
            {visible && (
                <BarraApp
                    pestanas={pestanas.map(p => ({ id: p.id, label: p.label, Icon: p.Icon, badge: p.id === 'pedidos' ? pendientes : 0, badgeTxt: 'por confirmar' }))}
                    activa={activa} onIr={alIr}
                    conCrear={conCrear} crearAbierto={crearAbierto} onCrear={() => setCrearAbierto(a => !a)}
                />
            )}
            {crearAbierto && (
                <HojaCrear
                    principal={puedeProducto ? { id: 'producto', label: 'Producto', detalle: 'Con una foto, nombre y precio alcanza', Icon: Camera, onElegir: () => ir('catalogo', { vista: 'nuevo' }) } : undefined}
                    opciones={opciones.map(o => ({ id: o.id, label: o.label, Icon: o.Icon, onElegir: () => ir(o.seccion, o.query) }))}
                    onCerrar={() => setCrearAbierto(false)}
                />
            )}
        </>
    )
}
