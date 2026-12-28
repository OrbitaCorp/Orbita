// Vista previa del sitio: orbita.site DE VERDAD, en un iframe.
//
// Mismo criterio que la vista previa de Apariencia de las tiendas
// (panel/configuracion/components/apariencia/StorePreview.tsx): no una maqueta
// que haya que mantener a la par de la landing, sino la landing misma, a la que
// se le manda por postMessage lo que se está editando (lib/sitio/previa.ts). Lo
// que se ve acá es lo que va a quedar publicado.
//
// La página se dibuja a su ancho de diseño (1280 en computadora, 390 en celular)
// y se achica para entrar en la columna, así se ve el diseño real de cada
// tamaño y no una versión apretada.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Maximize2, Minimize2, Monitor, Moon, Smartphone, Sun } from 'lucide-react'
import { MARCO_DE_PREVIA, MSG_BORRADOR, MSG_FOCO, MSG_LISTA, PREVIA_QUERY, type ObjetivoPrevia } from '@/lib/sitio/previa'
import { normalizarGuardado } from '@/lib/sitio/normalizar'
import { CLAVE_INTRO } from '@/components/LoaderEmpuje'
import type { SitioGuardado } from '@/lib/sitio/tipos'

const ANCHO_PC = 1280
const ANCHO_CEL = 390
const ALTO_CEL = 844
// Suficiente para que tipear se sienta en vivo sin mandar un mensaje por tecla.
const ESPERA_MS = 120

type Dispositivo = 'pc' | 'celular'

export interface FocoDePrevia { objetivo: ObjetivoPrevia; n: number }

// La landing juega su intro (unos 2,5 s) una vez por pestaña. El iframe comparte
// la sessionStorage con esta página (mismo origen, misma pestaña): marcarla como
// vista ANTES de que se cree el iframe la saltea en la vista previa.
function saltearIntro(): true {
    try { window.sessionStorage.setItem(CLAVE_INTRO, '1') } catch { /* sin sessionStorage: se ve la intro, nada más */ }
    return true
}

function Alternar<T extends string>({ etiqueta, opciones, valor, onChange }: {
    etiqueta: string
    opciones: readonly (readonly [T, string, ReactNode])[]
    valor: T
    onChange: (v: T) => void
}) {
    return (
        <div role="radiogroup" aria-label={etiqueta} style={{ display: 'inline-flex', padding: 2, gap: 2, borderRadius: 9, background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
            {opciones.map(([id, nombre, contenido]) => {
                const activa = valor === id
                return (
                    <button
                        key={id} type="button" role="radio" aria-checked={activa} aria-label={nombre} title={nombre}
                        onClick={() => onChange(id)}
                        className="ds-hover"
                        data-selected={activa}
                        style={{
                            minWidth: 30, height: 28, padding: '0 8px', borderRadius: 7, border: 'none', fontFamily: 'inherit', fontSize: 12, fontWeight: activa ? 600 : 500,
                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, whiteSpace: 'nowrap',
                            background: activa ? 'var(--color-bg)' : 'transparent', color: activa ? 'var(--color-text)' : 'var(--color-muted)',
                            boxShadow: activa ? '0 1px 2px rgba(15,23,42,0.12)' : 'none',
                        }}
                    >
                        {contenido}
                    </button>
                )
            })}
        </div>
    )
}

export function VistaPrevia({
    sitio, publicado = null, foco = null, alto = 'calc(100vh - 150px)', etiquetaPublicado = 'En el sitio hoy',
}: {
    /** Lo que se está editando. */
    sitio: SitioGuardado
    /** Lo que se ve hoy en el sitio. Si viene y difiere, se ofrece compararlo con los cambios. */
    publicado?: SitioGuardado | null
    /** A qué parte de la portada llevar la mirada. `n` cambia en cada pedido, aunque el objetivo se repita. */
    foco?: FocoDePrevia | null
    alto?: string
    etiquetaPublicado?: string
}) {
    // Corre en el primer dibujo, antes de que exista el iframe.
    useState(saltearIntro)
    const marcoRef = useRef<HTMLDivElement>(null)
    const iframeRef = useRef<HTMLIFrameElement>(null)
    const [dispositivo, setDispositivo] = useState<Dispositivo>('pc')
    const [oscuro, setOscuro] = useState(true)
    const [ampliada, setAmpliada] = useState(false)
    // "En el sitio hoy" vale para LA config sobre la que se eligió: tocar
    // cualquier campo trae una config nueva y la vista vuelve sola a "Con tus
    // cambios" (si no, se editaría a ciegas). Por eso se guarda la config y no
    // un sí/no.
    const [publicadoSobre, setPublicadoSobre] = useState<SitioGuardado | null>(null)
    const [escala, setEscala] = useState(0.6)
    const [altoMarco, setAltoMarco] = useState(700)
    const [lista, setLista] = useState(false)

    const viendo: 'cambios' | 'publicado' = publicado && publicadoSobre === sitio ? 'publicado' : 'cambios'
    const mostrado = viendo === 'publicado' && publicado ? publicado : sitio

    useLayoutEffect(() => {
        const medir = () => {
            const m = marcoRef.current
            if (!m || m.clientWidth === 0) return
            setAltoMarco(m.clientHeight)
            setEscala(dispositivo === 'celular'
                ? Math.min((m.clientWidth - 32) / ANCHO_CEL, (m.clientHeight - 32) / ALTO_CEL, 1)
                : m.clientWidth / ANCHO_PC)
        }
        medir()
        const ro = new ResizeObserver(medir)
        if (marcoRef.current) ro.observe(marcoRef.current)
        return () => ro.disconnect()
    }, [dispositivo, ampliada])

    // Lo que viaja es exactamente lo que se guardaría: la previa no puede
    // mostrar algo distinto de lo que va a quedar.
    const mensajeRef = useRef({ config: normalizarGuardado(mostrado), oscuro })
    useEffect(() => { mensajeRef.current = { config: normalizarGuardado(mostrado), oscuro } }, [mostrado, oscuro])

    const mandar = useCallback(() => {
        iframeRef.current?.contentWindow?.postMessage({ type: MSG_BORRADOR, ...mensajeRef.current }, window.location.origin)
    }, [])

    const focoRef = useRef(foco)
    useEffect(() => { focoRef.current = foco }, [foco])
    const mandarFoco = useCallback(() => {
        const f = focoRef.current
        if (f) iframeRef.current?.contentWindow?.postMessage({ type: MSG_FOCO, objetivo: f.objetivo }, window.location.origin)
    }, [])

    // La página avisa cuando ya escucha (al cargar y en cada recarga del
    // iframe): un mensaje mandado antes de eso se pierde sin error.
    useEffect(() => {
        let reloj = 0
        const alMensaje = (e: MessageEvent) => {
            if (e.origin !== window.location.origin || e.source !== iframeRef.current?.contentWindow) return
            if ((e.data as { type?: string } | null)?.type !== MSG_LISTA) return
            setLista(true)
            mandar()
            window.clearTimeout(reloj)
            reloj = window.setTimeout(mandarFoco, 500)
        }
        window.addEventListener('message', alMensaje)
        return () => { window.removeEventListener('message', alMensaje); window.clearTimeout(reloj) }
    }, [mandar, mandarFoco])

    useEffect(() => {
        const reloj = setTimeout(mandar, ESPERA_MS)
        return () => clearTimeout(reloj)
    }, [mostrado, oscuro, mandar])

    // Después del borrador, con un respiro para que la página lo dibuje.
    useEffect(() => {
        if (!foco) return
        const reloj = setTimeout(mandarFoco, ESPERA_MS + 180)
        return () => clearTimeout(reloj)
    }, [foco, mandarFoco])

    // Ampliada tapa la pantalla: se sale con Escape y la página de atrás no scrollea.
    useEffect(() => {
        if (!ampliada) return
        const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') setAmpliada(false) }
        const previo = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        window.addEventListener('keydown', alTeclear)
        return () => { document.body.style.overflow = previo; window.removeEventListener('keydown', alTeclear) }
    }, [ampliada])

    const celular = dispositivo === 'celular'
    const src = `/?${PREVIA_QUERY}=1`

    return (
        <div
            // Ampliada tapa la pantalla: es un cuadro, y el botón atrás de Android (en la app) la achica.
            role={ampliada ? 'dialog' : undefined}
            aria-modal={ampliada ? true : undefined}
            aria-label={ampliada ? 'Vista previa del sitio' : undefined}
            style={{
                display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--color-bg)',
                ...(ampliada
                    ? { position: 'fixed', inset: 0, zIndex: 95 }
                    : { height: alto, minHeight: 420, borderRadius: 14, border: '1px solid var(--color-border)', boxShadow: '0 8px 32px rgba(15,23,42,0.10)' }),
            }}
        >
            <div style={{ flexShrink: 0, minHeight: 44, padding: '6px 10px', borderBottom: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Alternar
                    etiqueta="Tamaño de pantalla"
                    valor={dispositivo}
                    onChange={setDispositivo}
                    opciones={[['pc', 'Ver como en una computadora', <Monitor key="i" size={15} strokeWidth={1.8} />], ['celular', 'Ver como en un celular', <Smartphone key="i" size={15} strokeWidth={1.8} />]]}
                />
                <Alternar
                    etiqueta="Tema del sitio"
                    valor={oscuro ? 'oscuro' : 'claro'}
                    onChange={v => setOscuro(v === 'oscuro')}
                    opciones={[['oscuro', 'Ver en oscuro', <Moon key="i" size={15} strokeWidth={1.8} />], ['claro', 'Ver en claro', <Sun key="i" size={15} strokeWidth={1.8} />]]}
                />
                <span style={{ flex: 1 }} />
                {publicado && (
                    <Alternar
                        etiqueta="Qué mostrar"
                        valor={viendo}
                        onChange={v => setPublicadoSobre(v === 'publicado' ? sitio : null)}
                        opciones={[['publicado', etiquetaPublicado, etiquetaPublicado], ['cambios', 'Con tus cambios', 'Con tus cambios']]}
                    />
                )}
                <button
                    type="button"
                    onClick={() => setAmpliada(a => !a)}
                    aria-label={ampliada ? 'Achicar la vista previa' : 'Ampliar la vista previa'}
                    title={ampliada ? 'Achicar (Esc)' : 'Ampliar'}
                    className="ds-hover"
                    style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-bg)', color: 'var(--color-body)', display: 'grid', placeItems: 'center', fontFamily: 'inherit' }}
                >
                    {ampliada ? <Minimize2 size={15} strokeWidth={1.8} /> : <Maximize2 size={15} strokeWidth={1.8} />}
                </button>
            </div>

            <div
                ref={marcoRef}
                style={celular
                    ? { flex: 1, minHeight: 0, overflow: 'hidden', background: 'var(--color-surface-alt)', display: 'grid', placeItems: 'center', position: 'relative' }
                    : { flex: 1, minHeight: 0, overflow: 'hidden', background: '#000', position: 'relative' }}
            >
                {/* El iframe vive SIEMPRE adentro de la misma caja, y entre
                    computadora y celular solo cambian los estilos: si cambiara
                    la estructura, React lo desmontaría y la página se recargaría
                    en cada cambio de tamaño. En celular la caja tiene el tamaño
                    YA achicado, porque `transform` no ocupa lugar en el layout y
                    sin eso el teléfono no queda centrado. */}
                <div
                    style={celular
                        ? { width: ANCHO_CEL * escala, height: ALTO_CEL * escala, borderRadius: 26 * escala, overflow: 'hidden', border: '1px solid var(--color-border)', boxShadow: '0 8px 28px rgba(15,23,42,0.18)', background: '#000', flexShrink: 0 }
                        : { width: '100%', height: '100%', overflow: 'hidden', background: '#000' }}
                >
                    <iframe
                        ref={iframeRef}
                        // Con este nombre la página sabe que sigue en la previa aunque adentro se navegue a otra.
                        name={MARCO_DE_PREVIA}
                        src={src}
                        title="Vista previa de orbita.site"
                        style={{
                            width: celular ? ANCHO_CEL : ANCHO_PC,
                            height: celular ? ALTO_CEL : altoMarco / (escala || 1),
                            border: 'none', display: 'block', transformOrigin: 'top left', transform: `scale(${escala})`, background: '#000',
                        }}
                    />
                </div>
                {!lista && (
                    <div aria-live="polite" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: celular ? 'transparent' : '#000', color: '#94a3b8', fontSize: 13, pointerEvents: 'none' }}>
                        Cargando orbita.site…
                    </div>
                )}
            </div>
        </div>
    )
}
