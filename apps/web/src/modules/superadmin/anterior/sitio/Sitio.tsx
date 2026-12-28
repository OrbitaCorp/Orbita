// Superadmin → Sitio web: el editor de orbita.site.
//
// Lo que las tiendas tienen en Configuración → Apariencia, para el sitio de
// Órbita: se editan los textos y la ambientación con la página real al lado, y
// se publica sin desplegar. Cuatro vistas:
//
//  · Diseño: la temática (colores, efecto, anuncio) y el contenido de siempre
//    (hero, secciones, preguntas, SEO), con vista previa en vivo. Se guarda como
//    borrador o se publica.
//  · Plantillas: las temáticas de fábrica (una por fecha del año) y las propias.
//  · Calendario: lo programado y las fechas que vienen. Una temática programada
//    se pone y se saca sola.
//  · Historial: cada publicación, para volver atrás.
//
// Este archivo junta todo: pide los datos, guarda, y decide qué modal está
// abierto. Las reglas (qué cambió, cómo se escribe un campo) viven en estado.ts
// y el esquema de lo que se guarda, en lib/sitio.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/router'
import { CalendarDays, ExternalLink, History, LayoutTemplate, Paintbrush, Save, Send, Undo2 } from 'lucide-react'
import { PlatformApiError, platformApi, type SitioEstado, type SitioVersionResumen } from '@/lib/platform/api'
import { diaEnArgentina, diaEnPalabras, diasDe, proximasFechas, ventanaDe, type FechaImportante } from '@/lib/sitio/fechas'
import { mismoGuardado, normalizarGuardado, resolverContenido } from '@/lib/sitio/normalizar'
import type { ObjetivoPrevia } from '@/lib/sitio/previa'
import { TEMATICA_ORIGINAL, tematicaDeFabrica } from '@/lib/sitio/tematicas'
import type { ContenidoGuardado, SitioGuardado, Tematica } from '@/lib/sitio/tipos'
import { ConfirmModal, ErrorBox, Field, Loader, ModalShell, PageHeader, Pill, btnGhost, btnPrimary, dateTime, inputStyle, useFetch } from '../ui'
import { VistaCalendario, type ProgramacionLista } from './Calendario'
import { EditorDeTematica, type TematicaEnEdicion } from './EditorDeTematica'
import { FormContenido } from './FormContenido'
import { FormTematica } from './FormTematica'
import { VistaHistorial } from './Historial'
import { VistaPlantillas, type PlantillaGuardada } from './Plantillas'
import { VistaPrevia, type FocoDePrevia } from './VistaPrevia'
import { IconoTematica, MuestraTematica } from './piezas'
import { borrarPendiente, conTematica, guardarPendiente, iconoDe, leerPendiente, resumenDeCambios, situacion, tematicaGuardada } from '@/modules/superadmin/sitio/estado'

type Vista = 'diseno' | 'plantillas' | 'calendario' | 'historial'
const VISTAS: { id: Vista; nombre: string; Icono: typeof Paintbrush }[] = [
    { id: 'diseno', nombre: 'Diseño', Icono: Paintbrush },
    { id: 'plantillas', nombre: 'Plantillas', Icono: LayoutTemplate },
    { id: 'calendario', nombre: 'Calendario', Icono: CalendarDays },
    { id: 'historial', nombre: 'Historial', Icono: History },
]
const esVista = (v: unknown): v is Vista => typeof v === 'string' && VISTAS.some(x => x.id === v)

const mensajeDe = (e: unknown, porDefecto: string) => (e instanceof Error && e.message && !e.message.startsWith('Platform API') ? e.message : porDefecto)

type Confirmacion =
    | { tipo: 'descartar' }
    | { tipo: 'borrarPlantilla'; plantilla: PlantillaGuardada }
    | { tipo: 'borrarProgramacion'; programacion: ProgramacionLista }

export function TabSitio({ puedeEditar }: { puedeEditar: boolean }) {
    const router = useRouter()
    const vista: Vista = esVista(router.query.vista) ? router.query.vista : 'diseno'
    const irA = (v: Vista) => void router.push(`/superadmin?seccion=sitio${v === 'diseno' ? '' : `&vista=${v}`}`, undefined, { shallow: true })

    // ── Lo que hay en la API ─────────────────────────────────────────────────
    const [estado, setEstado] = useState<SitioEstado | null>(null)
    const [falla, setFalla] = useState<{ status: number } | null>(null)
    const [enPantalla, setEnPantalla] = useState<SitioGuardado | null>(null)
    const [recuperado, setRecuperado] = useState(false)
    const [listas, setListas] = useState(0)
    const [publicaciones, setPublicaciones] = useState(0)
    const plantillasQ = useFetch(() => platformApi.sitioPlantillas(), [listas])
    const programacionesQ = useFetch(() => platformApi.sitioProgramaciones(), [listas])
    const versionesQ = useFetch(() => platformApi.sitioVersiones(), [publicaciones])

    // Deja en pantalla lo que dice el servidor. `recuperar` solo vale al entrar:
    // si en esta pestaña quedó algo a medio escribir sobre esta misma versión,
    // se trae de vuelta en vez de perderlo por haber cambiado de sección.
    const adoptar = useCallback((e: SitioEstado, recuperar: boolean) => {
        const guardado = e.borrador ? normalizarGuardado(e.borrador) : normalizarGuardado(e.publicado)
        const pendiente = recuperar ? leerPendiente(e.version) : null
        const hayPendiente = pendiente !== null && !mismoGuardado(normalizarGuardado(pendiente), guardado)
        setEstado(e)
        setEnPantalla(hayPendiente ? pendiente : guardado)
        setRecuperado(hayPendiente)
        if (!hayPendiente) borrarPendiente()
    }, [])

    // Se pide al entrar y cada vez que sube `intento` (Reintentar, o "Ver lo
    // último" después de un choque con lo que guardó otra persona).
    const [intento, setIntento] = useState(0)
    const cargar = () => { setFalla(null); setIntento(n => n + 1) }
    useEffect(() => {
        let vivo = true
        platformApi.sitio()
            .then(e => { if (vivo) adoptar(e, true) })
            .catch((e: unknown) => { if (vivo) setFalla({ status: e instanceof PlatformApiError ? e.status : 0 }) })
        return () => { vivo = false }
    }, [adoptar, intento])

    const publicado = useMemo(() => normalizarGuardado(estado?.publicado ?? null), [estado])
    const borradorGuardado = useMemo(() => (estado?.borrador ? normalizarGuardado(estado.borrador) : null), [estado])
    const sit = useMemo(() => (enPantalla ? situacion(enPantalla, publicado, borradorGuardado) : { sinGuardar: false, sinPublicar: false }), [enPantalla, publicado, borradorGuardado])

    // Lo que no se guardó queda en la pestaña, por si se cambia de sección.
    useEffect(() => {
        if (!estado || !enPantalla) return
        if (!sit.sinGuardar) { borrarPendiente(); return }
        const reloj = setTimeout(() => guardarPendiente(estado.version, enPantalla), 300)
        return () => clearTimeout(reloj)
    }, [estado, enPantalla, sit.sinGuardar])

    // Y si se cierra la pestaña con cambios sin guardar, el navegador avisa.
    useEffect(() => {
        if (!sit.sinGuardar) return
        const avisar = (e: BeforeUnloadEvent) => { e.preventDefault() }
        window.addEventListener('beforeunload', avisar)
        return () => window.removeEventListener('beforeunload', avisar)
    }, [sit.sinGuardar])

    // ── Lo que se ve y se abre ───────────────────────────────────────────────
    const [abierta, setAbierta] = useState<string | null>(null)
    const [foco, setFoco] = useState<FocoDePrevia | null>(null)
    const pedirFoco = useCallback((objetivo: ObjetivoPrevia) => setFoco(f => ({ objetivo, n: (f?.n ?? 0) + 1 })), [])
    const [aviso, setAviso] = useState<string | null>(null)
    const [error, setError] = useState<{ texto: string; conflicto: boolean } | null>(null)
    const [ocupado, setOcupado] = useState<'borrador' | 'publicar' | null>(null)
    const [publicando, setPublicando] = useState(false)
    const [nota, setNota] = useState('')
    const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(null)
    const [enEdicion, setEnEdicion] = useState<TematicaEnEdicion | null>(null)
    const [restaurando, setRestaurando] = useState<string | null>(null)
    const [hoy] = useState(() => diaEnArgentina(new Date()))

    useEffect(() => {
        if (!aviso) return
        const reloj = setTimeout(() => setAviso(null), 5200)
        return () => clearTimeout(reloj)
    }, [aviso])

    const plantillas = useMemo<PlantillaGuardada[] | null>(
        () => plantillasQ.data?.map(p => ({ id: p.id, nombre: p.nombre, descripcion: p.descripcion, tematica: tematicaGuardada(p.tematica), autor: p.autor, updatedAt: p.updatedAt })) ?? null,
        [plantillasQ.data],
    )
    const programaciones = useMemo<ProgramacionLista[] | null>(
        () => programacionesQ.data?.map(p => ({ id: p.id, nombre: p.nombre, tematica: tematicaGuardada(p.tematica), ...diasDe(p), activa: p.activa, estado: p.estado, autor: p.autor })) ?? null,
        [programacionesQ.data],
    )
    const vigente = useMemo(() => programaciones?.find(p => p.id === estado?.programacionVigente?.id) ?? null, [programaciones, estado])
    // Lo que el visitante ve HOY: el contenido publicado con la temática programada, si hay una en curso.
    const enElSitioHoy = useMemo<SitioGuardado>(() => (vigente ? { ...publicado, tematica: vigente.tematica } : publicado), [publicado, vigente])
    const plantillasParaPartir = useMemo(() => (plantillas ?? []).map(p => ({ id: p.id, nombre: p.nombre, tematica: p.tematica })), [plantillas])

    // ── Guardar, publicar, descartar ─────────────────────────────────────────
    const alFallar = (e: unknown, porDefecto: string) => {
        const conflicto = e instanceof PlatformApiError && e.status === 409
        setError({ texto: mensajeDe(e, porDefecto), conflicto })
    }

    const guardarBorrador = async () => {
        if (!estado || !enPantalla || ocupado) return
        setOcupado('borrador'); setError(null)
        try {
            adoptar(await platformApi.sitioGuardarBorrador(normalizarGuardado(enPantalla), estado.version), false)
            setAviso('Borrador guardado. Todavía no se ve en el sitio.')
        } catch (e) {
            alFallar(e, 'No se pudo guardar el borrador.')
        } finally {
            setOcupado(null)
        }
    }

    const publicar = async () => {
        if (!estado || !enPantalla || ocupado) return
        setOcupado('publicar'); setError(null)
        try {
            adoptar(await platformApi.sitioPublicar(normalizarGuardado(enPantalla), estado.version, nota.trim()), false)
            setPublicando(false); setNota('')
            setPublicaciones(n => n + 1)
            setAviso('Publicado. En orbita.site se ve en menos de un minuto.')
        } catch (e) {
            setPublicando(false)
            alFallar(e, 'No se pudo publicar.')
        } finally {
            setOcupado(null)
        }
    }

    const descartar = async () => {
        if (!estado) return
        // Con un borrador guardado hay que borrarlo en la API; si los cambios
        // estaban solo en pantalla, alcanza con volver a lo publicado.
        if (estado.borrador) adoptar(await platformApi.sitioDescartarBorrador(estado.version), false)
        else { setEnPantalla(publicado); setRecuperado(false); borrarPendiente() }
        setConfirmacion(null); setError(null)
        setAviso('Listo: el editor volvió a lo publicado.')
    }

    // ── Temáticas, plantillas y programaciones ───────────────────────────────
    const cambiarTematica = (t: Tematica) => setEnPantalla(s => (s ? { ...s, tematica: t } : s))
    const cambiarContenido = (c: ContenidoGuardado) => setEnPantalla(s => (s ? { ...s, contenido: c } : s))

    const usar = (t: Tematica) => {
        setEnPantalla(s => (s ? conTematica(s, t) : s))
        setAbierta(null)
        pedirFoco('inicio')
        irA('diseno')
        setAviso(`«${t.nombre}» quedó cargada en el editor. Revisala y tocá Publicar.`)
    }

    const anio = hoy.slice(0, 4)
    const programar = (t: Tematica, nombre: string) => {
        // Si esa temática es la de una fecha que viene, se ofrecen sus días.
        const fecha = proximasFechas(hoy, 20).find(f => f.tematica === t.base)
        setEnEdicion({
            tipo: 'programacion', id: null, tematica: t,
            nombre: `${nombre} ${fecha?.hasta?.slice(0, 4) ?? anio}`.slice(0, 60),
            desde: fecha?.desde && fecha.desde >= hoy ? fecha.desde : fecha?.desde ? hoy : '',
            hasta: fecha?.hasta ?? '',
            activa: true,
        })
    }

    const programarFecha = (f: FechaImportante) => {
        const t = tematicaDeFabrica(f.tematica)?.tematica ?? TEMATICA_ORIGINAL
        setEnEdicion({
            tipo: 'programacion', id: null, tematica: t,
            nombre: `${f.nombre} ${f.hasta?.slice(0, 4) ?? anio}`,
            // Una ventana que ya empezó arranca hoy: no se programa hacia atrás.
            desde: f.desde ? (f.desde >= hoy ? f.desde : hoy) : '',
            hasta: f.hasta ?? '',
            activa: true,
            nota: f.nota,
        })
    }

    // Tras tocar una programación cambia qué se ve hoy: se vuelve a pedir el
    // estado SIN pisar lo que hay en el editor.
    const refrescarEstado = async () => {
        try {
            const e = await platformApi.sitio()
            setEstado(actual => (actual && actual.version === e.version ? { ...actual, programacionVigente: e.programacionVigente } : actual))
        } catch { /* se ve en la próxima carga */ }
    }

    const alternarProgramacion = async (p: ProgramacionLista) => {
        setError(null)
        try {
            await platformApi.sitioEditarProgramacion(p.id, { nombre: p.nombre, tematica: p.tematica, ...ventanaDe(p.desde, p.hasta), activa: !p.activa })
            setListas(n => n + 1)
            void refrescarEstado()
            setAviso(p.activa ? `«${p.nombre}» quedó apagada.` : `«${p.nombre}» quedó prendida.`)
        } catch (e) {
            alFallar(e, 'No se pudo cambiar la programación.')
        }
    }

    const confirmar = async () => {
        if (!confirmacion) return
        if (confirmacion.tipo === 'descartar') { await descartar(); return }
        if (confirmacion.tipo === 'borrarPlantilla') {
            await platformApi.sitioBorrarPlantilla(confirmacion.plantilla.id)
            setAviso(`Se borró la plantilla «${confirmacion.plantilla.nombre}».`)
        } else {
            await platformApi.sitioBorrarProgramacion(confirmacion.programacion.id)
            setAviso(`Se borró la programación «${confirmacion.programacion.nombre}».`)
            void refrescarEstado()
        }
        setListas(n => n + 1)
        setConfirmacion(null)
    }

    const restaurar = async (v: SitioVersionResumen) => {
        setRestaurando(v.id); setError(null)
        try {
            const detalle = await platformApi.sitioVersion(v.id)
            setEnPantalla(normalizarGuardado(detalle.config))
            setAbierta(null)
            irA('diseno')
            setAviso(`Cargaste la publicación #${v.numero} en el editor. Revisala y tocá Publicar para volver a ella.`)
        } catch (e) {
            alFallar(e, 'No se pudo traer esa versión.')
        } finally {
            setRestaurando(null)
        }
    }

    // ── Dibujo ───────────────────────────────────────────────────────────────
    const encabezado = (
        <PageHeader
            title="Sitio web"
            subtitle="Editá orbita.site sin desplegar: los textos, las secciones y la temática de cada fecha. Lo que publicás se ve en menos de un minuto."
            action={
                <a href="/" target="_blank" rel="noopener noreferrer" className="ds-hover" style={{ ...btnGhost, textDecoration: 'none' }}>
                    Ver el sitio <ExternalLink size={14} aria-hidden="true" />
                </a>
            }
        />
    )

    if (falla) {
        return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                {encabezado}
                <ErrorBox
                    msg={falla.status === 404
                        ? 'La API que está corriendo todavía no tiene esta sección: es más vieja que el panel. Cuando se despliegue, aparece sola. Mientras tanto el sitio se ve como siempre.'
                        : 'No se pudo cargar el sitio. Puede ser un corte momentáneo.'}
                    action={<button type="button" onClick={cargar} className="ds-hover" style={{ ...btnGhost, height: 34 }}>Reintentar</button>}
                />
            </div>
        )
    }
    if (!estado || !enPantalla) return <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>{encabezado}<Loader /></div>

    const cambios = resumenDeCambios(enPantalla, publicado)
    const tematicaCambia = !mismoGuardado({ ...publicado, contenido: {} }, { ...normalizarGuardado(enPantalla), contenido: {} })
    const vivas = programaciones?.filter(p => p.estado === 'en_curso' || p.estado === 'programada').length ?? 0
    const heroDelContenido = resolverContenido(enPantalla.contenido).hero
    const t = enPantalla.tematica

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <style>{`
                .sitio-vistas { display: flex; gap: 4px; padding: 4px; border-radius: 12px; background: var(--color-bg); border: 1px solid var(--color-border); overflow-x: auto; scrollbar-width: none; }
                .sitio-vistas::-webkit-scrollbar { display: none; }
                /* La barra de guardado queda pegada arriba mientras se edita. Su franja
                   tiene el color de la página: lo que pasa por debajo no se asoma por el
                   margen ni por las esquinas redondeadas. Los márgenes negativos
                   compensan el relleno, así el espaciado del resto no cambia. */
                .sitio-barra-fondo { position: sticky; top: 0; z-index: 20; margin: -10px 0; padding: 10px 0; background: var(--color-surface); }
                .sitio-diseno { display: grid; grid-template-columns: minmax(340px, 410px) minmax(0, 1fr); gap: 18px; align-items: start; }
                .sitio-previa { position: sticky; top: 92px; }
                /* minmax(0, 1fr) y no 1fr: con 1fr la columna crece hasta el ancho mínimo
                   de lo que tiene adentro, y el iframe de la vista previa mide 1280 px
                   (se achica con transform, que no cuenta para el layout). En un celular
                   la página entera quedaba de 1300 px de ancho. */
                @media (max-width: 1080px) {
                    .sitio-diseno { grid-template-columns: minmax(0, 1fr); }
                    .sitio-previa { position: static; }
                }
                @media (max-width: 768px) { .sitio-barra-fondo { top: 64px; } }
                @keyframes sitioAviso { from { opacity: 0; transform: translate(-50%, 8px); } to { opacity: 1; transform: translate(-50%, 0); } }
                @media (prefers-reduced-motion: reduce) { .sitio-aviso { animation: none !important; } }
            `}</style>

            {encabezado}

            {/* Qué se ve hoy. Con una programación en curso, la temática publicada NO es la que se ve. */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 13, color: 'var(--color-muted)' }}>
                <span>
                    {estado.publicadoAt
                        ? <>Última publicación: <strong style={{ color: 'var(--color-body)', fontWeight: 600 }}>{dateTime(estado.publicadoAt)}</strong>{estado.publicadoPor ? `, por ${estado.publicadoPor}` : ''}.</>
                        : 'Todavía no se publicó nada desde acá: el sitio se ve como viene de fábrica.'}
                </span>
                {vigente && <Pill text={`Hoy se ve «${vigente.nombre}», hasta el ${diaEnPalabras(vigente.hasta)}`} tone="green" />}
                {!puedeEditar && <Pill text="Solo lectura: publicar es de un superadmin" tone="gray" />}
            </div>

            <nav className="sitio-vistas" role="tablist" aria-label="Partes del sitio">
                {VISTAS.map(v => {
                    const activa = v.id === vista
                    const cuenta = v.id === 'plantillas' ? plantillas?.length : v.id === 'calendario' ? vivas : undefined
                    return (
                        <button
                            key={v.id} type="button" role="tab" aria-selected={activa}
                            onClick={() => irA(v.id)}
                            className="ds-hover"
                            style={{
                                height: 38, padding: '0 14px', borderRadius: 9, border: 'none', fontFamily: 'inherit', fontSize: 13, whiteSpace: 'nowrap', flexShrink: 0,
                                display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: activa ? 600 : 500,
                                background: activa ? 'var(--color-primary-bg)' : 'transparent', color: activa ? 'var(--color-primary)' : 'var(--color-body)',
                            }}
                        >
                            <v.Icono size={15} strokeWidth={1.7} aria-hidden="true" />
                            {v.nombre}
                            {cuenta !== undefined && cuenta > 0 && (
                                <span style={{ minWidth: 18, height: 18, padding: '0 5px', borderRadius: 999, display: 'inline-grid', placeItems: 'center', fontSize: 11, fontWeight: 700, fontFamily: '"Geist Mono", monospace', background: activa ? 'var(--color-primary)' : 'var(--color-surface-alt)', color: activa ? 'var(--color-on-primary)' : 'var(--color-muted)' }}>{cuenta}</span>
                            )}
                        </button>
                    )
                })}
            </nav>

            {error && (
                <ErrorBox
                    msg={error.texto}
                    action={error.conflicto
                        ? <button type="button" onClick={() => { setError(null); borrarPendiente(); cargar() }} className="ds-hover" style={{ ...btnGhost, height: 34 }}>Ver lo último (se pierden mis cambios)</button>
                        : <button type="button" onClick={() => setError(null)} className="ds-hover" style={{ ...btnGhost, height: 34 }}>Entendido</button>}
                />
            )}

            {vista === 'diseno' && (
                <>
                    {/* La barra de guardado: siempre a la vista mientras se edita. */}
                    <div className="sitio-barra-fondo">
                    <div className="sitio-barra" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 14px', borderRadius: 14, background: 'var(--color-bg)', border: `1px solid ${sit.sinPublicar ? 'var(--color-primary)' : 'var(--color-border)'}`, boxShadow: sit.sinPublicar ? '0 8px 24px rgba(15,23,42,0.10)' : 'var(--shadow-card)' }}>
                        <div style={{ flex: 1, minWidth: 220, fontSize: 13, lineHeight: 1.45 }} aria-live="polite">
                            <div style={{ fontWeight: 600, color: 'var(--color-text)' }}>
                                {!sit.sinPublicar ? 'El editor está igual que lo publicado'
                                    : sit.sinGuardar ? 'Tenés cambios sin guardar'
                                        : 'Hay un borrador guardado, sin publicar'}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                                {recuperado ? 'Recuperamos lo que habías dejado a medio escribir en esta pestaña.'
                                    : sit.sinPublicar && !sit.sinGuardar && estado.borradorAt ? `Guardado el ${dateTime(estado.borradorAt)}${estado.borradorPor ? ` por ${estado.borradorPor}` : ''}.`
                                        : sit.sinPublicar ? 'La vista previa los muestra. El sitio no cambia hasta que publiques.'
                                            : 'Cambiá algo y lo ves al lado antes de publicarlo.'}
                            </div>
                        </div>
                        {puedeEditar && (
                            <>
                                <button type="button" onClick={() => setConfirmacion({ tipo: 'descartar' })} disabled={!sit.sinPublicar || !!ocupado} className="ds-hover" style={{ ...btnGhost, opacity: !sit.sinPublicar || ocupado ? 0.5 : 1 }}>
                                    <Undo2 size={15} aria-hidden="true" /> Descartar
                                </button>
                                <button type="button" onClick={() => void guardarBorrador()} disabled={!sit.sinGuardar || !!ocupado} className="ds-hover" style={{ ...btnGhost, opacity: !sit.sinGuardar || ocupado ? 0.5 : 1 }}>
                                    <Save size={15} aria-hidden="true" /> {ocupado === 'borrador' ? 'Guardando…' : 'Guardar borrador'}
                                </button>
                                <button type="button" onClick={() => setPublicando(true)} disabled={!sit.sinPublicar || !!ocupado} className="ds-hover" style={{ ...btnPrimary, opacity: !sit.sinPublicar || ocupado ? 0.5 : 1 }}>
                                    <Send size={15} aria-hidden="true" /> Publicar
                                </button>
                            </>
                        )}
                    </div>
                    </div>

                    <div className="sitio-diseno">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
                            <h3 style={{ margin: '4px 0 0', fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--color-subtle)' }}>Temática</h3>
                            <section style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 14, padding: 12, display: 'flex', flexDirection: 'column', gap: 12, boxShadow: 'var(--shadow-card)' }}>
                                <MuestraTematica tematica={t} alto={92} />
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                    <span style={{ width: 34, height: 34, borderRadius: 10, flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--color-surface)', color: 'var(--color-body)' }}>
                                        <IconoTematica clave={iconoDe(t)} size={17} />
                                    </span>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)' }}>{t.nombre}</div>
                                        <div style={{ fontSize: 12, color: 'var(--color-muted)', lineHeight: 1.4 }}>
                                            {vigente ? `Es la de siempre. Hoy se ve «${vigente.nombre}», que está programada.` : 'La ambientación del sitio: colores, efecto y anuncio.'}
                                        </div>
                                    </div>
                                </div>
                                {puedeEditar && (
                                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                        <button type="button" onClick={() => irA('plantillas')} className="ds-hover" style={{ ...btnGhost, height: 36, flex: '1 1 auto', whiteSpace: 'nowrap' }}>
                                            <LayoutTemplate size={15} aria-hidden="true" /> Elegir otra
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setEnEdicion({ tipo: 'plantilla', id: null, nombre: t.base === 'original' ? '' : `${t.nombre} ${anio}`.slice(0, 60), descripcion: '', tematica: t })}
                                            className="ds-hover"
                                            style={{ ...btnGhost, height: 36, flex: '1 1 auto', whiteSpace: 'nowrap' }}
                                            title="Guarda esta temática con un nombre, para usarla o programarla después."
                                        >
                                            <Save size={15} aria-hidden="true" /> Guardar como plantilla
                                        </button>
                                    </div>
                                )}
                            </section>
                            <FormTematica valor={t} onChange={cambiarTematica} abierta={abierta} onAbrir={setAbierta} soloLectura={!puedeEditar} onFoco={pedirFoco} heroDelContenido={heroDelContenido} />

                            <h3 style={{ margin: '14px 0 0', fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--color-subtle)' }}>Contenido de siempre</h3>
                            <FormContenido valor={enPantalla.contenido} onChange={cambiarContenido} abierta={abierta} onAbrir={setAbierta} soloLectura={!puedeEditar} onFoco={pedirFoco} />
                        </div>

                        <div className="sitio-previa">
                            <VistaPrevia
                                sitio={enPantalla}
                                publicado={sit.sinPublicar || vigente ? enElSitioHoy : null}
                                foco={foco}
                                alto="calc(100vh - 104px)"
                            />
                        </div>
                    </div>
                </>
            )}

            {vista === 'plantillas' && (
                <VistaPlantillas
                    guardadas={plantillas}
                    cargando={plantillasQ.loading}
                    error={plantillasQ.error}
                    baseEnUso={t.base}
                    puedeEditar={puedeEditar}
                    onUsar={usar}
                    onProgramar={programar}
                    onNueva={() => setEnEdicion({ tipo: 'plantilla', id: null, nombre: '', descripcion: '', tematica: TEMATICA_ORIGINAL })}
                    onPersonalizar={x => setEnEdicion({ tipo: 'plantilla', id: null, nombre: `${x.nombre} ${anio}`.slice(0, 60), descripcion: '', tematica: x })}
                    onEditar={p => setEnEdicion({ tipo: 'plantilla', id: p.id, nombre: p.nombre, descripcion: p.descripcion ?? '', tematica: p.tematica })}
                    onBorrar={p => setConfirmacion({ tipo: 'borrarPlantilla', plantilla: p })}
                />
            )}

            {vista === 'calendario' && (
                <VistaCalendario
                    programaciones={programaciones}
                    cargando={programacionesQ.loading}
                    error={programacionesQ.error}
                    hoy={hoy}
                    puedeEditar={puedeEditar}
                    onProgramarFecha={programarFecha}
                    onNueva={() => setEnEdicion({ tipo: 'programacion', id: null, nombre: '', desde: '', hasta: '', activa: true, tematica: t })}
                    onEditar={p => setEnEdicion({ tipo: 'programacion', id: p.id, nombre: p.nombre, desde: p.desde, hasta: p.hasta, activa: p.activa, tematica: p.tematica })}
                    onAlternar={p => void alternarProgramacion(p)}
                    onBorrar={p => setConfirmacion({ tipo: 'borrarProgramacion', programacion: p })}
                />
            )}

            {vista === 'historial' && (
                <VistaHistorial
                    versiones={versionesQ.data}
                    cargando={versionesQ.loading}
                    error={versionesQ.error}
                    puedeEditar={puedeEditar}
                    restaurando={restaurando}
                    onRestaurar={v => void restaurar(v)}
                />
            )}

            {publicando && (
                <ModalShell title="Publicar en orbita.site" onClose={() => { if (!ocupado) setPublicando(false) }} cerrarAlClickAfuera={false} ancho={500}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                        <div>
                            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text)', marginBottom: 8 }}>Qué cambia</div>
                            <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, color: 'var(--color-body)', lineHeight: 1.45 }}>
                                {cambios.map(c => <li key={c}>{c}</li>)}
                            </ul>
                        </div>
                        {vigente && tematicaCambia && (
                            <p style={{ margin: 0, padding: '10px 12px', borderRadius: 10, background: 'var(--color-warning-bg)', color: 'var(--color-warning)', fontSize: 12.5, lineHeight: 1.5 }}>
                                Hoy el sitio muestra «{vigente.nombre}», que está programada hasta el {diaEnPalabras(vigente.hasta)}. Los cambios de contenido se ven enseguida; los de temática, cuando termine esa programación.
                            </p>
                        )}
                        <Field label="Nota para el historial (opcional)" hint="Una línea para reconocer esta publicación si después hay que volver a ella.">
                            <input className="ds-field" value={nota} maxLength={200} onChange={e => setNota(e.target.value)} placeholder="Navidad: anuncio y colores" style={{ ...inputStyle, width: '100%' }} />
                        </Field>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                            <button type="button" onClick={() => setPublicando(false)} disabled={!!ocupado} className="ds-hover" style={btnGhost}>Cancelar</button>
                            <button type="button" onClick={() => void publicar()} disabled={!!ocupado} className="ds-hover" style={{ ...btnPrimary, opacity: ocupado ? 0.7 : 1 }}>
                                <Send size={15} aria-hidden="true" /> {ocupado === 'publicar' ? 'Publicando…' : 'Publicar ahora'}
                            </button>
                        </div>
                    </div>
                </ModalShell>
            )}

            {confirmacion && (
                <ConfirmModal
                    title={confirmacion.tipo === 'descartar' ? 'Descartar los cambios' : confirmacion.tipo === 'borrarPlantilla' ? 'Borrar la plantilla' : 'Borrar la programación'}
                    body={confirmacion.tipo === 'descartar'
                        ? `El editor vuelve a lo que está publicado${estado.borrador ? ' y se borra el borrador guardado' : ''}. Lo que cambiaste se pierde.`
                        : confirmacion.tipo === 'borrarPlantilla'
                            ? `Se borra «${confirmacion.plantilla.nombre}» de la galería. Lo que ya esté programado con ella no cambia: cada programación guarda su copia.`
                            : `Se borra «${confirmacion.programacion.nombre}»${confirmacion.programacion.estado === 'en_curso' ? '. Está en curso: el sitio vuelve ahora mismo a la temática de siempre' : ''}. No se puede deshacer.`}
                    confirmLabel={confirmacion.tipo === 'descartar' ? 'Descartar' : 'Borrar'}
                    onCancel={() => setConfirmacion(null)}
                    onConfirm={confirmar}
                />
            )}

            {enEdicion && (
                <EditorDeTematica
                    inicial={enEdicion}
                    publicado={publicado}
                    plantillas={plantillasParaPartir}
                    onCerrar={() => setEnEdicion(null)}
                    onGuardado={mensaje => {
                        const eraProgramacion = enEdicion.tipo === 'programacion'
                        setEnEdicion(null)
                        setListas(n => n + 1)
                        if (eraProgramacion) void refrescarEstado()
                        setAviso(mensaje)
                    }}
                />
            )}

            {aviso && (
                <div role="status" className="sitio-aviso" style={{ position: 'fixed', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 96, maxWidth: 'min(560px, calc(100vw - 32px))', padding: '11px 16px', borderRadius: 12, background: 'var(--color-text)', color: 'var(--color-bg)', fontSize: 13.5, fontWeight: 500, lineHeight: 1.4, boxShadow: '0 10px 30px rgba(15,23,42,0.28)', animation: 'sitioAviso 220ms ease-out' }}>
                    {aviso}
                </div>
            )}
        </div>
    )
}
