// La primera pantalla de un alojamiento: el tablero de llaves de la recepción.
// Arriba, el día en una frase; después, la llave de cada unidad (acá o con el
// huésped) y lo que falta hacer hoy, en orden, con un botón para cada cosa.
// Abajo, la plata por cobrar y la semana.
//
// Pensada para el celular en una mano: todo en una columna, lo de hoy en la
// primera pantalla y "Nueva reserva" siempre al alcance del pulgar. En la
// computadora, la plata y la semana van al costado. Las cuentas: llaves.ts.
import { useState, type ReactNode } from 'react'
import { ArrowRight, Check, MessageCircle, Plus, Undo2 } from 'lucide-react'
import { DIAS_CORTOS, diaSemana, fechaCorta, fechaLarga, fechaRelativa, hhmm, partes, rangoTxt, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { AHORA, HOY, capital, clientePorId, cuenta, pagadoDe, palabrasDe, unidadPorId, type Cliente, type NegocioAlquiler, type Reserva } from '../datos'
import { deReserva, type CambioRegistro, type NuevoRegistro, type Registro } from '../datos/registros'
import { linkWhatsApp } from '../datos/textos'
import { momentoTxt } from '../datos/origen/mapear'
import { RegistrarPago, type Cambiar } from './CambiosReserva'
import { diaDe, ocupadasEstaNoche } from './diaDeHoy'
import { LlaveColgada, Llavero } from './LlaveDibujo'
import { fraseDelDia, llavesDe, movimientosDe, rato, siglaDeUnidad, type Llave, type Movimiento } from './llaves'
import { SinUnidades } from './piezas'
import { Detalle, NuevaReserva } from './Reservas'

const CSS = `
  /* El tablero tiene su propio color, igual en claro y en oscuro: es un objeto, no una tarjeta más. */
  .alh { --tab: #12275A; --tab-2: #1D3878; --tab-txt: #FFFFFF; --tab-suave: #C3D3F5; --fob-txt: #12275A; --metal: #A9C0F2;
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 380px); gap: 20px 24px; align-items: start; }
  .dark .alh { --tab: #14264F; --tab-2: #21396F; }
  .alh-pagina { padding-bottom: 24px; }
  .alh-dia { font-size: 14px; color: var(--color-body); margin: 0 0 6px; }
  .alh-frase { font-size: clamp(33px, 9.6vw, 46px); line-height: 1; font-weight: 700; letter-spacing: -0.035em; color: var(--color-text); margin: 0; text-wrap: balance; }
  .alh-cab { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 16px; }

  .alh-tablero { background: var(--tab); color: var(--tab-txt); border-radius: 20px; padding: 0 8px 14px; overflow: hidden; }
  .alh-riel { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); }
  .alh-riel::before { content: ''; grid-column: 1 / -1; height: 12px; margin: 0 -8px; background: var(--tab-2); }
  .alh-riel + .alh-riel { margin-top: 10px; }
  .alh-puesto { appearance: none; border: 0; background: none; color: inherit; font: inherit; text-align: center; padding: 0 3px 8px; cursor: pointer; border-radius: 12px; min-width: 0; display: flex; flex-direction: column; align-items: center; }
  .alh-puesto:focus-visible { outline: 3px solid #FFFFFF; outline-offset: -3px; }
  .alh-puesto b { display: block; font-size: 14px; line-height: 1.2; font-weight: 700; margin-top: 4px; max-width: 100%; overflow-wrap: anywhere; }
  .alh-puesto span { display: block; font-size: 13px; line-height: 1.25; margin-top: 3px; color: var(--tab-suave); max-width: 100%; overflow-wrap: anywhere; }
  .alh-puesto[data-hoy='true'] span { color: var(--tab-txt); font-weight: 600; }
  .alh-llave { width: min(100%, 132px); height: auto; margin-top: -3px; overflow: visible; }
  .alh-gancho { fill: none; stroke: var(--metal); stroke-width: 4; stroke-linecap: round; }
  .alh-aro { fill: none; stroke: var(--metal); stroke-width: 3; }
  .alh-metal { fill: none; stroke: var(--metal); stroke-width: 6.5; stroke-linecap: round; stroke-linejoin: round; }
  .alh-fob { fill: var(--fob); stroke: var(--fob); stroke-width: 2; }
  .alh-llave text { fill: var(--fob-txt); font-weight: 800; letter-spacing: -0.03em; }
  .alh-cuelga { transform-origin: 64px 16px; transform-box: view-box; transition: transform 420ms cubic-bezier(0.22, 1, 0.36, 1); }
  /* Afuera: queda el lugar vacío, con la silueta de la llave que falta. */
  .alh-llave[data-esta='false'] :is(.alh-aro, .alh-metal) { opacity: 0; }
  .alh-llave[data-esta='false'] .alh-fob { fill: transparent; stroke: var(--fob); stroke-width: 2.5; stroke-dasharray: 6 6; }
  .alh-llave[data-esta='false'] text { fill: var(--fob); }
  .alh-llave :is(.alh-aro, .alh-metal, .alh-fob, text) { transition: opacity 300ms ease, fill 300ms ease, stroke 300ms ease; }
  @media (prefers-reduced-motion: no-preference) {
    .alh-puesto[data-hoy='true'] .alh-llave[data-esta='true'] .alh-cuelga { animation: alh-vaiven 2.4s ease-in-out 1; }
    @media (hover: hover) { .alh-puesto:hover .alh-cuelga { transform: rotate(5deg); } }
  }
  @keyframes alh-vaiven { 0% { transform: rotate(9deg); } 25% { transform: rotate(-7deg); } 50% { transform: rotate(4deg); } 75% { transform: rotate(-2deg); } 100% { transform: rotate(0); } }
  @media (prefers-reduced-motion: reduce) { .alh-cuelga, .alh-llave * { transition: none !important; } }

  /* Lo de hoy: la hora manda. */
  .alh-movs { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  .alh-mov { background: var(--color-bg); border: 1px solid var(--color-border); border-radius: 16px; padding: 14px; }
  .alh-mov-info { appearance: none; border: 0; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; width: 100%; padding: 0; display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; gap: 12px; align-items: center; border-radius: 8px; }
  .alh-mov-info:focus-visible, .alh-cobro-info:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 3px; }
  .alh-mov-info b { display: block; font-size: 17px; line-height: 1.2; color: var(--color-text); overflow-wrap: anywhere; }
  .alh-mov-info small { display: block; font-size: 14px; line-height: 1.35; color: var(--color-body); margin-top: 2px; }
  .alh-hora { text-align: right; font-size: 22px; line-height: 1; font-weight: 700; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; color: var(--color-text); }
  .alh-hora i { display: block; font-style: normal; font-size: 13px; font-weight: 500; letter-spacing: 0; color: var(--color-muted); margin-bottom: 4px; }
  .alh-tarde { color: var(--chip-error-fg); font-weight: 600; }
  .alh-acciones { display: flex; gap: 8px; margin-top: 12px; }
  .alh-acciones .rv-btn { min-height: 46px; font-size: 15px; padding: 0 12px; }
  .alh-acciones .alh-crece { flex: 1 1 0; min-width: 0; }
  .alh-plata, .alh-plata.rv-btn:not(:disabled):hover { background: #FFC83D; color: #2E1D00; border-color: transparent; }
  .alh-mov[data-hecho='true'] { background: transparent; border-style: dashed; padding: 6px 6px 6px 14px; display: flex; align-items: center; gap: 10px; color: var(--color-body); font-size: 14px; }
  .alh-mov[data-hecho='true'] > span { flex: 1; min-width: 0; }

  .alh-llavero { display: block; flex-shrink: 0; }
  /* En blanco, un color claro necesita borde para que la forma se lea. */
  .alh-llavero path { fill: var(--fob); stroke: var(--fob-txt); stroke-width: 3; }
  .alh-llavero text { fill: var(--fob-txt); font-weight: 800; letter-spacing: -0.03em; }
  .alh-llavero[data-lleno='false'] path { fill: transparent; stroke-dasharray: 7 6; }
  .dark .alh-llavero path { stroke: var(--fob); }
  .dark .alh-llavero[data-lleno='false'] text { fill: var(--fob); }

  .alh-lado { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
  .alh-panel { background: var(--color-bg); border: 1px solid var(--color-border); border-radius: 16px; padding: 16px 14px; }
  .alh-panel-cab { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  .alh-panel h2 { margin: 0; font-size: 17px; font-weight: 700; letter-spacing: -0.015em; color: var(--color-text); }
  .alh-panel-cab strong { font-size: 20px; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; color: var(--chip-warning-fg); }
  .alh-cobro { display: flex; align-items: center; gap: 8px; margin-top: 12px; }
  .alh-cobro-info { appearance: none; border: 0; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; flex: 1; min-width: 0; min-height: 44px; padding: 0; border-radius: 8px; }
  .alh-cobro-info b { display: flex; justify-content: space-between; gap: 10px; font-size: 15px; font-weight: 600; color: var(--color-text); }
  .alh-cobro-info b span { font-variant-numeric: tabular-nums; }
  .alh-cobro-info small { display: block; font-size: 13px; line-height: 1.35; color: var(--color-body); margin-top: 1px; }
  .alh .rv-btn--icono { width: 46px; min-height: 46px; flex-shrink: 0; }

  .alh-semana { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px; margin: 12px 0 0; }
  .alh-sem-dia { appearance: none; border: 2px solid transparent; background: var(--color-surface-alt); border-radius: 12px; font: inherit; color: var(--color-body); padding: 8px 2px; min-height: 92px; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 13px; }
  .alh-sem-dia b { font-size: 19px; line-height: 1.1; letter-spacing: -0.02em; color: var(--color-text); }
  .alh-sem-dia[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); }
  .alh-sem-dia:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .alh-marcas { display: flex; flex-wrap: wrap; justify-content: center; gap: 3px; margin-top: 4px; font-size: 12px; font-weight: 600; }
  .alh-del-dia { margin: 12px 0 0; padding: 0; list-style: none; }
  .alh-del-dia button { appearance: none; border: 0; background: none; font: inherit; color: var(--color-body); cursor: pointer; width: 100%; min-height: 48px; padding: 4px 0; text-align: left; display: flex; align-items: center; gap: 10px; font-size: 15px; border-radius: 8px; }
  .alh-del-dia button:focus-visible { outline: 2px solid var(--color-primary); }
  .alh-del-dia b { color: var(--color-text); font-weight: 600; }

  .alh-pie { display: none; }
  @media (max-width: 1080px) { .alh { grid-template-columns: minmax(0, 1fr); gap: 20px; } }
  @media (max-width: 768px) {
    .alh-cab .rv-btn { display: none; }
    .alh-pie { display: block; position: sticky; bottom: calc(12px + env(safe-area-inset-bottom)); z-index: 5; margin-top: 16px; }
    .alh-pie .rv-btn { width: 100%; min-height: 52px; font-size: 16px; border-radius: 14px; box-shadow: 0 6px 20px rgba(15, 23, 42, 0.22); }
  }
  @media (max-width: 380px) { .alh-acciones .rv-btn { padding: 0 8px; font-size: 14px; } }
  @media (max-width: 340px) { .alh-acciones { flex-wrap: wrap; } .alh-acciones .alh-crece { flex-basis: 100%; } }
`

interface P {
  negocio: NegocioAlquiler
  reservas: Reserva[]
  clientes: Cliente[]
  /** La reserva abierta en la ficha (viaja en ?reserva=) y cómo abrir otra o cerrar (null). */
  reservaAbierta: string | null
  onAbrirReserva: (id: string | null) => void
  onCambiar: Cambiar
  onVerCalendario: () => void
  onReservar: (r: Reserva, c: Cliente) => Promise<string | null>
  onCargar: () => void
  /** Anotar que llegó o que se fue. Sin esto (la API todavía no lo guarda) el tablero sale solo de las fechas. */
  llaves?: { registros: Registro[]; crear: (r: NuevoRegistro) => Promise<string | null>; cambiar: (r: Registro<'llave'>, c: CambioRegistro<'llave'>) => Promise<string | null>; borrar: (r: Registro<'llave'>) => Promise<string | null> }
}

/** Cuántas llaves por riel: hasta cuatro entran grandes en un celular. */
export const porRiel = (n: number) => (n <= 4 ? n : n <= 6 ? 3 : 4)

/** Cuántos cobros se ven sin tocar "Ver todos". */
const COBROS_A_LA_VISTA = 3

export default function Hoy({ negocio, reservas, clientes, reservaAbierta, onAbrirReserva, onCambiar, onVerCalendario, onReservar, onCargar, llaves: anotador }: P) {
  const [nueva, setNueva] = useState<Partial<Reserva> | null>(null)
  const [cobrando, setCobrando] = useState<string | null>(null)
  const [marcando, setMarcando] = useState<string | null>(null)
  const [todos, setTodos] = useState(false)
  const [diaElegido, setDiaElegido] = useState<ISO | null>(null)
  const palabras = palabrasDe(negocio)
  const registros = anotador?.registros ?? []
  const d = diaDe(reservas, HOY)
  const llaves = llavesDe(negocio, d, registros, HOY)
  const movs = movimientosDe(negocio, d, registros, AHORA)
  const cliente = (r: Reserva) => clientePorId(r.clienteId, clientes)
  const corto = (r?: Reserva) => { const x = r ? cliente(r)?.nombre ?? '—' : '—'; return /^(familia|flia|grupo|los|las)\b/i.test(x) ? x : x.split(' ')[0] }
  const nombreDe = (r: Reserva) => unidadPorId(negocio, r.unidadId)?.nombre ?? negocio.nombre
  const falta = (r: Reserva) => Math.max(0, r.total - pagadoDe(r))
  const buscar = (id: string | null) => (id ? reservas.find(r => r.id === id) ?? null : null)
  const abierta = buscar(reservaAbierta), aCobrar = buscar(cobrando)
  const llavero = (r: Reserva, o: { lleno?: boolean; size?: number } = {}) => { const i = negocio.propiedades.findIndex(p => p.id === r.unidadId); return <Llavero i={Math.max(0, i)} sigla={i >= 0 ? siglaDeUnidad(negocio.propiedades[i].nombre) : '?'} {...o} /> }
  const whatsapp = (r: Reserva, texto: string) => {
    const c = cliente(r)
    const wa = c?.telefono ? linkWhatsApp(c.telefono, `Hola ${c.nombre.split(' ')[0]}, ${texto}`) : null
    return wa && <a className="rv-btn rv-btn--icono" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${c?.nombre} por WhatsApp`}><MessageCircle size={19} aria-hidden /></a>
  }

  if (!negocio.propiedades.length) {
    return <div className="rv-pagina"><style>{CSS}</style><p className="alh-dia">{fechaLarga(HOY)}</p><h1 className="alh-frase" style={{ marginBottom: 16 }}>Hoy</h1><SinUnidades palabras={palabras} onCargar={onCargar} /></div>
  }

  // ── Llegó, se fue ──
  const anotar = async (id: string, hacer: () => Promise<string | null>) => { setMarcando(id); await hacer(); setMarcando(null) }
  const marcar = (m: Movimiento) => {
    if (!anotador) return
    const ya = deReserva(registros, 'llave', m.r.id)[0]
    void anotar(m.r.id, () => m.que === 'llega' ? anotador.crear({ tipo: 'llave', estado: 'entregada', reservaId: m.r.id, fecha: HOY, datos: { entro: AHORA } })
      : ya ? anotador.cambiar(ya, { estado: 'devuelta', fecha: HOY, datos: { ...ya.datos, salio: AHORA } })
        : anotador.crear({ tipo: 'llave', estado: 'devuelta', reservaId: m.r.id, fecha: HOY, datos: { salio: AHORA } }))
  }
  const deshacer = (m: Movimiento) => {
    const ya = deReserva(registros, 'llave', m.r.id)[0]
    if (!anotador || !ya) return
    // Si se sabía a qué hora había llegado, eso queda.
    void anotar(m.r.id, () => (m.que === 'seVa' && ya.datos.entro !== undefined ? anotador.cambiar(ya, { estado: 'entregada', datos: { entro: ya.datos.entro } }) : anotador.borrar(ya)))
  }

  // ── El tablero ──
  const dice = (l: Llave): string => {
    if (l.estado === 'libre') return 'Libre'
    if (l.estado === 'cerrada') return `Cerrada hasta ${fechaCorta(l.hasta ?? HOY)}`
    if (l.airbnb) return `Airbnb, hasta ${fechaCorta(l.hasta ?? HOY)}`
    if (l.estado === 'entregar') return `Llega ${corto(l.r)}`
    if (l.estado === 'volver') return `Se va ${corto(l.r)}`
    return `${corto(l.r)}, hasta ${fechaCorta(l.r?.salida ?? HOY)}`
  }
  const tocar = (l: Llave) => {
    if (l.r) onAbrirReserva(l.r.id)
    else if (l.estado === 'libre') setNueva({ unidadId: l.p.id, entrada: HOY, salida: sumarDias(HOY, Math.max(1, l.p.tarifa.minNoches)) })
    else onVerCalendario()
  }
  const n = porRiel(llaves.length)
  const rieles = Array.from({ length: Math.ceil(llaves.length / n) }, (_, i) => llaves.slice(i * n, i * n + n))

  // ── La plata ──
  const cobros = [
    ...d.senas.map(r => ({ r, clave: `sena-${r.id}`, monto: Math.max(0, r.sena - pagadoDe(r)), que: <>Seña · {nombreDe(r)}, {rangoTxt(r.entrada!, r.salida!)}{r.seLibera && <><br /><span className="alh-tarde">Se libera el {momentoTxt(r.seLibera)}</span></>}</>, texto: `para confirmar tu reserva en ${nombreDe(r)} (${rangoTxt(r.entrada!, r.salida!)}) falta la seña de ${pesos(Math.max(0, r.sena - pagadoDe(r)))}.` })),
    ...d.deudas.map(r => ({ r, clave: `saldo-${r.id}`, monto: falta(r), que: <>Quedó debiendo · {nombreDe(r)}, se fue el {fechaCorta(r.salida!)}</>, texto: `te escribimos de ${negocio.nombre}: de tu estadía en ${nombreDe(r)} quedaron ${pesos(falta(r))} pendientes.` })),
  ]

  // ── La semana ──
  const semana = Array.from({ length: 6 }, (_, i) => { const fecha = sumarDias(HOY, i + 1); return { fecha, cosas: d.proximos.filter(x => x.fecha === fecha) } })
  const dia = semana.find(x => x.fecha === diaElegido) ?? semana.find(x => x.cosas.length) ?? semana[0]

  const ocupadas = ocupadasEstaNoche(negocio, reservas, HOY)
  const total = negocio.propiedades.length
  const noche = ocupadas === total ? (total === 1 ? 'Esta noche está ocupada' : 'Esta noche está todo ocupado') : ocupadas === 0 ? 'Esta noche no duerme nadie' : `Esta noche: ${ocupadas} de ${total} con gente`

  const movimiento = (m: Movimiento): ReactNode => {
    const { r, que } = m
    const c = cliente(r)
    if (m.hecho) {
      const deshacible = !!anotador && r.estado !== 'completada'
      return (
        <li key={`${que}-${r.id}`} className="alh-mov" data-hecho="true">
          <Check size={18} aria-hidden style={{ flexShrink: 0, color: 'var(--chip-success-fg)' }} />
          <span><b style={{ color: 'var(--color-text)' }}>{c?.nombre ?? '—'}</b> {que === 'llega' ? 'ya llegó a' : 'ya se fue de'} {nombreDe(r)}{m.falta > 0 && <> · <span className="alh-tarde">falta cobrar {pesos(m.falta)}</span></>}</span>
          {m.falta > 0 && <button type="button" className="rv-btn alh-plata" style={{ minHeight: 44 }} onClick={() => setCobrando(r.id)}>Cobrar</button>}
          {deshacible && <button type="button" className="rv-btn rv-btn--fantasma rv-btn--icono" disabled={marcando === r.id} onClick={() => deshacer(m)} aria-label={`Deshacer: ${c?.nombre} ${que === 'llega' ? 'todavía no llegó' : 'todavía no se fue'}`}><Undo2 size={18} aria-hidden /></button>}
        </li>
      )
    }
    const detalle = que === 'llega' ? cuenta(r.huespedes ?? 1, 'huésped', 'huéspedes') : m.vencido ? <span className="alh-tarde">{rato(AHORA - m.hora)} tarde</span> : m.recambio ? 'Hoy mismo entra otra persona' : 'Después queda libre'
    const texto = que === 'llega' ? `te esperamos hoy en ${nombreDe(r)} desde las ${hhmm(m.hora)}. ¿A qué hora calculás llegar?` : `gracias por elegirnos. Te recordamos que hoy la salida es hasta las ${hhmm(m.hora)}.`
    return (
      <li key={`${que}-${r.id}`} className="alh-mov">
        <button type="button" className="alh-mov-info" onClick={() => onAbrirReserva(r.id)}>
          {llavero(r, { lleno: que === 'llega', size: 44 })}
          <span style={{ minWidth: 0 }}><b>{que === 'llega' ? 'Llega' : 'Se va'} {c?.nombre ?? '—'}</b><small>{nombreDe(r)} · {detalle}{m.recambio && que === 'llega' ? ' · limpiar antes' : ''}</small></span>
          <span className="alh-hora"><i>{que === 'llega' ? 'desde' : 'hasta'}</i>{hhmm(m.hora)}</span>
        </button>
        <div className="alh-acciones">
          {m.falta > 0 && <button type="button" className="rv-btn alh-plata alh-crece" style={{ flexGrow: 1.35 }} onClick={() => setCobrando(r.id)}>Cobrar {pesos(m.falta)}</button>}
          {anotador && <button type="button" className={`rv-btn alh-crece${m.falta > 0 ? '' : ' rv-btn--primario'}`} disabled={marcando === r.id} onClick={() => marcar(m)}>{que === 'llega' ? 'Ya llegó' : 'Ya se fue'}</button>}
          {whatsapp(r, texto)}
        </div>
      </li>
    )
  }

  return (
    <div className="rv-pagina alh-pagina">
      <style>{CSS}</style>
      <header className="alh-cab">
        <div><p className="alh-dia">{capital(fechaCorta(HOY))} · {noche.toLowerCase()}</p><h1 className="alh-frase">{fraseDelDia(movs, cliente)}</h1></div>
        <button type="button" className="rv-btn rv-btn--primario" onClick={() => setNueva({})}><Plus size={16} aria-hidden /> Nueva reserva</button>
      </header>
      <div className="alh">
        <div style={{ minWidth: 0 }}>
          <section className="alh-tablero" aria-label={`Las llaves: ${noche.toLowerCase()}`}>
            {rieles.map((fila, i) => (
              <div key={i} className="alh-riel" style={{ '--n': n } as React.CSSProperties}>
                {fila.map(l => {
                  const deHoy = l.estado === 'entregar' || l.estado === 'volver'
                  return (
                    <button key={l.p.id} type="button" className="alh-puesto" data-hoy={deHoy} onClick={() => tocar(l)} aria-label={`${l.p.nombre}: ${dice(l)}. ${l.r ? 'Ver la reserva' : l.estado === 'libre' ? 'Cargar una reserva' : 'Ver el calendario'}`}>
                      <LlaveColgada i={l.forma} sigla={l.sigla} esta={l.estado === 'libre' || l.estado === 'entregar' || l.estado === 'cerrada'} />
                      <b>{l.p.nombre}</b><span>{dice(l)}</span>
                    </button>
                  )
                })}
              </div>
            ))}
          </section>
          {movs.length > 0 && <ul className="alh-movs" aria-label="Lo de hoy">{movs.map(movimiento)}</ul>}
        </div>
        <div className="alh-lado">
          {cobros.length > 0 && (
            <section className="alh-panel" aria-label="Falta cobrar">
              <div className="alh-panel-cab"><h2>{movs.some(m => m.falta > 0) ? 'Además falta cobrar' : 'Falta cobrar'}</h2><strong>{pesos(cobros.reduce((s, x) => s + x.monto, 0))}</strong></div>
              {(todos ? cobros : cobros.slice(0, COBROS_A_LA_VISTA)).map(x => (
                <div key={x.clave} className="alh-cobro">
                  <button type="button" className="alh-cobro-info" onClick={() => setCobrando(x.r.id)} aria-label={`Registrar el pago de ${cliente(x.r)?.nombre}: ${pesos(x.monto)}`}><b>{cliente(x.r)?.nombre ?? '—'}<span>{pesos(x.monto)}</span></b><small>{x.que}</small></button>
                  {whatsapp(x.r, x.texto)}
                </div>
              ))}
              {cobros.length > COBROS_A_LA_VISTA && <button type="button" className="rv-btn rv-btn--ancho" style={{ marginTop: 12, minHeight: 44 }} onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver los ${cobros.length}`}</button>}
            </section>
          )}
          <section className="alh-panel" aria-label="La semana">
            <div className="alh-panel-cab"><h2>Lo que viene</h2><button type="button" className="rv-link" style={{ minHeight: 44, fontSize: 14 }} onClick={onVerCalendario}>Calendario <ArrowRight size={15} aria-hidden /></button></div>
            <div className="alh-semana" role="group" aria-label="Elegí un día">
              {semana.map(({ fecha, cosas }) => (
                <button key={fecha} type="button" className="alh-sem-dia" aria-pressed={fecha === dia.fecha} onClick={() => setDiaElegido(fecha)} aria-label={`${fechaLarga(fecha)}: ${cosas.length ? cuenta(cosas.length, 'movimiento', 'movimientos') : 'sin movimientos'}`}>
                  {DIAS_CORTOS[diaSemana(fecha)]}<b>{partes(fecha).dia}</b>
                  <span className="alh-marcas">{cosas.length > 3 ? cosas.length : cosas.map(x => <span key={`${x.r.id}${x.llega}`}>{llavero(x.r, { lleno: x.llega, size: 15 })}</span>)}</span>
                </button>
              ))}
            </div>
            {dia.cosas.length === 0 ? <p style={{ margin: '14px 0 4px', fontSize: 15, color: 'var(--color-body)' }}>{semana.some(x => x.cosas.length) ? `${fechaRelativa(dia.fecha, HOY)} no entra ni sale nadie.` : 'Nadie entra ni sale en los próximos seis días.'}</p> : (
              <ul className="alh-del-dia">
                {dia.cosas.map(({ r, llega }) => <li key={`${r.id}${llega}`}><button type="button" onClick={() => onAbrirReserva(r.id)}>{llavero(r, { lleno: llega, size: 34 })}<span><b>{llega ? 'Llega' : 'Se va'} {cliente(r)?.nombre ?? '—'}</b><br /><span style={{ fontSize: 14 }}>{nombreDe(r)}{llega ? ` · ${cuenta(r.huespedes ?? 1, 'huésped', 'huéspedes')}` : ''}</span></span></button></li>)}
              </ul>
            )}
          </section>
        </div>
      </div>
      <div className="alh-pie"><button type="button" className="rv-btn rv-btn--primario" onClick={() => setNueva({})}><Plus size={19} aria-hidden /> Nueva reserva</button></div>
      {nueva && <NuevaReserva negocio={negocio} reservas={reservas} clientes={clientes} pre={nueva} onCerrar={() => setNueva(null)} onReservar={onReservar} />}
      {aCobrar && <RegistrarPago reserva={aCobrar} quien={`${cliente(aCobrar)?.nombre ?? '—'} · ${nombreDe(aCobrar)}`} onCerrar={() => setCobrando(null)} onCambiar={onCambiar} />}
      {abierta && <Detalle negocio={negocio} reservas={reservas} reserva={abierta} cliente={cliente(abierta)} onCerrar={() => onAbrirReserva(null)} onCambiar={onCambiar} />}
    </div>
  )
}
