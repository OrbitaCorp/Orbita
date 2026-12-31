// src/modules/ventas/panel/configuracion/Suscripcion.tsx — Vista "Suscripción"
//
// Pestaña nueva (Fase 1 del plan "Avanzado") separada de Pagos: muestra el
// estado de la suscripción del negocio (ya facturada de verdad, ver
// subscriptions.service.ts) y el upsell del paquete "Avanzado" — un add-on
// aparte, todavía otorgado a mano (ver businesses.service.ts#getAddons) hasta
// que la Fase 5 del plan sume su propio checkout de Mercado Pago. Por eso acá
// el botón de activarlo no cobra nada: abre un contacto directo con el equipo.
//
// El bloque "Plan actual" tiene TRES estados posibles (RBT — planes múltiples,
// 2026-09), según `sub.planActive` y `sub.currentPeriodEnd`:
//   1. Cursando el primer período pago del alta (planActive=false, todavía
//      no venció): se puede elegir/cambiar a qué plan se pasa después, pero no
//      hay nada para activar todavía. Hoy ese período es el primer mes; los
//      negocios dados de alta antes de 2026-10 cursan la vieja bienvenida de 3
//      meses (ver primerPeriodo).
//   2. El período actual venció y no hay un plan activo (planActive=false,
//      ya venció) o cambió de plan (nextPlan seteado, ya venció): hay que
//      autorizar la preapproval real — "Activá tu plan" manda a MP.
//   3. Plan activo (planActive=true): muestra precio/próxima renovación y
//      deja pedir un cambio de plan, que rige recién en la próxima
//      renovación (ver SubscriptionsService.changePlan).

import { useEffect, useState } from 'react'
import { Crown, Check, Gift, ArrowRight } from 'lucide-react'
import { Card } from '@/design-system/components/Card'
import { Button } from '@/design-system/components/Button'
import { SkeletonText } from '@/design-system/components/Skeleton'
import { Modal } from '@/design-system/components/Modal'
import { useAuth } from '@/hooks/useAuth'
import {
    ApiError, panelGetSubscription, panelGetAddons, panelActivatePlan, panelChangePlan, panelPreviewActivationDiscount,
    panelGetBusiness, panelCancelBusiness, panelReactivateFromCancellation, getOfertaPublica,
    type ApiSubscription, type PlanKey,
} from '@/lib/api'
import { estadoCortesiaDe, notificarSuscripcionActualizada } from '@/lib/cortesia'
import { cadaCuanto, fmtMonto, precioPorMes, resumenCobro, textosOpcion, type DescuentoAplicado } from './montoSuscripcion'
import { useEnApp } from '@/lib/app/enApp'
import { AVANZADO_TRASLADOS, BASE_TRASLADOS, SUMA_AVANZADO_TRASLADOS } from '@/modules/turismo/planes'
import { esRubroTurismo } from '@/modules/turismo/tipos'

// Todo lo que el add-on ADVANCED habilita de verdad en el backend (cada una de
// estas funciones está detrás de AddonGuard / hasActiveAddon). Si se suma o se
// saca una función del paquete, hay que cambiarla acá y en DETALLE_AVANZADO de
// pages/onboarding/plan.tsx.
const INCLUYE = [
    'Plantillas de Home',
    'Modales de anuncios',
    'Juegos con premio',
    'Prueba social',
    '2x1 y 3x2',
    'Oferta relámpago',
    'Fotos sin fondo automáticas',
    'Fondo con IA para tus productos',
    'Escaneo de productos con IA (cargá un producto desde su foto)',
    'Fotos sugeridas de la web al importar desde Excel',
]

// Detalle completo para el modal "Ver qué incluye" del selector de planes:
// qué trae el plan Base y qué suma encima Base + Avanzado.
const DETALLE_BASE: { titulo: string; texto: string }[] = [
    { titulo: 'Tienda online completa', texto: 'Catálogo con variantes, categorías, buscador y tu subdominio .orbita.site (o tu propio dominio).' },
    { titulo: 'Cobros sin comisiones', texto: 'Cobrás directo en tu cuenta de Mercado Pago, por transferencia o acordando el pago aparte.' },
    { titulo: 'Importación masiva desde Excel', texto: 'Cargá decenas o cientos de productos de una vez con nuestra plantilla y subí tus fotos.' },
    { titulo: 'Pedidos, stock y clientes', texto: 'Estados de pedido, control de stock por variante, notas de crédito e historial de clientes.' },
    { titulo: 'Orbi, tu asistente con IA', texto: 'Te responde sobre tus ventas, tu stock y tus pedidos, y te ayuda a redactar productos.' },
    { titulo: 'Descuentos y cupones', texto: 'Cupones con vencimientos y topes de uso, aplicados solos en el carrito.' },
    { titulo: 'Mensajes, equipo y reportes', texto: 'Bandeja de conversaciones, empleados con permisos por rol y reportes claros.' },
    { titulo: 'Soporte prioritario por WhatsApp', texto: 'Te respondemos directo, sin tickets ni esperas largas.' },
]

const DETALLE_SOLO_AVANZADO: { titulo: string; texto: string }[] = [
    { titulo: 'Plantillas de Home', texto: 'Diseños alternativos para la portada de tu tienda, sin tocar el catálogo ni el checkout.' },
    { titulo: 'Modales de anuncios', texto: 'Promos, bienvenida con descuento y avisos en el momento justo de la visita.' },
    { titulo: 'Juegos con premio', texto: 'Mini-juegos donde tus clientes se ganan un cupón de descuento real.' },
    { titulo: 'Prueba social', texto: 'Notificaciones de "alguien acaba de comprar esto" armadas con pedidos reales.' },
    { titulo: '2x1 y 3x2', texto: 'Promos "llevá X, pagá Y" aplicadas automáticamente en el carrito, sin código.' },
    { titulo: 'Oferta relámpago', texto: 'Descuento por tiempo limitado con reloj en cuenta regresiva en tu tienda.' },
    { titulo: 'Fotos sin fondo y Fondo con IA', texto: 'Recortá el fondo con un clic o generá fondos profesionales para tus productos.' },
    { titulo: 'Escaneo de productos con IA', texto: 'Sacale una foto a tu producto y Orbi completa nombre, categoría, descripción y variantes.' },
    { titulo: 'Fotos sugeridas al importar Excel', texto: 'Cada producto importado trae fotos sugeridas de la web para elegir con un clic.' },
    { titulo: 'Orbi en WhatsApp', texto: 'Tu asistente con IA atendiendo consultas reales de clientes por WhatsApp.' },
    { titulo: 'Tu tienda por WhatsApp', texto: 'Le escribís a Orbi y carga productos desde una foto, arma la imagen para publicar, cambia precios y te cuenta tus ventas.' },
]

// SUSPENDED y CANCELLED sumados (RBT — ciclo de vida de suscripciones,
// 2026-09): antes faltaban, así que un negocio en cualquiera de esos dos
// estados caía en el fallback genérico ("SUSPENDED"/"CANCELLED" en crudo) más
// abajo. De paso se corrige "CANCELED" (una sola L) — el enum real del
// backend es CANCELLED, ese valor nunca había matcheado nada.
const ESTADO_META: Record<string, { label: string; color: string; bg: string }> = {
    ACTIVE:    { label: 'Activa',    color: 'var(--color-success)', bg: 'var(--color-success-bg)' },
    TRIALING:  { label: 'A prueba',  color: 'var(--color-primary)', bg: 'var(--color-primary-bg)' },
    PAST_DUE:  { label: 'Pago vencido', color: 'var(--color-error)', bg: 'var(--color-error-bg)' },
    SUSPENDED: { label: 'Suspendida', color: 'var(--color-error)', bg: 'var(--color-error-bg)' },
    CANCELLED: { label: 'Cancelada', color: 'var(--color-muted)', bg: 'var(--color-surface-alt)' },
}

// Mismos planes y montos que pages/onboarding/plan.tsx y
// subscriptions.service.ts (PLANES) — si cambian de un lado, cambian del otro.
// 'mensualAvanzado' (RBT — rediseño "Base"/"Base + Avanzado", 2026-09): único
// plan que YA NO se ofrece en el alta (ver StartPendingCheckoutDto) pero sigue
// disponible acá — es el que arma "Activar Avanzado" más abajo, y cualquier
// cliente puede pasarse a él (o salir) como cualquier otro cambio de plan.
// `nombre` es el nombre completo (paquete · período), el que se usa en las frases;
// `corto` es solo el período, para las filas del selector, que ya están agrupadas
// por paquete (Base / Base + Avanzado, como en el wizard de alta).
// `monto` es lo que cobra Mercado Pago cada `meses` meses (el total del
// período); el precio por mes se calcula para comparar (ver montoSuscripcion.ts).
const PLANES: Record<PlanKey, { nombre: string; corto: string; monto: number; meses: number }> = {
    mensual:           { nombre: 'Base · mensual',               corto: 'Mensual',   monto: 16500,  meses: 1 },
    semestral:         { nombre: 'Base · semestral',             corto: 'Semestral', monto: 88000,  meses: 6 },
    anual:             { nombre: 'Base · anual',                 corto: 'Anual',     monto: 156000, meses: 12 },
    mensualAvanzado:   { nombre: 'Base + Avanzado · mensual',    corto: 'Mensual',   monto: 21700,  meses: 1 },
    semestralAvanzado: { nombre: 'Base + Avanzado · semestral',  corto: 'Semestral', monto: 116000, meses: 6 },
    anualAvanzado:     { nombre: 'Base + Avanzado · anual',      corto: 'Anual',     monto: 205000, meses: 12 },
}
// Pisa los montos de PLANES con los precios de lista vigentes (se editan desde
// el superadmin). PLANES es un dato de módulo que leen varios componentes de
// este archivo, así que se actualiza en el lugar; quien llama cambia estado
// después y con eso se redibuja todo. Los de arriba quedan como valor inicial.
function aplicarPreciosDeLista(plans: Record<PlanKey, { amount: number; months: number }>) {
    for (const k of Object.keys(PLANES) as PlanKey[]) {
        const p = plans[k]
        if (!p) continue
        PLANES[k].monto = p.amount
        PLANES[k].meses = p.months
    }
}

// "$ 13.000/mes ($ 156.000 por año)": el por mes para comparar y, si no es
// mensual, el total que se cobra de verdad.
function porMesYTotal(k: PlanKey): string {
    const p = PLANES[k]
    return p.meses === 1 ? `${fmtMonto(p.monto)}/mes` : `${fmtMonto(precioPorMes(p))}/mes (${fmtMonto(p.monto)} ${cadaCuanto(p.meses)})`
}

const PLAN_KEYS: PlanKey[] = ['mensual', 'semestral', 'anual', 'mensualAvanzado', 'semestralAvanzado', 'anualAvanzado']

function esPlanKey(v: string): v is PlanKey {
    return (PLAN_KEYS as string[]).includes(v)
}

// Los tres planes que traen el paquete Avanzado. Espejo de incluyeAvanzado()
// en subscriptions.service.ts — si allá se suma una key, acá también.
const CON_AVANZADO: PlanKey[] = ['mensualAvanzado', 'semestralAvanzado', 'anualAvanzado']

/**
 * El equivalente CON Avanzado del plan que el negocio tiene hoy. Sumar el
 * paquete no le cambia el período a nadie: quien está en semestral pasa a
 * semestral + Avanzado, no a mensual (antes "Activar Avanzado" mandaba
 * siempre a mensualAvanzado porque era el único que existía).
 */
function conAvanzado(plan: string | null | undefined): PlanKey {
    if (plan === 'semestral' || plan === 'semestralAvanzado') return 'semestralAvanzado'
    if (plan === 'anual' || plan === 'anualAvanzado') return 'anualAvanzado'
    return 'mensualAvanzado'
}


// Cómo se llama el período que se pagó en el alta. Desde 2026-10 es un mes;
// antes era el "beneficio de bienvenida" de 3 meses, y los negocios que
// todavía lo están cursando lo tienen que seguir viendo con ese nombre. Se
// distingue por la duración del período, que es lo único que cambia.
function primerPeriodo(sub: ApiSubscription): string {
    const dias = sub.currentPeriodStart && sub.currentPeriodEnd
        ? (new Date(sub.currentPeriodEnd).getTime() - new Date(sub.currentPeriodStart).getTime()) / 86_400_000
        : 0
    return dias > 45 ? 'Beneficio de bienvenida' : 'Primer mes'
}

function formatFecha(iso: string | null): string {
    if (!iso) return '-'
    return new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })
}

/** Traslados paga los mismos planes, pero no tiene carrito, stock ni cupones: cambian lo que se lista y las palabras. */
function useEsTraslados(): boolean {
    const { user } = useAuth()
    return user?.type === 'member' && esRubroTurismo(user.business.industry)
}

function ModalDetallePlanes({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
    const traslados = useEsTraslados()
    return (
        <Modal
            isOpen={abierto}
            onClose={onCerrar}
            title="Qué incluye cada plan"
            maxWidth={780}
            footer={<Button variant="primary" size="sm" onClick={onCerrar}>Entendido</Button>}
        >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
                <div style={{ border: '1px solid var(--color-border)', borderRadius: 12, padding: 16, background: 'var(--color-bg)' }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text)' }}>Base</div>
                    <div style={{ fontSize: 12.5, color: 'var(--color-muted)', marginTop: 2, marginBottom: 12 }}>
                        {fmtMonto(PLANES.mensual.monto)}/mes · o desde {porMesYTotal('anual')} en plan anual
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {(traslados ? BASE_TRASLADOS : DETALLE_BASE).map(item => (
                            <div key={item.titulo} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                                <Check size={14} strokeWidth={2.3} color="var(--color-success)" style={{ flexShrink: 0, marginTop: 3 }} />
                                <div style={{ fontSize: 12.5, lineHeight: 1.45 }}>
                                    <div style={{ fontWeight: 600, color: 'var(--color-text)' }}>{item.titulo}</div>
                                    <div style={{ color: 'var(--color-muted)' }}>{item.texto}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div style={{ border: '1.5px solid var(--color-primary)', borderRadius: 12, padding: 16, background: 'var(--color-bg)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text)' }}>Base + Avanzado</div>
                        <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 9999, background: 'var(--color-primary-bg)', color: 'var(--color-primary)' }}>
                            Todo Base incluido
                        </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--color-muted)', marginTop: 2, marginBottom: 12 }}>
                        {fmtMonto(PLANES.mensualAvanzado.monto)}/mes · o desde {porMesYTotal('anualAvanzado')} en plan anual
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {(traslados ? AVANZADO_TRASLADOS : DETALLE_SOLO_AVANZADO).map(item => (
                            <div key={item.titulo} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                                <Crown size={14} strokeWidth={2.1} color="var(--color-primary)" style={{ flexShrink: 0, marginTop: 3 }} />
                                <div style={{ fontSize: 12.5, lineHeight: 1.45 }}>
                                    <div style={{ fontWeight: 600, color: 'var(--color-text)' }}>{item.titulo}</div>
                                    <div style={{ color: 'var(--color-muted)' }}>{item.texto}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </Modal>
    )
}

// Selector compacto de plan — mismo uso en dos lugares (elegir el próximo
// plan durante el beneficio, y pedir un cambio con un plan ya activo), así
// que queda de una vez como pieza chica en vez de duplicar el markup.
// `congelado`: el precio de campaña de Base y de Base + Avanzado, si al negocio
// le quedan cobros congelados. Solo cambia las filas mensuales (ver
// textosOpcion): con semestral o anual se cobra la lista.
function SelectorPlan({ valor, onElegir, disabled, congelado }: {
    valor: PlanKey | null
    onElegir: (p: PlanKey) => void
    disabled?: boolean
    congelado?: { base: number; avanzado: number } | null
}) {
    const [verDetalle, setVerDetalle] = useState(false)
    const traslados = useEsTraslados()
    // Dos grupos, para que se entienda qué cambia entre uno y otro: Base, o Base
    // más el paquete Avanzado. Cada grupo arranca con su título.
    const TITULOS: Partial<Record<PlanKey, string>> = {
        mensual: 'Base',
        mensualAvanzado: traslados ? `Base + Avanzado — suma ${SUMA_AVANZADO_TRASLADOS}` : 'Base + Avanzado — suma juegos, modales, 2x1, fondo con IA y más',
    }
    return (
        <>
            <div role="radiogroup" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {PLAN_KEYS.map(key => {
                    const p = PLANES[key]
                    const textos = textosOpcion(p, congelado ? ((CON_AVANZADO as string[]).includes(key) ? congelado.avanzado : congelado.base) : null)
                    const activo = key === valor
                    const titulo = TITULOS[key]
                    return (
                        <div key={key} style={{ display: 'contents' }}>
                            {titulo && (
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', margin: key === 'mensual' ? '0' : '8px 0 0' }}>
                                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-body)' }}>{titulo}</span>
                                    {key === 'mensual' && (
                                        <button
                                            type="button"
                                            onClick={() => setVerDetalle(true)}
                                            className="ds-link sus-link"
                                            style={{ background: 'none', border: 'none', padding: 0, fontFamily: 'inherit', fontSize: 12, fontWeight: 600, color: 'var(--color-primary)', cursor: 'pointer' }}
                                        >
                                            Ver qué incluye
                                        </button>
                                    )}
                                </div>
                            )}
                            <button
                                type="button"
                                role="radio"
                                aria-checked={activo}
                                disabled={disabled}
                                onClick={() => onElegir(key)}
                                className="ds-hover"
                                style={{
                                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                                    width: '100%', textAlign: 'left', cursor: disabled ? 'default' : 'pointer', fontFamily: 'inherit',
                                    padding: '8px 12px', minHeight: 48, borderRadius: 10,
                                    border: `1.5px solid ${activo ? 'var(--color-primary)' : 'var(--color-border)'}`,
                                    background: activo ? 'var(--color-primary-bg)' : 'var(--color-bg)',
                                    opacity: disabled && !activo ? 0.55 : 1,
                                }}
                            >
                                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', flexShrink: 0 }}>{p.corto}</span>
                                {/* Arriba el por mes, para comparar; abajo lo que se
                                    cobra de verdad cada vez ("$ 156.000 por año"). */}
                                <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', textAlign: 'right', lineHeight: 1.35, minWidth: 0 }}>
                                    <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-body)', whiteSpace: 'nowrap' }}>
                                        {textos.porMes}
                                        {textos.tachado && <s style={{ marginLeft: 6, fontSize: 12, fontWeight: 400, color: 'var(--color-muted)' }}>{textos.tachado}</s>}
                                    </span>
                                    <span style={{ fontSize: 12, color: 'var(--color-muted)' }}>{textos.detalle}</span>
                                </span>
                            </button>
                        </div>
                    )
                })}
            </div>
            <ModalDetallePlanes abierto={verDetalle} onCerrar={() => setVerDetalle(false)} />
        </>
    )
}

// Código ya validado por el backend. `amountFinal` es lo que se paga en el
// PRIMER cobro; desde el segundo la suscripción vuelve al precio de lista.
type DescuentoActivacion = DescuentoAplicado

// Campo opcional de código de descuento para activar el plan. Mismo patrón que
// el del alta (pages/onboarding/plan.tsx), pero contra el precio de lista del
// plan: el descuento vale solo para el primer cobro y eso se dice explícito
// para que nadie crea que queda rebajado para siempre.
function CodigoDescuento({ descuento, onAplicado, onQuitar, disabled }: {
    descuento: DescuentoActivacion | null
    onAplicado: (d: DescuentoActivacion) => void
    onQuitar: () => void
    disabled?: boolean
}) {
    const [code, setCode] = useState('')
    const [error, setError] = useState<string | null>(null)
    const [validando, setValidando] = useState(false)

    async function aplicar() {
        const limpio = code.trim()
        if (!limpio) return
        setValidando(true)
        setError(null)
        try {
            onAplicado(await panelPreviewActivationDiscount(limpio))
        } catch (e) {
            setError(e instanceof ApiError ? e.message : 'No pudimos validar el código.')
        } finally {
            setValidando(false)
        }
    }

    if (descuento) {
        return (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, margin: '0 0 12px' }}>
                <Check size={15} strokeWidth={2.4} color="var(--color-success)" style={{ flexShrink: 0, marginTop: 2 }} />
                <p style={{ flex: 1, margin: 0, fontSize: 12.5, lineHeight: 1.5, color: 'var(--color-body)' }}>
                    {/* Los montos van en el resumen de arriba del botón: acá solo qué hace el código. */}
                    Código <strong style={{ fontFamily: '"Geist Mono", monospace' }}>{descuento.code}</strong> aplicado:{' '}
                    {descuento.percentOff}% de descuento en el primer cobro.
                </p>
                <button
                    type="button"
                    onClick={() => { onQuitar(); setCode('') }}
                    disabled={disabled}
                    className="ds-link"
                    style={{ background: 'none', border: 'none', padding: 0, color: 'var(--color-muted)', fontSize: 12.5, cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0 }}
                >
                    Quitar
                </button>
            </div>
        )
    }

    return (
        <div className="sus-codigo" style={{ margin: '0 0 12px' }}>
            <label htmlFor="codigo-descuento-activacion" style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--color-body)', marginBottom: 6 }}>
                ¿Tenés un código de descuento? <span style={{ fontWeight: 400, color: 'var(--color-muted)' }}>(vale para el primer cobro)</span>
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
                <input
                    id="codigo-descuento-activacion"
                    value={code}
                    onChange={e => { setCode(e.target.value.toUpperCase()); setError(null) }}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void aplicar() } }}
                    placeholder="Tu código"
                    disabled={disabled || validando}
                    autoComplete="off"
                    className="ds-field"
                    style={{
                        flex: 1, minWidth: 0, height: 40, padding: '0 12px', borderRadius: 10,
                        border: `1px solid ${error ? 'var(--color-error)' : 'var(--color-border)'}`, background: 'var(--color-bg)',
                        color: 'var(--color-text)', fontSize: 13.5, fontFamily: '"Geist Mono", monospace',
                        letterSpacing: '0.05em', outline: 'none',
                    }}
                />
                <Button variant="outline" size="sm" onClick={() => void aplicar()} disabled={disabled || validando || !code.trim()}>
                    {validando ? 'Validando…' : 'Aplicar'}
                </Button>
            </div>
            {error && <p role="alert" style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--color-error)' }}>{error}</p>}
        </div>
    )
}

export default function Suscripcion() {
    const [sub, setSub] = useState<ApiSubscription | null>(null)
    const [advanced, setAdvanced] = useState(false)
    const [advancedExpiresAt, setAdvancedExpiresAt] = useState<string | null>(null)
    const [cargando, setCargando] = useState(true)
    const [error, setError] = useState<string | null>(null)

    const [activando, setActivando] = useState(false)
    const [errorActivar, setErrorActivar] = useState<string | null>(null)
    // Código de descuento ya validado contra el backend (vale para el primer cobro).
    const [descuento, setDescuento] = useState<DescuentoActivacion | null>(null)
    // Aviso de "listo" cuando se elige el plan con Avanzado y todavía no hay nada que pagar.
    const [avisoPlan, setAvisoPlan] = useState<string | null>(null)

    // Cancelación: la ventana de 60 días vive en el negocio, no en la suscripción.
    const { user } = useAuth()
    const esOwner = user?.type === 'member' && user.role === 'owner'
    const traslados = useEsTraslados()
    const sitio = traslados ? 'página' : 'tienda'
    const [cancelledAt, setCancelledAt] = useState<string | null>(null)
    const [scheduledDeletionAt, setScheduledDeletionAt] = useState<string | null>(null)
    const [modalCancelar, setModalCancelar] = useState(false)
    const [cancelando, setCancelando] = useState(false)
    const [errorCancelar, setErrorCancelar] = useState<string | null>(null)

    const [editandoPlan, setEditandoPlan] = useState(false)
    const [guardandoPlan, setGuardandoPlan] = useState(false)
    const [errorPlan, setErrorPlan] = useState<string | null>(null)

    // Dentro de la app de iOS/Android esta pantalla es solo de consulta: se ve
    // el plan, su estado y el período, y se puede cancelar o reactivar; no se
    // elige plan, no se activa el Avanzado y no se paga. Las tiendas de apps no
    // permiten cobrar un servicio digital adentro de una app por fuera de su
    // sistema de pagos, ni invitar a pagarlo afuera (ver lib/app/enApp.ts).
    const enLaApp = useEnApp()

    useEffect(() => {
        let cancelado = false
        // La oferta es solo para los precios de lista vigentes: si no llega,
        // quedan los que trae el archivo.
        Promise.all([panelGetSubscription(), panelGetAddons(), panelGetBusiness().catch(() => null), getOfertaPublica().catch(() => null)])
            .then(([s, a, b, oferta]) => {
                if (cancelado) return
                if (oferta?.plans) aplicarPreciosDeLista(oferta.plans)
                setSub(s)
                setAdvanced(a.advanced)
                setAdvancedExpiresAt(a.advancedExpiresAt)
                setCancelledAt(b?.cancelledAt ?? null)
                setScheduledDeletionAt(b?.scheduledDeletionAt ?? null)
            })
            .catch(e => { if (!cancelado) setError(e instanceof ApiError ? e.message : 'No se pudo cargar tu suscripción') })
            .finally(() => { if (!cancelado) setCargando(false) })
        return () => { cancelado = true }
    }, [])

    // Si el usuario vuelve con "atrás" desde Mercado Pago, el navegador restaura
    // la página tal cual quedó — con el botón en "Abriendo Mercado Pago…" para
    // siempre. Al volver desde la caché se rehabilita.
    useEffect(() => {
        function alVolver(e: PageTransitionEvent) { if (e.persisted) setActivando(false) }
        window.addEventListener('pageshow', alVolver)
        return () => window.removeEventListener('pageshow', alVolver)
    }, [])

    function activarPlan(codigo?: string) {
        setActivando(true)
        setErrorActivar(null)
        panelActivatePlan(codigo)
            .then(({ initPoint }) => {
                window.location.href = initPoint
                // Si la redirección no llega a ocurrir (bloqueada, sin red), no dejar el botón muerto.
                window.setTimeout(() => setActivando(false), 15000)
            })
            .catch(e => {
                setErrorActivar(e instanceof ApiError ? e.message : 'No se pudo iniciar la activación')
                setActivando(false)
            })
    }

    // `activar`: además de guardar el plan, seguir derecho a Mercado Pago cuando
    // el período ya venció (lo que espera quien aprieta "Activar Avanzado").
    async function elegirPlan(p: PlanKey, activar = false) {
        if (!sub) return
        setGuardandoPlan(true)
        setErrorPlan(null)
        setAvisoPlan(null)
        try {
            await panelChangePlan(p)
            const s = await panelGetSubscription()
            setSub(s)
            notificarSuscripcionActualizada()
            setEditandoPlan(false)

            // Un código aplicado se calculó contra el precio del plan anterior:
            // se vuelve a calcular contra el nuevo, o se descarta si ya no sirve.
            let codigo = descuento?.code
            if (descuento) {
                try { setDescuento(await panelPreviewActivationDiscount(descuento.code)) }
                catch { setDescuento(null); codigo = undefined }
            }

            // Una cortesía vencida o por vencer (<= 3 días) sigue derecho a Mercado
            // Pago: el backend la activa igual que un fin de primer período (activatePlan).
            const vencido = new Date(s.currentPeriodEnd ?? 0) <= new Date()
            const puedeActivar = vencido || !!estadoCortesiaDe(s)?.porVencer
            if (activar && puedeActivar) {
                setGuardandoPlan(false)
                activarPlan(codigo)
                return
            }
            if (activar) setAvisoPlan('Listo: cuando termine tu período actual pasás al plan con Avanzado.')
        } catch (e) {
            setErrorPlan(e instanceof ApiError ? e.message : 'No se pudo guardar el cambio de plan')
        } finally {
            setGuardandoPlan(false)
        }
    }

    async function confirmarCancelacion() {
        setModalCancelar(false)
        setCancelando(true)
        setErrorCancelar(null)
        try {
            if (cancelledAt) {
                await panelReactivateFromCancellation()
                setCancelledAt(null)
                setScheduledDeletionAt(null)
            } else {
                const r = await panelCancelBusiness()
                setCancelledAt(new Date().toISOString())
                setScheduledDeletionAt(r.scheduledDeletionAt)
                setDescuento(null)
            }
            setSub(await panelGetSubscription())
            notificarSuscripcionActualizada()
        } catch (e) {
            setErrorCancelar(e instanceof ApiError ? e.message : 'No se pudo completar la operación')
        } finally {
            setCancelando(false)
        }
    }

    const venciendo = sub ? new Date(sub.currentPeriodEnd ?? 0) <= new Date() : false
    // Cuenta regresiva de gracia (RBT — ciclo de vida de suscripciones,
    // 2026-09): mismo cálculo que reconcileOverdueSubscriptions() en el
    // backend (currentPeriodEnd + gracePeriodDays), solo para mostrarlo acá —
    // el backend es quien decide de verdad cuándo se pasa a SUSPENDED.
    const diasDeGracia = sub && venciendo && sub.status !== 'SUSPENDED' && sub.currentPeriodEnd
        ? Math.max(Math.ceil((new Date(sub.currentPeriodEnd).getTime() + sub.gracePeriodDays * 86_400_000 - new Date().getTime()) / 86_400_000), 0)
        : null
    const suspendida = sub?.status === 'SUSPENDED'
    const cancelada = !!cancelledAt
    // Cortesías (COMP): mientras está vigente no hay nada que pagar, pero se
    // puede elegir con qué plan se sigue. Cuando vence pasa por el MISMO
    // bloque de activación que el fin del primer período (el backend ya no las
    // bloquea desde el rediseño de ciclo de vida, ver activatePlan/changePlan).
    // Una cortesía creada desde el superadmin arranca con plan 'standard', que
    // no es un plan real: planMostrado queda en null hasta que elija uno.
    const cortesia = estadoCortesiaDe(sub)
    const esCortesia = !!cortesia
    const cortesiaPorVencer = !!cortesia?.porVencer
    const puedeEjecutarPago = !cancelada && (venciendo || cortesiaPorVencer)
    const planMostrado = sub && esPlanKey(sub.nextPlan ?? sub.plan) ? (sub.nextPlan ?? sub.plan) as PlanKey : null
    const montoCongeladoMostrado = sub?.frozen
        ? planMostrado === 'mensualAvanzado'
            ? (sub.frozen.amountAdvanced ?? sub.frozen.amount)
            : planMostrado === 'mensual'
                ? (sub.frozen.amountBase ?? sub.frozen.amount)
                : sub.frozen.amount
        : null
    // Precio congelado por tier, para el selector y el resumen del cobro.
    const congeladoPorTier = sub?.frozen && sub.frozen.chargesLeft > 0
        ? { base: sub.frozen.amountBase ?? sub.frozen.amount, avanzado: sub.frozen.amountAdvanced ?? sub.frozen.amount }
        : null
    // Lo que se le cobra al apretar "Activar …", con el código o el congelado
    // ya aplicados: el mismo cálculo que activatePlan en la API.
    const cobro = planMostrado
        ? resumenCobro({
            precio: PLANES[planMostrado],
            descuento,
            congelado: congeladoPorTier && sub?.frozen
                ? { monto: (CON_AVANZADO as string[]).includes(planMostrado) ? congeladoPorTier.avanzado : congeladoPorTier.base, cobros: sub.frozen.chargesLeft }
                : null,
        })
        : null
    // El bloque de activación ya trae el selector con "Base + Avanzado": mientras se
    // ve, la tarjeta del paquete de más abajo NO ofrece activarlo (era la misma
    // acción dos veces) y queda solo como explicación de qué suma.
    const activacionVisible = puedeEjecutarPago

    return (
        <div className="sus-page panel-page panel-page--form">
            {/* Celular: la página es un formulario de una columna. Los botones
                principales van a lo ancho y con 48 px; el estado del plan es
                texto de color (sin pastilla) y los íconos van sin cuadradito. */}
            <style>{`
                @media (max-width: 768px) {
                    .sus-page .sus-estado { background: transparent !important; padding: 0 !important; font-size: 13px !important; }
                    .sus-page .sus-ic { background: transparent !important; width: 24px !important; height: 24px !important; }
                    .sus-page .sus-accion { width: 100%; min-height: 48px !important; justify-content: center; font-size: 15px !important; }
                    .sus-page .sus-fila-accion { flex-direction: column; align-items: stretch !important; }
                    .sus-page .sus-codigo input { height: 48px !important; font-size: 16px !important; }
                    .sus-page .sus-codigo button { min-height: 48px; }
                    .sus-page .sus-link { min-height: 44px; font-size: 13px !important; }
                }
            `}</style>
            <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--color-text)', margin: '0 0 4px' }}>Suscripción</h1>
            <div style={{ fontSize: 14, color: 'var(--color-muted)', margin: '0 0 22px' }}>El estado de tu plan y el paquete Avanzado, en un solo lugar.</div>

            {error && (
                <div style={{ padding: '12px 16px', background: 'var(--color-error-bg)', border: '1px solid var(--color-border)', borderRadius: 10, marginBottom: 16, maxWidth: 820, fontSize: 13, color: 'var(--color-error)' }}>
                    {error}
                </div>
            )}

            {/* Plan actual */}
            <Card padding="md" style={{ maxWidth: 820, marginBottom: 16 }}>
                {cargando ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <SkeletonText width="30%" height={16} />
                        <SkeletonText width="55%" height={12} />
                        <SkeletonText width="40%" height={12} />
                    </div>
                ) : sub ? (
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--color-text)' }}>
                                {esCortesia ? 'Cuenta de cortesía' : sub.planActive ? `Plan ${PLANES[sub.plan as PlanKey]?.nombre ?? sub.plan}` : primerPeriodo(sub)}
                            </div>
                            {(() => {
                                const meta = ESTADO_META[sub.status] ?? { label: sub.status, color: 'var(--color-muted)', bg: 'var(--color-surface-alt)' }
                                return (
                                    <span className="sus-estado" style={{ fontSize: 11.5, fontWeight: 600, color: meta.color, background: meta.bg, borderRadius: 9999, padding: '3px 10px' }}>
                                        {meta.label}
                                    </span>
                                )
                            })()}
                        </div>
                        <div style={{ fontSize: 13, color: 'var(--color-muted)', marginTop: 8 }}>
                            {esCortesia
                                ? venciendo
                                    ? enLaApp ? 'Tu cortesía terminó.' : 'Tu cortesía terminó: para seguir, elegí tu plan y activalo.'
                                    : cortesiaPorVencer
                                        ? `Suscripción de cortesía, sin cargo · te quedan ${cortesia.tiempoRestante}.`
                                        : cortesia.mostrarContador
                                            ? `Suscripción de cortesía, sin cargo · te quedan ${cortesia.tiempoRestante}.`
                                            : 'Suscripción de cortesía, sin cargo.'
                                : `${fmtMonto(sub.amount)} ${PLANES[sub.plan as PlanKey] ? cadaCuanto(PLANES[sub.plan as PlanKey].meses) : 'por período'}`}
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--color-subtle)', marginTop: 4 }}>
                            Período actual: {formatFecha(sub.currentPeriodStart)} — {formatFecha(sub.currentPeriodEnd)}
                        </div>
                        {/* Precio congelado de una campaña: cuánto le queda. Vale solo
                            para el plan mensual (ver congelamientoPendiente en
                            subscriptions.service.ts), y se dice acá para que no lo
                            pierda sin saberlo al elegir semestral o anual. */}
                        {sub.frozen && !cancelada && (
                            <p style={{ fontSize: 12.5, color: 'var(--color-body)', margin: '10px 0 0', lineHeight: 1.5 }}>
                                Tenés el precio congelado: <strong style={{ color: 'var(--color-text)' }}>${(montoCongeladoMostrado ?? sub.frozen.amount).toLocaleString('es-AR')} por mes</strong> en
                                {' '}{sub.frozen.chargesLeft === 1 ? 'tu próximo cobro' : `tus próximos ${sub.frozen.chargesLeft} cobros`} del plan mensual.
                                Después pasás al precio de lista. Con un plan semestral o anual no se aplica.
                            </p>
                        )}

                        {/* ── Caso 2: período vencido, hay que autorizar el plan ──
                            Estilo urgente (rojo) si ya está SUSPENDED — el panel
                            entero está en modo solo-lectura en ese momento; estilo
                            de aviso (azul) mientras todavía está en gracia, con la
                            cuenta regresiva de días. */}
                        {/* Cancelada: la tienda está pausada y dentro de la ventana de 60 días
                            antes del borrado. Reactivar la deja como estaba; si el plan ya
                            había vencido, abajo vuelve a aparecer "Activar mi plan". */}
                        {cancelada && (
                            <div style={{ marginTop: 16, padding: 14, borderRadius: 12, background: 'var(--color-error-bg)', border: '1px solid var(--color-error)' }}>
                                <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)' }}>Tu suscripción está cancelada</div>
                                <p style={{ fontSize: 12.5, color: 'var(--color-muted)', margin: '6px 0 12px', lineHeight: 1.5 }}>
                                    Tu {sitio} está pausada y se elimina de forma definitiva el <strong style={{ color: 'var(--color-text)' }}>{formatFecha(scheduledDeletionAt)}</strong>.
                                    {esOwner ? ' Si la reactivás antes, vuelve a estar como la dejaste.' : ' El dueño de la cuenta puede reactivarla antes de esa fecha.'}
                                </p>
                                {errorCancelar && <p style={{ fontSize: 12.5, color: 'var(--color-error)', margin: '0 0 10px' }}>{errorCancelar}</p>}
                                {esOwner && (
                                    <Button variant="primary" size="sm" className="sus-accion" onClick={() => setModalCancelar(true)} disabled={cancelando}>
                                        {cancelando ? 'Reactivando…' : 'Reactivar mi suscripción'}
                                    </Button>
                                )}
                            </div>
                        )}

                        {/* En la app, el mismo aviso sin el selector de plan ni el pago. */}
                        {puedeEjecutarPago && enLaApp && (
                            <div role="status" style={{
                                marginTop: 16, padding: 14, borderRadius: 12,
                                background: suspendida ? 'var(--color-error-bg)' : 'var(--color-surface-alt)',
                                border: `1px solid ${suspendida ? 'var(--color-error)' : 'var(--color-border)'}`,
                            }}>
                                <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)' }}>
                                    {suspendida
                                        ? `Tu ${sitio} está pausada`
                                        : cortesiaPorVencer
                                            ? 'Tu cortesía está a punto de vencer'
                                            : esCortesia
                                                ? 'Tu período de cortesía terminó'
                                                : sub.planActive
                                                    ? 'Tu plan cambió'
                                                    : `Tu ${primerPeriodo(sub).toLowerCase()} terminó`}
                                </div>
                                <p style={{ fontSize: 12.5, color: 'var(--color-muted)', margin: '6px 0 0', lineHeight: 1.5 }}>
                                    {suspendida
                                        ? 'Tu panel sigue funcionando en modo solo lectura: podés ver todo, pero no editar.'
                                        : cortesiaPorVencer
                                            ? `Te quedan ${cortesia.tiempoRestante} de cortesía.`
                                            : null}
                                    {diasDeGracia !== null && (
                                        <> Te qued{diasDeGracia === 1 ? 'a' : 'an'} <strong style={{ color: 'var(--color-text)' }}>{diasDeGracia} día{diasDeGracia === 1 ? '' : 's'}</strong> de plazo antes de que se pause.</>
                                    )}
                                    {' '}El plan no se gestiona desde la app.
                                </p>
                            </div>
                        )}

                        {puedeEjecutarPago && !enLaApp && (
                            <div style={{
                                marginTop: 16, padding: 14, borderRadius: 12,
                                background: suspendida
                                    ? 'var(--color-error-bg)'
                                    : cortesiaPorVencer
                                        ? 'var(--color-warning-bg, rgba(245, 158, 11, 0.12))'
                                        : 'var(--color-primary-bg)',
                                border: `1px solid ${suspendida ? 'var(--color-error)' : cortesiaPorVencer ? 'var(--color-warning, #d97706)' : 'var(--color-primary)'}`,
                            }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                                    <Gift size={16} strokeWidth={1.8} color={suspendida ? 'var(--color-error)' : cortesiaPorVencer ? 'var(--color-warning, #d97706)' : 'var(--color-primary)'} style={{ flexShrink: 0 }} />
                                    <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)' }}>
                                        {suspendida
                                            ? `Tu ${sitio} está pausada`
                                            : cortesiaPorVencer
                                                ? 'Tu cortesía está a punto de vencer'
                                                : esCortesia
                                                    ? 'Tu período de cortesía terminó'
                                                    : sub.planActive
                                                        ? sub.nextPlan
                                                            ? 'Tu plan cambió — pagalo para activarlo'
                                                            : 'Tu período venció — pagá para renovar'
                                                        : `Tu ${primerPeriodo(sub).toLowerCase()} terminó`}
                                    </span>
                                </div>
                                <p style={{ fontSize: 12.5, color: 'var(--color-muted)', margin: '6px 0 12px' }}>
                                    {suspendida
                                        ? `Tu panel sigue funcionando en modo solo lectura — podés ver todo, pero para volver a editar y que tu ${sitio} sea visible de nuevo hay que activar tu plan.`
                                        : cortesiaPorVencer
                                            ? `Te quedan ${cortesia.tiempoRestante} de cortesía. Ya podés elegir tu plan y ejecutar el pago para seguir sin cortes (si pagás ahora, tu primer ciclo pago empieza hoy).`
                                            : 'Para seguir usando Órbita sin cortes, elegí tu plan y pagalo.'}
                                    {diasDeGracia !== null && (
                                        <> Te qued{diasDeGracia === 1 ? 'a' : 'an'} <strong style={{ color: 'var(--color-text)' }}>{diasDeGracia} día{diasDeGracia === 1 ? '' : 's'}</strong> de plazo para regularizar antes de que se pause.</>
                                    )}
                                </p>
                                {/* Elegir el plan acá mismo: antes solo se podía con el período
                                    vigente, y quien llegaba con el Avanzado guardado no tenía
                                    cómo volver a Base. */}
                                <div style={{ margin: '0 0 14px' }}>
                                    <SelectorPlan valor={planMostrado} onElegir={p => void elegirPlan(p)} disabled={guardandoPlan || activando} congelado={congeladoPorTier} />
                                    {errorPlan && <p role="alert" style={{ fontSize: 12.5, color: 'var(--color-error)', margin: '8px 0 0' }}>{errorPlan}</p>}
                                </div>
                                {/* Con precio congelado pendiente no hay código: el plan
                                    mensual ya sale a ese precio y el backend no los combina. */}
                                {cobro?.motivo !== 'congelado' && (
                                    <CodigoDescuento
                                        descuento={descuento}
                                        onAplicado={setDescuento}
                                        onQuitar={() => setDescuento(null)}
                                        disabled={activando}
                                    />
                                )}
                                {/* El monto exacto que se va a autorizar en Mercado Pago. */}
                                {cobro && (
                                    <div aria-live="polite" style={{ margin: '0 0 12px' }}>
                                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                                            <span style={{ fontSize: 12.5, color: 'var(--color-body)' }}>Vas a pagar</span>
                                            <strong style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-text)', fontVariantNumeric: 'tabular-nums' }}>{fmtMonto(cobro.primerCobro)}</strong>
                                            {cobro.primerCobro < cobro.lista && (
                                                <s style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>{fmtMonto(cobro.lista)}</s>
                                            )}
                                        </div>
                                        <p style={{ margin: '2px 0 0', fontSize: 12.5, lineHeight: 1.5, color: 'var(--color-muted)' }}>{cobro.detalle}</p>
                                    </div>
                                )}
                                {errorActivar && <p style={{ fontSize: 12.5, color: 'var(--color-error)', margin: '0 0 10px' }}>{errorActivar}</p>}
                                <Button variant="primary" size="sm" className="sus-accion" onClick={() => activarPlan(descuento?.code)} disabled={activando || guardandoPlan || !planMostrado} icon={<ArrowRight size={13} strokeWidth={2.2} />}>
                                    {activando ? 'Abriendo Mercado Pago…' : planMostrado ? 'Pagar' : 'Elegí un plan para pagar'}
                                </Button>
                            </div>
                        )}

                        {/* ── Caso 1 y 3: elegir/cambiar el plan (todavía sin vencer) ──
                            Una cortesía vigente también puede dejar elegido con qué
                            plan sigue: así, cuando vence, solo le falta autorizarlo. */}
                        {!cancelada && !puedeEjecutarPago && !enLaApp && (
                            <div style={{ marginTop: 16 }}>
                                {!editandoPlan ? (
                                    <div className="sus-fila-accion" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                                        <div style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>
                                            {esCortesia
                                                ? planMostrado
                                                    ? <>Cuando termine la cortesía ({formatFecha(sub.currentPeriodEnd)}) seguís con <strong style={{ color: 'var(--color-text)' }}>{PLANES[planMostrado].nombre}</strong></>
                                                    : `Tu cortesía termina el ${formatFecha(sub.currentPeriodEnd)}. Podés dejar elegido con qué plan seguís.`
                                                : sub.planActive
                                                ? sub.nextPlan
                                                    ? <>Pasás a <strong style={{ color: 'var(--color-text)' }}>{PLANES[sub.nextPlan as PlanKey]?.nombre ?? sub.nextPlan}</strong> el {formatFecha(sub.currentPeriodEnd)}</>
                                                    : 'Podés cambiar de plan para la próxima renovación'
                                                : <>Vas a pasar a <strong style={{ color: 'var(--color-text)' }}>{planMostrado ? PLANES[planMostrado].nombre : sub.plan}</strong> cuando termine el beneficio</>}
                                        </div>
                                        <Button variant="outline" size="sm" className="sus-accion" onClick={() => setEditandoPlan(true)}>
                                            {esCortesia ? (planMostrado ? 'Cambiar plan' : 'Elegir plan') : sub.planActive ? 'Cambiar plan' : 'Elegir otro plan'}
                                        </Button>
                                    </div>
                                ) : (
                                    <div>
                                        <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-body)', marginBottom: 8 }}>
                                            {esCortesia
                                                ? 'Elegí con qué plan seguís cuando termine la cortesía'
                                                : sub.planActive ? 'Elegí tu próximo plan (rige desde la próxima renovación)' : 'Elegí con qué plan seguís después del beneficio'}
                                        </div>
                                        {errorPlan && <p style={{ fontSize: 12.5, color: 'var(--color-error)', margin: '0 0 8px' }}>{errorPlan}</p>}
                                        <SelectorPlan
                                            valor={esCortesia ? planMostrado : planMostrado ?? 'semestral'}
                                            onElegir={elegirPlan}
                                            disabled={guardandoPlan}
                                            congelado={congeladoPorTier}
                                        />
                                        <Button variant="ghost" size="sm" className="sus-accion" onClick={() => setEditandoPlan(false)} style={{ marginTop: 8 }}>
                                            Cerrar
                                        </Button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                ) : (
                    <div style={{ fontSize: 13, color: 'var(--color-muted)' }}>No encontramos una suscripción activa para este negocio.</div>
                )}
            </Card>

            {/* Paquete Avanzado */}
            {cargando ? (
                <Card padding="md" style={{ maxWidth: 820 }}>
                    <SkeletonText width="35%" height={16} />
                    <SkeletonText width="70%" height={12} style={{ marginTop: 10 }} />
                </Card>
            ) : advanced ? (
                <Card padding="md" style={{ maxWidth: 820, display: 'flex', alignItems: 'center', gap: 16 }}>
                    <div className="sus-ic" style={{ width: 40, height: 40, borderRadius: 10, flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--color-success-bg)' }}>
                        <Crown size={19} strokeWidth={1.8} color="var(--color-success)" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>Paquete Avanzado activo</div>
                        <div style={{ fontSize: 12.5, color: 'var(--color-muted)', marginTop: 2 }}>
                            {/* 'Incluido en...' cuando el addon viene del plan combinado (el
                                caso normal desde este rediseño); la fecha de vencimiento sola
                                queda para el caso, todavía posible, de un addon otorgado a
                                mano por un admin sin el plan combinado. */}
                            {sub?.plan && (CON_AVANZADO as string[]).includes(sub.plan)
                                ? `Incluido en tu plan ${PLANES[sub.plan as PlanKey].nombre}`
                                : advancedExpiresAt ? `Vence el ${formatFecha(advancedExpiresAt)}` : 'Sin fecha de vencimiento'}
                        </div>
                    </div>
                </Card>
            ) : enLaApp ? null : (
                <Card padding="md" style={{ maxWidth: 820 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div className="sus-ic" style={{ width: 40, height: 40, borderRadius: 10, flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--color-primary-bg)' }}>
                            <Crown size={19} strokeWidth={1.8} color="var(--color-primary)" />
                        </div>
                        <div>
                            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--color-text)' }}>{activacionVisible ? 'Qué suma el paquete Avanzado' : 'Paquete Avanzado'}</div>
                            <div style={{ fontSize: 12.5, color: 'var(--color-muted)', marginTop: 2 }}>
                                {activacionVisible
                                    ? 'Para activarlo, elegí un plan "Base + Avanzado" más arriba.'
                                    : <>
                                        {/* El precio del plan que le tocaría a ESTE negocio, no el
                                            mensual fijo: quien está en semestral/anual pasa al
                                            combinado de su mismo período (ver conAvanzado). */}
                                        {porMesYTotal(conAvanzado(sub?.plan))} — reemplaza tu suscripción actual (no se cobra aparte)
                                    </>}
                            </div>
                        </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, margin: '16px 0' }}>
                        {(traslados ? AVANZADO_TRASLADOS.map(d => d.texto) : INCLUYE).map(label => (
                            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13, color: 'var(--color-body)' }}>
                                <Check size={14} strokeWidth={2.2} color="var(--color-success)" style={{ flexShrink: 0 }} />
                                {label}
                            </div>
                        ))}
                    </div>

                    {!activacionVisible && (
                        <>
                            {errorPlan && <p role="alert" style={{ fontSize: 12.5, color: 'var(--color-error)', margin: '0 0 10px' }}>{errorPlan}</p>}
                            {avisoPlan && <p role="status" style={{ fontSize: 12.5, color: 'var(--color-success)', margin: '0 0 10px' }}>{avisoPlan}</p>}
                            <Button variant="primary" className="sus-accion" onClick={() => void elegirPlan(conAvanzado(sub?.plan), true)} disabled={guardandoPlan || activando || cancelada}>
                                {guardandoPlan || activando ? 'Un momento…' : 'Activar Avanzado'}
                            </Button>
                            <p style={{ fontSize: 12, color: 'var(--color-muted)', margin: '8px 0 0' }}>
                                Se activa cuando termine tu período actual.
                            </p>
                        </>
                    )}
                </Card>
            )}

            {/* Cancelar suscripción — solo el dueño, y solo si no está ya cancelada
                (cancelada se reactiva desde el aviso de arriba). Es la MISMA baja
                que "Eliminar espacio" de Configuración general. */}
            {!cargando && esOwner && !cancelada && sub && (
                <Card padding="md" style={{ maxWidth: 820, marginTop: 16 }}>
                    <div className="sus-fila-accion" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                        <div style={{ flex: 1, minWidth: 220 }}>
                            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>Cancelar suscripción</div>
                            <div style={{ fontSize: 12.5, color: 'var(--color-muted)', marginTop: 2, lineHeight: 1.5 }}>
                                Se corta el cobro y tu {sitio} se pausa al instante. Tenés 60 días para reactivarla y recuperar todo.
                            </div>
                            {errorCancelar && <p role="alert" style={{ fontSize: 12.5, color: 'var(--color-error)', margin: '8px 0 0' }}>{errorCancelar}</p>}
                        </div>
                        <Button variant="outline" className="sus-accion" onClick={() => setModalCancelar(true)} disabled={cancelando}>
                            {cancelando ? 'Cancelando…' : 'Cancelar suscripción'}
                        </Button>
                    </div>
                </Card>
            )}

            <Modal
                isOpen={modalCancelar}
                onClose={() => setModalCancelar(false)}
                title={cancelada ? '¿Reactivar tu suscripción?' : '¿Cancelar tu suscripción?'}
                variant={cancelada ? 'default' : 'danger'}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setModalCancelar(false)}>Volver</Button>
                        <Button variant={cancelada ? 'primary' : 'danger'} onClick={() => void confirmarCancelacion()}>
                            {cancelada ? 'Sí, reactivar' : 'Sí, cancelar'}
                        </Button>
                    </>
                }
            >
                <div style={{ fontSize: 14, color: 'var(--color-body)', lineHeight: 1.6 }}>
                    {cancelada
                        ? enLaApp
                            ? `Tu ${sitio} vuelve a estar visible para tus clientes, tal cual la dejaste.`
                            : `Tu ${sitio} vuelve a estar visible para tus clientes, tal cual la dejaste. Si tu plan ya había vencido, vas a poder activarlo de nuevo desde esta misma pantalla.`
                        : `Se corta el cobro de tu suscripción y tu ${sitio} se pausa al instante: tus clientes dejan de verla. Vas a poder reactivarla y recuperar todo durante los próximos 60 días; pasado ese plazo, se elimina de forma definitiva.`}
                </div>
            </Modal>
        </div>
    )
}
