// "Más" — la quinta pestaña del panel en el celular (BarraInferior.tsx).
//
// Junta todo lo que no entra en la barra (Inicio, Productos, Crear, Pedidos):
// las pantallas de ventas, crecimiento, la tienda, el negocio y la cuenta,
// agrupadas como en una app. Cada fila respeta los permisos del rol y el modo
// de la tienda (vidriera), con las mismas reglas que el menú lateral.
//
// No es parte de SECCIONES_DEL_PANEL (secciones.ts): igual que la página de
// Orbi, Orbi no tiene por qué ofrecer "ir a Más"; AdminSeccionShell la resuelve
// aparte.

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/router'
import type { ComponentType } from 'react'
import {
    Users, MessageSquare, Tag, BarChart3, Megaphone, Sparkles, Palette, CreditCard, Truck, Globe,
    RotateCcw, Building2, Phone, Share2, UserPlus, Bell, History, Receipt, BookOpen, LifeBuoy,
    Store, LogOut, Moon, Search, ChevronRight, AlertTriangle, ArrowLeftRight, Plus, Target,
} from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { conFundidoDeTema, esOscuro, useDarkMode } from '@/hooks/useDarkMode'
import { getUnreadConversationsCount, getInstagramNoLeidos, panelUpdateTheme } from '@/lib/api'
import { adminPath, currentSlug } from '@/lib/tenant'
import { esVisitanteDemo } from '@/lib/demo/modo'
import { useEspacios } from '@/components/cuenta/useEspacios'
import { detalleDe } from '@/lib/auth/espacios'
import { useOrbiStore } from '@/components/orbi/useOrbiStore'
import { OrbiPet } from '@/components/orbi/pet/OrbiPet'
import { esVidriera, soloConCheckout } from '@/modules/ventas/panel/vidriera'
import { PERMISOS_MODULO } from '@/layouts/components/permisosDelMenu'
import { enlaceDeOrbi, useOrbiEnWhatsapp } from '@/modules/ventas/panel/whatsapp/orbiPorWhatsapp'
import SabiasQueAvanzado from '@/modules/ventas/panel/whatsapp/SabiasQueAvanzado'
import { TITULO_BOTON_WHATSAPP_ORBI } from '@/modules/ventas/panel/whatsapp/BotonWhatsappOrbi'
import { IconoWhatsapp, VERDE } from '@/modules/landing/components/v2/whatsappOrbita'

type Icono = ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>

interface Fila {
    label: string
    Icon: Icono
    seccion: string
    vista?: string
    /** Módulo del menú lateral cuyo permiso hace falta (permisosDelMenu.ts). */
    modulo?: string
    /** Alcanza con UNO de estos permisos. */
    permisos?: string[]
    /** Palabras extra para el buscador. */
    alias?: string
    badge?: 'mensajes' | 'instagram'
}

interface Grupo { titulo: string; filas: Fila[] }

const GRUPOS: Grupo[] = [
    {
        titulo: 'Ventas',
        filas: [
            { label: 'Clientes', Icon: Users, seccion: 'clientes', modulo: 'clientes', alias: 'compradores' },
            { label: 'Mensajes', Icon: MessageSquare, seccion: 'mensajes', modulo: 'mensajes', alias: 'whatsapp chat bandeja plantillas', badge: 'mensajes' },
            { label: 'Descuentos y cupones', Icon: Tag, seccion: 'descuentos', modulo: 'descuentos', alias: 'promociones ofertas cupon' },
            { label: 'Reportes', Icon: BarChart3, seccion: 'reportes', permisos: ['reports.view'], alias: 'metricas estadisticas ventas' },
        ],
    },
    {
        titulo: 'Hacé crecer tu tienda',
        filas: [
            { label: 'Difusión en Instagram', Icon: Megaphone, seccion: 'difusion', modulo: 'difusion', alias: 'instagram publicar publicaciones redes', badge: 'instagram' },
            { label: 'Anuncios en Meta', Icon: Target, seccion: 'difusion', vista: 'anuncios', modulo: 'difusion', alias: 'pixel píxel meta facebook publicidad conversiones' },
            { label: 'Avanzado', Icon: Sparkles, seccion: 'avanzado', modulo: 'avanzado', alias: 'juegos plantillas dos por uno prueba social' },
        ],
    },
    {
        titulo: 'Tu tienda',
        filas: [
            { label: 'Apariencia', Icon: Palette, seccion: 'configuracion', vista: 'apariencia', permisos: ['config.edit'], alias: 'diseño colores plantilla logo' },
            { label: 'Pagos', Icon: CreditCard, seccion: 'configuracion', vista: 'pagos', permisos: ['config.edit'], alias: 'mercado pago transferencia efectivo' },
            { label: 'Envíos', Icon: Truck, seccion: 'configuracion', vista: 'envios', permisos: ['config.edit'], alias: 'retiro correo entrega' },
            { label: 'Dominio', Icon: Globe, seccion: 'configuracion', vista: 'dominios', permisos: ['config.domains.manage'], alias: 'dominios web direccion' },
            { label: 'Cancelaciones y devoluciones', Icon: RotateCcw, seccion: 'configuracion', vista: 'postventa', permisos: ['config.edit'], alias: 'postventa politica' },
        ],
    },
    {
        titulo: 'Tu negocio',
        filas: [
            { label: 'Datos del negocio', Icon: Building2, seccion: 'configuracion', permisos: ['config.edit'], alias: 'nombre configuracion' },
            { label: 'Contacto', Icon: Phone, seccion: 'configuracion', vista: 'contacto', permisos: ['config.edit'], alias: 'telefono whatsapp direccion horarios' },
            { label: 'Redes sociales', Icon: Share2, seccion: 'configuracion', vista: 'redes', permisos: ['config.edit'], alias: 'instagram facebook tiktok' },
            { label: 'Equipo', Icon: UserPlus, seccion: 'configuracion', vista: 'equipo', permisos: ['config.team.view', 'config.team.manage'], alias: 'empleados invitar roles' },
            { label: 'Notificaciones', Icon: Bell, seccion: 'configuracion', vista: 'notificaciones', permisos: ['config.edit'], alias: 'avisos emails' },
            { label: 'Registro de actividad', Icon: History, seccion: 'configuracion', vista: 'actividad', permisos: ['config.audit.view'], alias: 'auditoria cambios' },
        ],
    },
    {
        titulo: 'Cuenta y ayuda',
        filas: [
            { label: 'Suscripción', Icon: Receipt, seccion: 'configuracion', vista: 'suscripcion', permisos: ['config.edit'], alias: 'plan pagar cortesia factura' },
            { label: 'Manual del panel', Icon: BookOpen, seccion: 'manual', alias: 'ayuda tutoriales como' },
            { label: 'Soporte', Icon: LifeBuoy, seccion: 'configuracion', vista: 'soporte', alias: 'ayuda contacto problema' },
        ],
    },
]

const NOMBRES_ROL: Record<string, string> = { owner: 'Propietario', admin: 'Propietario', empleado: 'Empleado' }

const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function Mas() {
    const router = useRouter()
    const { user, logout } = useAuth()
    const { isDark, setTema } = useDarkMode()
    const abrirOrbi = useOrbiStore(s => s.open)
    const [busqueda, setBusqueda] = useState('')
    const [noLeidos, setNoLeidos] = useState({ mensajes: 0, instagram: 0 })
    // Manejar la tienda por WhatsApp con Orbi (en la compu es un botón de la barra de arriba).
    const puedeWhatsappOrbi = user?.type === 'member' && (user.role === 'owner' || user.role === 'admin') && !esVisitanteDemo()
    const orbiWhatsapp = useOrbiEnWhatsapp(puedeWhatsappOrbi)
    const [sabias, setSabias] = useState(false)
    const espacios = useEspacios(true)

    const negocioId = currentSlug() ?? (user?.type === 'member' ? user.business.subdomain : '')
    const permisos = user?.type === 'member' && user.role !== 'owner' ? user.permissions : null
    const vidriera = user?.type === 'member' && esVidriera(user.business?.mode)

    const visible = (f: Fila) => {
        if (vidriera && soloConCheckout(f.seccion, f.vista)) return false
        if (!permisos) return true
        if (f.modulo) {
            const req = PERMISOS_MODULO[f.modulo]
            if (req && !req.some(p => permisos.includes(p))) return false
        }
        return !f.permisos || f.permisos.some(p => permisos.includes(p))
    }

    useEffect(() => {
        if (user?.type !== 'member') return
        let cancelado = false
        getUnreadConversationsCount().then(r => { if (!cancelado) setNoLeidos(n => ({ ...n, mensajes: r.count })) }).catch(() => {})
        getInstagramNoLeidos().then(r => { if (!cancelado) setNoLeidos(n => ({ ...n, instagram: r.count })) }).catch(() => {})
        return () => { cancelado = true }
    }, [user?.type])

    const q = sinTildes(busqueda.trim())
    const grupos = useMemo(() => GRUPOS
        .map(g => ({ ...g, filas: g.filas.filter(f => visible(f) && (!q || sinTildes(`${f.label} ${f.alias ?? ''} ${g.titulo}`).includes(q))) }))
        .filter(g => g.filas.length > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, permisos, vidriera])

    if (user?.type !== 'member') return null

    const ir = (seccion: string, vista?: string) =>
        router.push({ pathname: adminPath(negocioId, 'ventas', seccion), query: vista ? { vista } : undefined })

    const nombre = user.member.name || 'Tu cuenta'
    const iniciales = nombre.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? '').join('') || '·'
    const demo = esVisitanteDemo()
    const peligroVisible = !permisos || permisos.includes('config.edit')

    const cambiarTema = () => {
        const nuevo = isDark ? 'light' : 'dark'
        conFundidoDeTema(esOscuro(nuevo), () => setTema(nuevo))
        panelUpdateTheme(nuevo.toUpperCase() as 'LIGHT' | 'DARK').catch(() => {})
    }

    const cerrarSesion = async () => {
        await logout()
        window.location.href = '/login'
    }

    return (
        <div className="mas">
            <style>{CSS}</style>

            <button type="button" className="mas-perfil" onClick={() => ir('perfil')}>
                <span className="mas-avatar" aria-hidden="true">{iniciales}</span>
                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'left' }}>
                    <span className="mas-perfil-nombre">{nombre}</span>
                    <span className="mas-perfil-sub">{[NOMBRES_ROL[user.role] ?? user.role, user.business.name].filter(Boolean).join(' · ')}</span>
                </span>
                <ChevronRight size={18} strokeWidth={1.8} className="mas-flecha" aria-hidden />
            </button>

            <label className="mas-buscar">
                <Search size={18} strokeWidth={1.8} aria-hidden />
                <input
                    type="search"
                    value={busqueda}
                    onChange={e => setBusqueda(e.target.value)}
                    placeholder="Buscar en el panel"
                    aria-label="Buscar en el panel"
                />
            </label>

            <button type="button" className="mas-orbi" onClick={abrirOrbi}>
                <OrbiPet size={34} animated={false} />
                <span style={{ flex: 1, textAlign: 'left' }}>
                    <span style={{ display: 'block', fontSize: 15, fontWeight: 600, color: 'var(--color-text)' }}>¿No lo encontrás?</span>
                    <span style={{ display: 'block', fontSize: 13, color: 'var(--color-muted)' }}>Preguntale a Orbi y te lleva</span>
                </span>
                <ChevronRight size={18} strokeWidth={1.8} className="mas-flecha" aria-hidden />
            </button>

            {grupos.map(g => (
                <section key={g.titulo} className="mas-grupo">
                    <h2 className="mas-grupo-titulo">{g.titulo}</h2>
                    <div className="mas-lista">
                        {g.filas.map(f => {
                            const badge = f.badge ? noLeidos[f.badge] : 0
                            return (
                                <button key={f.label} type="button" className="mas-fila" onClick={() => ir(f.seccion, f.vista)}>
                                    <f.Icon size={20} strokeWidth={1.7} aria-hidden />
                                    <span className="mas-fila-label">{f.label}</span>
                                    {badge > 0 && <span className="mas-badge" aria-label={`${badge} sin leer`}>{badge > 99 ? '99+' : badge}</span>}
                                    <ChevronRight size={18} strokeWidth={1.8} className="mas-flecha" aria-hidden />
                                </button>
                            )
                        })}
                    </div>
                </section>
            ))}

            {q && grupos.length === 0 && (
                <p className="mas-vacio">No hay nada con «{busqueda.trim()}». Probá preguntándole a Orbi.</p>
            )}

            <SabiasQueAvanzado abierto={sabias} onCerrar={() => setSabias(false)} />

            {!q && (
                <>
                    {/* Sus otros negocios en Órbita, con la misma cuenta (lib/auth/espacios.ts). */}
                    {(espacios.otros.length > 0 || espacios.crear) && (
                        <section className="mas-grupo">
                            <h2 className="mas-grupo-titulo">{espacios.otros.length > 0 ? 'Cambiar de espacio' : 'Tus espacios'}</h2>
                            <div className="mas-lista">
                                {espacios.otros.map(e => (
                                    <button key={e.id} type="button" className="mas-fila" disabled={espacios.abriendo !== null} aria-busy={espacios.abriendo === e.id} onClick={() => espacios.abrir(e.id)}>
                                        <ArrowLeftRight size={20} strokeWidth={1.7} aria-hidden />
                                        <span className="mas-fila-label">
                                            {e.nombre}
                                            <span className="mas-fila-detalle">{espacios.abriendo === e.id ? 'Abriendo…' : detalleDe(e)}</span>
                                        </span>
                                        <ChevronRight size={18} strokeWidth={1.8} className="mas-flecha" aria-hidden />
                                    </button>
                                ))}
                                {espacios.crear && (
                                    <a className="mas-fila" href={espacios.crear}>
                                        <Plus size={20} strokeWidth={1.7} aria-hidden />
                                        <span className="mas-fila-label">Crear otro espacio</span>
                                        <ChevronRight size={18} strokeWidth={1.8} className="mas-flecha" aria-hidden />
                                    </a>
                                )}
                            </div>
                            {espacios.error && <p className="mas-vacio" role="alert">{espacios.error}</p>}
                        </section>
                    )}
                    <section className="mas-grupo">
                        <div className="mas-lista">
                            <button type="button" className="mas-fila" role="switch" aria-checked={isDark} onClick={cambiarTema}>
                                <Moon size={20} strokeWidth={1.7} aria-hidden />
                                <span className="mas-fila-label">Modo oscuro</span>
                                <span className="mas-switch" data-on={isDark || undefined} aria-hidden="true"><span /></span>
                            </button>
                            {puedeWhatsappOrbi && orbiWhatsapp && !orbiWhatsapp.sinPlan && (
                                <a className="mas-fila" href={enlaceDeOrbi(orbiWhatsapp.numero)} target="_blank" rel="noopener noreferrer">
                                    <IconoWhatsapp size={20} color={VERDE} />
                                    <span className="mas-fila-label">{TITULO_BOTON_WHATSAPP_ORBI}</span>
                                    <ChevronRight size={18} strokeWidth={1.8} className="mas-flecha" aria-hidden />
                                </a>
                            )}
                            {puedeWhatsappOrbi && orbiWhatsapp?.sinPlan && (
                                <button type="button" className="mas-fila" onClick={() => setSabias(true)}>
                                    <IconoWhatsapp size={20} color={VERDE} />
                                    <span className="mas-fila-label">
                                        {TITULO_BOTON_WHATSAPP_ORBI}
                                        <span className="mas-fila-detalle">Con el plan Avanzado</span>
                                    </span>
                                    <ChevronRight size={18} strokeWidth={1.8} className="mas-flecha" aria-hidden />
                                </button>
                            )}
                            <button type="button" className="mas-fila" onClick={() => { window.location.href = '/' }}>
                                <Store size={20} strokeWidth={1.7} aria-hidden />
                                <span className="mas-fila-label">Ver mi tienda</span>
                                <ChevronRight size={18} strokeWidth={1.8} className="mas-flecha" aria-hidden />
                            </button>
                            {!demo && (
                                <button type="button" className="mas-fila" onClick={() => void cerrarSesion()}>
                                    <LogOut size={20} strokeWidth={1.7} aria-hidden />
                                    <span className="mas-fila-label">Cerrar sesión</span>
                                </button>
                            )}
                        </div>
                    </section>

                    {peligroVisible && (
                        <button type="button" className="mas-peligro" onClick={() => ir('configuracion', 'peligro')}>
                            <AlertTriangle size={18} strokeWidth={1.8} aria-hidden />
                            Zona peligrosa: pausar o eliminar la tienda
                        </button>
                    )}
                </>
            )}
        </div>
    )
}

const CSS = `
.mas { max-width: 560px; margin: 0 auto; padding: 16px 16px 32px; display: flex; flex-direction: column; gap: 14px; box-sizing: border-box; }
.mas button { font-family: inherit; -webkit-tap-highlight-color: transparent; }
.mas button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.mas-perfil {
    display: flex; align-items: center; gap: 14px; padding: 14px; min-height: 72px; width: 100%; cursor: pointer;
    background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 16px; color: var(--color-text);
}
.mas-avatar {
    width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0;
    background: var(--color-primary); color: var(--color-on-primary); font-size: 16px; font-weight: 700;
}
.mas-perfil-nombre { font-size: 16px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mas-perfil-sub { font-size: 13px; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mas-flecha { color: var(--color-muted); flex-shrink: 0; }
.mas-buscar {
    display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 14px; border-radius: 12px;
    background: var(--color-surface); border: 1px solid var(--color-border); color: var(--color-muted);
}
.mas-buscar:focus-within { border-color: var(--color-primary); }
.mas-buscar input {
    flex: 1; min-width: 0; height: 100%; border: none; outline: none; background: transparent;
    color: var(--color-text); font-family: inherit; font-size: 16px;
}
.mas-orbi {
    display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 14px; min-height: 60px; cursor: pointer;
    background: transparent; border: 1px dashed var(--color-border-strong); border-radius: 14px;
}
.mas-grupo { display: flex; flex-direction: column; gap: 8px; }
.mas-grupo-titulo { margin: 6px 4px 0; font-size: 13px; font-weight: 600; color: var(--color-muted); }
.mas-lista { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 16px; overflow: hidden; }
.mas-fila {
    text-decoration: none; box-sizing: border-box;
    display: flex; align-items: center; gap: 14px; width: 100%; min-height: 52px; padding: 0 14px; cursor: pointer;
    background: transparent; border: none; border-top: 1px solid var(--color-border); color: var(--color-body); text-align: left;
    transition: background-color 150ms ease;
}
.mas-fila:first-child { border-top: none; }
.mas-fila:active { background: var(--color-surface-alt); }
.mas-fila-label { flex: 1; min-width: 0; font-size: 15px; font-weight: 500; color: var(--color-text); }
.mas-fila-detalle { display: block; margin-top: 1px; font-size: 13px; font-weight: 400; color: var(--color-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mas-badge {
    min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; box-sizing: border-box;
    background: var(--color-primary); color: var(--color-on-primary); font-size: 11px; font-weight: 700;
    line-height: 20px; text-align: center; font-family: "Geist Mono", monospace;
}
.mas-switch { width: 44px; height: 26px; border-radius: 13px; background: var(--color-border-strong); position: relative; flex-shrink: 0; transition: background-color 150ms ease; }
.mas-switch span { position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: transform 150ms ease; }
.mas-switch[data-on] { background: var(--color-primary); }
.mas-switch[data-on] span { transform: translateX(18px); }
.mas-peligro {
    display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; padding: 0 14px; cursor: pointer;
    background: transparent; border: none; color: var(--color-error); font-size: 14px; font-weight: 600;
}
.mas-vacio { margin: 8px 4px; font-size: 14px; color: var(--color-muted); }
`
