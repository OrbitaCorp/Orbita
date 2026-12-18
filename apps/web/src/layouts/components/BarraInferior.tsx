// Barra de abajo del panel en el celular (≤768 px), con el botón de Crear en el
// medio. Reemplaza al menú lateral: Inicio, Productos, Crear, Pedidos y Más.
// Qué pestaña está activa y en qué pantallas se ve: appMovil.ts.
//
// Crear abre una hoja con lo que se puede dar de alta (producto primero, que es
// lo que más se hace). Cada opción respeta los permisos del rol, igual que el
// menú lateral: nada visible que la persona no pueda usar.

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import type { ComponentType } from 'react'
import { Home, Package, Plus, ShoppingBag, LayoutGrid, X, Store, ClipboardList, Percent, Ticket, FolderPlus, FileSpreadsheet, Camera } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { getOrders, ApiError } from '@/lib/api'
import { adminPath, currentSlug } from '@/lib/tenant'
import { esVidriera } from '@/modules/ventas/panel/vidriera'
import { esRubroTurismo } from '@/modules/turismo/tipos'
import { PERMISOS_MODULO } from './permisosDelMenu'
import { conBarra, pestanaDe, MEDIA_APP, type PestanaApp } from './appMovil'

type Icono = ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>

interface OpcionCrear {
    id: string
    label: string
    detalle?: string
    Icon: Icono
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

const PESTANAS: { id: PestanaApp; label: string; Icon: Icono; seccion: string; modulo: string }[] = [
    { id: 'inicio', label: 'Inicio', Icon: Home, seccion: 'dashboard', modulo: 'dashboard' },
    { id: 'productos', label: 'Productos', Icon: Package, seccion: 'catalogo', modulo: 'productos' },
    { id: 'pedidos', label: 'Pedidos', Icon: ShoppingBag, seccion: 'pedidos', modulo: 'pedidos' },
    { id: 'mas', label: 'Más', Icon: LayoutGrid, seccion: 'mas', modulo: '' },
]

function useEsCelular() {
    const [celular, setCelular] = useState(false)
    useEffect(() => {
        const mq = window.matchMedia(MEDIA_APP)
        const actualizar = () => setCelular(mq.matches)
        actualizar()
        mq.addEventListener('change', actualizar)
        return () => mq.removeEventListener('change', actualizar)
    }, [])
    return celular
}

// Con el teclado abierto (buscando un producto, por ejemplo) la barra se corre:
// en Android quedaría pegada arriba del teclado tapando lo que se escribe.
function useEscribiendo() {
    const [escribiendo, setEscribiendo] = useState(false)
    useEffect(() => {
        const esCampo = (el: EventTarget | null) => {
            if (!(el instanceof HTMLElement)) return false
            if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true
            if (el.tagName !== 'INPUT') return false
            const tipo = (el as HTMLInputElement).type
            return !['checkbox', 'radio', 'button', 'submit', 'range', 'file', 'color'].includes(tipo)
        }
        const entra = (e: FocusEvent) => { if (esCampo(e.target)) setEscribiendo(true) }
        const sale = () => setTimeout(() => setEscribiendo(esCampo(document.activeElement)), 0)
        document.addEventListener('focusin', entra)
        document.addEventListener('focusout', sale)
        return () => {
            document.removeEventListener('focusin', entra)
            document.removeEventListener('focusout', sale)
        }
    }, [])
    return escribiendo
}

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

    // El contenido deja lugar abajo para la barra (globals.css, "Panel como app").
    useEffect(() => {
        const html = document.documentElement
        if (visible) html.dataset.appBarra = '1'
        else delete html.dataset.appBarra
        return () => { delete html.dataset.appBarra }
    }, [visible])

    if (!celular || !esTienda) return null
    const pestanas = PESTANAS.filter(p => veModulo(p.modulo))
    const izquierda = pestanas.filter(p => p.id === 'inicio' || p.id === 'productos')
    const derecha = pestanas.filter(p => p.id === 'pedidos' || p.id === 'mas')

    const pestana = (p: typeof PESTANAS[number]) => {
        const sel = activa === p.id
        const badge = p.id === 'pedidos' && pendientes > 0 ? pendientes : 0
        return (
            <button
                key={p.id}
                type="button"
                className="app-tab"
                aria-current={sel ? 'page' : undefined}
                aria-label={badge ? `${p.label}, ${badge} por confirmar` : p.label}
                onClick={() => ir(p.seccion)}
                style={{ color: sel ? 'var(--color-primary)' : 'var(--color-muted)' }}
            >
                <span style={{ position: 'relative', display: 'grid', placeItems: 'center' }}>
                    <p.Icon size={23} strokeWidth={sel ? 2 : 1.7} aria-hidden />
                    {badge > 0 && <span className="app-tab-badge">{badge > 99 ? '99+' : badge}</span>}
                </span>
                <span className="app-tab-label" style={{ fontWeight: sel ? 600 : 500 }}>{p.label}</span>
            </button>
        )
    }

    return (
        <>
            <style>{CSS}</style>
            {visible && (
                <nav className="app-barra" aria-label="Navegación principal">
                    <div className="app-barra-fila" style={{ gridTemplateColumns: `repeat(${pestanas.length + (conCrear ? 1 : 0)}, 1fr)` }}>
                        {izquierda.map(pestana)}
                        {conCrear && (
                            <div className="app-crear-celda">
                                <button
                                    type="button"
                                    className="app-crear"
                                    aria-label={crearAbierto ? 'Cerrar' : 'Crear'}
                                    aria-expanded={crearAbierto}
                                    aria-haspopup="dialog"
                                    onClick={() => setCrearAbierto(a => !a)}
                                    data-abierto={crearAbierto || undefined}
                                >
                                    {crearAbierto ? <X size={26} strokeWidth={2.2} aria-hidden /> : <Plus size={28} strokeWidth={2.2} aria-hidden />}
                                </button>
                                <span className="app-tab-label" style={{ color: crearAbierto ? 'var(--color-text)' : 'var(--color-muted)', fontWeight: 500 }}>Crear</span>
                            </div>
                        )}
                        {derecha.map(pestana)}
                    </div>
                </nav>
            )}
            {crearAbierto && (
                <HojaCrear
                    puedeProducto={puedeProducto}
                    opciones={opciones}
                    onCerrar={() => setCrearAbierto(false)}
                    onElegir={(sec, q) => ir(sec, q)}
                />
            )}
        </>
    )
}

function HojaCrear({ puedeProducto, opciones, onCerrar, onElegir }: {
    puedeProducto: boolean
    opciones: OpcionCrear[]
    onCerrar: () => void
    onElegir: (seccion: string, query?: Record<string, string>) => void
}) {
    const refHoja = useRef<HTMLDivElement>(null)
    useEffect(() => {
        const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
        window.addEventListener('keydown', tecla)
        refHoja.current?.querySelector<HTMLElement>('button')?.focus()
        return () => window.removeEventListener('keydown', tecla)
    }, [onCerrar])

    return (
        <>
            <div className="app-hoja-fondo" onClick={onCerrar} aria-hidden="true" />
            <div ref={refHoja} className="app-hoja" role="dialog" aria-modal="true" aria-labelledby="app-hoja-titulo">
                <div className="app-hoja-tirador" aria-hidden="true"><span /></div>
                <h2 id="app-hoja-titulo" className="app-hoja-titulo">¿Qué querés crear?</h2>
                {puedeProducto && (
                    <button type="button" className="app-hoja-principal" onClick={() => onElegir('catalogo', { vista: 'nuevo' })}>
                        <span className="app-hoja-principal-icono"><Camera size={24} strokeWidth={1.8} aria-hidden /></span>
                        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0, textAlign: 'left' }}>
                            <span style={{ fontSize: 17, fontWeight: 700 }}>Producto</span>
                            <span style={{ fontSize: 13.5, opacity: 0.85 }}>Con una foto, nombre y precio alcanza</span>
                        </span>
                    </button>
                )}
                {opciones.length > 0 && (
                    <div className="app-hoja-grilla">
                        {opciones.map(o => (
                            <button key={o.id} type="button" className="app-hoja-op" onClick={() => onElegir(o.seccion, o.query)}>
                                <o.Icon size={21} strokeWidth={1.7} aria-hidden />
                                <span>{o.label}</span>
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </>
    )
}

const CSS = `
.app-barra {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 45;
    background: var(--color-surface); border-top: 1px solid var(--color-border);
    padding-bottom: env(safe-area-inset-bottom, 0px);
}
.app-barra-fila { display: grid; height: 64px; align-items: stretch; max-width: 560px; margin: 0 auto; }
.app-tab {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
    border: none; background: transparent; font-family: inherit; cursor: pointer; padding: 0;
    -webkit-tap-highlight-color: transparent; transition: color 150ms ease;
}
.app-tab:focus-visible, .app-crear:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -4px; border-radius: 12px; }
.app-tab-label { font-size: 11px; line-height: 1; }
.app-tab-badge {
    position: absolute; top: -5px; left: 14px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px;
    background: var(--color-warning); color: #05080F; font-size: 10.5px; font-weight: 700; line-height: 18px; text-align: center;
    font-family: "Geist Mono", monospace; border: 2px solid var(--color-surface); box-sizing: content-box;
}
.app-crear-celda { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 3px; padding-bottom: 9px; }
.app-crear {
    width: 56px; height: 56px; margin-top: -26px; border-radius: 18px; border: none; cursor: pointer;
    display: grid; place-items: center; background: var(--color-primary); color: var(--color-on-primary);
    box-shadow: 0 0 0 5px var(--color-surface), 0 10px 24px rgba(0,0,0,.28);
    transition: background-color 150ms ease, transform 150ms ease; -webkit-tap-highlight-color: transparent;
    position: relative; z-index: 2;
}
.app-crear:active { transform: scale(0.96); }
.app-crear[data-abierto] { background: var(--color-surface-alt); color: var(--color-text); }
.app-hoja-fondo { position: fixed; inset: 0; z-index: 43; background: rgba(2,4,10,.55); animation: app-fade 180ms ease; }
.app-hoja {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 44; max-width: 560px; margin: 0 auto;
    padding: 6px 16px calc(64px + 24px + env(safe-area-inset-bottom, 0px));
    background: var(--color-surface); border: 1px solid var(--color-border); border-bottom: none;
    border-radius: 22px 22px 0 0; animation: app-subir 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.app-hoja-tirador { display: flex; justify-content: center; padding: 6px 0 10px; }
.app-hoja-tirador span { width: 36px; height: 5px; border-radius: 3px; background: var(--color-border-strong); }
.app-hoja-titulo { margin: 0 0 14px; font-size: 18px; font-weight: 700; color: var(--color-text); }
.app-hoja-principal {
    width: 100%; display: flex; align-items: center; gap: 14px; padding: 16px; margin-bottom: 10px;
    border: none; border-radius: 16px; background: var(--color-primary); color: var(--color-on-primary);
    font-family: inherit; cursor: pointer; min-height: 76px;
}
.app-hoja-principal-icono { width: 48px; height: 48px; border-radius: 14px; display: grid; place-items: center; background: rgba(0,0,0,.12); flex-shrink: 0; }
.app-hoja-grilla { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.app-hoja-op {
    display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 14px; min-height: 84px;
    border: 1px solid var(--color-border); border-radius: 14px; background: var(--color-bg); color: var(--color-text);
    font-family: inherit; font-size: 14.5px; font-weight: 600; cursor: pointer; text-align: left;
    transition: background-color 150ms ease, border-color 150ms ease;
}
.app-hoja-op svg { color: var(--color-body); }
.app-hoja-op:active { background: var(--color-surface-alt); }
.app-hoja-principal:focus-visible, .app-hoja-op:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
@keyframes app-subir { from { transform: translateY(100%); } to { transform: translateY(0); } }
@keyframes app-fade { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .app-hoja, .app-hoja-fondo { animation: none; } }
`
