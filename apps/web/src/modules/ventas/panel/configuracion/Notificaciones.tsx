// src/modules/ventas/panel/configuracion/Notificaciones.tsx — Vista 18
//
// (Fase 4 — Ale) La matriz evento × canal se lee y se guarda de verdad contra
// GET/PUT /business/notification-config — que es exactamente lo que consume
// el motor de notificaciones de Alan (misma fase, coordinado): él genera los
// avisos y respeta lo que acá se configura.
//
// 19/08 — Dos cambios pedidos por el equipo:
//   1. Chau WhatsApp. El canal nunca entregó un aviso de verdad (el despacho
//      del backend era un stub que solo logueaba): tener el toggle prometía
//      algo que el producto no hace. Quedan Panel y Email.
//   2. Rediseño. Antes era una grilla pelada de nueve filas iguales; ahora los
//      avisos van agrupados por tema, cada canal se explica arriba con su
//      tarjeta, y cada fila tiene su ícono para que se lea de un vistazo.
//
// 07/12 — Tercer canal: "En el celular", con la app de Órbita (apps/mobile).
//   Lo que pide atender algo viene prendido y los resúmenes y la cuenta,
//   apagados (AL_CELULAR_POR_DEFECTO, igual que en la API). Dentro de la app,
//   arriba de todo, el estado de ESTE teléfono: activar el permiso, abrir los
//   ajustes si se negó, o probar que la notificación llegue.

import { useEffect, useMemo, useState } from 'react'
import {
    Bell, Mail, Smartphone, ShoppingBag, XCircle, PackageX, RotateCcw, Ban,
    CreditCard, UserPlus, Sun, CalendarDays, Check,
    PartyPopper, Star, Globe, Receipt, Send, MessageCircleWarning, Sparkles,
} from 'lucide-react'
import type { ComponentType, CSSProperties } from 'react'
import { Card } from '@/design-system/components/Card'
import { Button } from '@/design-system/components/Button'
import { Toast } from '@/design-system/components/Toast'
import { Skeleton, SkeletonText } from '@/design-system/components/Skeleton'
import type { VistaConfig } from './components/ConfigTabs'
import { ToggleCfg } from './components/general/comunes'
import { useOrbiEnWhatsapp } from '../whatsapp/orbiPorWhatsapp'
import {
    ApiError, panelGetNotificationConfig, panelUpdateNotificationConfig,
    type ApiNotificationChannels, type ApiNotificationMatrix,
} from '@/lib/api'
import { pedirALaApp, probarTelefono, registrarTelefono, useTelefono } from '@/lib/app/telefono'

type IconType = ComponentType<{ size?: number; strokeWidth?: number; color?: string }>
type Canal = 'panel' | 'email' | 'app'

// Los eventos que valida el backend (businesses.service.ts), agrupados por
// tema: "qué pasó con una venta", "qué pasó con el stock", "los resúmenes".
// Sin los grupos eran nueve filas indistinguibles una de otra.
// `defecto`: lo que vale si el dueño nunca lo guardó (igual que PREFS_POR_EVENTO del backend). Sin él: solo en el panel.
export const GRUPOS: { titulo: string; desc: string; eventos: { key: string; label: string; desc: string; Icon: IconType; defecto?: { panel: boolean; email: boolean } }[] }[] = [
    {
        titulo: 'Ventas',
        desc: 'Lo que pasa con tus pedidos y tus cobros',
        eventos: [
            { key: 'nuevo_pedido',       label: 'Nuevo pedido',        desc: 'Cada vez que entra un pedido nuevo',                 Icon: ShoppingBag },
            { key: 'pago_confirmado',    label: 'Pago confirmado',     desc: 'Se acreditó un pago que estaba pendiente',           Icon: CreditCard },
            { key: 'pedido_cancelado',   label: 'Pedido cancelado',    desc: 'Un pedido se canceló',                               Icon: XCircle },
            { key: 'cancelacion_pedida', label: 'Cancelación pedida',  desc: 'Un cliente pidió cancelar un pedido ya confirmado',  Icon: Ban },
            { key: 'devolucion',         label: 'Devolución',          desc: 'Un cliente inició una devolución',                   Icon: RotateCcw },
            { key: 'primera_venta',      label: 'Primera venta',       desc: 'Tu primer pedido registrado en Órbita — una sola vez', Icon: PartyPopper },
        ],
    },
    {
        titulo: 'Orbi en WhatsApp e Instagram',
        desc: 'Cuando Orbi necesita de una persona o te deja una venta para cerrar',
        eventos: [
            { key: 'orbi_necesita_atencion', label: 'Un chat necesita atención', desc: 'Orbi te pasó un chat (un reclamo, una duda que no pudo resolver o alguien que pidió hablar con una persona)', Icon: MessageCircleWarning, defecto: { panel: true, email: true } },
            { key: 'orbi_pedido_pendiente',  label: 'Pedido pendiente de Orbi', desc: 'Orbi tomó un pedido por WhatsApp o Instagram: falta coordinar el pago y la entrega',                               Icon: Sparkles,             defecto: { panel: true, email: true } },
        ],
    },
    {
        titulo: 'Stock y clientes',
        desc: 'Avisos para que no se te escape nada',
        eventos: [
            { key: 'stock_critico', label: 'Stock crítico', desc: 'Un producto llegó a su stock mínimo', Icon: PackageX },
            { key: 'cliente_nuevo', label: 'Cliente nuevo', desc: 'Se registró un cliente nuevo',        Icon: UserPlus },
            { key: 'resena_nueva',  label: 'Reseña nueva',  desc: 'Un cliente dejó una opinión sobre un producto', Icon: Star },
        ],
    },
    {
        titulo: 'Resúmenes',
        desc: 'Los números, sin que tengas que entrar a buscarlos',
        eventos: [
            { key: 'resumen_diario',  label: 'Resumen diario',  desc: 'Cómo cerró el día, todas las noches', Icon: Sun },
            { key: 'reporte_semanal', label: 'Reporte semanal', desc: 'Los números de la semana, los lunes', Icon: CalendarDays },
        ],
    },
    {
        titulo: 'Cuenta y plataforma',
        desc: 'Lo que pasa con tu dominio y tu suscripción a Órbita',
        eventos: [
            { key: 'dominio_comprado',  label: 'Dominio comprado',        desc: 'Compraste un dominio propio y ya es tuyo',       Icon: Globe },
            { key: 'cobro_suscripcion', label: 'Cobro de suscripción',    desc: 'Recibo simple cada vez que se cobra tu plan',    Icon: Receipt },
        ],
    },
    {
        titulo: 'Clientes invitados',
        desc: 'Avisos que le llegan al CLIENTE, no a tu equipo',
        eventos: [
            {
                key: 'invitacion_cuenta_invitado',
                label: 'Invitación a crear cuenta',
                desc: 'A quien compra sin loguearse, para que guarde sus datos. El toggle "Panel" no aplica acá — solo Email.',
                Icon: Send,
            },
        ],
    },
]

const EVENTOS = GRUPOS.flatMap(g => g.eventos)

/**
 * Lo que va al celular si el dueño nunca lo tocó: lo que pide atender algo, sí;
 * los resúmenes y la cuenta, no. Es CELULAR_POR_DEFECTO de la API
 * (apps/api/src/notificaciones-app/avisos.ts): un test cuida que digan lo mismo.
 */
export const AL_CELULAR_POR_DEFECTO: Record<string, boolean> = {
    nuevo_pedido: true, pago_confirmado: true, pedido_cancelado: true, cancelacion_pedida: true, devolucion: true, primera_venta: true,
    orbi_necesita_atencion: true, orbi_pedido_pendiente: true, stock_critico: true, resena_nueva: true,
    cliente_nuevo: false, resumen_diario: false, reporte_semanal: false, dominio_comprado: false, cobro_suscripcion: false,
}

/** La invitación a crear cuenta le llega al cliente: el celular del negocio no aplica. */
export const aplica = (evento: string, canal: Canal): boolean => !(canal === 'app' && evento === 'invitacion_cuenta_invitado')

// Los tres canales vivos. WhatsApp se sacó (ver cabecera del archivo).
const CANALES: { key: Canal; label: string; corto: string; desc: string; Icon: IconType; color: string; fondo: string }[] = [
    { key: 'panel', label: 'En el panel',   corto: 'Panel',   desc: 'Aparece en la campanita, arriba a la derecha', Icon: Bell, color: 'var(--color-primary)', fondo: 'var(--color-primary-bg)' },
    { key: 'email', label: 'Por email',     corto: 'Email',   desc: 'Te llega al correo de tu cuenta y al de tu equipo', Icon: Mail, color: 'var(--color-success)', fondo: 'var(--color-success-bg)' },
    { key: 'app',   label: 'En el celular', corto: 'Celular', desc: 'Notificación de la app de Órbita, en tu teléfono y en el de tu equipo', Icon: Smartphone, color: 'var(--color-warning)', fondo: 'var(--color-warning-bg)' },
]

const matrizVacia = (): ApiNotificationMatrix =>
    Object.fromEntries(EVENTOS.map(e => [e.key, {
        ...(e.defecto ?? { panel: true, email: false }),
        ...(aplica(e.key, 'app') ? { app: AL_CELULAR_POR_DEFECTO[e.key] ?? false } : {}),
    }]))

/**
 * Lo guardado, completado con los valores por defecto evento por evento: una
 * matriz de antes del celular no trae `app`, y entonces vale el de fábrica
 * (lo mismo que hace la API).
 */
export function completar(guardada: ApiNotificationMatrix | null | undefined): ApiNotificationMatrix {
    const base = matrizVacia()
    for (const [k, v] of Object.entries(guardada ?? {})) base[k] = { ...base[k], ...v }
    return limpiar(base)
}

export default function Notificaciones({ ir }: { ir: (v: VistaConfig) => void }) {
    void ir
    const [matriz, setMatriz]         = useState<ApiNotificationMatrix>(matrizVacia)
    const [original, setOriginal]     = useState<string>('')
    const [cargando, setCargando]     = useState(true)
    const [errorCarga, setErrorCarga] = useState<string | null>(null)
    const [reintento, setReintento]   = useState(0)
    const [guardando, setGuardando]   = useState(false)
    // null si Orbi por WhatsApp está apagado (o quien entra no es propietario): no se muestra el interruptor de pedidos.
    const orbi = useOrbiEnWhatsapp()
    const [toast, setToast]           = useState<{ variant: 'success' | 'error'; msg: string } | null>(null)

    useEffect(() => {
        if (!toast) return
        const t = setTimeout(() => setToast(null), 3000)
        return () => clearTimeout(t)
    }, [toast])

    useEffect(() => {
        let cancelado = false
        setCargando(true)
        panelGetNotificationConfig()
            .then(r => {
                if (cancelado) return
                // Se completa con los defaults cualquier evento que falte en lo
                // guardado (negocios viejos, eventos agregados después) y se
                // descarta la clave `whatsapp` que puedan tener las matrices
                // viejas: el canal ya no existe.
                const completa = completar(r.matrix)
                setMatriz(completa)
                setOriginal(JSON.stringify(completa))
                setErrorCarga(null)
            })
            .catch(e => { if (!cancelado) setErrorCarga(e instanceof ApiError ? e.message : 'No se pudieron cargar las preferencias') })
            .finally(() => { if (!cancelado) setCargando(false) })
        return () => { cancelado = true }
    }, [reintento])

    const hayCambios = useMemo(() => original !== '' && JSON.stringify(matriz) !== original, [matriz, original])

    const cambiar = (evento: string, canal: Canal, on: boolean) => {
        setMatriz(m => ({ ...m, [evento]: { ...m[evento], [canal]: on } }))
    }

    // Prende o apaga una columna entera — con nueve eventos, ir uno por uno
    // para "quiero todo por email" era tedioso.
    const cambiarColumna = (canal: Canal, on: boolean) => {
        setMatriz(m => ({
            ...m,
            ...Object.fromEntries(EVENTOS.filter(e => aplica(e.key, canal)).map(e => [e.key, { ...m[e.key], [canal]: on }])),
        }) as ApiNotificationMatrix)
    }

    const deCanal = (canal: Canal) => EVENTOS.filter(e => aplica(e.key, canal))
    const activos = (canal: Canal) => deCanal(canal).filter(e => matriz[e.key]?.[canal]).length

    const guardar = async () => {
        if (guardando || !hayCambios) return
        setGuardando(true)
        try {
            const r = await panelUpdateNotificationConfig(matriz)
            const completa = completar(r.matrix)
            setMatriz(completa)
            setOriginal(JSON.stringify(completa))
            setToast({ variant: 'success', msg: 'Preferencias guardadas' })
        } catch (e) {
            setToast({ variant: 'error', msg: e instanceof ApiError ? e.message : 'No se pudieron guardar las preferencias' })
        } finally {
            setGuardando(false)
        }
    }

    const COLS = '1fr 84px 84px 84px'
    // En el celular, una columna angosta por canal (ver el <style> de abajo).
    const COLS_MOVIL = `repeat(${CANALES.length}, 48px)`

    return (
        <div className="notif-page panel-page panel-page--form">
            <style>{`
                @media (max-width: 900px) {
                    .notif-canales { grid-template-columns: minmax(0,1fr) !important; }
                }
                .notif-cols-movil { display: none; }
                @media (max-width: 768px) {
                    .notif-page { padding-bottom: calc(110px + env(safe-area-inset-bottom, 0px)) !important; }
                    .notif-head    { align-items: stretch !important; margin-bottom: 16px !important; }
                    /* Guardar: barra fija abajo, a lo ancho (como el resto de
                       Configuración en el celular). */
                    .notif-guardar {
                        position: fixed; left: 0; right: 0; bottom: 0; z-index: 25;
                        padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px));
                        background: var(--color-bg); border-top: 1px solid var(--color-border);
                    }
                    .notif-guardar > button { width: 100% !important; height: 52px !important; justify-content: center; font-size: 16px !important; }
                    /* Canales: sin el cuadradito de color detrás del ícono. */
                    .notif-canal-ic { background: transparent !important; width: 22px !important; height: 22px !important; }
                    .notif-todos { min-height: 44px; font-size: 13px !important; }
                    /* La matriz aviso x canal: cada aviso es una fila con sus
                       interruptores a la derecha, y los nombres de las columnas
                       (Panel, Email, Celular) van en el título de cada grupo.
                       Con tres canales las columnas son de 48px: entran en un
                       teléfono de 360 sin dejar el texto en un hilo. */
                    .notif-grupo-head { display: grid; grid-template-columns: minmax(0,1fr) ${COLS_MOVIL}; column-gap: 2px; padding: 14px 16px 8px !important; }
                    .notif-grupo-head > div:nth-child(1), .notif-grupo-head > div:nth-child(2) { grid-column: 1; }
                    .notif-grupo-head > .notif-cols-movil {
                        display: grid; grid-template-columns: ${COLS_MOVIL}; column-gap: 2px;
                        grid-column: 2 / ${CANALES.length + 2}; grid-row: 1 / 3; align-self: end;
                        font-size: 11.5px; font-weight: 500; color: var(--color-muted); text-align: center;
                    }
                    .notif-page .ds-tabla-fila.notif-fila {
                        display: grid !important; grid-template-columns: minmax(0,1fr) ${COLS_MOVIL} !important;
                        align-items: center !important; gap: 2px !important; padding: 12px 16px !important;
                    }
                    .notif-fila > [data-col]::before { display: none !important; }
                    .notif-fila > [data-col]:not([data-principal]) { justify-content: center !important; }
                    .notif-fila > [data-principal] { justify-content: flex-start !important; }
                    .notif-fila > [data-principal] > div:first-child { display: none !important; }
                    /* La tarjeta "Este teléfono" (dentro de la app): el botón, a lo ancho. */
                    .notif-telefono-accion { flex: 1 1 100% !important; }
                    .notif-telefono-accion > button { width: 100% !important; min-height: 44px; }
                    .notif-fila > [data-principal] > div:last-child { flex: 1 1 auto !important; min-width: 0 !important; }
                    .notif-fila > [data-principal] > div:last-child > div:first-child { font-size: 15px !important; }
                    .notif-fila > [data-principal] > div:last-child > div:last-child { font-size: 13px !important; line-height: 1.4; margin-top: 2px !important; }
                    .notif-fila .cfg-sw > span { transform-origin: center; }
                }
            `}</style>

            <div className="notif-head" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', margin: '0 0 20px' }}>
                <div>
                    <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--color-text)', margin: 0 }}>Notificaciones</h1>
                    <div style={{ fontSize: 14, color: 'var(--color-muted)', marginTop: 4 }}>Elegí qué avisos querés recibir y por dónde.</div>
                </div>
                <div className="notif-guardar">
                    <Button variant="primary" loading={guardando} disabled={!hayCambios || cargando} onClick={() => void guardar()}>Guardar cambios</Button>
                </div>
            </div>

            {errorCarga && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: 'var(--color-error-bg)', border: '1px solid var(--color-border)', borderRadius: 10, marginBottom: 12, maxWidth: 820 }}>
                    <span style={{ fontSize: 13, color: 'var(--color-error)', flex: 1 }}>{errorCarga}</span>
                    <Button variant="outline" size="sm" onClick={() => setReintento(n => n + 1)}>Reintentar</Button>
                </div>
            )}

            {/* Dentro de la app: cómo está ESTE teléfono (fuera de la app no se dibuja). */}
            <EsteTelefono avisar={setToast} />

            {/* Los canales, explicados — antes eran palabras sueltas en un
                encabezado de tabla y no se entendía a dónde llegaba cada
                aviso. De paso, cada tarjeta prende o apaga su columna entera. */}
            <div className="notif-canales" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, marginBottom: 16 }}>
                {CANALES.map(c => {
                    const n = activos(c.key)
                    const total = deCanal(c.key).length
                    const todos = n === total
                    return (
                        <Card key={c.key} padding="sm">
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                                <div className="notif-canal-ic" style={{ width: 36, height: 36, borderRadius: 9, flexShrink: 0, display: 'grid', placeItems: 'center', background: c.fondo }}>
                                    <c.Icon size={17} strokeWidth={1.8} color={c.color} />
                                </div>
                                <div style={{ minWidth: 0, flex: 1 }}>
                                    <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)' }}>{c.label}</div>
                                    <div style={{ fontSize: 12, color: 'var(--color-muted)', marginTop: 2, lineHeight: 1.45 }}>{c.desc}</div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
                                        <span style={{ fontSize: 11.5, color: 'var(--color-subtle)', fontFamily: '"Geist Mono", monospace' }}>
                                            {cargando && original === '' ? '-' : `${n} de ${total}`}
                                        </span>
                                        <button
                                            type="button"
                                            disabled={cargando && original === ''}
                                            onClick={() => cambiarColumna(c.key, !todos)}
                                            className="ds-link notif-todos"
                                            style={{ background: 'none', border: 'none', padding: 0, fontFamily: 'inherit', fontSize: 11.5, fontWeight: 600, color: 'var(--color-primary)', cursor: 'pointer' }}
                                        >
                                            {todos ? 'Apagar todos' : 'Activar todos'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </Card>
                    )
                })}
            </div>

            {/* La matriz, agrupada por tema */}
            <Card className="ds-tabla" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="ds-tabla-head" style={{ display: 'grid', gridTemplateColumns: COLS, alignItems: 'center', gap: 8, padding: '11px 20px', borderBottom: '1px solid var(--color-border)' }}>
                    <span style={enc}>Aviso</span>
                    {CANALES.map(c => <span key={c.key} style={{ ...enc, textAlign: 'center' }}>{c.corto}</span>)}
                </div>

                {cargando && original === '' ? (
                    <div aria-hidden="true">
                        {EVENTOS.map((_, i) => (
                            <div key={i} className="ds-tabla-fila" style={{ display: 'grid', gridTemplateColumns: COLS, alignItems: 'center', gap: 8, padding: '14px 20px', borderTop: i > 0 ? '1px solid var(--color-border)' : 'none' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                                    <Skeleton width={30} height={30} radius={8} delay={i * 70} />
                                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                                        <SkeletonText width={`${[38, 44, 32, 46, 36, 34, 40, 42, 37][i % 9]}%`} height={12} delay={i * 70} />
                                        <SkeletonText width="62%" height={9} delay={i * 70 + 40} />
                                    </div>
                                </div>
                                {[0, 1, 2].map(j => (
                                    <div key={j} style={{ display: 'grid', placeItems: 'center' }}>
                                        <Skeleton width={36} height={20} radius={9999} delay={i * 70 + j * 30} />
                                    </div>
                                ))}
                            </div>
                        ))}
                    </div>
                ) : (
                    GRUPOS.map(g => (
                        <div key={g.titulo}>
                            <div className="notif-grupo-head" style={{ padding: '12px 20px 9px', background: 'var(--color-surface-alt)', borderTop: '1px solid var(--color-border)', borderBottom: '1px solid var(--color-border)' }}>
                                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-text)', letterSpacing: '-0.01em' }}>{g.titulo}</div>
                                <div style={{ fontSize: 11.5, color: 'var(--color-muted)', marginTop: 1 }}>{g.desc}</div>
                                {/* Solo en el celular: los nombres de las columnas de interruptores. */}
                                <div className="notif-cols-movil" aria-hidden="true">{CANALES.map(c => <span key={c.key}>{c.corto}</span>)}</div>
                            </div>
                            {g.eventos.map((e, i) => {
                                const apagado = !matriz[e.key]?.panel && !matriz[e.key]?.email && !matriz[e.key]?.app
                                return (
                                    <div
                                        key={e.key}
                                        className="ds-tabla-fila notif-fila"
                                        style={{ display: 'grid', gridTemplateColumns: COLS, alignItems: 'center', gap: 8, padding: '12px 20px', borderTop: i > 0 ? '1px solid var(--color-border)' : 'none', transition: 'opacity 160ms' }}
                                    >
                                        <div data-col="Aviso" data-principal style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0, opacity: apagado ? 0.55 : 1 }}>
                                            <div style={{ width: 30, height: 30, borderRadius: 8, flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--color-surface-alt)' }}>
                                                <e.Icon size={14.5} strokeWidth={1.8} color="var(--color-muted)" />
                                            </div>
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--color-text)' }}>{e.label}</div>
                                                <div style={{ fontSize: 12, color: 'var(--color-muted)', marginTop: 1 }}>{e.desc}</div>
                                            </div>
                                        </div>
                                        {CANALES.map(c => (
                                            <div key={c.key} data-col={c.corto} style={{ display: 'grid', placeItems: 'center' }}>
                                                {aplica(e.key, c.key)
                                                    ? <ToggleCfg label={`${e.label}: ${c.corto}`} on={matriz[e.key]?.[c.key] ?? false} onChange={(v: boolean) => cambiar(e.key, c.key, v)} />
                                                    : <span title="Le llega al cliente: no va al celular de tu equipo" style={{ fontSize: 13, color: 'var(--color-subtle)' }}>—</span>}
                                            </div>
                                        ))}
                                    </div>
                                )
                            })}
                        </div>
                    ))
                )}
            </Card>

            {/* 19/12 — Pedidos nuevos por WhatsApp, desde el número de Órbita. Del plan
                Avanzado, como todo Orbi por WhatsApp. Se guarda solo el apagado. */}
            {orbi && (
                <Card padding="sm" style={{ marginTop: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)' }}>Pedidos nuevos por WhatsApp</div>
                            <div style={{ fontSize: 12, color: 'var(--color-muted)', marginTop: 2, lineHeight: 1.45 }}>
                                {orbi.sinPlan
                                    ? 'Con el plan Avanzado, Orbi te escribe por WhatsApp cada vez que un cliente compra en tu tienda.'
                                    : 'Cuando un cliente compra en tu tienda, Orbi te escribe al WhatsApp de atención con qué pidió, el total y si es con envío a domicilio o para retirar en el local.'}
                            </div>
                        </div>
                        <ToggleCfg
                            on={!orbi.sinPlan && matriz.nuevo_pedido?.whatsapp_orbi !== false}
                            disabled={orbi.sinPlan || (cargando && original === '')}
                            onChange={(v: boolean) => setMatriz(m => ({ ...m, nuevo_pedido: conPedidosPorWhatsapp(m.nuevo_pedido, v) }))}
                        />
                    </div>
                </Card>
            )}

            {/* 08/12 — El reporte semanal sale también por WhatsApp, desde el número
                de Órbita al "WhatsApp de atención" de la tienda (Configuración →
                General → Contacto). Va aparte, como los pedidos de arriba, y
                no en la grilla para no volver a prometer WhatsApp en todo. */}
            <Card padding="sm" style={{ marginTop: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)' }}>Reporte semanal por WhatsApp</div>
                        <div style={{ fontSize: 12, color: 'var(--color-muted)', marginTop: 2, lineHeight: 1.45 }}>
                            Los lunes te escribimos al WhatsApp de atención de tu tienda con cómo te fue en la semana y un link al reporte completo: lo que más miraron, lo que más se vendió y qué conviene hacer.
                        </div>
                    </div>
                    <ToggleCfg
                        on={matriz.reporte_semanal?.whatsapp !== false}
                        disabled={cargando && original === ''}
                        onChange={(v: boolean) => setMatriz(m => ({ ...m, reporte_semanal: { ...m.reporte_semanal, whatsapp: v } }))}
                    />
                </div>
            </Card>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--color-muted)', marginTop: 12 }}>
                <Check size={13} strokeWidth={2.2} color="var(--color-success)" />
                <span>Los avisos por email y al celular les llegan a vos y a todo tu equipo activo (al celular, a quien tenga la app de Órbita con la sesión abierta) — excepto "Invitación a crear cuenta", que le llega al cliente.</span>
            </div>

            {toast && (
                <div className="cfg-toast" style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 9000 }}>
                    <Toast variant={toast.variant} title={toast.msg} onClose={() => setToast(null)} />
                </div>
            )}
        </div>
    )
}

// Saca la clave `whatsapp` de las matrices guardadas antes de que el canal se
// diera de baja: si la dejáramos, el "¿hay cambios?" comparando JSON marcaría
// diferencia sola apenas se toca cualquier toggle. Quedan dos excepciones, que
// sí salen por WhatsApp desde el número de Órbita: el reporte semanal (prendido
// salvo que el dueño lo apague) y los pedidos nuevos (`whatsapp_orbi`). `app`
// (el celular) queda solo si es un sí o un no: si falta, la API usa su valor
// por defecto.
function limpiar(m: ApiNotificationMatrix): ApiNotificationMatrix {
    return Object.fromEntries(
        Object.entries(m).map(([k, v]) => [k, k === 'reporte_semanal'
            ? { ...basicos(k, v), whatsapp: v?.whatsapp !== false }
            : k === 'nuevo_pedido'
                ? conPedidosPorWhatsapp(v, v?.whatsapp_orbi !== false)
                : basicos(k, v)]),
    ) as ApiNotificationMatrix
}

/** Panel, email y, si se eligió, el celular: lo que tiene cualquier aviso. */
function basicos(evento: string, v: ApiNotificationChannels | undefined): ApiNotificationChannels {
    return { panel: !!v?.panel, email: !!v?.email, ...(typeof v?.app === 'boolean' && aplica(evento, 'app') ? { app: v.app } : {}) }
}

// Prendido es no tener la clave: así una API anterior, que no la conoce, sigue aceptando el resto de la matriz.
function conPedidosPorWhatsapp(v: ApiNotificationChannels | undefined, on: boolean): ApiNotificationChannels {
    return { ...basicos('nuevo_pedido', v), ...(on ? {} : { whatsapp_orbi: false }) }
}

// ─── Este teléfono (solo dentro de la app) ──────────────────────────────────
//
// La columna "Celular" dice QUÉ avisos van al celular, para todo el equipo.
// Esto dice si ESTE teléfono los puede recibir: el permiso del sistema es de
// cada teléfono, y sin él no llega nada aunque la columna esté prendida.

type Tono = 'ok' | 'pendiente' | 'apagado'

function EsteTelefono({ avisar }: { avisar: (t: { variant: 'success' | 'error'; msg: string }) => void }) {
    const telefono = useTelefono()
    const [probando, setProbando] = useState(false)
    if (!telefono) return null

    const probar = async () => {
        if (!telefono.token || probando) return
        setProbando(true)
        try {
            let r = await probarTelefono(telefono.token)
            // La API no tenía este teléfono (se dio de baja en otro lado): se registra de nuevo y se prueba otra vez.
            if (!r.enviado && r.motivo === 'sin-registrar' && (await registrarTelefono(telefono, { forzar: true })) === 'ok') {
                r = await probarTelefono(telefono.token)
            }
            avisar(r.enviado
                ? { variant: 'success', msg: 'Listo: te mandamos una notificación de prueba' }
                : { variant: 'error', msg: 'No se pudo mandar la prueba. Revisá la conexión y probá de nuevo.' })
        } finally {
            setProbando(false)
        }
    }

    let tono: Tono
    let titulo: string
    let texto: string
    let accion: React.ReactNode = null
    if (!telefono.disponible) {
        tono = 'apagado'
        titulo = 'Sin notificaciones en esta versión'
        texto = 'Esta versión de la app todavía no recibe notificaciones.'
    } else if (telefono.permiso === 'concedido' && !telefono.token) {
        // Hay permiso, pero el teléfono todavía no consiguió su dirección de notificaciones (sin internet, por ejemplo).
        tono = 'pendiente'
        titulo = 'Conectando este teléfono…'
        texto = 'Las notificaciones están permitidas, pero el teléfono todavía no se pudo conectar. Revisá que tenga internet.'
        accion = <Button variant="outline" size="sm" onClick={() => pedirALaApp('estado')}>Reintentar</Button>
    } else if (telefono.permiso === 'concedido') {
        tono = 'ok'
        titulo = 'Las notificaciones llegan a este teléfono'
        texto = 'Te llegan los avisos que estén prendidos en la columna "Celular".'
        accion = <Button variant="outline" size="sm" loading={probando} disabled={!telefono.token} onClick={() => void probar()}>Probar en este teléfono</Button>
    } else if (telefono.permiso === 'denegado' && !telefono.puedePreguntar) {
        tono = 'pendiente'
        titulo = 'Las notificaciones están apagadas'
        // Llega acá si se apagaron en los ajustes o si se dijo que no dos veces al pedido: el teléfono ya no vuelve a preguntar.
        texto = 'Este teléfono no deja que Órbita te avise. Prendelas en sus ajustes para enterarte de cada pedido al instante.'
        accion = <Button variant="primary" size="sm" onClick={() => pedirALaApp('ajustes')}>Abrir los ajustes</Button>
    } else {
        tono = 'pendiente'
        titulo = 'Activá las notificaciones'
        texto = 'Enterate al instante de cada pedido, aunque no tengas la app abierta.'
        accion = <Button variant="primary" size="sm" onClick={() => pedirALaApp('pedir')}>Activar notificaciones</Button>
    }

    const color = tono === 'ok' ? 'var(--color-success)' : tono === 'pendiente' ? 'var(--color-warning)' : 'var(--color-muted)'
    const fondo = tono === 'ok' ? 'var(--color-success-bg)' : tono === 'pendiente' ? 'var(--color-warning-bg)' : 'var(--color-surface-alt)'
    return (
        <Card padding="sm" style={{ marginBottom: 12 }}>
            <section aria-label="Este teléfono" className="notif-telefono" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ width: 36, height: 36, borderRadius: 9, flexShrink: 0, display: 'grid', placeItems: 'center', background: fondo }}>
                    <Smartphone size={17} strokeWidth={1.8} color={color} />
                </div>
                <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Este teléfono</div>
                    <div role="status" style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)', marginTop: 2 }}>{titulo}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-muted)', marginTop: 2, lineHeight: 1.45 }}>{texto}</div>
                </div>
                {accion && <div className="notif-telefono-accion" style={accionEstilo}>{accion}</div>}
            </section>
        </Card>
    )
}

const accionEstilo: CSSProperties = { flex: '0 0 auto' }

const enc: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: 'var(--color-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }
