// La página del QR del mostrador: <slug>.orbita.site/mostrador. El negocio imprime el QR una vez (Avanzado → QR del
// mostrador) y la persona lo escanea con la cámara, sin instalar nada: ve sus puntos, avisa que vino sin turno, mira o
// pide su membresía, reserva o deja una reseña. Escanear no suma ni descuenta nada: siempre confirma el negocio, en el
// panel (admin/PedidosMostrador.tsx).
//
// Qué se ve lo decide la API (`pagina`): lo que el negocio no prendió no aparece. Con las membresías prendidas y el QR
// apagado, la página es solo la de las membresías, que es a donde lleva "Quiero esta" de la portada.
//
// Cada vista va en la dirección (?ver=puntos): se puede compartir y el gesto de volver del celular funciona.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import Link from 'next/link'
import { ArrowLeft, CalendarPlus, ChevronRight, Gift, IdCard, MapPinCheck, Star } from 'lucide-react'
import { Loader } from '@/design-system/components/Loader'
import { ReservasApiError } from '@/lib/reservasApi/cliente'
import { mostrador, type MiMostrador, type PaginaMostrador } from '@/lib/reservasApi/turnos'
import type { RubroTurnos } from '@/modules/turnos/datos'
import { puntosTxt } from '@/modules/turnos/datos/puntos'
import SitioNegocio from '../SitioNegocio'
import { useRuta } from '../piezas'
import { EstiloReserva } from '../reserva/estilo'
import { Fondo } from '../reserva/piezas'
import type { TemaNegocio } from '../tema'
import { guardarMemoria, leerMemoria, type Memoria } from './memoria'
import { Aviso, mensajeDe, type Ctx, type Vista } from './piezas'
import { Llegada } from './Llegada'
import { Membresia } from './Membresia'
import { Puntos } from './Puntos'

const TITULO: Record<Vista, string> = { puntos: 'Mis puntos', llegada: 'Vine sin turno', membresia: 'Membresía' }

/** Qué se puede hacer, según lo que el negocio prendió. */
export const vistasDe = (p: Pick<PaginaMostrador, 'puntos' | 'llegada' | 'membresias'>): Vista[] =>
  [...(p.llegada ? ['llegada' as const] : []), ...(p.puntos ? ['puntos' as const] : []), ...(p.membresias ? ['membresia' as const] : [])]

/** La vista de la dirección, si el negocio la tiene. Sin el QR prendido, siempre la membresía. */
export function vistaDe(ver: unknown, p: Pick<PaginaMostrador, 'mostrador' | 'puntos' | 'llegada' | 'membresias'>): Vista | null {
  if (!p.mostrador) return 'membresia'
  return vistasDe(p).find(v => v === ver) ?? null
}

const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null

export default function MostradorReal({ slug, rubro }: { slug: string; rubro: RubroTurnos }) {
  return (
    <SitioNegocio rubro={rubro} pagina="mostrador" forma="simple" ctaMovil={false}>
      {t => (
        <div className="tur" data-oscuro={t.oscuro} data-mayus={!!t.mayus}>
          <EstiloReserva />
          <style>{CSS}</style>
          <Fondo t={t} />
          <div className="tur-cont tumo"><Cuerpo slug={slug} rubro={rubro} t={t} /></div>
        </div>
      )}
    </SitioNegocio>
  )
}

function Cuerpo({ slug, rubro, t }: { slug: string; rubro: RubroTurnos; t: TemaNegocio }) {
  const router = useRouter()
  const ruta = useRuta()
  const [pagina, setPagina] = useState<PaginaMostrador | null>(null)
  const [error, setError] = useState<string | null>(null)
  // El sitio se dibuja recién en el navegador (SitioReal), así que acá ya se puede leer lo guardado.
  const [memoria, setMemoria] = useState<Memoria>(() => leerMemoria(slug))
  const [mio, setMio] = useState<MiMostrador | null>(null)
  const [vez, setVez] = useState(0)
  const titulo = useRef<HTMLHeadingElement>(null)

  const recordar = useCallback((x: Partial<Memoria>) => setMemoria(m => ({ ...m, ...x })), [])
  useEffect(() => { guardarMemoria(slug, memoria) }, [slug, memoria])
  const releer = useCallback(() => setVez(n => n + 1), [])

  useEffect(() => {
    let vivo = true
    mostrador(slug).pagina().then(
      p => { if (vivo) setPagina(p) },
      (e: unknown) => { if (vivo) setError(e instanceof ReservasApiError && e.status === 404 ? 'Esta página no está disponible por ahora.' : mensajeDe(e, 'No pudimos abrir la página. Probá de nuevo en un rato.')) },
    )
    return () => { vivo = false }
  }, [slug])

  const sesion = memoria.sesion
  useEffect(() => {
    if (!sesion) return
    let vivo = true
    mostrador(slug).mio(sesion).then(
      m => { if (vivo) setMio(m) },
      (e: unknown) => {
        if (!vivo) return
        // La sesión venció o ya no sirve: se vuelve a preguntar quién es.
        if (e instanceof ReservasApiError && e.status === 401) { setMio(null); recordar({ sesion: undefined }) }
        else setError(mensajeDe(e, 'No pudimos traer lo tuyo. Probá de nuevo en un rato.'))
      },
    )
    return () => { vivo = false }
  }, [slug, sesion, vez, recordar])

  // Cambia solo la parte de atrás de la dirección: se arma desde la que se ve, que en el subdominio no lleva /tienda.
  const irA = useCallback((ver: Vista | null, como: 'push' | 'replace' = 'push') => {
    const camino = router.asPath.split(/[?#]/)[0]
    const slugQ = router.query.slug
    void router[como]({ pathname: router.pathname, query: { ...(slugQ ? { slug: slugQ } : {}), ...(ver ? { ver } : {}) } }, `${camino}${ver ? `?ver=${ver}` : ''}`, { shallow: true, scroll: false })
  }, [router])

  const vista = pagina ? vistaDe(router.query.ver, pagina) : null
  // Al cambiar de vista, arriba y con el foco en el título: se nota también con un lector de pantalla.
  const antes = useRef<Vista | null | undefined>(undefined)
  useEffect(() => {
    if (!pagina) return
    if (antes.current !== undefined && antes.current !== vista) { window.scrollTo({ top: 0 }); titulo.current?.focus({ preventScroll: true }) }
    antes.current = vista
  }, [pagina, vista])

  const alTerminarVuelta = useCallback(() => irA('membresia', 'replace'), [irA])
  // Lo que trajo la dirección al entrar (la vuelta de Mercado Pago), una vez: después se limpia.
  const [vuelta, setVuelta] = useState(() => {
    const pedido = uno(router.query.pedido)
    const pago = uno(router.query.payment_id) ?? uno(router.query.collection_id)
    return pedido ? { pedido, pago: pago && /^\d+$/.test(pago) ? pago : null } : null
  })
  const cerrarVuelta = useCallback(() => { setVuelta(null); alTerminarVuelta() }, [alTerminarVuelta])

  if (error && !pagina) {
    return (
      <div className="tumo-cuerpo">
        <h1 className="tur-h tumo-titulo">{t.nombre}</h1>
        <Aviso malo>{error}</Aviso>
        <Link href={ruta('reserva', rubro.key)} className="tur-btn tur-btn--ancho">Reservar un turno</Link>
      </div>
    )
  }
  if (!pagina) return <div role="status" aria-label="Abriendo"><Loader /></div>

  const c: Ctx = { slug, rubro, t, pagina, memoria, recordar, mio: sesion ? mio : null, releer, volver: () => irA(null) }
  const saludo = c.mio?.nombre
  const noSoy = saludo && (
    <button type="button" className="tur-enlace" onClick={() => { setMemoria({}); setMio(null) }}>No soy {saludo}</button>
  )

  if (vista) {
    return (
      <div className="tumo-cuerpo" key={vista}>
        {pagina.mostrador && <button type="button" className="tur-volver" onClick={c.volver}><ArrowLeft size={18} aria-hidden /> Volver</button>}
        <h1 ref={titulo} tabIndex={-1} className="tur-h tumo-titulo">{vista === 'membresia' && !pagina.mostrador ? 'Membresías' : TITULO[vista]}</h1>
        {error && <Aviso malo>{error}</Aviso>}
        {vista === 'puntos' ? <Puntos {...c} /> : vista === 'llegada' ? <Llegada {...c} />
          : <Membresia {...c} planDelLink={uno(router.query.plan)} vuelta={vuelta} alTerminarVuelta={cerrarVuelta} />}
        {noSoy}
      </div>
    )
  }

  const vistas = vistasDe(pagina)
  const m = c.mio?.membresia
  return (
    <div className="tumo-cuerpo">
      <h1 ref={titulo} tabIndex={-1} className="tur-h tumo-titulo">{saludo ? `Hola, ${saludo}` : t.nombre}</h1>
      <p className="tur-bajada">¿Qué querés hacer?</p>
      <nav className="tumo-menu" aria-label="Qué querés hacer">
        {vistas.includes('llegada') && <Opcion Icon={MapPinCheck} titulo="Vine sin turno" sub="Avisá que llegaste." onClick={() => irA('llegada')} />}
        {vistas.includes('puntos') && <Opcion Icon={Gift} titulo="Mis puntos" sub={c.mio?.puntos ? `Tenés ${puntosTxt(c.mio.puntos.saldo)}.` : 'Cuántos tenés y qué te podés llevar.'} onClick={() => irA('puntos')} />}
        {vistas.includes('membresia') && <Opcion Icon={IdCard} titulo="Membresía" sub={m && m.situacion !== 'CANCELADA' ? `${m.plan}.` : 'Pagás por mes y tus turnos ya están incluidos.'} onClick={() => irA('membresia')} />}
        <Link href={ruta('reserva', rubro.key)} className="tumo-opcion"><Dentro Icon={CalendarPlus} titulo="Reservar un turno" sub="Elegís el día y la hora." /></Link>
        {pagina.resena && <a href={pagina.resena} target="_blank" rel="noopener noreferrer" className="tumo-opcion"><Dentro Icon={Star} titulo="Dejar una reseña" sub="Se abre en Google." /></a>}
      </nav>
      {noSoy}
    </div>
  )
}

type Icono = typeof Star
function Dentro({ Icon, titulo, sub }: { Icon: Icono; titulo: string; sub: string }) {
  return <><Icon size={22} strokeWidth={1.75} aria-hidden /><span><b>{titulo}</b><small>{sub}</small></span><ChevronRight size={18} className="tumo-ir" aria-hidden /></>
}
function Opcion({ onClick, ...x }: { Icon: Icono; titulo: string; sub: string; onClick: () => void }) {
  return <button type="button" className="tumo-opcion" onClick={onClick}><Dentro {...x} /></button>
}

const CSS = `
  .tumo { max-width: 560px; padding-top: 28px; padding-bottom: 56px; }
  .tumo-cuerpo { display: grid; gap: 14px; justify-items: start; }
  .tumo-cuerpo > * { width: 100%; margin: 0; }
  .tumo-cuerpo > .tur-enlace, .tumo-cuerpo > .tur-volver { width: auto; }
  .tumo-cuerpo > .tur-volver { margin-left: -8px; }
  .tumo-titulo { font-size: clamp(28px, 7vw, 38px); font-weight: 700; overflow-wrap: anywhere; }
  .tumo-sub { font-size: 20px; font-weight: 700; line-height: 1.25; margin: 0; overflow-wrap: anywhere; }
  .tumo-txt { margin: 6px 0 0; font-size: 15px; line-height: 1.55; color: var(--color-body); overflow-wrap: anywhere; }
  .tumo-txt p { margin: 6px 0 0; }
  .tumo-txt b { color: var(--color-text); }
  .tumo-error { margin: 0; font-size: 14px; line-height: 1.45; font-weight: 600; color: var(--tur-error); }
  .tumo-bloque { padding: 20px; border-radius: var(--tur-r); background: color-mix(in srgb, var(--color-text) 5%, var(--color-surface)); }
  .tumo-aviso { padding: 14px 18px; font-size: 15px; line-height: 1.5; color: var(--color-text); }
  .tumo-aviso[data-malo="true"] { background: color-mix(in srgb, var(--tur-error) 9%, var(--color-surface)); }

  .tumo-menu { display: grid; gap: 10px; margin-top: 8px !important; }
  .tumo-opcion { display: grid; grid-template-columns: 24px minmax(0, 1fr) 18px; align-items: center; gap: 16px; width: 100%; min-height: 76px; padding: 14px 18px; border: none; border-radius: var(--tur-r);
    background: color-mix(in srgb, var(--color-text) 5%, var(--color-surface)); color: var(--color-text); font-family: inherit; text-align: left; text-decoration: none; cursor: pointer; transition: background 180ms ease, transform 180ms var(--tur-ease); }
  .tumo-opcion b { display: block; font-size: 17px; font-weight: 700; line-height: 1.3; }
  .tumo-opcion small { display: block; margin-top: 2px; font-size: 14px; line-height: 1.4; color: var(--color-body); overflow-wrap: anywhere; }
  .tumo-opcion:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 3px; }
  .tumo-opcion:active { transform: scale(0.99); }
  .tumo-ir { color: var(--color-body); }
  @media (hover: hover) { .tumo-opcion:hover { background: color-mix(in srgb, var(--color-text) 9%, var(--color-surface)); } }

  .tumo-form { display: grid; gap: 6px; margin-top: 16px; }
  .tumo-form > .tur-btn + .tur-btn { margin-top: 6px; }

  .tumo-espera { display: grid; justify-items: center; text-align: center; gap: 4px; padding: 26px 20px 16px; }
  .tumo-numero { margin: 10px 0 2px; font-size: clamp(56px, 18vw, 76px); font-weight: 700; line-height: 1; letter-spacing: 0.04em; color: var(--color-text); }
  .tumo-latido { display: inline-flex; align-items: center; gap: 9px; margin: 14px 0 4px; font-size: 14px; font-weight: 600; color: var(--color-body); }
  .tumo-latido > span { width: 9px; height: 9px; border-radius: 50%; background: var(--color-primary); animation: tumoLate 1.6s ease-in-out infinite; }
  @keyframes tumoLate { 50% { opacity: 0.25; transform: scale(0.75); } }

  .tumo-saldo { text-align: center; }
  .tumo-saldo .tumo-txt { margin-top: 4px; }
  .tumo-saldo-n { margin: 0; font-size: clamp(48px, 15vw, 64px); font-weight: 700; line-height: 1; color: var(--color-text); }
  .tumo-lista { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 10px; }
  .tumo-premio { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 72px; padding: 14px 18px; }
  .tumo-premio > span { min-width: 0; }
  .tumo-premio b { display: block; font-size: 16px; line-height: 1.35; color: var(--color-text); overflow-wrap: anywhere; }
  .tumo-premio small { display: block; margin-top: 2px; font-size: 14px; color: var(--color-body); }
  .tumo-premio .tur-btn { flex-shrink: 0; }

  .tumo-elegir { margin: 0 0 18px; padding: 0; border: none; min-width: 0; }
  .tumo-elegir > legend { padding: 0; margin-bottom: 10px; font-size: 14.5px; font-weight: 700; color: var(--color-text); }
  .tumo-elegir > legend > span { font-weight: 500; color: var(--color-body); }
  .tumo-elegir > div { display: flex; flex-wrap: wrap; gap: 8px; }
  .tumo-chip { min-height: 44px; max-width: 100%; padding: 8px 16px; border-radius: 999px; border: 1.5px solid var(--color-border); background: var(--color-surface); color: var(--color-text); font: 600 14.5px var(--tu-fb, inherit); text-align: left; cursor: pointer; transition: background 160ms ease, border-color 160ms ease; }
  .tumo-chip[aria-checked="true"] { background: var(--color-primary); border-color: var(--color-primary); color: var(--color-on-primary); }
  .tumo-chip:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }

  .tumo-uso { list-style: none; margin: 16px 0 4px; padding: 0; display: grid; gap: 14px; }
  .tumo-uso > li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 14px; font-size: 15px; line-height: 1.4; color: var(--color-text); }
  .tumo-uso b { font-family: inherit; letter-spacing: 0; }
  .tumo-barra { grid-column: 1 / -1; height: 6px; border-radius: 999px; overflow: hidden; background: color-mix(in srgb, var(--color-text) 14%, transparent); }
  .tumo-barra > i { display: block; height: 100%; border-radius: inherit; background: var(--color-primary); transform-origin: left; transition: transform 300ms var(--tur-ease); }

  @media (prefers-reduced-motion: reduce) {
    .tumo-latido > span { animation: none; }
    .tumo-opcion, .tumo-chip, .tumo-barra > i { transition: none; }
  }
`
