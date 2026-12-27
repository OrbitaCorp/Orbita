// Qué hay libre: la pantalla para contestar "¿tenés lugar?" sin pensar. La
// respuesta es un cartel de ruta: HAY LUGAR o COMPLETO, y abajo, como los
// destinos con sus kilómetros, cada cosa libre con su precio. Tocar una la
// reserva; el botón de abajo manda la respuesta escrita por WhatsApp.
//
// Arriba va lo que preguntaron (cuándo y cuántos), con lo más pedido a un
// toque. En alojamiento se pregunta por noches; en canchas, por día y hora; en
// salones, por día. Si no hay, el cartel ofrece lo más cercano que sí hay.
import { useState, type ReactNode } from 'react'
import { ArrowRight, CalendarDays, CalendarRange, Check, ChevronLeft, ChevronRight, Copy, MessageCircle, Minus, Plus, Trophy } from 'lucide-react'
import { DIAS_CORTOS, diaSemana, diasEntre, fechaCorta, fechaLarga, hhmm, mesTxt, partes, rangoTxt, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { franjasDelDia } from '@/lib/reservas/disponibilidad'
import { pesos, precioTurnosSeguidos } from '@/lib/reservas/precio'
import { agruparNoches, chocaRango, motivoNoReservable, nochesEntre, nochesOcupadas, precioEstadia, primeraEntradaLibre, salidaMaxima } from '@/lib/reservas/estadia'
import { CalendarioRango, type Rango } from '@/design-system/reservas/Calendario'
import { Modal } from '@/design-system/reservas/piezas'
import { AHORA, HOY, aperturaDe, bloqueoEn, bloquesLibresEn, capital, clientePorId, cuenta, esMensual, mesesTxt, nochesTxt, ocupadoDelDia, palabrasDe, rangosOcupados, type Cliente, type NegocioAlquiler, type Propiedad, type Reserva, type Salon } from '../datos'
import type { Cambiar } from './CambiosReserva'
import { Facil } from './facil'
import { Llavero } from './LlaveDibujo'
import { siglaDeUnidad } from './llaves'
import { atajosDe, salidaDeAtajo } from './NuevaEstadia'
import { SinUnidades } from './piezas'
import { Detalle, NuevaReserva } from './Reservas'
import { respuestaWhatsApp } from './respuesta'
import { respuestaDeTurnos } from './respuestaTurnos'

interface P {
  negocio: NegocioAlquiler
  reservas: Reserva[]
  clientes: Cliente[]
  onReservar: (r: Reserva, c: Cliente) => Promise<string | null>
  onCambiar: Cambiar
  /** A cargar lo que se alquila, cuando todavía no hay nada. */
  onCargar: () => void
  /** La dirección del sitio, para la respuesta de WhatsApp. En la demo no hay. */
  enlace?: string | null
}

const CSS = `
  .car { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 360px); gap: 0 28px; align-items: start; max-width: 1060px; }
  .car-pregunta { grid-column: 1; }
  .car-pregunta > p { margin: 0 0 8px; font-size: 15px; font-weight: 600; color: var(--color-body); }
  .car-atajos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .car-atajos button, .car-meses button { appearance: none; border: 2px solid var(--color-border); background: var(--color-bg); color: var(--color-text); border-radius: 12px; font: inherit; font-size: 14.5px; line-height: 1.2; font-weight: 700; min-height: 52px; padding: 6px 4px; cursor: pointer; }
  .car-atajos button[aria-pressed='true'], .car-meses button[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); }
  .car-q { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; margin: 8px 0 16px; }
  .car-fechas { appearance: none; border: 2px solid var(--color-border); background: var(--color-bg); color: var(--color-text); border-radius: 12px; font: inherit; font-size: 16px; line-height: 1.2; font-weight: 700; min-height: 58px; padding: 6px 12px; cursor: pointer; display: flex; align-items: center; gap: 10px; text-align: left; }
  .car-fechas svg { flex-shrink: 0; color: var(--color-primary); }
  .car-fechas small { display: block; font-size: 13.5px; font-weight: 500; color: var(--color-body); margin-top: 2px; }
  .car-gente { display: flex; align-items: center; border: 2px solid var(--color-border); background: var(--color-bg); border-radius: 12px; }
  .car-gente button { appearance: none; border: 0; background: none; color: var(--color-text); width: 44px; height: 54px; cursor: pointer; display: grid; place-items: center; border-radius: 10px; }
  .car-gente button:disabled { color: var(--color-subtle); cursor: not-allowed; }
  .car-gente span { min-width: 34px; text-align: center; font-size: 12.5px; line-height: 1.1; color: var(--color-body); }
  .car-gente b { display: block; font-size: 20px; color: var(--color-text); font-variant-numeric: tabular-nums; }
  .car :is(button, a):focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }

  /* El cartel: chapa verde (o roja) con su filo blanco, sobre dos postes. */
  .car-poste { grid-column: 1; position: relative; padding-bottom: 26px; }
  .car-poste::before, .car-poste::after { content: ''; position: absolute; bottom: 0; width: 13px; height: 44px; background: #94A0B5; border-radius: 0 0 3px 3px; }
  .car-poste::before { left: 17%; }
  .car-poste::after { right: 17%; }
  .car-cartel { position: relative; z-index: 1; background: #0B6B42; color: #FFFFFF; border-radius: 18px; padding: 7px; }
  .car-cartel[data-hay='false'] { background: #A3202C; }
  .car-chapa { border: 3px solid #FFFFFF; border-radius: 12px; padding: 14px 4px 4px; }
  .car-chapa h1 { margin: 0; padding: 0 12px; font-size: clamp(42px, 13.2vw, 68px); line-height: 0.92; font-weight: 800; letter-spacing: -0.05em; text-transform: uppercase; }
  .car-chapa > p { margin: 8px 0 12px; padding: 0 12px; font-size: 16px; line-height: 1.35; font-weight: 500; }
  .car-destinos { list-style: none; margin: 0; padding: 0; }
  .car-destinos button { appearance: none; border: 0; border-top: 2px solid rgba(255,255,255,0.32); background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; width: 100%; min-height: 66px; padding: 8px 10px 8px 12px; display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: 11px; }
  .car-destinos li:last-child button { border-radius: 0 0 9px 9px; }
  .car-destinos button:focus-visible { outline: 3px solid #FFFFFF; outline-offset: -4px; }
  @media (hover: hover) { .car-destinos button:hover { background: rgba(255,255,255,0.12); } }
  .car-destinos b { display: block; font-size: 18px; line-height: 1.15; letter-spacing: -0.02em; overflow-wrap: anywhere; }
  .car-destinos small { display: block; font-size: 13.5px; line-height: 1.3; font-weight: 500; margin-top: 2px; }
  .car-destinos strong { font-size: 21px; letter-spacing: -0.035em; font-variant-numeric: tabular-nums; text-align: right; }
  .car-destinos strong small { font-weight: 500; letter-spacing: 0; }
  .car-destinos .alh-llavero path { stroke: #FFFFFF; }
  .car-icono { width: 40px; height: 40px; border-radius: 50%; background: #FFFFFF; color: #0B6B42; display: grid; place-items: center; }
  .car-cartel[data-hay='false'] .car-icono { color: #A3202C; }

  .car-lado { grid-column: 2; grid-row: 1 / span 6; display: flex; flex-direction: column; gap: 16px; min-width: 0; }
  .car-mensaje { background: var(--color-bg); border: 1px solid var(--color-border); border-radius: 16px; padding: 14px; }
  .car-mensaje h2, .car-otras h2, .car-mes h2 { margin: 0; font-size: 17px; font-weight: 700; letter-spacing: -0.015em; color: var(--color-text); }
  .car-mensaje p { margin: 10px 0 0; padding: 11px 13px; border-radius: 4px 14px 14px 14px; background: var(--color-surface-alt); color: var(--color-text); white-space: pre-line; font-size: 15px; line-height: 1.45; overflow-wrap: anywhere; }
  .car-mensaje summary { cursor: pointer; min-height: 44px; display: flex; align-items: center; font-size: 14.5px; font-weight: 600; color: var(--chip-primary-fg); margin-top: 4px; }
  .car-mensaje details ul { list-style: none; margin: 0; padding: 0; font-size: 14px; line-height: 1.5; color: var(--color-body); }
  .car-mandar { display: flex; gap: 8px; margin-top: 12px; }
  .car-mandar .rv-btn { min-height: 52px; font-size: 16px; border-radius: 14px; }
  .car-mandar .rv-btn--primario { flex: 1; }
  .car-otras, .car-mes { grid-column: 1; margin-top: 20px; }
  .car-otras ul { list-style: none; margin: 8px 0 0; padding: 0; }
  .car-otras button { appearance: none; border: 0; border-top: 1px solid var(--color-border); background: none; color: var(--color-body); font: inherit; text-align: left; width: 100%; min-height: 60px; padding: 8px 2px; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; cursor: pointer; font-size: 14.5px; line-height: 1.35; }
  .car-otras button:disabled { cursor: default; }
  .car-otras b { display: block; font-size: 16px; color: var(--color-text); }
  .car-otras .alh-llavero { opacity: 0.6; }
  .car-meses { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; margin: 10px 0 12px; }
  .car-meses button { font-size: 18px; }
  .car-meses small { display: block; font-size: 13px; font-weight: 500; color: var(--color-body); }
  .car-mes .car-cartel { background: #12275A; }
  .car-mes .car-chapa { padding-top: 0; border-width: 2px; }
  .car-mes .car-destinos li:first-child button { border-top: 0; }

  .car-semana { margin-bottom: 16px; }
  .car-semana > div:first-child { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; font-size: 16px; font-weight: 700; color: var(--color-text); }
  .car-semana > div:first-child .rv-btn { width: 46px; min-height: 44px; padding: 0; }
  .car-siete { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
  .car-siete button { appearance: none; border: 2px solid transparent; background: var(--color-bg); color: var(--color-body); border-radius: 12px; font: inherit; font-size: 13px; line-height: 1.2; min-height: 70px; padding: 6px 0; cursor: pointer; }
  .car-siete b { display: block; font-size: 20px; line-height: 1.15; color: var(--color-text); }
  .car-siete i { display: block; width: 8px; height: 8px; border-radius: 50%; margin: 4px auto 0; background: #15935D; }
  .car-siete i[data-hay='false'] { background: none; box-shadow: inset 0 0 0 2px var(--color-subtle); }
  .car-siete button[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); }
  .car-horas { display: grid; grid-template-columns: repeat(auto-fill, minmax(66px, 1fr)); gap: 6px; margin-bottom: 16px; }
  .car-horas button { appearance: none; border: 2px solid var(--color-border); background: var(--color-bg); color: var(--color-text); border-radius: 12px; font: inherit; font-size: 16px; line-height: 1.15; font-weight: 700; min-height: 52px; padding: 5px 2px; cursor: pointer; font-variant-numeric: tabular-nums; }
  .car-horas small { display: block; font-size: 12.5px; font-weight: 500; color: var(--color-body); }
  .car-horas button[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); }
  .car-horas button:disabled { border-style: dashed; background: transparent; color: var(--color-muted); cursor: not-allowed; }

  @media (max-width: 1080px) { .car { grid-template-columns: minmax(0, 1fr); } .car-lado { grid-column: 1; grid-row: auto; display: contents; } .car-mensaje { grid-column: 1; margin-top: 16px; } }
  @media (max-width: 768px) {
    /* Mandar queda siempre a mano: es para lo que se abre esta pantalla. */
    .car-mandar { position: sticky; bottom: calc(12px + env(safe-area-inset-bottom)); z-index: 5; grid-column: 1; }
    .car-mandar .rv-btn { box-shadow: 0 6px 20px rgba(15, 23, 42, 0.22); }
  }
`

export default function Disponibilidad(p: P) {
  const [nueva, setNueva] = useState<Partial<Reserva> | null>(null)
  const [abierta, setAbierta] = useState<string | null>(null)
  const tipo = p.negocio.tipo
  const reserva = abierta ? p.reservas.find(r => r.id === abierta) ?? null : null
  const sub: Sub = { ...p, onNueva: setNueva, onAbrir: setAbierta }
  const vacio = !(p.negocio.unidades.length || p.negocio.salones.length || p.negocio.propiedades.length)
  return (
    <div className="rv-pagina" style={{ paddingBottom: 24 }}>
      <style>{CSS}</style>
      {vacio ? <><h1 className="rv-h1" style={{ marginBottom: 16 }}>Qué hay libre</h1><SinUnidades palabras={palabrasDe(p.negocio)} onCargar={p.onCargar} /></>
        : <div className="car">{tipo === 'cancha' ? <PorHora {...sub} /> : tipo === 'bloque' ? <PorBloque {...sub} /> : <PorNoche {...sub} />}</div>}
      {nueva && <NuevaReserva negocio={p.negocio} reservas={p.reservas} clientes={p.clientes} pre={nueva} onCerrar={() => setNueva(null)} onReservar={p.onReservar} />}
      {reserva && <Detalle negocio={p.negocio} reservas={p.reservas} reserva={reserva} cliente={clientePorId(reserva.clienteId, p.clientes)} onCerrar={() => setAbierta(null)} onCambiar={p.onCambiar} />}
    </div>
  )
}

type Sub = P & { onNueva: (pre: Partial<Reserva>) => void; onAbrir: (id: string) => void }

// ─── El cartel ───────────────────────────────────────────────────────────────

interface Destino { clave: string; dibujo: ReactNode; nombre: string; detalle?: ReactNode; precio?: number; notaPrecio?: string; aria: string; onTocar: () => void }

function Cartel({ hay, texto, destinos, titulo }: { hay: boolean; texto: ReactNode; destinos: Destino[]; titulo?: string }) {
  return (
    <div className="car-poste">
      <section className="car-cartel" data-hay={hay}>
        <div className="car-chapa">
          <h1 aria-live="polite">{titulo ?? (hay ? 'Hay lugar' : 'Completo')}</h1>
          <p>{texto}</p>
          <Destinos destinos={destinos} />
        </div>
      </section>
    </div>
  )
}
/** Cuántos entran en la chapa sin tener que buscar el botón de mandar. */
const EN_LA_CHAPA = 6
function Destinos({ destinos }: { destinos: Destino[] }) {
  const [todos, setTodos] = useState(false)
  return <ul className="car-destinos">
    {(todos ? destinos : destinos.slice(0, EN_LA_CHAPA)).map(d => <li key={d.clave}><button type="button" onClick={d.onTocar} aria-label={d.aria}>{d.dibujo}<span style={{ minWidth: 0 }}><b>{d.nombre}</b>{d.detalle && <small>{d.detalle}</small>}</span><strong>{d.notaPrecio === 'desde' && <small>desde</small>}{d.precio !== undefined && pesos(d.precio)}{d.notaPrecio && d.notaPrecio !== 'desde' && <small>{d.notaPrecio}</small>}</strong><ArrowRight size={20} strokeWidth={2.6} aria-hidden /></button></li>)}
    {!todos && destinos.length > EN_LA_CHAPA && <li><button type="button" style={{ display: 'block', textAlign: 'center', fontSize: 16, fontWeight: 700, minHeight: 52 }} onClick={() => setTodos(true)}>Ver las {destinos.length}</button></li>}
  </ul>
}

/** La respuesta escrita: se lee entera antes de mandarla, y se manda o se copia. */
function Mensaje({ texto, cuentas = [] }: { texto: string; cuentas?: { nombre: string; cuenta: string }[] }) {
  const [estado, setEstado] = useState<'quieto' | 'copiada' | 'fallo'>('quieto')
  const copiar = async () => { try { await navigator.clipboard.writeText(texto); setEstado('copiada') } catch { setEstado('fallo') } }
  return (
    <>
      <section className="car-mensaje" aria-label="La respuesta para mandar">
        <h2>Lo que se manda</h2>
        <p>{texto}</p>
        {cuentas.length > 0 && <details><summary>Cómo sale el precio</summary><ul>{cuentas.map(c => <li key={c.nombre}><b>{c.nombre}:</b> {c.cuenta}</li>)}</ul></details>}
        {estado === 'fallo' && <span className="rv-error" role="alert" style={{ display: 'block', marginTop: 8 }}>No se pudo copiar. Mantené apretado el texto para copiarlo.</span>}
      </section>
      <div className="car-mandar">
        <button type="button" className="rv-btn" onClick={() => void copiar()}>{estado === 'copiada' ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />} {estado === 'copiada' ? 'Copiado' : 'Copiar'}</button>
        <a className="rv-btn rv-btn--primario" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={19} aria-hidden /> Mandar por WhatsApp</a>
      </div>
    </>
  )
}

/** Siete días para elegir, con un punto lleno en los que hay lugar. */
function Semana({ dia, onDia, hay }: { dia: ISO; onDia: (f: ISO) => void; hay: (f: ISO) => boolean }) {
  const desde = sumarDias(HOY, Math.floor(diasEntre(HOY, dia) / 7) * 7)
  return (
    <div className="car-semana">
      <div>
        <button type="button" className="rv-btn" disabled={desde <= HOY} onClick={() => onDia(sumarDias(desde, -7))} aria-label="Semana anterior"><ChevronLeft size={18} aria-hidden /></button>
        <span>{capital(mesTxt(dia))}</span>
        <button type="button" className="rv-btn" onClick={() => onDia(sumarDias(desde, 7))} aria-label="Semana siguiente"><ChevronRight size={18} aria-hidden /></button>
      </div>
      <div className="car-siete" role="group" aria-label="Qué día">
        {Array.from({ length: 7 }, (_, i) => sumarDias(desde, i)).map(f => { const si = hay(f); return <button key={f} type="button" aria-pressed={f === dia} onClick={() => onDia(f)} aria-label={`${fechaLarga(f)}, ${si ? 'hay lugar' : 'sin lugar'}`}>{f === HOY ? 'Hoy' : DIAS_CORTOS[diaSemana(f)]}<b>{partes(f).dia}</b><i data-hay={si} aria-hidden /></button> })}
      </div>
    </div>
  )
}

// ─── Alojamiento: por noche y por mes ────────────────────────────────────────

/** La primera entrada desde `desde` en la que entran `noches` noches seguidas sin pisar nada (hasta un año). */
export function primeraNocheLibre(desde: ISO, noches: number, ocupadas: ReturnType<typeof rangosOcupados>): ISO | null {
  for (let i = 0; i <= 365; i++) {
    const f = sumarDias(desde, i)
    if (!chocaRango(f, sumarDias(f, noches), ocupadas)) return f
  }
  return null
}

function PorNoche({ negocio, reservas, clientes, onNueva, onAbrir, enlace }: Sub) {
  const palabras = palabrasDe(negocio)
  const todas = negocio.propiedades.map((p, i) => ({ p, i, ocupadas: rangosOcupados(negocio, reservas, p.id) }))
  const porNoche = todas.filter(x => !esMensual(x.p)), porMes = todas.filter(x => esMensual(x.p))
  const atajos = atajosDe(HOY).map(a => ({ ...a, hasta: salidaDeAtajo(a, porNoche.map(x => ({ minNoches: x.p.tarifa.minNoches, ocupadas: x.ocupadas }))) ?? a.salida }))
  const [rango, setRango] = useState({ entrada: atajos[0].entrada, salida: atajos[0].hasta })
  const [personas, setPersonas] = useState(2)
  const [meses, setMeses] = useState(3)
  const [eligiendo, setEligiendo] = useState<Rango | null>(null)
  const [mes, setMes] = useState<ISO>(HOY)
  const { entrada, salida } = rango
  const noches = nochesEntre(entrada, salida)
  const maxPersonas = Math.max(1, ...porNoche.map(x => x.p.huespedes))
  const dibujo = (p: Propiedad, i: number) => <Llavero i={i} sigla={siglaDeUnidad(p.nombre)} size={40} />

  const filas = porNoche.map(x => {
    const choque = chocaRango(entrada, salida, x.ocupadas)
    const motivo = choque ? null : x.p.huespedes < personas ? `Entran hasta ${cuenta(x.p.huespedes, 'persona', 'personas')}` : motivoNoReservable(entrada, salida, x.p.tarifa, x.ocupadas)
    return { ...x, choque, motivo, total: precioEstadia(entrada, salida, x.p.tarifa).total }
  })
  const libres = filas.filter(x => !x.choque && !x.motivo).sort((a, b) => a.total - b.total)
  // Si no hay nada: la fecha más cercana de cada una, para esa gente y ese largo. Una sola persona no puede esperar un año: hasta tres.
  const cerca = libres.length ? [] : porNoche.filter(x => x.p.huespedes >= personas).flatMap(x => { const n = Math.max(noches, x.p.tarifa.minNoches); const f = primeraNocheLibre(entrada, n, x.ocupadas); return f ? [{ ...x, entrada: f, salida: sumarDias(f, n) }] : [] })
    .sort((a, b) => a.entrada.localeCompare(b.entrada)).slice(0, 3)
  const texto = respuestaWhatsApp({ entrada, salida, personas }, {
    libres: libres.map(x => ({ nombre: x.p.nombre, total: x.total })), senaPct: negocio.senaPct, otra: cerca[0] ? { nombre: cerca[0].p.nombre, entrada: cerca[0].entrada, salida: cerca[0].salida } : null,
    enlace: enlace ? (libres.length === 1 ? `${enlace}/reserva?propiedad=${libres[0].p.id}&entrada=${entrada}&salida=${salida}&huespedes=${personas}` : enlace) : null,
  })
  const tomadas = porNoche.map(x => nochesOcupadas(x.ocupadas))
  const cuando = `Del ${rangoTxt(entrada, salida)}, ${nochesTxt(noches)}`

  const mesesLibres = porMes.map(x => {
    const min = x.p.mensual?.minMeses ?? 1
    const desde = primeraEntradaLibre(entrada, Math.max(meses, min), x.ocupadas)
    return { ...x, desde, meses: Math.max(meses, min) }
  })
  return (
    <>
      {porNoche.length > 0 && <>
        <div className="car-pregunta">
          <div className="car-atajos" role="group" aria-label="Lo que más preguntan">
            {atajos.map(a => <button key={a.label} type="button" aria-pressed={entrada === a.entrada && salida === a.hasta} onClick={() => setRango({ entrada: a.entrada, salida: a.hasta })}>{a.label}</button>)}
          </div>
          <div className="car-q">
            <button type="button" className="car-fechas" onClick={() => { setMes(entrada); setEligiendo({ entrada: null, salida: null }) }}><CalendarRange size={22} aria-hidden /><span>{rangoTxt(entrada, salida)}<small>{nochesTxt(noches)}</small></span></button>
            <div className="car-gente" role="group" aria-label="Cuántas personas">
              <button type="button" disabled={personas <= 1} onClick={() => setPersonas(personas - 1)} aria-label="Una menos"><Minus size={18} aria-hidden /></button>
              <span aria-live="polite"><b>{personas}</b>pers.</span>
              <button type="button" disabled={personas >= maxPersonas} onClick={() => setPersonas(personas + 1)} aria-label="Una más"><Plus size={18} aria-hidden /></button>
            </div>
          </div>
        </div>
        <Cartel hay={libres.length > 0}
          texto={libres.length ? `${cuando}. Tocá abajo para reservar.` : cerca.length ? `${cuando}. Lo más cerca que hay:` : `${cuando}. No hay otra fecha para ${cuenta(personas, 'persona', 'personas')}.`}
          destinos={libres.length ? libres.map(x => {
            const tope = salidaMaxima(entrada, x.ocupadas)
            return { clave: x.p.id, dibujo: dibujo(x.p, x.i), nombre: x.p.nombre, detalle: tope && tope > salida ? `puede quedarse hasta el ${fechaCorta(tope)}` : `hasta ${cuenta(x.p.huespedes, 'persona', 'personas')}`, precio: x.total, aria: `Reservar ${x.p.nombre}, ${pesos(x.total)}`, onTocar: () => onNueva({ unidadId: x.p.id, entrada, salida, huespedes: personas }) }
          }) : cerca.map(x => ({ clave: x.p.id, dibujo: dibujo(x.p, x.i), nombre: rangoTxt(x.entrada, x.salida), detalle: x.p.nombre, precio: precioEstadia(x.entrada, x.salida, x.p.tarifa).total, aria: `Ver ${x.p.nombre} del ${rangoTxt(x.entrada, x.salida)}`, onTocar: () => setRango({ entrada: x.entrada, salida: x.salida }) }))} />
        <div className="car-lado"><Mensaje key={texto} texto={texto} cuentas={libres.map(x => { const c = precioEstadia(entrada, salida, x.p.tarifa); return { nombre: x.p.nombre, cuenta: agruparNoches(c.noches).map(g => `${g.noches} × ${pesos(g.precio)}${g.temporada ? ` (${g.temporada.toLowerCase()})` : ''}`).join(' + ') + (c.limpieza > 0 ? ` + limpieza ${pesos(c.limpieza)}` : '') } })} /></div>
        {filas.length > libres.length && (
          <section className="car-otras">
            <h2>{libres.length ? 'Las que no están' : 'Quién las tiene'}</h2>
            <ul>{filas.filter(x => x.choque || x.motivo).map(x => {
              const r = x.choque?.tipo === 'reserva' ? reservas.find(y => y.id === x.choque!.id) : undefined
              const min = x.p.tarifa.minNoches
              const alMinimo = !x.choque && x.p.huespedes >= personas && noches < min
              return <li key={x.p.id}><button type="button" disabled={!r && !alMinimo} onClick={() => (r ? onAbrir(r.id) : setRango({ entrada, salida: sumarDias(entrada, min) }))}>{dibujo(x.p, x.i)}<span><b>{x.p.nombre}</b>{r ? `${clientePorId(r.clienteId, clientes)?.nombre ?? 'Reservada'}, hasta el ${fechaCorta(x.choque!.salida)}` : x.choque ? `No disponible hasta el ${fechaCorta(x.choque.salida)}` : alMinimo ? `Se alquila desde ${nochesTxt(min)}. Tocá para verlo` : x.motivo}</span>{(r || alMinimo) && <ArrowRight size={18} aria-hidden />}</button></li>
            })}</ul>
          </section>
        )}
      </>}
      {porMes.length > 0 && (
        <section className="car-mes" style={porNoche.length ? undefined : { marginTop: 0 }}>
          {porNoche.length ? <h2>Por mes</h2> : <h1 className="rv-h1">Libre por mes</h1>}
          <div className="car-meses" role="group" aria-label="Cuántos meses">{[1, 2, 3, 6, 12].map(m => <button key={m} type="button" aria-pressed={meses === m} onClick={() => setMeses(m)} aria-label={mesesTxt(m)}>{m === 12 ? 1 : m}<small>{m === 12 ? 'año' : m === 1 ? 'mes' : 'meses'}</small></button>)}</div>
          <div className="car-cartel"><div className="car-chapa"><Destinos destinos={mesesLibres.map(x => ({
            clave: x.p.id, dibujo: dibujo(x.p, x.i), nombre: x.p.nombre, detalle: !x.desde ? 'sin lugar en un año' : x.desde <= HOY ? 'libre desde hoy' : `libre desde el ${fechaCorta(x.desde)}`, precio: x.p.mensual?.precioMes, notaPrecio: 'por mes',
            aria: `${x.p.nombre}: ${x.desde ? `cargar un alquiler de ${mesesTxt(x.meses)} desde el ${fechaCorta(x.desde)}` : 'ver'}`, onTocar: () => onNueva({ unidadId: x.p.id, entrada: x.desde ?? entrada, meses: x.meses }),
          }))} /></div></div>
        </section>
      )}
      {eligiendo && (
        <Modal titulo="¿Qué fechas?" onCerrar={() => setEligiendo(null)} ancho={480}>
          <Facil>
            <CalendarioRango mes={mes} onMes={setMes} hoy={HOY} minMes={HOY} rango={eligiendo} onRango={r => { if (r.entrada && r.salida) { setRango({ entrada: r.entrada, salida: r.salida }); setEligiendo(null) } else setEligiendo(r) }}
              // Un día completo se puede preguntar igual: el cartel dice que no y qué hay cerca.
              estadoDe={f => ({ deshabilitado: f < HOY, aria: tomadas.length > 0 && tomadas.every(t => t.has(f)) ? `todas las ${palabras.unidades} ocupadas` : undefined })} />
            <p className="aln-guia">{eligiendo.entrada ? `Llegan el ${fechaCorta(eligiendo.entrada)}. Ahora tocá el día que se van.` : 'Tocá el día que llegan.'}</p>
          </Facil>
        </Modal>
      )}
    </>
  )
}

// ─── Canchas, salas, boxes: por hora ─────────────────────────────────────────

function PorHora({ negocio, reservas, onNueva, enlace }: Sub) {
  const palabras = palabrasDe(negocio)
  const [dia, setDia] = useState<ISO>(HOY)
  const [hora, setHora] = useState<number | null>(null)
  const libresDe = (id: string, f: ISO) => (bloqueoEn(negocio, id, f) ? [] : franjasDelDia(aperturaDe(negocio, f), ocupadoDelDia(negocio, reservas, id, f), { paso: negocio.pasoMin, duracion: negocio.duracionMin, desde: f === HOY ? AHORA : undefined }).filter(x => x.libre && (f !== HOY || x.inicio >= AHORA)))
  const hay = (f: ISO) => negocio.unidades.some(u => libresDe(u.id, f).length > 0)
  const precio = (tarifa: number, h: number) => precioTurnosSeguidos(tarifa, negocio.duracionMin, 1, diaSemana(dia), h, negocio.reglasPrecio).final
  const filas = negocio.unidades.map(u => ({ u, libres: libresDe(u.id, dia) }))
  const apertura = aperturaDe(negocio, dia)
  const horas = apertura.length ? franjasDelDia(apertura, [], { paso: negocio.pasoMin, duracion: negocio.duracionMin }).map(f => f.inicio).filter(h => dia !== HOY || h >= AHORA) : []
  const cuantas = (h: number) => filas.filter(x => x.libres.some(f => f.inicio === h)).length
  const elegidas = filas.filter(x => (hora === null ? x.libres.length > 0 : x.libres.some(f => f.inicio === hora)))
  // Sin nada ese día (o a esa hora): el día siguiente que sí, o las horas más cercanas.
  const proximo = (() => { for (let i = 1; i <= 30; i++) { const f = sumarDias(dia, i); if (hay(f)) return f } return null })()
  const otrasHoras = hora === null ? [] : horas.filter(h => cuantas(h) > 0).sort((a, b) => Math.abs(a - hora) - Math.abs(b - hora) || a - b).slice(0, 3)
  const cuando = `${dia === HOY ? 'Hoy' : capital(fechaCorta(dia))}${hora !== null ? ` a las ${hhmm(hora)}` : ''}`
  const icono = <span className="car-icono" aria-hidden><Trophy size={20} /></span>
  const cambiarDia = (f: ISO) => { setDia(f); setHora(null) }
  const texto = respuestaDeTurnos(dia, HOY, elegidas.map(({ u, libres }) => ({ nombre: u.nombre, horas: libres.map(f => ({ inicio: f.inicio, precio: precio(u.tarifaHora, f.inicio) })) })), { ...(hora !== null ? { hora } : {}), proximo, enlace })
  return (
    <>
      <div className="car-pregunta">
        <Semana dia={dia} onDia={cambiarDia} hay={hay} />
        {horas.length > 0 && (
          <div className="car-horas" role="group" aria-label="A qué hora">
            {horas.map(h => { const n = cuantas(h); return <button key={h} type="button" aria-pressed={hora === h} disabled={n === 0} onClick={() => setHora(hora === h ? null : h)} aria-label={`${hhmm(h)}, ${n ? cuenta(n, 'libre', 'libres') : 'sin lugar'}`}>{hhmm(h)}<small>{n ? cuenta(n, 'libre', 'libres') : 'nada'}</small></button> })}
          </div>
        )}
      </div>
      <Cartel hay={elegidas.length > 0} titulo={!apertura.length ? 'Cerrado' : undefined}
        texto={elegidas.length ? (hora === null ? `${cuando}. Tocá una hora arriba para ver los precios.` : `${cuando}. Tocá ${palabras.genero === 'm' ? 'uno' : 'una'} para reservar.`) : `${cuando}. ${otrasHoras.length || proximo ? 'Lo más cerca que hay:' : 'Nada en los próximos 30 días.'}`}
        destinos={elegidas.length ? elegidas.map(({ u, libres }) => ({
          clave: u.id, dibujo: icono, nombre: u.nombre, detalle: hora === null ? `${cuenta(libres.length, 'horario', 'horarios')}, desde las ${hhmm(libres[0].inicio)}` : u.detalle, precio: hora === null ? undefined : precio(u.tarifaHora, hora),
          aria: hora === null ? `Reservar ${u.nombre}` : `Reservar ${u.nombre} a las ${hhmm(hora)}`, onTocar: () => onNueva({ unidadId: u.id, fecha: dia, ...(hora !== null ? { inicio: hora } : {}) }),
        })) : otrasHoras.length ? otrasHoras.map(h => ({ clave: String(h), dibujo: icono, nombre: hhmm(h), detalle: cuenta(cuantas(h), 'libre', 'libres'), aria: `Ver a las ${hhmm(h)}`, onTocar: () => setHora(h) }))
          : proximo ? [{ clave: proximo, dibujo: <span className="car-icono" aria-hidden><CalendarDays size={20} /></span>, nombre: capital(fechaLarga(proximo)), aria: `Ver el ${fechaLarga(proximo)}`, onTocar: () => cambiarDia(proximo) }] : []} />
      <div className="car-lado"><Mensaje key={texto} texto={texto} /></div>
    </>
  )
}

// ─── Salones: por bloque ─────────────────────────────────────────────────────

function PorBloque({ negocio, reservas, onNueva, enlace }: Sub) {
  const [dia, setDia] = useState<ISO>(HOY)
  const libresDe = (s: Salon, f: ISO) => (!negocio.apertura.dias.includes(diaSemana(f)) || bloqueoEn(negocio, s.id, f) ? [] : bloquesLibresEn(negocio, reservas, s, f).filter(b => f !== HOY || b.inicio >= AHORA))
  const hay = (f: ISO) => negocio.salones.some(s => libresDe(s, f).length > 0)
  const desde = (s: Salon) => (s.paquetes.length ? Math.min(...s.paquetes.map(x => x.precio)) : undefined)
  const libres = negocio.salones.flatMap(s => libresDe(s, dia).map(b => ({ s, b })))
  const abre = negocio.apertura.dias.includes(diaSemana(dia))
  // Los próximos tres días con lugar: para un cumpleaños se busca una fecha, no una hora.
  const cerca = libres.length ? [] : Array.from({ length: 60 }, (_, i) => sumarDias(dia, i + 1)).filter(hay).slice(0, 3)
  const icono = <span className="car-icono" aria-hidden><CalendarDays size={20} /></span>
  const texto = respuestaDeTurnos(dia, HOY, negocio.salones.flatMap(s => { const l = libresDe(s, dia); return l.length ? [{ nombre: s.nombre, horas: l.map(b => ({ inicio: b.inicio, fin: b.fin })), desde: desde(s) }] : [] }), { proximo: cerca[0] ?? null, enlace })
  const cuando = dia === HOY ? 'Hoy' : capital(fechaLarga(dia))
  return (
    <>
      <div className="car-pregunta"><Semana dia={dia} onDia={setDia} hay={hay} /></div>
      <Cartel hay={libres.length > 0} titulo={!abre ? 'Cerrado' : undefined}
        texto={libres.length ? `${cuando}. Tocá uno para reservarlo.` : `${cuando}. ${cerca.length ? 'Lo más cerca que hay:' : 'Nada en los próximos dos meses.'}`}
        destinos={libres.length ? libres.map(({ s, b }) => ({ clave: `${s.id}${b.id}`, dibujo: icono, nombre: s.nombre, detalle: `${b.nombre}, ${hhmm(b.inicio)} a ${hhmm(b.fin)}`, precio: desde(s), notaPrecio: desde(s) !== undefined ? 'desde' : undefined, aria: `Reservar ${s.nombre}, ${b.nombre}`, onTocar: () => onNueva({ unidadId: s.id, fecha: dia, bloqueId: b.id }) }))
          : cerca.map(f => ({ clave: f, dibujo: icono, nombre: capital(fechaCorta(f)), detalle: negocio.salones.filter(s => libresDe(s, f).length).map(s => s.nombre).join(', '), aria: `Ver el ${fechaLarga(f)}`, onTocar: () => setDia(f) }))} />
      <div className="car-lado"><Mensaje key={texto} texto={texto} /></div>
    </>
  )
}
