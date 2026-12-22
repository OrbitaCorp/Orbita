// src/modules/ventas/panel/avanzado/Avanzado.tsx — Módulo "Avanzado"
//
// Shell del paquete de funcionalidades pagas aparte de la suscripción mensual
// (Fase 1 del plan — ver plan aprobado). "Juegos con premio" (Fase 2.1),
// Todas las tarjetas menos "Juegos con premio" (Fase 2.1) tienen ya su
// pantalla de configuración real (ver CON_PANTALLA y el `if (vista === ...)`
// más abajo):
//
//   1. Lee GET /business/addons (panelGetAddons) para saber si el negocio
//      tiene el add-on "ADVANCED" activo.
//   2. Si lo tiene: cada card queda desbloqueada. Las que están en
//      CON_PANTALLA llevan a su configuración real; el resto, a un
//      placeholder "Próximamente en esta fase".
//   3. Si NO lo tiene: cada card se ve bloqueada (overlay + candado) y el
//      botón lleva a Configuración → Suscripción, donde está el upsell real.
//
// El gate de verdad (que nadie pueda ENTRAR a un endpoint de estas features
// sin el add-on aunque le fuerce la URL) vive en el backend, en AddonGuard —
// esto es solo la vidriera.

import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import {
    Sparkles, Trophy, MessageSquareText, LayoutTemplate, Timer, ShoppingBag, Lock, ArrowRight, Crown, Tag, ChevronRight,
} from 'lucide-react'
import type { ComponentType } from 'react'
import { Card } from '@/design-system/components/Card'
import { Button } from '@/design-system/components/Button'
import { Skeleton, SkeletonText } from '@/design-system/components/Skeleton'
import { Modal } from '@/design-system/components/Modal'
import { adminPath, currentSlug } from '@/lib/tenant'
import { ApiError, panelGetAddons } from '@/lib/api'
import { useEnApp } from '@/lib/app/enApp'
import JuegosConfig from './JuegosConfig'
import PromoModalConfig from './PromoModalConfig'
import TwoForOneConfig from './TwoForOneConfig'
import PlantillasConfig from './plantillas/PlantillasConfig'
import SocialProofConfig from './SocialProofConfig'
import { ModalQueIncluye, type FeatureKey } from './queIncluye'
import { Toggle } from '../configuracion/components/ConfigControls'
import { useCountdownSettings, useSetCountdownEnabled } from '../descuentos/hooks/useCountdownSettings'
import { fmtFechaHora } from '../descuentos/utils'
import { useAhora } from '@/hooks/useAhora'
import { CSS_AVANZADO_MOVIL } from './movil'
import { CSS_DESCUENTOS_MOVIL } from '../descuentos/movil'

type IconType = ComponentType<{ size?: number; strokeWidth?: number; color?: string }>

// Sin color propio por tarjeta a propósito: seis acentos distintos en una
// misma grilla no jerarquizan nada, y el panel se mira todos los días. El
// ícono va en gris y el azul queda reservado para lo que se puede clickear.
interface Feature { key: FeatureKey; label: string; desc: string; Icon: IconType }

const FEATURES: Feature[] = [
    {
        key: 'juegos', label: 'Juegos con premio', Icon: Trophy,
        desc: 'Mini-juegos de habilidad (encestar, meter un gol, etc.): vos definís cuánto descuento se gana por acierto y el tope. El descuento se crea solo, sin tocar el módulo de Descuentos.',
    },
    {
        key: 'modales', label: 'Modales de anuncios', Icon: MessageSquareText,
        desc: 'Bienvenida con descuento y anuncios que aparecen en el momento justo del storefront.',
    },
    {
        key: 'dos-por-uno', label: '2x1 y 3x2', Icon: Tag,
        desc: 'Promo "llevá X, pagá Y" que se aplica sola en el carrito — sin código — y muestra un cartel en la card del producto.',
    },
    {
        key: 'plantillas', label: 'Plantillas de Home', Icon: LayoutTemplate,
        desc: 'Diseños alternativos solo para la portada de tu tienda. El resto del storefront (catálogo, checkout, perfil) queda igual.',
    },
    {
        key: 'prueba-social', label: 'Prueba social', Icon: ShoppingBag,
        desc: 'Notificaciones tipo "Fulano compró tal producto" armadas con pedidos reales de tu tienda — nunca con datos inventados.',
    },
    {
        // La única tarjeta sin pantalla propia: acá solo se prende o apaga
        // (ver TarjetaOfertaRelampago). La oferta se crea y configura en
        // Descuentos como un tipo más, igual que "% Producto".
        key: 'oferta-relampago', label: 'Oferta relámpago', Icon: Timer,
        desc: 'Un descuento que dura poco y se ve en tu tienda con un reloj que cuenta el tiempo que falta. Lo armás en Descuentos, como cualquier otro descuento.',
    },
]

// Features que ya tienen pantalla propia (las demás abren el modal de
// "próximamente"). Agregar una acá Y en el `if (vista === ...)` de abajo.
const CON_PANTALLA = ['juegos', 'modales', 'dos-por-uno', 'plantillas', 'prueba-social']

// Piso de alto para las 6 cards de la grilla. Sin esto cada fila toma la
// altura de su propio contenido: "Oferta relámpago" es la única que además
// del botón lleva el interruptor + el estado de la oferta actual, así que su
// fila salía notoriamente más alta que las demás (reportado con captura: las
// dos filas de la grilla se veían con proporciones distintas). Con las 6
// tarjetas ancladas al mismo piso, la fila más alta (la de "Oferta
// relámpago") termina fijando la altura de TODAS — de ahí que el número de
// acá abajo esté calculado sobre esa tarjeta a 3 columnas (el ancho más
// angosto de texto que entra dentro del maxWidth de la grilla), con margen
// para que un salto de línea de más no la deje corta.
const ALTURA_MIN_TARJETA = 372

// Un solo ancho para todo lo que se apila en esta pantalla. El aviso de
// "Todavía no tenés el paquete" cortaba en 820 mientras la grilla llegaba a
// 1080: el borde derecho del aviso quedaba a mitad de la tercera columna y se
// leía como un error de alineación. Compartiendo la constante no se pueden
// volver a desincronizar.
const ANCHO_CONTENIDO = 1080

export default function Avanzado() {
    const router = useRouter()
    // Dentro de la app de celular no se ofrece contratar el paquete ni se habla
    // de pagar: las tiendas de apps no lo permiten (lib/app/enApp.ts). Quien ya
    // lo tiene lo usa igual que en la web.
    const enLaApp = useEnApp()
    const [advanced, setAdvanced] = useState(false)
    const [cargando, setCargando] = useState(true)
    const [errorCarga, setErrorCarga] = useState<string | null>(null)
    const [proximamente, setProximamente] = useState<Feature | null>(null)
    // La ficha "qué incluye" de una función, para quien todavía no tiene el
    // paquete: antes el botón de la tarjeta bloqueada iba derecho a la
    // pantalla de precios, sin explicar nunca qué hacía esa función.
    const [detalle, setDetalle] = useState<Feature | null>(null)

    useEffect(() => {
        let cancelado = false
        panelGetAddons()
            .then(r => { if (!cancelado) setAdvanced(r.advanced) })
            .catch(e => { if (!cancelado) setErrorCarga(e instanceof ApiError ? e.message : 'No se pudo verificar tu plan') })
            .finally(() => { if (!cancelado) setCargando(false) })
        return () => { cancelado = true }
    }, [])

    const irASuscripcion = () => {
        const negocioId = currentSlug() ?? (router.query.negocioId as string) ?? 'rama-tienda'
        const moduloPadre = (router.query.moduloPadre as string) ?? 'ventas'
        router.push({ pathname: adminPath(negocioId, moduloPadre, 'configuracion'), query: { vista: 'suscripcion' } })
    }

    // Sub-vista por feature (Fase 2.1: solo "juegos" tiene contenido real
    // todavía) — mismo patrón que DescuentosShell.tsx: query param `vista`
    // dentro de este mismo módulo, sin ruta aparte en el componentMap.
    const vista = router.query.vista as string | undefined
    const irA = (vistaNueva: string) => router.push({ query: { ...router.query, vista: vistaNueva } })
    const volverAGrilla = () => {
        const { vista: _v, ...resto } = router.query
        router.push({ query: resto })
    }

    // Si el negocio no tiene el add-on, "juegos"/"modales" en la URL (a mano
    // o un link viejo) cae a la grilla de siempre en vez de mostrar un form
    // roto — el gate real de todos modos vive en el backend (AddonGuard).
    // `av-app`: estilos del celular (movil.ts). El modal de 2x1 reutiliza los
    // campos de Descuentos, de ahí los estilos de ese módulo también.
    const app = (pantalla: React.ReactNode) => (
        <div className="av-app">
            <style>{CSS_AVANZADO_MOVIL + CSS_DESCUENTOS_MOVIL}</style>
            {pantalla}
        </div>
    )
    if (vista === 'juegos' && advanced) {
        return app(<JuegosConfig onVolver={volverAGrilla} />)
    }
    if (vista === 'modales' && advanced) {
        return app(<PromoModalConfig onVolver={volverAGrilla} />)
    }
    if (vista === 'dos-por-uno' && advanced) {
        return app(<TwoForOneConfig onVolver={volverAGrilla} />)
    }
    if (vista === 'plantillas' && advanced) {
        return app(<PlantillasConfig onVolver={volverAGrilla} />)
    }
    if (vista === 'prueba-social' && advanced) {
        return app(<SocialProofConfig onVolver={volverAGrilla} />)
    }

    const irADescuentosRelampago = () => {
        const negocioId = currentSlug() ?? (router.query.negocioId as string) ?? 'rama-tienda'
        const moduloPadre = (router.query.moduloPadre as string) ?? 'ventas'
        router.push({ pathname: adminPath(negocioId, moduloPadre, 'descuentos'), query: { vista: 'crear', tipo: 'oferta_relampago' } })
    }
    const irADescuento = (id: string) => {
        const negocioId = currentSlug() ?? (router.query.negocioId as string) ?? 'rama-tienda'
        const moduloPadre = (router.query.moduloPadre as string) ?? 'ventas'
        router.push({ pathname: adminPath(negocioId, moduloPadre, 'descuentos'), query: { vista: 'detalle', id } })
    }

    // Fila de la lista del celular: abre la configuración o, sin el paquete,
    // la ficha de qué incluye (lo mismo que los botones de cada tarjeta).
    const abrir = (f: Feature) => {
        if (!advanced) { setDetalle(f); return }
        if (CON_PANTALLA.includes(f.key)) irA(f.key)
        else setProximamente(f)
    }

    return app(
        <div className="av-pagina" style={pageWrap}>
            <div className="av-cab-raiz" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--color-primary-bg)' }}>
                    <Sparkles size={19} strokeWidth={1.8} color="var(--color-primary)" />
                </div>
                <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--color-text)', margin: 0 }}>Avanzado</h1>
            </div>
            <div className="av-bajada" style={{ fontSize: 14, color: 'var(--color-muted)', margin: '0 0 22px', maxWidth: 640 }}>
                {enLaApp
                    ? 'Funciones extra para tu tienda: juegos con premio, modales de anuncios, plantillas de Home y más.'
                    : 'Funcionalidades pagas aparte de tu suscripción: juegos con premio, modales de anuncios, plantillas de Home y más.'}
            </div>

            {errorCarga && (
                <div style={{ padding: '12px 16px', background: 'var(--color-error-bg)', border: '1px solid var(--color-border)', borderRadius: 10, marginBottom: 16, maxWidth: ANCHO_CONTENIDO, fontSize: 13, color: 'var(--color-error)' }}>
                    {errorCarga}
                </div>
            )}

            {!cargando && !advanced && !errorCarga && (
                <Card padding="md" className="av-upsell" style={{ marginBottom: 20, maxWidth: ANCHO_CONTENIDO, display: 'flex', alignItems: 'center', gap: 16, background: 'var(--color-primary-bg)', border: '1px solid var(--color-primary)' }}>
                    <Crown size={22} strokeWidth={1.8} color="var(--color-primary)" style={{ flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>Todavía no tenés el paquete Avanzado</div>
                        <div style={{ fontSize: 12.5, color: 'var(--color-muted)', marginTop: 2 }}>
                            {enLaApp ? 'Lo de acá abajo se usa con el paquete. No se gestiona desde la app.' : 'Activalo para desbloquear todo lo de acá abajo.'}
                        </div>
                    </div>
                    {!enLaApp && <Button variant="primary" size="sm" onClick={irASuscripcion}>Ver qué incluye</Button>}
                </Card>
            )}

            {/* Celular: las herramientas como filas tocables (la grilla de abajo se esconde). */}
            {cargando ? (
                <div className="av-lista-sk" aria-hidden>{[0, 1, 2, 3].map(i => <span key={i} />)}</div>
            ) : (
                <div className="av-lista">
                    {FEATURES.map(f => (
                        advanced && f.key === 'oferta-relampago' ? (
                            <div key={f.key} className="av-fila av-fila-oferta">
                                <span className="av-fila-icono"><f.Icon size={20} strokeWidth={1.7} /></span>
                                <span className="av-fila-textos">
                                    <span className="av-fila-t1">{f.label}</span>
                                    <span className="av-fila-t2">{f.desc}</span>
                                </span>
                                <div className="av-fila-oferta-pie">
                                    <TarjetaOfertaRelampago onCrear={irADescuentosRelampago} onVerDescuento={irADescuento} />
                                </div>
                            </div>
                        ) : (
                            <button key={f.key} type="button" className="av-fila ds-hover" onClick={() => abrir(f)}>
                                <span className="av-fila-icono"><f.Icon size={20} strokeWidth={1.7} /></span>
                                <span className="av-fila-textos">
                                    <span className="av-fila-t1">{f.label}</span>
                                    <span className="av-fila-t2">{f.desc}</span>
                                </span>
                                <span className="av-fila-fin" aria-hidden>
                                    {advanced ? <ChevronRight size={18} strokeWidth={1.8} /> : <Lock size={16} strokeWidth={1.8} />}
                                </span>
                            </button>
                        )
                    ))}
                </div>
            )}

            <div className="av-grilla" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 18, maxWidth: ANCHO_CONTENIDO, alignItems: 'stretch' }}>
                {cargando ? (
                    Array.from({ length: 4 }).map((_, i) => (
                        <Card key={i} padding="md">
                            <Skeleton width={40} height={40} radius={11} delay={i * 70} />
                            <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                                <SkeletonText width="55%" height={14} delay={i * 70 + 40} />
                                <SkeletonText width="90%" height={11} delay={i * 70 + 80} />
                                <SkeletonText width="70%" height={11} delay={i * 70 + 100} />
                            </div>
                        </Card>
                    ))
                ) : (
                    FEATURES.map(f => (
                        <Card
                            key={f.key}
                            padding="md"
                            hoverable
                            style={{ position: 'relative', overflow: 'hidden', height: '100%', minHeight: ALTURA_MIN_TARJETA, display: 'flex', flexDirection: 'column' }}
                        >
                            <div style={{ opacity: advanced ? 1 : 0.4, filter: advanced ? 'none' : 'blur(2px)', transition: 'opacity 160ms, filter 160ms', display: 'flex', flexDirection: 'column', flex: 1 }}>
                                <f.Icon size={20} strokeWidth={1.7} color="var(--color-muted)" />
                                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-text)', marginTop: 14, letterSpacing: '-0.01em' }}>{f.label}</div>
                                <div style={{ fontSize: 12.5, color: 'var(--color-muted)', marginTop: 5, lineHeight: 1.55, flex: 1 }}>{f.desc}</div>

                                {advanced && f.key === 'oferta-relampago' && (
                                    <TarjetaOfertaRelampago onCrear={irADescuentosRelampago} onVerDescuento={irADescuento} />
                                )}
                                {advanced && f.key !== 'oferta-relampago' && (
                                    <Button
                                        variant="outline" size="sm"
                                        icon={<ArrowRight size={13} strokeWidth={2.2} />}
                                        style={{ marginTop: 16, width: '100%', justifyContent: 'center' }}
                                        onClick={() => CON_PANTALLA.includes(f.key) ? irA(f.key) : setProximamente(f)}
                                    >
                                        Configurar
                                    </Button>
                                )}
                            </div>

                            {!advanced && (
                                <div
                                    style={{
                                        position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
                                        alignItems: 'center', justifyContent: 'center', gap: 12, padding: 20,
                                        background: 'color-mix(in srgb, var(--color-surface) 62%, transparent)',
                                        backdropFilter: 'blur(1px)',
                                    }}
                                >
                                    <div style={{ width: 38, height: 38, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'var(--color-surface)', boxShadow: 'var(--shadow-card-hover)', border: '1px solid var(--color-border)' }}>
                                        <Lock size={16} strokeWidth={1.8} color="var(--color-muted)" />
                                    </div>
                                    <Button variant="primary" size="sm" icon={<ArrowRight size={14} strokeWidth={2} />} onClick={() => setDetalle(f)}>
                                        Ver qué incluye
                                    </Button>
                                </div>
                            )}
                        </Card>
                    ))
                )}
            </div>

            {detalle && (
                <ModalQueIncluye
                    featureKey={detalle.key}
                    label={detalle.label}
                    onClose={() => setDetalle(null)}
                    onActivar={irASuscripcion}
                />
            )}

            {proximamente && (
                <Modal isOpen onClose={() => setProximamente(null)} title={proximamente.label}>
                    <div style={{ padding: '4px 0 8px', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'flex-start' }}>
                        <div style={{ width: 44, height: 44, borderRadius: 11, display: 'grid', placeItems: 'center', background: 'var(--color-primary-bg)' }}>
                            <proximamente.Icon size={20} strokeWidth={1.8} color="var(--color-primary)" />
                        </div>
                        <div style={{ fontSize: 13.5, color: 'var(--color-body)', lineHeight: 1.55 }}>
                            La configuración de <strong>{proximamente.label.toLowerCase()}</strong> todavía está en construcción — ya tenés el paquete Avanzado activo, así que apenas esté lista la vas a ver acá mismo, sin tener que hacer nada de tu lado.
                        </div>
                        <Button variant="secondary" size="sm" onClick={() => setProximamente(null)}>Entendido</Button>
                    </div>
                </Modal>
            )}
        </div>
    )
}

// Pie de la tarjeta "Oferta relámpago": el interruptor que la habilita en
// Descuentos, qué oferta está corriendo hoy (si hay), y el botón que lleva a
// crearla. No hay pantalla propia a propósito: toda la configuración de la
// oferta (porcentaje, productos, hasta cuándo) vive en Descuentos, como la de
// cualquier otro tipo de descuento.
function TarjetaOfertaRelampago({ onCrear, onVerDescuento }: { onCrear: () => void; onVerDescuento: (id: string) => void }) {
    const { data, isLoading, isError } = useCountdownSettings()
    const mutation = useSetCountdownEnabled()
    const [error, setError] = useState<string | null>(null)

    const habilitada = data?.enabled ?? false
    const actual = data?.actual ?? null
    // "Ahora" por estado y no Date.now() en el render (regla de pureza de
    // React); un tick por minuto alcanza para saber si la oferta ya terminó.
    const ahora = useAhora(!!actual?.endDate, 60_000)
    const vencida = !!actual?.endDate && ahora !== null && new Date(actual.endDate).getTime() <= ahora
    // Con una oferta corriendo el interruptor queda trabado: apagarlo dejaría
    // el descuento aplicándose sin el reloj en la tienda. Primero se borra la
    // oferta (o termina sola).
    const trabado = habilitada && !!actual && actual.isActive && !vencida

    function cambiar(on: boolean) {
        setError(null)
        mutation.mutate(on, { onError: (e) => setError(e instanceof ApiError ? e.message : 'No se pudo cambiar. Probá de nuevo.') })
    }

    if (isLoading) {
        return <div style={{ marginTop: 16 }}><SkeletonText width="100%" height={36} /></div>
    }

    return (
        <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '9px 12px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-surface-alt)', cursor: mutation.isPending ? 'progress' : 'pointer' }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>
                    {habilitada ? 'Prendida' : 'Apagada'}
                </span>
                <Toggle on={habilitada} onChange={cambiar} disabled={mutation.isPending || isError || trabado} />
            </label>

            <div style={{ fontSize: 12, lineHeight: 1.5, color: error ? 'var(--color-error)' : 'var(--color-muted)', minHeight: 18 }} role={error ? 'alert' : undefined}>
                {error
                    ? error
                    : isError
                        ? 'No se pudo leer el estado.'
                        : !habilitada
                            ? 'Mientras esté apagada no se puede elegir en Descuentos y tu tienda no muestra ningún reloj.'
                            : trabado && actual
                                ? <>{actual.programada ? 'Programada' : 'Activa ahora'}: <button type="button" className="ds-link" onClick={() => onVerDescuento(actual.discountId)} style={{ font: 'inherit', fontWeight: 600, padding: 0, border: 'none', background: 'none', cursor: 'pointer', color: 'var(--color-primary)' }}>{actual.name}</button>{actual.programada ? `, empieza el ${fmtFechaHora(actual.startDate)}` : ''}{actual.endDate ? `${actual.programada ? ' y termina' : ', hasta'} el ${fmtFechaHora(actual.endDate)}` : ''}. No se puede apagar mientras esté {actual.programada ? 'programada' : 'corriendo'}: borrala desde Descuentos o esperá a que termine.</>
                                : actual && vencida
                                    ? <>La última, <strong>{actual.name}</strong>, ya terminó. Creá una nueva cuando quieras.</>
                                    : 'Todavía no creaste ninguna. Tocá el botón de abajo para armar la primera.'}
            </div>

            <Button
                variant="outline" size="sm"
                icon={<ArrowRight size={13} strokeWidth={2.2} />}
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={trabado && actual ? () => onVerDescuento(actual.discountId) : onCrear}
                disabled={!habilitada}
            >
                {trabado ? (actual?.programada ? 'Ver mi oferta programada' : 'Ver mi oferta activa') : 'Crear oferta relámpago'}
            </Button>
        </div>
    )
}

const pageWrap: React.CSSProperties = { padding: '24px 32px 64px', maxWidth: 1280, width: '100%', margin: '0 auto', boxSizing: 'border-box' }
