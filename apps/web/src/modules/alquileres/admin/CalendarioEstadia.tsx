// El calendario de un alojamiento: una soga por cada unidad y cada estadía,
// una sábana colgada desde el día que llegan hasta el que se van. Lo vacío
// dice cuántas noches quedan libres y se toca para reservarlo.
//
// Se corre con el dedo, sin botones de 7, 14 o 30 días: en el celular entra
// una semana y en la computadora, dos o tres. Cada columna es un día y la
// sábana va del medio del día de llegada al medio del de salida, así un
// recambio se ve como dos sábanas que se tocan en el mismo día.
//
// La cabecera de los días queda fija arriba mientras se baja por las sogas:
// por eso está afuera de la caja que se corre y la sigue (alCorrer).
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { Ban, ChevronLeft, ChevronRight, Lock, Plus, Repeat, Search, Wallet } from 'lucide-react'
import { DIAS_CORTOS, diaSemana, diasEntre, fechaCorta, fechaLarga, partes, rangoTxt, sumarDias } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { HOY, capital, cuenta, esMensual, pagadoDe, palabrasDe, type Cliente, type NegocioAlquiler, type Reserva } from '../datos'
import { Llavero, colorDeLlave } from './LlaveDibujo'
import ListaReservas from './ListaReservas'
import { nombreDePila, siglaDeUnidad } from './llaves'
import { SinUnidades } from './piezas'
import { DIAS_QUE_SE_VEN, huecosDe, libresEnLaSemana, primerDia, sabanasDe, type Sabana, type Tono } from './soga'

const CSS = `
  .sog-dia { font-size: 14px; color: var(--color-body); margin: 0 0 6px; }
  .sog-frase { font-size: clamp(33px, 9.6vw, 46px); line-height: 1; font-weight: 700; letter-spacing: -0.035em; color: var(--color-text); margin: 0; text-wrap: balance; }
  .sog-cab { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 14px; }
  .sog-cab-acciones { display: flex; gap: 8px; }
  .sog-atajos { display: flex; gap: 8px; margin-bottom: 14px; }
  .sog-atajos .rv-btn { min-height: 48px; font-size: 15px; border-radius: 12px; }
  .sog-atajos .sog-senas, .sog-atajos .sog-senas:not(:disabled):hover { flex: 1; background: #FFC83D; color: #2E1D00; border-color: transparent; white-space: normal; line-height: 1.2; }
  @media (min-width: 769px) { .sog-atajos .sog-senas { flex: 0 1 auto; } }

  .sog { --col: calc(100cqw / 7); --fila: 80px; container-type: inline-size; background: #12275A; color: #FFFFFF; border-radius: 20px; }
  .dark .sog { background: #14264F; }
  @container sogas (min-width: 0) { .sog-ancho { --col: calc(100cqw / 7); } }
  @container sogas (min-width: 640px) { .sog-ancho { --col: calc(100cqw / 14); } }
  @container sogas (min-width: 1180px) { .sog-ancho { --col: calc(100cqw / 21); } }
  .sog { container-name: sogas; }
  .sog-fijo { position: sticky; top: 0; z-index: 6; background: inherit; border-radius: 20px 20px 0 0; overflow: hidden; border-bottom: 1px solid rgba(255,255,255,0.18); }
  .sog-nav { display: flex; align-items: center; gap: 4px; padding: 8px 8px 0; }
  .sog-nav b { flex: 1; font-size: 17px; letter-spacing: -0.015em; text-align: center; }
  .sog-nav button { appearance: none; border: 0; background: #1D3878; color: #FFFFFF; font: inherit; font-size: 14.5px; font-weight: 700; min-width: 46px; height: 44px; border-radius: 12px; cursor: pointer; display: grid; place-items: center; padding: 0 12px; }
  .sog :is(.sog-nav button, .sog-sabana, .sog-hueco, .sog-nombre):focus-visible { outline: 3px solid #FFFFFF; outline-offset: 1px; }
  .sog-ancho { width: calc(var(--col) * var(--dias)); position: relative; }
  .sog-dias { display: flex; will-change: transform; padding: 8px 0 8px; }
  .sog-dias > span { width: var(--col); flex-shrink: 0; text-align: center; font-size: 12.5px; line-height: 1.2; color: #C3D3F5; }
  .sog-dias b { display: block; width: 34px; margin: 2px auto 0; font-size: 17px; line-height: 30px; color: #FFFFFF; border-radius: 10px; font-variant-numeric: tabular-nums; }
  .sog-dias [data-hoy='true'] b { background: #FFFFFF; color: #12275A; }
  .sog-dias [data-hoy='true'] { color: #FFFFFF; font-weight: 700; }
  .sog-caja { overflow-x: auto; overflow-y: hidden; scrollbar-width: none; overscroll-behavior-x: contain; -webkit-overflow-scrolling: touch; padding-bottom: 14px; border-radius: 0 0 20px 20px; }
  .sog-caja::-webkit-scrollbar { display: none; }
  .sog-caja:focus-visible { outline: 3px solid #FFFFFF; outline-offset: -4px; }
  /* El fondo: una raya por día y el fin de semana apenas más claro (el primer día es siempre lunes). */
  .sog-caja .sog-ancho { background: repeating-linear-gradient(90deg, transparent 0 calc(var(--col) * 5), rgba(255,255,255,0.055) calc(var(--col) * 5) calc(var(--col) * 7)), repeating-linear-gradient(90deg, rgba(255,255,255,0.09) 0 1px, transparent 1px var(--col)); }
  .sog-hoy { position: absolute; top: 0; bottom: 0; left: calc(var(--col) * var(--i)); width: var(--col); background: rgba(159,208,255,0.17); pointer-events: none; }
  .sog-fila { position: relative; height: var(--fila); }
  .sog-nombre { appearance: none; border: 0; background: none; color: #FFFFFF; font: inherit; font-size: 14px; font-weight: 700; position: sticky; left: 0; z-index: 3; display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 4px 10px 0; max-width: 100cqw; cursor: pointer; border-radius: 10px; text-shadow: 0 0 6px #12275A; }
  /* La soga, apenas vencida por el peso: una elipse enorme de la que se ve el borde de abajo. */
  .sog-cuerda { position: absolute; left: 0; right: 0; top: 37px; height: 3px; border-radius: 2px; background: #A9C0F2; }
  .sog-sabana, .sog-hueco { appearance: none; border: 0; font: inherit; position: absolute; top: 38px; left: calc(var(--col) * var(--x)); width: calc(var(--col) * var(--w)); height: 38px; padding: 0; cursor: pointer; text-align: left; scroll-margin: 170px var(--col) 100px; }
  .sog-tela { display: block; position: absolute; inset: 0 3px 0; background: var(--fob); color: #12275A; overflow: clip;
    /* El borde de abajo, ondeado. */
    -webkit-mask: linear-gradient(#000 0 0) top / 100% calc(100% - 6px) no-repeat, radial-gradient(11px 7px at 50% 0, #000 97%, transparent) bottom / 20px 7px repeat-x; mask: linear-gradient(#000 0 0) top / 100% calc(100% - 6px) no-repeat, radial-gradient(11px 7px at 50% 0, #000 97%, transparent) bottom / 20px 7px repeat-x; }
  .sog-tela > span { position: sticky; left: 8px; display: inline-flex; align-items: center; gap: 5px; max-width: 100%; padding: 6px 7px 0; font-size: 14px; line-height: 1.3; font-weight: 700; white-space: nowrap; }
  /* Los broches. */
  .sog-sabana::before, .sog-sabana::after { content: ''; position: absolute; z-index: 2; top: -6px; width: 6px; height: 14px; border-radius: 2px; background: #FFFFFF; box-shadow: 0 0 0 1.5px #12275A; }
  .sog-sabana::before { left: 9px; }
  .sog-sabana::after { right: 9px; }
  /* Falta la seña: cuelga de un solo broche, amarillo. */
  .sog-sabana[data-tono='pendiente']::after { display: none; }
  .sog-sabana[data-tono='pendiente']::before { background: #FFC83D; }
  .sog-sabana[data-tono='pendiente'] .sog-tela { background: repeating-linear-gradient(135deg, var(--fob) 0 7px, color-mix(in srgb, var(--fob) 62%, #12275A) 7px 14px); transform: rotate(1.6deg); transform-origin: 12px 0; }
  .sog-sabana[data-tono='pendiente'] .sog-tela > span { background: var(--fob); padding-bottom: 5px; }
  .sog-sabana[data-tono='pasada'] .sog-tela { background: color-mix(in srgb, var(--fob) 42%, #12275A); color: #FFFFFF; }
  .sog-sabana[data-tono='externo'] .sog-tela { background: #E6EAF5; }
  .sog-sabana[data-tono='bloqueo'] .sog-tela, .sog-sabana[data-tono='cerrado'] .sog-tela { background: repeating-linear-gradient(135deg, #3A5595 0 6px, #2A4482 6px 12px); color: #FFFFFF; }
  .sog-sabana[data-marcada='true'] .sog-tela { filter: brightness(1.12); }
  .sog-sabana[data-marcada='true'] { outline: 3px solid #FFC83D; outline-offset: 2px; border-radius: 4px; }
  .sog-hueco { background: none; color: #C3D3F5; font-size: 13px; font-weight: 600; overflow: clip; border-radius: 10px; }
  .sog-hueco > span { position: sticky; left: 0; display: inline-block; width: min(100%, 100cqw); text-align: center; white-space: nowrap; }
  @media (hover: hover) { .sog-hueco:hover { background: rgba(255,255,255,0.1); color: #FFFFFF; } }
  @media (prefers-reduced-motion: no-preference) { @media (hover: hover) { .sog-tela { transform-origin: 50% 0; transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1); } .sog-sabana:not([data-tono='pendiente']):hover .sog-tela { transform: skewX(-3deg); } } }
  .sog-muchas { --fila: 74px; }

  .sog-claves { display: flex; flex-wrap: wrap; gap: 8px 16px; margin: 12px 2px 0; font-size: 13.5px; color: var(--color-body); }
  .sog-claves span { display: inline-flex; align-items: center; gap: 6px; }
  .sog-claves i { width: 20px; height: 14px; border-radius: 3px; background: #9FD0FF; box-shadow: 0 0 0 1px #12275A; }
  .sog-claves [data-tono='pendiente'] { background: repeating-linear-gradient(135deg, #9FD0FF 0 4px, #5F83B8 4px 8px); }
  .sog-sabana[data-tono='mes'] .sog-tela { background: repeating-linear-gradient(90deg, var(--fob) 0 calc(var(--col) - 2px), color-mix(in srgb, var(--fob) 78%, #12275A) calc(var(--col) - 2px) var(--col)); }
  .sog-claves [data-tono='mes'] { background: repeating-linear-gradient(90deg, #9FD0FF 0 5px, #5F83B8 5px 7px); }
  .sog-claves [data-tono='pasada'] { background: #5C7EA8; }
  .sog-claves [data-tono='externo'] { background: #E6EAF5; }
  .sog-claves [data-tono='bloqueo'], .sog-claves [data-tono='cerrado'] { background: repeating-linear-gradient(135deg, #5A75B5 0 3px, #2A4482 3px 6px); }
  .sog-pie { display: none; }
  @media (max-width: 768px) {
    .sog-cab-acciones { display: none; }
    .sog-pie { display: flex; gap: 8px; position: sticky; bottom: calc(12px + env(safe-area-inset-bottom)); z-index: 7; margin-top: 16px; }
    .sog-pie .rv-btn { min-height: 52px; font-size: 16px; border-radius: 14px; box-shadow: 0 6px 20px rgba(15, 23, 42, 0.22); }
    .sog-pie .rv-btn--primario { flex: 1; }
  }
`

const CLAVES: Record<Tono, string> = { reserva: 'Confirmada', pendiente: 'Falta la seña', mes: 'Alquilada por mes', pasada: 'Ya se fue', externo: 'Reservada en Airbnb', cerrado: 'Cerrada en Airbnb', bloqueo: 'Bloqueada por vos' }
const ORDEN: Tono[] = ['reserva', 'pendiente', 'mes', 'pasada', 'externo', 'cerrado', 'bloqueo']

interface P {
  negocio: NegocioAlquiler
  reservas: Reserva[]
  clientes: Cliente[]
  onAbrir: (id: string) => void
  onAbrirBloqueo: (id: string) => void
  onNueva: (pre: Partial<Reserva>) => void
  onBloquear: () => void
  onCargar: () => void
  /** El mes de una sola unidad, al tocar su nombre. */
  mesDe: (unidadId: string) => ReactNode
}

export default function CalendarioEstadia({ negocio, reservas, clientes, onAbrir, onAbrirBloqueo, onNueva, onBloquear, onCargar, mesDe }: P) {
  const [vista, setVista] = useState<'sogas' | 'lista' | { unidad: string }>('sogas')
  const palabras = palabrasDe(negocio)
  if (!negocio.propiedades.length) return <div className="rv-pagina"><style>{CSS}</style><h1 className="sog-frase" style={{ marginBottom: 16 }}>Calendario</h1><SinUnidades palabras={palabras} onCargar={onCargar} /></div>
  const sabanas = sabanasDe(negocio, reservas, clientes)
  const libres = libresEnLaSemana(negocio, sabanas, HOY)
  const hayPorNoche = negocio.propiedades.some(p => !esMensual(p))
  const frase = !hayPorNoche ? 'Quién está y hasta cuándo' : libres === 0 ? 'Esta semana está completa' : `${cuenta(libres, 'noche libre', 'noches libres')} esta semana`
  const acciones = <>
    <button type="button" className="rv-btn" onClick={onBloquear}><Ban size={17} aria-hidden /> Bloquear</button>
    <button type="button" className="rv-btn rv-btn--primario" onClick={() => onNueva({})}><Plus size={18} aria-hidden /> Nueva reserva</button>
  </>
  return (
    <div className="rv-pagina" style={{ paddingBottom: 24 }}>
      <style>{CSS}</style>
      {vista === 'sogas' ? (
        <>
          <header className="sog-cab"><div><p className="sog-dia">{capital(fechaCorta(HOY))}</p><h1 className="sog-frase">{frase}</h1></div><div className="sog-cab-acciones">{acciones}</div></header>
          <Sogas negocio={negocio} reservas={reservas} sabanas={sabanas} onAbrir={s => (negocio.bloqueos.some(b => b.id === s.id) ? onAbrirBloqueo(s.id) : onAbrir(s.id))} onNueva={onNueva} onUnidad={unidad => setVista({ unidad })} onBuscar={() => setVista('lista')} />
          <div className="sog-pie">{acciones}</div>
        </>
      ) : (
        <>
          <button type="button" className="rv-btn" style={{ minHeight: 46, marginBottom: 14 }} onClick={() => setVista('sogas')}><ChevronLeft size={18} aria-hidden /> Volver al calendario</button>
          {vista === 'lista' ? <><h1 className="sog-frase" style={{ marginBottom: 16 }}>Todas las reservas</h1><ListaReservas negocio={negocio} reservas={reservas} clientes={clientes} onAbrir={onAbrir} /></> : mesDe(vista.unidad)}
        </>
      )}
    </div>
  )
}

function Sogas({ negocio, reservas, sabanas, onAbrir, onNueva, onUnidad, onBuscar }: { negocio: NegocioAlquiler; reservas: Reserva[]; sabanas: Sabana[]; onAbrir: (s: Sabana) => void; onNueva: (pre: Partial<Reserva>) => void; onUnidad: (id: string) => void; onBuscar: () => void }) {
  const caja = useRef<HTMLDivElement>(null)
  const dias = useRef<HTMLDivElement>(null)
  const [desde] = useState(() => primerDia(HOY))
  const iHoy = diasEntre(desde, HOY)
  const [visto, setVisto] = useState({ i: iHoy - 1, n: 7 })
  /** La próxima seña que muestra el botón, y la que quedó marcada. */
  const [turno, setTurno] = useState(0)
  const [marcada, setMarcada] = useState<string | null>(null)
  const col = () => (dias.current ? dias.current.getBoundingClientRect().width / DIAS_QUE_SE_VEN : 0)

  const alCorrer = useCallback(() => {
    const c = caja.current, d = dias.current
    if (!c || !d) return
    d.style.transform = `translateX(${-c.scrollLeft}px)`
    const ancho = d.getBoundingClientRect().width / DIAS_QUE_SE_VEN
    if (!ancho) return
    const i = Math.round(c.scrollLeft / ancho), n = Math.round(c.clientWidth / ancho)
    setVisto(v => (v.i === i && v.n === n ? v : { i, n }))
  }, [])
  const irA = (i: number, suave = true) => { caja.current?.scrollTo({ left: Math.max(0, i * col()), behavior: suave && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }) }
  // Arranca en ayer: se ve quién se fue hoy. Si cambia el ancho (se gira el celular), se queda en el mismo día.
  const primero = useRef(iHoy - 1)
  useEffect(() => { primero.current = visto.i }, [visto.i])
  useEffect(() => {
    const c = caja.current
    if (!c) return
    const acomodar = () => { const d = dias.current; if (!d) return; c.scrollLeft = primero.current * (d.getBoundingClientRect().width / DIAS_QUE_SE_VEN); alCorrer() }
    acomodar()
    const o = new ResizeObserver(acomodar)
    o.observe(c)
    return () => o.disconnect()
  }, [alCorrer])

  const fin = sumarDias(desde, DIAS_QUE_SE_VEN)
  const senas = reservas.filter(r => r.estado === 'pendiente' && r.entrada && r.entrada >= HOY).sort((a, b) => a.entrada!.localeCompare(b.entrada!))
  const porCobrar = senas.reduce((s, r) => s + Math.max(0, r.sena - pagadoDe(r)), 0)
  const verSena = () => {
    const r = senas[turno % senas.length]
    setTurno(turno + 1); setMarcada(r.id)
    // Un solo pedido para los dos sentidos (la caja y la página): dos seguidos se cancelan entre sí.
    caja.current?.querySelector(`[data-id="${r.id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const lugar = (s: { desde: string; hasta: string }) => ({ '--x': diasEntre(desde, s.desde) + 0.5, '--w': diasEntre(s.desde, s.hasta) }) as CSSProperties
  const enPantalla = (s: Sabana) => s.hasta > sumarDias(desde, visto.i) && s.desde < sumarDias(desde, visto.i + visto.n)
  const tonos = new Set(sabanas.filter(enPantalla).map(s => s.tono))
  const ancho = { '--dias': DIAS_QUE_SE_VEN, '--i': iHoy } as CSSProperties
  // El día tocado adentro de un hueco largo. Con el teclado no hay dónde: el primero.
  const tocarHueco = (e: MouseEvent<HTMLButtonElement>, unidadId: string, h: { desde: string; noches: number }) => {
    const p = negocio.propiedades.find(x => x.id === unidadId)
    if (!p) return
    const k = e.detail === 0 ? 0 : Math.max(0, Math.min(h.noches - 1, Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / col() + 0.5)))
    const entrada = sumarDias(h.desde, k)
    if (esMensual(p) && p.mensual) { onNueva({ unidadId, entrada, meses: p.mensual.minMeses }); return }
    // Con el mínimo de noches si entra en el hueco; si no, solo la llegada, y el formulario dice qué falta.
    const min = Math.max(1, p.tarifa.minNoches)
    onNueva({ unidadId, entrada, ...(min <= h.noches - k ? { salida: sumarDias(entrada, min) } : {}) })
  }

  return (
    <>
      <div className="sog-atajos">
        {senas.length > 0 && <button type="button" className="rv-btn sog-senas" onClick={verSena}><Wallet size={18} aria-hidden /> {cuenta(senas.length, 'seña', 'señas')} por cobrar: {pesos(porCobrar)}</button>}
        <button type="button" className="rv-btn" onClick={onBuscar}><Search size={17} aria-hidden /> Buscar</button>
      </div>
      <section className={`sog${negocio.propiedades.length > 8 ? ' sog-muchas' : ''}`} aria-label="Calendario de ocupación">
        <div className="sog-fijo">
          <div className="sog-nav">
            <button type="button" onClick={() => irA(visto.i - visto.n)} aria-label="Antes"><ChevronLeft size={20} aria-hidden /></button>
            <b aria-live="polite">{rangoTxt(sumarDias(desde, visto.i), sumarDias(desde, visto.i + visto.n - 1))}</b>
            {(visto.i > iHoy || visto.i + visto.n <= iHoy) && <button type="button" onClick={() => irA(iHoy - 1)}>Hoy</button>}
            <button type="button" onClick={() => irA(visto.i + visto.n)} aria-label="Después"><ChevronRight size={20} aria-hidden /></button>
          </div>
          <div ref={dias} className="sog-ancho sog-dias" style={ancho} aria-hidden>
            {Array.from({ length: DIAS_QUE_SE_VEN }, (_, i) => { const f = sumarDias(desde, i); return <span key={f} data-hoy={i === iHoy}>{i === iHoy ? 'Hoy' : DIAS_CORTOS[diaSemana(f)]}<b>{partes(f).dia}</b></span> })}
          </div>
        </div>
        <div ref={caja} className="sog-caja" onScroll={alCorrer} tabIndex={0} role="region" aria-label="Las estadías, día por día">
          <div className="sog-ancho" style={ancho}>
            <div className="sog-hoy" />
            {negocio.propiedades.map((p, i) => {
              const suyas = sabanas.filter(s => s.unidadId === p.id && s.hasta > desde && s.desde < fin)
              return (
                <div key={p.id} className="sog-fila" role="group" aria-label={p.nombre} style={{ '--fob': colorDeLlave(i) } as CSSProperties}>
                  <button type="button" className="sog-nombre" onClick={() => onUnidad(p.id)} aria-label={`Ver el mes de ${p.nombre}`}><Llavero i={i} sigla={siglaDeUnidad(p.nombre)} size={28} />{p.nombre}</button>
                  <div className="sog-cuerda" />
                  {huecosDe(suyas, HOY, fin).map(h => (
                    <button key={h.desde} type="button" className="sog-hueco" style={lugar(h)} onClick={e => tocarHueco(e, p.id, h)} aria-label={`${p.nombre}: libre desde el ${fechaLarga(h.desde).toLowerCase()}${h.hasta < fin ? `, ${cuenta(h.noches, 'noche', 'noches')}` : ''}. Reservar`}>
                      <span>{h.hasta === fin ? 'libre' : h.noches === 1 ? '1 libre' : h.noches === 2 ? '2 libres' : `${h.noches} noches libres`}</span>
                    </button>
                  ))}
                  {suyas.map(s => (
                    <button key={s.id} type="button" data-id={s.id} className="sog-sabana" data-tono={s.tono} data-marcada={marcada === s.id} style={lugar(s)} onClick={() => onAbrir(s)} aria-label={`${p.nombre}: ${s.titulo}, ${rangoTxt(s.desde, s.hasta)}. ${CLAVES[s.tono]}`}>
                      <span className="sog-tela"><span>{(s.tono === 'bloqueo' || s.tono === 'cerrado') && <Lock size={13} aria-hidden />}{s.tono === 'mes' && <Repeat size={14} strokeWidth={2.6} aria-hidden />}{diasEntre(s.desde, s.hasta) <= 4 && s.tono !== 'cerrado' && s.tono !== 'bloqueo' ? nombreDePila(s.titulo) : s.titulo}</span></span>
                    </button>
                  ))}
                </div>
              )
            })}
          </div>
        </div>
      </section>
      <div className="sog-claves">{ORDEN.filter(t => tonos.has(t)).map(t => <span key={t}><i data-tono={t} aria-hidden />{CLAVES[t]}</span>)}</div>
    </>
  )
}
