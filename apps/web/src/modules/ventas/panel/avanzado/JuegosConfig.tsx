// src/modules/ventas/panel/avanzado/JuegosConfig.tsx — Configuración de
// "Juegos con premio" (paquete Avanzado).
//
// Ya hay 5 mecánicas reales jugables en la tienda (Fase 2.2 —
// JuegoInline.tsx, misma mecánica de timing con distinto tema cada una).
// Cada una es un `Game` propio en la base ([businessId, type] único, ver
// schema.prisma) — el dueño elige la mecánica acá arriba y edita SU
// configuración (nombre, %, techo, activo/inactivo, vigencia) por
// separado; no hay "un solo juego", pueden convivir varias activas a la
// vez.
//
// (2026-08-27) Layout rehecho: antes todo era una sola columna angosta
// (maxWidth 640) apilada de a cards, se veía "feo"/vacío en pantallas
// anchas (pedido explícito del dueño). Ahora es de dos columnas —
// principal + sidebar de resumen, mismo patrón que ClienteDetalle.tsx — y
// los "Ganadores" pasaron de ser una card más abajo a su propia pestaña
// ("Reportes"), con una barra de tabs tipo navbar arriba del contenido
// (mismo patrón role="tablist" que ya usa ClienteDetalle.tsx).
//
// (2026-08-27, más tarde) El juego dejó de tener URL propia — pedido
// explícito del dueño: "no quiero que exista esa URL, solamente quiero
// modal al entrar a la página". Ahora se juega DENTRO del modal de
// Inicio.tsx (ver JuegoInline.tsx); el link de abajo ya no puede apuntar a
// `/juegos/{type}` (no existe más) — apunta al home de la tienda, que es
// donde ese modal aparece.

import { useEffect, useState } from 'react'
import { ArrowUpRight, Trophy, Goal, Crosshair, Fish, Flag, Scissors, Gift, Award, X, RotateCcw, BarChart3, Info } from 'lucide-react'
import { Volver } from '../_shared/Volver'
import type { ComponentType } from 'react'
import { Card } from '@/design-system/components/Card'
import { Button } from '@/design-system/components/Button'
import { Toast } from '@/design-system/components/Toast'
import { SkeletonText } from '@/design-system/components/Skeleton'
import { Toggle, CfgField } from '../configuracion/components/ConfigControls'
import { RangoFechasPicker } from '@/modules/ventas/_shared/components'
import {
    ApiError, panelGetGames, panelUpsertGame, panelGetGameWinners, panelGetGameMetrics, panelRelanzarGame,
    type ApiGame, type ApiGameWinner, type ApiGameMetrics,
} from '@/lib/api'
import { toastEsError } from '@/lib/utils'
import { currentSlug, tenantUrl } from '@/lib/tenant'
import { fechaDeVigencia, hoyISO } from '../descuentos/utils'
import { TEMAS } from '@/modules/ventas/cliente/juegos/JuegoInline'
import { JUEGOS_CON_DISENO_PROPIO, MiniEscena } from '@/modules/ventas/promos/escenasTematicas'
import { GaleriaTematicas, VistaPreviaJuego } from '@/modules/ventas/promos/PanelPromos'
import { PRESENTACIONES } from '@/modules/ventas/promos/catalogo'

type IconType = ComponentType<{ size?: number; strokeWidth?: number; color?: string }>
type Tab = 'config' | 'reportes'

// Mecánicas reales — agregar una nueva acá Y en TEMAS de JuegoInline.tsx (la
// mecánica del lado del storefront es genérica, solo cambia el tema).
const MECANICAS: { tipo: string; label: string; desc: string; Icon: IconType }[] = [
    { tipo: 'HOOP', label: 'Encestar', desc: 'Meter la pelota en el aro antes de que se acabe el tiempo.', Icon: Trophy },
    { tipo: 'GOAL', label: 'Meter un gol', desc: 'Patear justo a tiempo para meterla adentro del arco.', Icon: Goal },
    { tipo: 'DART', label: 'Tiro al blanco', desc: 'Clavar el dardo justo en el centro de la diana.', Icon: Crosshair },
    { tipo: 'FISH', label: 'Pescá el premio', desc: 'Enganchar el pez justo cuando pica el anzuelo.', Icon: Fish },
    { tipo: 'GOLF', label: 'Hoyo en uno', desc: 'Meter la pelota de un solo golpe, con el swing justo.', Icon: Flag },
    { tipo: 'CUT', label: 'Cortá el hilo', desc: 'Cortar el globo justo para que el descuento caiga en la caja.', Icon: Scissors },
    { tipo: 'SANTA', label: 'Papá Noel', desc: 'Soltar el regalo del trineo justo sobre la chimenea. Para Navidad.', Icon: Gift },
]

const CONFIG_VACIA = { name: '', isActive: false, percentPerWin: '1', maxPercent: '15', timeLimitSeconds: '4', maxAttempts: '5', startDate: '', endDate: '', theme: 'clasico', presentation: 'centro' }

export default function JuegosConfig({ onVolver }: { onVolver: () => void }) {
    const [cargando, setCargando] = useState(true)
    const [guardando, setGuardando] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [toast, setToast] = useState<string | null>(null)
    const [tab, setTab] = useState<Tab>('config')

    // Todas las mecánicas ya configuradas, por tipo — se completa al cargar
    // y cada vez que se guarda una, para que la pestañita de "Activo" de la
    // mecánica se actualice sin tener que releer todo.
    const [configuradas, setConfiguradas] = useState<Record<string, ApiGame>>({})
    const [tipoSeleccionado, setTipoSeleccionado] = useState<string>(MECANICAS[0].tipo)

    const [nombre, setNombre] = useState('')
    const [activo, setActivo] = useState(false)
    const [porcentajeAcierto, setPorcentajeAcierto] = useState('1')
    const [techo, setTecho] = useState('15')
    const [tiempoLimite, setTiempoLimite] = useState('4')
    const [intentos, setIntentos] = useState('5')
    const [tematica, setTematica] = useState('clasico')
    const [presentacion, setPresentacion] = useState('centro')
    // Vigencia opcional ("desde"/"hasta", 'YYYY-MM-DD' o '' si no hay
    // límite de fechas) — pedido explícito del dueño: poder relanzar el
    // mismo juego con fechas nuevas sin tener que tocar el toggle a mano.
    // Cargar una vigencia distinta de la guardada cuenta como campaña
    // nueva del lado del storefront (ver campaignVersion en el backend).
    const [desde, setDesde] = useState('')
    const [hasta, setHasta] = useState('')
    // Snapshot de lo último cargado/guardado para ESTA mecánica — permite
    // saber si hay cambios sin guardar (mismo patrón que ConfigGeneral.tsx:
    // comparar contra un JSON.stringify original) y apagar "Guardar" si no
    // los hay.
    const [original, setOriginal] = useState('')

    // Ganadores de la mecánica seleccionada — se recarga cada vez que se
    // cambia de mecánica o se guarda (un cambio de % no reescribe premios ya
    // ganados, pero recargar es más simple que parchear la lista a mano).
    const [ganadores, setGanadores] = useState<ApiGameWinner[] | null>(null)
    // Métricas ("cuánta gente jugó, cuánta no") — mismo criterio de recarga.
    const [metricas, setMetricas] = useState<ApiGameMetrics | null>(null)
    // Botón "mostrar de nuevo a quienes lo cerraron" — solo relanza la
    // campaña (campaignVersion), no toca nada del form.
    const [relanzando, setRelanzando] = useState(false)

    useEffect(() => {
        let cancelado = false
        panelGetGames()
            .then(games => {
                if (cancelado) return
                setConfiguradas(Object.fromEntries(games.map((g: ApiGame) => [g.type, g])))
            })
            .catch(e => setError(e instanceof ApiError ? e.message : 'No se pudo cargar la configuración'))
            .finally(() => { if (!cancelado) setCargando(false) })
        return () => { cancelado = true }
    }, [])

    // Al cambiar de mecánica (o cuando termina de cargar), el form se llena
    // con lo ya guardado para ESA mecánica, o los defaults si nunca se
    // configuró — nunca mezcla valores de una mecánica con otra.
    useEffect(() => {
        const existente = configuradas[tipoSeleccionado]
        // Los juegos con dibujo propio (Papá Noel) no eligen temática: la
        // ventana va siempre con la suya (ver JUEGOS_CON_DISENO_PROPIO).
        const temaPropio = JUEGOS_CON_DISENO_PROPIO[tipoSeleccionado]
        const cargado = existente
            ? {
                name: existente.name ?? '', isActive: existente.isActive, percentPerWin: String(existente.percentPerWin), maxPercent: String(existente.maxPercent), timeLimitSeconds: String(existente.timeLimitSeconds), maxAttempts: String(existente.maxAttempts),
                // El backend devuelve ISO completo — RangoFechasPicker espera solo 'YYYY-MM-DD'.
                // fechaDeVigencia: el fin es 23:59 de Argentina (en UTC, ya el día siguiente).
                startDate: existente.startDate ? fechaDeVigencia(existente.startDate) : '', endDate: existente.endDate ? fechaDeVigencia(existente.endDate) : '',
                theme: temaPropio ?? existente.theme ?? 'clasico', presentation: existente.presentation ?? 'centro',
            }
            : { ...CONFIG_VACIA, theme: temaPropio ?? CONFIG_VACIA.theme }
        setNombre(cargado.name)
        setActivo(cargado.isActive)
        setPorcentajeAcierto(cargado.percentPerWin)
        setTecho(cargado.maxPercent)
        setTiempoLimite(cargado.timeLimitSeconds)
        setIntentos(cargado.maxAttempts)
        setDesde(cargado.startDate)
        setHasta(cargado.endDate)
        setTematica(cargado.theme)
        setPresentacion(cargado.presentation)
        setOriginal(JSON.stringify(cargado))
    }, [tipoSeleccionado, configuradas])

    // Ganadores y métricas — pedido aparte del resto (no bloquean el form si
    // tardan o fallan), se recargan con cada cambio de mecánica.
    useEffect(() => {
        let cancelado = false
        setGanadores(null)
        panelGetGameWinners(tipoSeleccionado)
            .then(w => { if (!cancelado) setGanadores(w) })
            .catch(() => { if (!cancelado) setGanadores([]) })
        return () => { cancelado = true }
    }, [tipoSeleccionado])

    useEffect(() => {
        let cancelado = false
        setMetricas(null)
        panelGetGameMetrics(tipoSeleccionado)
            .then(m => { if (!cancelado) setMetricas(m) })
            .catch(() => { if (!cancelado) setMetricas({ totalSesiones: 0, jugaron: 0, abandonaron: 0, ganaron: 0, perdieron: 0, reclamaron: 0 }) })
        return () => { cancelado = true }
    }, [tipoSeleccionado])

    useEffect(() => {
        if (!toast) return
        const t = setTimeout(() => setToast(null), 3000)
        return () => clearTimeout(t)
    }, [toast])

    // El juego no tiene URL propia — vive en el modal del home (ver
    // JuegoInline.tsx dentro de Inicio.tsx). El link solo puede llevar
    // hasta ahí, no directo al juego; se omite si no se puede resolver el
    // slug por subdominio (ver currentSlug()), en vez de armar un link roto.
    const slug = currentSlug()
    const tiendaUrl = slug ? tenantUrl(slug, '/') : null

    const porcentajeNum = Number(porcentajeAcierto)
    const techoNum = Number(techo)
    const tiempoNum = Number(tiempoLimite)
    const intentosNum = Number(intentos)
    // Vigencia: o las dos fechas vacías (sin límite) o las dos cargadas,
    // con hasta posterior a desde — mismo criterio que valida el backend,
    // repetido acá para no dejar guardar algo que el service va a rechazar.
    const vigenciaValida = (desde === '' && hasta === '') || (desde !== '' && hasta !== '' && hasta > desde)
    const valoresValidos = porcentajeAcierto.trim() !== '' && techo.trim() !== '' && tiempoLimite.trim() !== '' && intentos.trim() !== ''
        && !Number.isNaN(porcentajeNum) && !Number.isNaN(techoNum) && !Number.isNaN(tiempoNum) && !Number.isNaN(intentosNum)
        && porcentajeNum >= 0 && techoNum >= porcentajeNum
        && Number.isInteger(tiempoNum) && tiempoNum >= 1 && tiempoNum <= 30
        && Number.isInteger(intentosNum) && intentosNum >= 1 && intentosNum <= 20
        && vigenciaValida
    const hayCambios = original !== '' && JSON.stringify({ name: nombre, isActive: activo, percentPerWin: porcentajeAcierto, maxPercent: techo, timeLimitSeconds: tiempoLimite, maxAttempts: intentos, startDate: desde, endDate: hasta, theme: tematica, presentation: presentacion }) !== original
    const estado = estadoVigencia(desde, hasta)
    // La vista previa juega con lo que está en pantalla, sin guardar. Mientras
    // un campo esté a medio escribir usa un valor jugable en vez de romperse.
    const configPrueba = {
        percentPerWin: porcentajeNum > 0 ? porcentajeNum : 1,
        maxPercent: Math.max(techoNum > 0 ? techoNum : 15, porcentajeNum > 0 ? porcentajeNum : 1),
        maxAttempts: Number.isInteger(intentosNum) && intentosNum >= 1 && intentosNum <= 20 ? intentosNum : 5,
        timeLimitSeconds: Number.isInteger(tiempoNum) && tiempoNum >= 1 && tiempoNum <= 30 ? tiempoNum : 4,
    }

    async function guardar() {
        if (!valoresValidos || !hayCambios || guardando) return
        setGuardando(true)
        try {
            const guardado = await panelUpsertGame(tipoSeleccionado, {
                name: nombre.trim() || undefined,
                isActive: activo,
                percentPerWin: porcentajeNum,
                maxPercent: techoNum,
                timeLimitSeconds: tiempoNum,
                maxAttempts: intentosNum,
                startDate: desde || undefined,
                endDate: hasta || undefined,
                theme: tematica,
                presentation: presentacion,
            })
            setConfiguradas(prev => ({ ...prev, [tipoSeleccionado]: guardado }))
            setOriginal(JSON.stringify({
                name: guardado.name ?? '', isActive: guardado.isActive, percentPerWin: String(guardado.percentPerWin), maxPercent: String(guardado.maxPercent), timeLimitSeconds: String(guardado.timeLimitSeconds), maxAttempts: String(guardado.maxAttempts),
                startDate: guardado.startDate ? fechaDeVigencia(guardado.startDate) : '', endDate: guardado.endDate ? fechaDeVigencia(guardado.endDate) : '',
                theme: guardado.theme ?? 'clasico', presentation: guardado.presentation ?? 'centro',
            }))
            setDesde(guardado.startDate ? fechaDeVigencia(guardado.startDate) : '')
            setHasta(guardado.endDate ? fechaDeVigencia(guardado.endDate) : '')
            setToast('Configuración guardada')
        } catch (e) {
            setToast(e instanceof ApiError ? e.message : 'No se pudo guardar')
        } finally {
            setGuardando(false)
        }
    }

    // Solo incrementa campaignVersion (ver GamesService#relanzar) — no toca
    // ninguna otra config, así que no hace falta que "hayCambios" esté en
    // limpio para poder usarlo. Empieza una campaña nueva: le vuelve a
    // aparecer a TODO el mundo (quien lo cerró, quien perdió y quien ganó
    // esta ronda) — dentro de una misma campaña nadie puede ganar dos veces,
    // pero una campaña nueva es una promoción nueva.
    async function relanzar() {
        if (relanzando || !configuradas[tipoSeleccionado]) return
        setRelanzando(true)
        try {
            const guardado = await panelRelanzarGame(tipoSeleccionado)
            setConfiguradas(prev => ({ ...prev, [tipoSeleccionado]: guardado }))
            setToast('Listo, arrancó una campaña nueva: el aviso vuelve a aparecer')
        } catch (e) {
            setToast(e instanceof ApiError ? e.message : 'No se pudo relanzar')
        } finally {
            setRelanzando(false)
        }
    }

    return (
        <div className="av-pagina av-sin-volver" style={pageWrap}>
            <style>{`
                .juegos-mecanicas { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; margin-top: 10px; }
                .juegos-mec { display: block; min-width: 0; padding: 0; border: 0; background: none; text-align: left; cursor: pointer; font: inherit; color: inherit; }
                .juegos-mec-img { display: block; border-radius: 6px; overflow: hidden; box-shadow: inset 0 0 0 1px var(--color-border); }
                .juegos-mec[aria-pressed=true] .juegos-mec-img { outline: 2px solid var(--color-primary); outline-offset: 1px; }
                .juegos-mec:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 3px; border-radius: 6px; }
                .juegos-mec-n { display: block; margin-top: 5px; font-size: 12.5px; font-weight: 500; line-height: 1.25; color: var(--color-text); }
                .juegos-mec[aria-pressed=true] .juegos-mec-n { font-weight: 600; }
                .juegos-mec-a { display: block; font-size: 12px; color: var(--color-success); }
                .juegos-op { min-height: 38px; padding: 0 13px; border: 1px solid var(--color-border); border-radius: 7px; background: none; color: var(--color-muted); font: inherit; font-size: 13px; cursor: pointer; }
                .juegos-op:hover { color: var(--color-text); border-color: var(--color-border-strong); }
                .juegos-op[aria-pressed=true] { border-color: var(--color-text); color: var(--color-text); font-weight: 600; }
                .juegos-der { position: sticky; top: 14px; }
                @media (max-width: 1180px) {
                    .juegos-cols { grid-template-columns: minmax(0,1fr) !important; }
                    /* En una columna la vista previa va arriba: es lo que
                       cambia cuando se toca una temática. */
                    .juegos-der { position: static; order: -1; }
                }
                @media (max-width: 768px) {
                    .juegos-mecanicas { grid-template-columns: repeat(3, minmax(0, 1fr)); }
                    /* Dos campos numericos por fila entran; los de etiqueta
                       larga ("Techo maximo de descuento") no. */
                    .juegos-2col { grid-template-columns: minmax(0,1fr) !important; gap: 12px !important; }
                }
            `}</style>
            <Volver a="Avanzado" onClick={onVolver} espacio="suelto" />
            <div className="av-titulo" style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12, marginBottom: 6 }}>
                <div className="av-titulo-icono" style={{ width: 40, height: 40, borderRadius: 10, flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--color-primary-bg)' }}>
                    <Trophy size={19} strokeWidth={1.8} color="var(--color-primary)" />
                </div>
                <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--color-text)', margin: 0 }}>Juegos con premio</h1>
            </div>
            <div style={{ fontSize: 14, color: 'var(--color-muted)', margin: '0 0 22px' }}>
                Elegí un juego, dale una temática y probalo antes de lanzarlo.
            </div>

            {error && (
                <div style={{ padding: '12px 16px', background: 'var(--color-error-bg)', border: '1px solid var(--color-border)', borderRadius: 10, marginBottom: 16, fontSize: 13, color: 'var(--color-error)' }}>
                    {error}
                </div>
            )}

            {cargando ? (
                <Card padding="md">
                    <SkeletonText width="30%" height={14} />
                    <SkeletonText width="100%" height={40} style={{ marginTop: 10 }} />
                    <SkeletonText width="100%" height={40} style={{ marginTop: 14 }} />
                </Card>
            ) : (
                <div className="juegos-cols" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,520px)', gap: 24, alignItems: 'start' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
                        <Card padding="md">
                            <div style={tituloSeccion}>Juego</div>
                            <div style={ayudaSeccion}>Podés tener varios activos a la vez. Cada uno guarda su diseño.</div>
                            <div className="juegos-mecanicas">
                                {MECANICAS.map(m => {
                                    const activa = m.tipo === tipoSeleccionado
                                    return (
                                        <button key={m.tipo} type="button" className="juegos-mec" aria-pressed={activa} title={m.desc} onClick={() => setTipoSeleccionado(m.tipo)}>
                                            <span className="juegos-mec-img"><MiniEscena tipo={m.tipo} tema={configuradas[m.tipo]?.theme ?? 'clasico'} /></span>
                                            <span className="juegos-mec-n">{m.label}</span>
                                            {configuradas[m.tipo]?.isActive && <span className="juegos-mec-a">Activo</span>}
                                        </button>
                                    )
                                })}
                            </div>
                        </Card>

                        {!JUEGOS_CON_DISENO_PROPIO[tipoSeleccionado] && <Card padding="md">
                            <div style={tituloSeccion}>Temática</div>
                            <div style={ayudaSeccion}>El mismo juego con otra piel. Las de temporada aparecen según la fecha.</div>
                            <GaleriaTematicas tipo={tipoSeleccionado} valor={tematica} onCambio={setTematica} />
                        </Card>}

                        <Card padding="md">
                            <div style={tituloSeccion}>Cómo aparece en la tienda</div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                                {PRESENTACIONES.map(f => (
                                    <button key={f.id} type="button" className="juegos-op" aria-pressed={presentacion === f.id} onClick={() => setPresentacion(f.id)}>{f.nombre}</button>
                                ))}
                            </div>
                        </Card>

                        {/* ── Columna principal: tabs Configuración / Reportes ── */}
                        <Card key={tipoSeleccionado} padding="md" style={{ padding: 0 }}>
                            <div role="tablist" aria-label="Secciones del juego" style={{ display: 'flex', gap: 4, padding: '0 20px', borderBottom: '1px solid var(--color-border)' }}>
                                {([['config', 'Configuración'], ['reportes', 'Reportes']] as [Tab, string][]).map(([k, l]) => {
                                    const a = tab === k
                                    return (
                                        <button
                                            key={k} onClick={() => setTab(k)} role="tab" aria-selected={a}
                                            style={{
                                                padding: '12px 4px', minHeight: 44, marginRight: 16, border: 'none', background: 'transparent',
                                                color: a ? 'var(--color-primary)' : 'var(--color-muted)', fontSize: 13.5, fontWeight: a ? 600 : 500,
                                                cursor: 'pointer', fontFamily: 'inherit', borderBottom: `2px solid ${a ? 'var(--color-primary)' : 'transparent'}`,
                                                marginBottom: -1, transition: 'color 150ms, border-color 150ms',
                                            }}
                                        >
                                            {l}
                                        </button>
                                    )
                                })}
                            </div>

                            <div style={{ padding: 20 }}>
                                {tab === 'config' && (
                                    <>
                                        <CfgField label="Nombre a mostrar (opcional)" value={nombre} onChange={setNombre} placeholder={MECANICAS.find(m => m.tipo === tipoSeleccionado)?.label} />
                                        <div className="juegos-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                                            <CfgField label="% de descuento por acierto" value={porcentajeAcierto} onChange={setPorcentajeAcierto} placeholder="1" />
                                            <CfgField label="Techo máximo de descuento" value={techo} onChange={setTecho} placeholder="15" />
                                        </div>
                                        <div className="juegos-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                                            <CfgField label="Tiempo por tiro (segundos)" value={tiempoLimite} onChange={setTiempoLimite} placeholder="4" />
                                            <CfgField label="Intentos (tiros en total)" value={intentos} onChange={setIntentos} placeholder="5" />
                                        </div>

                                        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', margin: '4px 0 2px' }}>
                                            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>Vigencia (opcional)</div>
                                            {(desde || hasta) && (
                                                <button type="button" onClick={() => { setDesde(''); setHasta('') }} style={quitarVigenciaBtn}>
                                                    <X size={11} strokeWidth={2.5} /> Quitar vigencia
                                                </button>
                                            )}
                                        </div>
                                        <div style={{ fontSize: 11.5, color: 'var(--color-muted)', marginBottom: 10 }}>
                                            Dejalo vacío para manejarlo solo con el toggle de abajo. Cargar fechas nuevas — o volver a activar el juego — cuenta como un relanzamiento: a quien ya le apareció el aviso y lo cerró, le vuelve a aparecer.
                                        </div>
                                        <div style={{ marginBottom: 6 }}>
                                            <RangoFechasPicker
                                                fechaInicio={desde}
                                                fechaFin={hasta}
                                                onChangeInicio={setDesde}
                                                onChangeFin={setHasta}
                                                error={!vigenciaValida ? 'Cargá las dos fechas, con "hasta" posterior a "desde"' : undefined}
                                            />
                                        </div>
                                        {estado && <div style={{ fontSize: 12, fontWeight: 500, color: estado.color, margin: '0 0 14px' }}>{estado.texto}</div>}

                                        {!valoresValidos && (porcentajeAcierto.trim() !== '' || techo.trim() !== '' || tiempoLimite.trim() !== '' || intentos.trim() !== '') && (
                                            <div style={{ fontSize: 12, color: 'var(--color-error)', margin: '-6px 0 14px' }}>
                                                El techo no puede ser menor que el % por acierto, el tiempo tiene que ser un entero de 1 a 30 segundos, y los intentos un entero de 1 a 20.
                                            </div>
                                        )}
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '4px 0 18px' }}>
                                            <Toggle on={activo} onChange={setActivo} />
                                            <div>
                                                <div style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--color-text)' }}>Juego activo</div>
                                                <div style={{ fontSize: 11.5, color: 'var(--color-muted)' }}>Con esto prendido, cualquiera que entre a tu tienda puede jugar y ganar el descuento.</div>
                                            </div>
                                        </div>
                                        <DirtyHint show={hayCambios} />
                                        <div className="av-guardar" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                            <Button variant="primary" loading={guardando} disabled={!valoresValidos || !hayCambios} onClick={guardar}>Guardar</Button>
                                            <Button variant="secondary" loading={relanzando} disabled={!configuradas[tipoSeleccionado]} onClick={relanzar}>
                                                <RotateCcw size={13} strokeWidth={2} style={{ marginRight: 6 }} />
                                                Relanzar
                                            </Button>
                                            <InfoTooltip texto="Empieza una campaña nueva: el aviso le vuelve a aparecer a todo el mundo, incluso a quien ya lo cerró, perdió o ganó esta ronda. No cambia nada más de la configuración." />
                                        </div>
                                    </>
                                )}

                                {tab === 'reportes' && (
                                    <>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                                            <BarChart3 size={15} strokeWidth={1.8} color="var(--color-muted)" />
                                            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>Métricas</div>
                                        </div>
                                        <div style={{ fontSize: 11.5, color: 'var(--color-muted)', marginBottom: 14 }}>
                                            Contadas desde que alguien toca &ldquo;Jugar&rdquo; — no incluye a quien vio el aviso y lo cerró sin jugar (eso pasa en el navegador del visitante, nunca llega hasta acá).
                                        </div>
                                        {metricas === null ? (
                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 10, marginBottom: 24 }}>
                                                {[1, 2, 3, 4].map(i => <SkeletonText key={i} width="100%" height={54} delay={i * 50} />)}
                                            </div>
                                        ) : (
                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 10, marginBottom: 24 }}>
                                                <MetricaTile label="Jugaron" valor={metricas.jugaron} />
                                                <MetricaTile label="No terminaron" valor={metricas.abandonaron} />
                                                <MetricaTile label="Ganaron" valor={metricas.ganaron} color="var(--color-success)" />
                                                <MetricaTile label="Perdieron" valor={metricas.perdieron} />
                                                <MetricaTile label="Reclamaron el premio" valor={metricas.reclamaron} color="var(--color-success)" />
                                            </div>
                                        )}

                                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                                            <Award size={15} strokeWidth={1.8} color="var(--color-muted)" />
                                            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)' }}>Ganadores</div>
                                        </div>
                                        <div style={{ fontSize: 11.5, color: 'var(--color-muted)', marginBottom: 14 }}>
                                            Quién ganó esta mecánica y si ya reclamó el descuento.
                                        </div>
                                        {ganadores === null ? (
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                                <SkeletonText width="100%" height={32} />
                                                <SkeletonText width="100%" height={32} delay={60} />
                                            </div>
                                        ) : ganadores.length === 0 ? (
                                            <div style={{ fontSize: 12.5, color: 'var(--color-subtle)', padding: '8px 0' }}>Todavía nadie ganó esta mecánica.</div>
                                        ) : (
                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                {ganadores.map((g, i) => (
                                                    <div key={g.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderTop: i > 0 ? '1px solid var(--color-border)' : 'none' }}>
                                                        <div style={{ flex: 1, minWidth: 0 }}>
                                                            <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                {g.cliente ?? 'Todavía sin reclamar'}
                                                            </div>
                                                            <div style={{ fontSize: 11, color: 'var(--color-subtle)', marginTop: 1 }}>
                                                                {new Date(g.fecha).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })}
                                                                {g.email ? ` · ${g.email}` : ''}
                                                                {g.code ? ` · ${g.code}` : ''}
                                                            </div>
                                                        </div>
                                                        <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-success)', fontFamily: '"Geist Mono", monospace', flexShrink: 0 }}>
                                                            {g.discountPercent}%
                                                        </div>
                                                        <span style={{
                                                            fontSize: 10, fontWeight: 700, borderRadius: 999, padding: '2px 8px', flexShrink: 0,
                                                            color: g.status === 'CLAIMED' ? 'var(--color-success)' : 'var(--color-warning)',
                                                            background: g.status === 'CLAIMED' ? 'var(--color-success-bg)' : 'var(--color-warning-bg)',
                                                        }}>
                                                            {g.status === 'CLAIMED' ? 'Reclamado' : 'Sin reclamar'}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </Card>

                    </div>

                    {/* ── Vista previa jugable y resumen ── */}
                    <div className="juegos-der" style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
                        <VistaPreviaJuego
                            tipo={tipoSeleccionado}
                            tema={tematica}
                            presentacion={presentacion}
                            titulo={nombre.trim() || TEMAS[tipoSeleccionado]?.titulo || 'Juego con premio'}
                            prueba={configPrueba}
                        />
                        {/* ── Sidebar: resumen de la mecánica seleccionada ── */}
                        <Card padding="md">
                            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', marginBottom: 12 }}>Resumen</div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                                <span style={{ fontSize: 12.5, color: 'var(--color-muted)' }}>Estado</span>
                                <span style={{
                                    fontSize: 10.5, fontWeight: 700, borderRadius: 999, padding: '2px 9px',
                                    color: activo ? 'var(--color-success)' : 'var(--color-muted)',
                                    background: activo ? 'var(--color-success-bg)' : 'var(--color-surface-alt)',
                                }}>
                                    {activo ? 'Activo' : 'Inactivo'}
                                </span>
                            </div>
                            {estado ? (
                                <div style={{ fontSize: 12, fontWeight: 500, color: estado.color, marginBottom: 10, lineHeight: 1.5 }}>{estado.texto}</div>
                            ) : (
                                <div style={{ fontSize: 12, color: 'var(--color-subtle)', marginBottom: 10 }}>Sin límite de fechas.</div>
                            )}
                            <div style={{ fontSize: 12, color: 'var(--color-muted)', marginBottom: 14 }}>
                                {ganadores === null ? '-' : ganadores.length === 0 ? 'Todavía nadie ganó.' : `${ganadores.length} ${ganadores.length === 1 ? 'ganador' : 'ganadores'} en total.`}
                            </div>
                            {tiendaUrl && (
                                <a href={tiendaUrl} target="_blank" rel="noreferrer" style={linkVerJuego}>
                                    Ver en tu tienda <ArrowUpRight size={13} strokeWidth={2.2} />
                                </a>
                            )}
                        </Card>
                    </div>
                </div>
            )}

            {toast && (
                <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 9000 }}>
                    <Toast variant={toastEsError(toast) ? 'error' : 'success'} title={toast} onClose={() => setToast(null)} />
                </div>
            )}
        </div>
    )
}

// Indicador de en qué momento de la vigencia está el juego, calculado del
// lado del cliente sobre los valores del form (no hace falta el backend
// para saber si "ya empezó" o "ya venció").
function estadoVigencia(desde: string, hasta: string): { texto: string; color: string } | null {
    if (!desde || !hasta) return null
    // Hoy en hora local: con toISOString (UTC), después de las 21 h ya era mañana.
    const hoy = hoyISO()
    const fmt = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })
    if (hoy < desde) return { texto: `Todavía no empezó, arranca el ${fmt(desde)}`, color: 'var(--color-warning)' }
    if (hoy > hasta) return { texto: `Venció el ${fmt(hasta)}`, color: 'var(--color-error)' }
    return { texto: `Vigente hasta el ${fmt(hasta)}`, color: 'var(--color-success)' }
}

// Ícono chico con una descripción que se abre al pasar el mouse (desktop) o
// al tocarlo (mobile — un botón nativo puede no quedar "focuseado" al tocar
// en algunos navegadores, así que no alcanza con hover/focus por CSS solo;
// el click de toggle cubre eso). Separado del botón de acción a propósito
// (Relanzar, al lado) para que tocar la explicación nunca dispare la acción
// por error.
function InfoTooltip({ texto }: { texto: string }) {
    const [abierto, setAbierto] = useState(false)
    return (
        <span style={{ position: 'relative', display: 'inline-flex' }}>
            <button
                type="button"
                onClick={() => setAbierto(a => !a)}
                onMouseEnter={() => setAbierto(true)}
                onMouseLeave={() => setAbierto(false)}
                aria-label="Qué hace el botón Relanzar"
                style={{
                    width: 18, height: 18, borderRadius: '50%', border: '1px solid var(--color-border)',
                    background: 'var(--color-surface-alt)', color: 'var(--color-muted)', display: 'grid', placeItems: 'center',
                    cursor: 'pointer', padding: 0, fontFamily: 'inherit', flexShrink: 0,
                }}
            >
                <Info size={11} strokeWidth={2.2} />
            </button>
            {abierto && (
                <div role="tooltip" style={{
                    position: 'absolute', bottom: 'calc(100% + 8px)', left: '50%', transform: 'translateX(-50%)',
                    width: 230, padding: '9px 11px', borderRadius: 8, background: 'var(--color-text)', color: 'var(--color-bg)',
                    fontSize: 11.5, lineHeight: 1.55, boxShadow: '0 10px 24px rgba(0,0,0,0.2)', zIndex: 20,
                }}>
                    {texto}
                    <span style={{
                        position: 'absolute', top: '100%', left: '50%', transform: 'translateX(-50%)',
                        width: 0, height: 0, borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderTop: '5px solid var(--color-text)',
                    }} />
                </div>
            )}
        </span>
    )
}

// Tile chico de KPI — pestaña Reportes, arriba de la lista de ganadores.
function MetricaTile({ label, valor, color = 'var(--color-text)' }: { label: string; valor: number; color?: string }) {
    return (
        <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
            <div style={{ fontSize: 20, fontWeight: 800, color, fontFamily: '"Geist Mono", monospace', letterSpacing: '-0.02em' }}>{valor}</div>
            <div style={{ fontSize: 11, color: 'var(--color-muted)', marginTop: 2 }}>{label}</div>
        </div>
    )
}

// Mismo aviso que ya usa Configuración (ConfigGeneral.tsx#DirtyHint): punto
// naranja + "Tenés cambios sin guardar", pegado al botón que lo resuelve.
function DirtyHint({ show }: { show: boolean }) {
    if (!show) return null
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 500, color: 'var(--color-warning)', marginBottom: 10 }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#F59E0B', flexShrink: 0 }} />
            Tenés cambios sin guardar
        </div>
    )
}

const pageWrap: React.CSSProperties = { padding: '24px 32px 64px', maxWidth: 1400, width: '100%', margin: '0 auto', boxSizing: 'border-box' }
const tituloSeccion: React.CSSProperties = { fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }
const ayudaSeccion: React.CSSProperties = { fontSize: 12.5, color: 'var(--color-muted)', margin: '1px 0 12px' }
const linkVerJuego: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 600,
    color: 'var(--color-primary)', textDecoration: 'none',
}
const quitarVigenciaBtn: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', padding: 0,
    fontSize: 11.5, fontWeight: 500, color: 'var(--color-muted)', cursor: 'pointer', fontFamily: 'inherit',
}
