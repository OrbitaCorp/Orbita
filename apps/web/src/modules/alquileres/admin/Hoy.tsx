// La primera pantalla de un alojamiento: el tablero de llaves de la recepción.
// Arriba, el día en una frase; después, la llave de cada unidad (acá o con el
// huésped) y lo que falta hacer hoy, en orden, con un botón para cada cosa.
// Abajo, la plata por cobrar y la semana.
//
// Pensada para el celular en una mano: todo en una columna, lo de hoy en la
// primera pantalla y "Nueva reserva" siempre al alcance del pulgar. En la
// computadora, la plata y la semana van al costado. Las cuentas: llaves.ts.
import { useState, type ReactNode } from 'react'
import { ArrowRight, Brush, Check, ChevronDown, LogIn, LogOut, MessageCircle, Plus, Undo2, type LucideIcon } from 'lucide-react'
import { DIAS_CORTOS, MESES, diaSemana, fechaCorta, fechaLarga, fechaRelativa, hhmm, diasEntre, partes, rangoTxt, sumarDias, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { AHORA, HOY, capital, clientePorId, cuenta, nochesTxt, pagadoDe, palabrasDe, unidadPorId, type Cliente, type NegocioAlquiler, type Reserva } from '../datos'
import { cuotasDe, deReserva, deTipo, type CambioRegistro, type NuevoRegistro, type Registro, type TipoRegistro } from '../datos/registros'
import { linkWhatsApp } from '../datos/textos'
import { momentoTxt } from '../datos/origen/mapear'
import { RegistrarPago, type Cambiar } from './CambiosReserva'
import { diaDe, ocupadasEstaNoche } from './diaDeHoy'
import { LlaveColgada, Llavero } from './LlaveDibujo'
import { fraseDelDia, llavesDe, movimientosDe, nombreCorto, nombreDePila, yaSeFue, rato, siglaDeUnidad, type EstadoDeLlave, type Llave, type Movimiento } from './llaves'
import { tareasEntre, type Tarea } from './modulos/Limpieza'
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
  /* Hasta cuatro, grandes. Con más, se achican y entran cinco por renglón (en la computadora, las que quepan). */
  .alh-llaves { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); margin: 0 -8px; padding: 0 8px; row-gap: 6px; background: linear-gradient(var(--tab-2), var(--tab-2)) 0 0 / 100% 12px no-repeat; }
  .alh-llaves[data-compacto='true'] { grid-template-columns: repeat(auto-fill, minmax(66px, 1fr)); background: none; }
  .alh-llaves[data-compacto='true'] .alh-puesto { position: relative; padding: 0 2px 8px; border-radius: 0; }
  .alh-llaves[data-compacto='true'] .alh-puesto::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 7px; background: var(--tab-2); }
  .alh-llaves[data-compacto='true'] .alh-llave { position: relative; width: 62px; margin-top: -1px; }
  .alh-llaves[data-compacto='true'] .alh-puesto b { font-size: 12.5px; letter-spacing: -0.02em; margin-top: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .alh-llaves[data-compacto='true'] .alh-puesto span { font-size: 12.5px; margin-top: 1px; }
  .alh-llaves[data-compacto='true'] .alh-etiqueta { font-size: 12px; padding: 2px 7px 2px 5px; margin-top: 2px; }

  @media (min-width: 769px) { .alh-llaves[data-compacto='true'] { grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); } }

  /* Cuántas hay de cada cosa. Tocar un número deja solo esas. */
  .alh-cuentas { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px; padding: 12px 4px; }
  .alh-cuenta { appearance: none; border: 2px solid transparent; background: var(--tab-2); color: var(--tab-suave); border-radius: 12px; font: inherit; font-size: 12.5px; line-height: 1.15; min-height: 58px; padding: 6px 2px; cursor: pointer; }
  .alh-cuenta b { display: block; font-size: 23px; line-height: 1.05; letter-spacing: -0.03em; color: var(--tab-txt); }
  .alh-cuenta[aria-pressed='true'] { background: #FFFFFF; color: #12275A; }
  .alh-cuenta[aria-pressed='true'] b { color: #12275A; }
  .alh-cuenta:disabled { opacity: 0.5; cursor: default; }
  .alh-cuenta:focus-visible, .alh-mas:focus-visible { outline: 3px solid #FFFFFF; outline-offset: -3px; }
  .alh-mas { appearance: none; border: 0; background: var(--tab-2); color: #FFFFFF; border-radius: 12px; font: inherit; font-size: 15px; font-weight: 600; width: calc(100% - 8px); margin: 4px 4px 0; min-height: 46px; cursor: pointer; }

  /* Llega, se va, limpiar: el mismo dibujo y color en el tablero y en las tarjetas. */
  .alh { --llega: #0B7448; --seva: #12275A; --limpiar: #D3E5FF; }
  .alh-puesto .alh-etiqueta { display: inline-flex; align-items: center; gap: 4px; border-radius: 999px; padding: 3px 9px 3px 7px; margin-top: 5px; font-size: 13px; font-weight: 700; color: #12275A; background: #FFFFFF; white-space: nowrap; }
  .alh-puesto .alh-etiqueta[data-que='llega'] { background: #15935D; color: #FFFFFF; }
  .alh-puesto .alh-etiqueta[data-que='limpiar'] { background: var(--limpiar); color: #12275A; }
  .alh-puesto { appearance: none; border: 0; background: none; color: inherit; font: inherit; text-align: center; padding: 0 3px 8px; cursor: pointer; border-radius: 12px; min-width: 0; display: flex; flex-direction: column; align-items: center; }
  .alh-puesto:focus-visible { outline: 3px solid #FFFFFF; outline-offset: -3px; }
  .alh-puesto b { display: block; font-size: 14px; line-height: 1.2; font-weight: 700; margin-top: 4px; max-width: 100%; overflow-wrap: anywhere; }
  .alh-puesto span { display: block; font-size: 13px; line-height: 1.25; margin-top: 3px; color: var(--tab-suave); max-width: 100%; overflow-wrap: anywhere; }
  .alh-puesto[data-hoy='true'] span:not(.alh-etiqueta) { color: var(--tab-txt); }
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
  .alh-mov { background: var(--color-bg); border: 1px solid var(--color-border); border-radius: 16px; overflow: hidden; }
  .alh-mov:not([data-hecho]) { display: grid; grid-template-columns: 78px minmax(0, 1fr); }
  /* El talón: qué pasa y a qué hora, sin leer el resto. */
  .alh-talon { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: 10px 4px; text-align: center; font-size: 14px; font-weight: 700; line-height: 1.15; background: var(--seva); color: #FFFFFF; }
  .alh-talon[data-que='llega'] { background: var(--llega); }
  .alh-talon[data-que='limpiar'] { background: var(--limpiar); color: #12275A; }
  .dark .alh-talon[data-que='seVa'] { background: #2C4A8F; }
  .alh-talon b { font-size: 19px; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .alh-talon small { font-size: 12.5px; font-weight: 500; }
  .alh-mov[data-plegada='true'] .alh-talon { padding: 8px 4px; font-size: 13px; }
  .alh-mov[data-plegada='true'] .alh-talon small { display: none; }
  .alh-mov[data-plegada='true'] .alh-talon b { font-size: 16px; }
  .alh-mov[data-plegada='true'] .alh-cuerpo { padding: 8px 12px; display: flex; align-items: center; }
  .alh-cuerpo { padding: 12px; min-width: 0; }
  .alh-nota { margin: 8px 0 0; padding: 8px 10px; border-radius: 10px; background: var(--color-surface-alt); font-size: 14px; line-height: 1.35; color: var(--color-text); }
  .alh-mov-info { appearance: none; border: 0; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; width: 100%; padding: 0; display: grid; grid-template-columns: 38px minmax(0, 1fr) auto; gap: 10px; align-items: center; border-radius: 8px; min-height: 44px; }
  .alh-mov-info:focus-visible, .alh-cobro-info:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 3px; }
  .alh-mov-info b { display: block; font-size: 17px; line-height: 1.2; color: var(--color-text); overflow-wrap: anywhere; }
  .alh-mov-info small { display: block; font-size: 14px; line-height: 1.35; color: var(--color-body); margin-top: 2px; }
  .alh-debe { font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--chip-warning-fg); display: inline-flex; align-items: center; gap: 4px; }
  .alh-tarde { color: var(--chip-error-fg); font-weight: 600; }
  .alh-acciones { display: flex; gap: 8px; margin-top: 12px; }
  .alh-acciones .rv-btn { min-height: 46px; font-size: 15px; padding: 0 12px; }
  .alh-acciones .alh-crece { flex: 1 1 0; min-width: 0; min-height: 50px; }
  .alh-acciones .rv-btn--icono { width: 50px; min-height: 50px; }
  /* La plata en dos renglones: un monto largo entra entero en cualquier celular. */
  .alh-acciones .alh-plata { flex-direction: column; gap: 0; font-size: 13px; line-height: 1.15; font-weight: 600; }
  .alh-acciones .alh-plata b { font-size: 16.5px; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .alh-plata, .alh-plata.rv-btn:not(:disabled):hover { background: #FFC83D; color: #2E1D00; border-color: transparent; }
  .alh-mov[data-hecho='true'] { background: transparent; border-style: dashed; padding: 6px 6px 6px 14px; display: flex; align-items: center; gap: 10px; color: var(--color-body); font-size: 14px; }
  .alh-mov[data-hecho='true'] > span { flex: 1; min-width: 0; }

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
  /** Al módulo de los alquileres por mes. */
  onVerContratos?: () => void
  /** Con el módulo Limpieza prendido: lo que hay que limpiar hoy entra en la lista. */
  conLimpieza?: boolean
  /** Anotar que llegó o que se fue. Sin esto (la API todavía no lo guarda) el tablero sale solo de las fechas. */
  llaves?: { registros: Registro[]; crear: (r: NuevoRegistro) => Promise<string | null>; cambiar: <T extends TipoRegistro>(r: Registro<T>, c: CambioRegistro<T>) => Promise<string | null>; borrar: (r: Registro<'llave'>) => Promise<string | null> }
}

/** Hasta cuántas llaves se dibujan grandes; con más, el tablero se achica. */
const GRANDES = 4
/** Cuántas chicas se ven sin tocar "Ver todas": tres renglones de cinco en el celular. */
const CHICAS_A_LA_VISTA = 15
/** Hasta cuántas tarjetas van abiertas; con más, solo la que sigue. */
const TARJETAS_ABIERTAS = 3

const QUE: Record<'llega' | 'seVa' | 'limpiar', { label: string; Icon: LucideIcon }> = { llega: { label: 'Llega', Icon: LogIn }, seVa: { label: 'Se va', Icon: LogOut }, limpiar: { label: 'Limpiar', Icon: Brush } }
const ETIQUETA: Partial<Record<EstadoDeLlave, keyof typeof QUE>> = { entregar: 'llega', volver: 'seVa', limpiar: 'limpiar' }
const CUENTAS: { id: EstadoDeLlave; uno: string; varios: string }[] = [{ id: 'volver', uno: 'se va', varios: 'se van' }, { id: 'limpiar', uno: 'limpiar', varios: 'limpiar' }, { id: 'entregar', uno: 'llega', varios: 'llegan' }, { id: 'afuera', uno: 'se queda', varios: 'se quedan' }, { id: 'libre', uno: 'libre', varios: 'libres' }]
/** Una que hay que limpiar porque hoy entra gente cuenta en las dos cosas. */
const esDe = (l: Llave, e: EstadoDeLlave) => l.estado === e || (e === 'entregar' && l.estado === 'limpiar' && !!l.r)

/** Cuántos cobros se ven sin tocar "Ver todos". */
const COBROS_A_LA_VISTA = 3

export default function Hoy({ negocio, reservas, clientes, reservaAbierta, onAbrirReserva, onCambiar, onVerCalendario, onReservar, onCargar, onVerContratos, conLimpieza = false, llaves: anotador }: P) {
  const [nueva, setNueva] = useState<Partial<Reserva> | null>(null)
  const [cobrando, setCobrando] = useState<string | null>(null)
  const [marcando, setMarcando] = useState<string | null>(null)
  const [todos, setTodos] = useState(false)
  const [solo, setSolo] = useState<EstadoDeLlave | null>(null)
  const [todas, setTodas] = useState(false)
  /** La tarjeta abierta cuando son muchas. null = la primera; '' = ninguna. */
  const [desplegada, setDesplegada] = useState<string | null>(null)
  const [diaElegido, setDiaElegido] = useState<ISO | null>(null)
  const palabras = palabrasDe(negocio)
  const registros = anotador?.registros ?? []
  const d = diaDe(reservas, HOY)
  const enCasa = new Set(d.seVan.filter(r => !yaSeFue(registros, r)).map(r => r.unidadId))
  // Lo que se limpia hoy, desde que se fue la gente. Mientras están adentro no hay nada que hacer.
  const limpiezas = conLimpieza && anotador ? tareasEntre(negocio, reservas, registros, HOY, HOY).filter(t => t.origen !== 'cancelada' && !enCasa.has(t.unidadId)) : []
  const sucias = limpiezas.filter(t => t.registro?.estado !== 'lista')
  const llaves = llavesDe(negocio, d, registros, HOY, new Set(sucias.map(t => t.unidadId)))
  const movs = movimientosDe(negocio, d, registros, AHORA)
  const cliente = (r: Reserva) => clientePorId(r.clienteId, clientes)
  const corto = (r?: Reserva) => nombreDePila((r && cliente(r)?.nombre) ?? '—')
  const nombreDe = (r: Reserva) => unidadPorId(negocio, r.unidadId)?.nombre ?? negocio.nombre
  const falta = (r: Reserva) => Math.max(0, r.total - pagadoDe(r))
  const buscar = (id: string | null) => (id ? reservas.find(r => r.id === id) ?? null : null)
  const abierta = buscar(reservaAbierta), aCobrar = buscar(cobrando)
  const llavero = (r: Pick<Reserva, 'unidadId'>, o: { lleno?: boolean; size?: number } = {}) => { const i = negocio.propiedades.findIndex(p => p.id === r.unidadId); return <Llavero i={Math.max(0, i)} sigla={i >= 0 ? siglaDeUnidad(negocio.propiedades[i].nombre) : '?'} {...o} /> }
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

  const limpia = (t: Tarea, si: boolean) => {
    if (!anotador) return
    const g = t.registro
    void anotar(t.clave, () => (g ? anotador.cambiar(g, { estado: si ? 'lista' : 'pendiente' }) : anotador.crear({ tipo: 'limpieza', estado: 'lista', recursoId: t.unidadId, fecha: HOY, datos: {}, ...(t.reservaId ? { reservaId: t.reservaId } : {}) })))
  }

  // ── El tablero ──
  const dice = (l: Llave): string => {
    if (l.estado === 'libre') return 'Libre'
    if (l.estado === 'cerrada') return `Cerrada hasta ${fechaCorta(l.hasta ?? HOY)}`
    if (l.inquilino) return `${nombreDePila(l.inquilino)}, por mes`
    if (l.airbnb) return `Airbnb, hasta ${fechaCorta(l.hasta ?? HOY)}`
    if (l.estado === 'entregar') return `Llega ${corto(l.r)}`
    if (l.estado === 'volver') return `Se va ${corto(l.r)}`
    if (l.estado === 'limpiar') return l.r ? `Limpiar antes de que llegue ${corto(l.r)}` : 'Limpiar'
    return `${corto(l.r)}, hasta ${fechaCorta(l.r?.salida ?? HOY)}`
  }
  const tocar = (l: Llave) => {
    if (l.r) onAbrirReserva(l.r.id)
    else if (l.estado === 'libre') setNueva({ unidadId: l.p.id, entrada: HOY, salida: sumarDias(HOY, Math.max(1, l.p.tarifa.minNoches)) })
    else if (l.inquilino && onVerContratos) onVerContratos()
    else onVerCalendario()
  }
  /** Hasta qué día está ocupada, corto: "al 19/11". */
  const numero = (l: Llave) => { const f = l.r?.salida ?? l.hasta ?? HOY; const x = partes(f); return `${x.dia}/${x.mes}` }
  const muchas = llaves.length > GRANDES
  const elegidas = solo ? llaves.filter(l => esDe(l, solo)) : llaves
  const visibles = todas || solo ? elegidas : elegidas.slice(0, CHICAS_A_LA_VISTA)
  const compacto = visibles.length > GRANDES
  const cuentas = CUENTAS.map(c => ({ ...c, n: llaves.filter(l => esDe(l, c.id)).length })).filter(c => c.id !== 'limpiar' || c.n > 0)

  // ── La plata ──
  const cobros = [
    ...d.senas.map(r => ({ r, clave: `sena-${r.id}`, monto: Math.max(0, r.sena - pagadoDe(r)), que: <>Seña · {nombreDe(r)}, {rangoTxt(r.entrada!, r.salida!)}{r.seLibera && <><br /><span className="alh-tarde">Se libera el {momentoTxt(r.seLibera)}</span></>}</>, texto: `para confirmar tu reserva en ${nombreDe(r)} (${rangoTxt(r.entrada!, r.salida!)}) falta la seña de ${pesos(Math.max(0, r.sena - pagadoDe(r)))}.` })),
    ...d.deudas.map(r => ({ r, clave: `saldo-${r.id}`, monto: falta(r), que: <>Quedó debiendo · {nombreDe(r)}, se fue el {fechaCorta(r.salida!)}</>, texto: `te escribimos de ${negocio.nombre}: de tu estadía en ${nombreDe(r)} quedaron ${pesos(falta(r))} pendientes.` })),
  ]

  // El mes de quien alquila por mes, desde el día en que vence.
  const meses = deTipo(registros, 'contrato').flatMap(c => cuotasDe(c.datos, HOY).filter(q => q.falta > 0 && q.vence <= HOY).map(q => ({ clave: `${c.id}-${q.periodo}`, c, q })))
  const porCobrar = cobros.reduce((s, x) => s + x.monto, 0) + meses.reduce((s, x) => s + x.q.falta, 0)

  // ── La semana ──
  const semana = Array.from({ length: 6 }, (_, i) => { const fecha = sumarDias(HOY, i + 1); return { fecha, cosas: d.proximos.filter(x => x.fecha === fecha) } })
  const dia = semana.find(x => x.fecha === diaElegido) ?? semana.find(x => x.cosas.length) ?? semana[0]

  const ocupadas = ocupadasEstaNoche(negocio, reservas, HOY)
  const total = negocio.propiedades.length
  const noche = ocupadas === total ? (total === 1 ? 'Esta noche está ocupada' : 'Esta noche está todo ocupado') : ocupadas === 0 ? 'Esta noche no duerme nadie' : `Esta noche: ${ocupadas} de ${total} con gente`

  /** Una tarjeta: el talón con qué y cuándo, y al lado quién, dónde y los botones. Plegada, queda solo el renglón. */
  const tarjeta = (o: { clave: string; unidadId: string; que: keyof typeof QUE; hora: ReactNode; titulo: string; sub: ReactNode; nota?: string; debe?: number; onAbrir?: () => void; acciones: ReactNode }, i: number, cuantas: number) => {
    const { label, Icon } = QUE[o.que]
    const plegable = cuantas > TARJETAS_ABIERTAS
    const abiertaYa = !plegable || (desplegada === null ? i === 0 : desplegada === o.clave)
    return (
      <li key={o.clave} className="alh-mov" data-plegada={!abiertaYa}>
        <span className="alh-talon" data-que={o.que}><Icon size={abiertaYa ? 24 : 19} strokeWidth={2.4} aria-hidden /><span>{label}</span>{o.hora}</span>
        <div className="alh-cuerpo">
          <button type="button" className="alh-mov-info" onClick={() => (plegable ? setDesplegada(abiertaYa ? '' : o.clave) : o.onAbrir?.())} aria-expanded={plegable ? abiertaYa : undefined}>
            {llavero({ unidadId: o.unidadId }, { lleno: o.que !== 'seVa', size: 38 })}
            <span style={{ minWidth: 0 }}><b>{o.titulo}</b><small>{o.sub}</small></span>
            {plegable && <span className="alh-debe">{!abiertaYa && !!o.debe && pesos(o.debe)}<ChevronDown size={18} aria-hidden style={{ color: 'var(--color-muted)', transform: abiertaYa ? 'rotate(180deg)' : undefined }} /></span>}
          </button>
          {abiertaYa && <>
            {o.nota && <p className="alh-nota">{o.nota}</p>}
            <div className="alh-acciones">{o.acciones}</div>
            {plegable && o.onAbrir && <button type="button" className="rv-link" style={{ minHeight: 44, fontSize: 14 }} onClick={o.onAbrir}>Ver la reserva <ArrowRight size={14} aria-hidden /></button>}
          </>}
        </div>
      </li>
    )
  }
  const visitas = (r: Reserva) => reservas.filter(x => x.clienteId === r.clienteId && x.id !== r.id && x.estado !== 'cancelada' && (x.salida ?? '') <= (r.entrada ?? '')).length

  const deMovimiento = (m: Movimiento): Parameters<typeof tarjeta>[0] => {
    const { r, que } = m
    const c = cliente(r)
    const llega = que === 'llega'
    const antes = visitas(r)
    const texto = llega ? `te esperamos hoy en ${nombreDe(r)} desde las ${hhmm(m.hora)}. ¿A qué hora calculás llegar?` : `gracias por elegirnos. Te recordamos que hoy la salida es hasta las ${hhmm(m.hora)}.`
    return {
      clave: `${que}-${r.id}`, unidadId: r.unidadId, que, hora: <><small>{llega ? 'desde las' : 'hasta las'}</small><b>{hhmm(m.hora)}</b></>, titulo: c?.nombre ?? '—', debe: m.falta, onAbrir: () => onAbrirReserva(r.id), nota: c?.nota ?? r.nota,
      sub: <>{nombreDe(r)}<br />{llega ? [cuenta(r.huespedes ?? 1, 'persona', 'personas'), r.entrada && r.salida ? nochesTxt(diasEntre(r.entrada, r.salida)) : '', antes ? `ya vino ${cuenta(antes, 'vez', 'veces')}` : 'primera vez'].filter(Boolean).join(' · ') : m.vencido ? <span className="alh-tarde">{rato(AHORA - m.hora)} tarde</span> : m.recambio ? 'Hoy mismo entra otra persona' : 'Después queda libre'}</>,
      acciones: <>
        {m.falta > 0 && <button type="button" className="rv-btn alh-plata alh-crece" onClick={() => setCobrando(r.id)}>Cobrar <b>{pesos(m.falta)}</b></button>}
        {anotador && <button type="button" className={`rv-btn alh-crece${m.falta > 0 ? '' : ' rv-btn--primario'}`} disabled={marcando === r.id} onClick={() => marcar(m)}>{llega ? 'Ya llegó' : 'Ya se fue'}</button>}
        {whatsapp(r, texto)}
      </>,
    }
  }
  const deLimpieza = (t: Tarea): Parameters<typeof tarjeta>[0] => {
    const g = t.registro?.datos
    const wa = g?.telefono ? linkWhatsApp(g.telefono, `Hola${g.quien ? ` ${g.quien.split(' ')[0]}` : ''}, ya se desocupó ${t.unidad}.${t.para !== undefined ? ` Tiene que estar lista para las ${hhmm(t.para)}.` : ''}`) : null
    return {
      clave: `limpiar-${t.clave}`, unidadId: t.unidadId, que: 'limpiar', hora: t.para !== undefined ? <><small>hasta las</small><b>{hhmm(t.para)}</b></> : <small>sin apuro</small>, titulo: t.unidad,
      sub: [t.para !== undefined ? 'Hoy entra gente' : 'Hoy no entra nadie', g?.quien ? `le toca a ${g.quien}` : ''].filter(Boolean).join(' · '), nota: g?.nota,
      acciones: <>
        <button type="button" className="rv-btn alh-crece" disabled={marcando === t.clave} onClick={() => limpia(t, true)}><Check size={17} aria-hidden /> Ya está limpia</button>
        {wa && <a className="rv-btn rv-btn--icono" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Avisarle a ${g?.quien ?? 'quien limpia'} por WhatsApp`}><MessageCircle size={19} aria-hidden /></a>}
      </>,
    }
  }
  // Una limpieza con alguien por llegar va justo antes que esa llegada; sin apuro, después de todo.
  const pendientes = [
    ...movs.filter(m => !m.hecho).map(m => ({ orden: m.hora + (m.que === 'llega' ? 0.5 : 0), t: deMovimiento(m) })),
    ...sucias.map(t => ({ orden: t.para ?? 24 * 60, t: deLimpieza(t) })),
  ].sort((a, b) => a.orden - b.orden).map(x => x.t)
    // Con "llegan" o "se van" elegido en el tablero, la lista muestra lo mismo.
    .filter(t => !solo || !ETIQUETA[solo] || t.que === ETIQUETA[solo])

  const hechoFila = (clave: string, texto: ReactNode, o: { extra?: ReactNode; deshacer?: () => void; que: string }) => (
    <li key={clave} className="alh-mov" data-hecho="true"><Check size={18} aria-hidden style={{ flexShrink: 0, color: 'var(--chip-success-fg)' }} /><span>{texto}</span>{o.extra}
      {o.deshacer && <button type="button" className="rv-btn rv-btn--fantasma rv-btn--icono" disabled={marcando !== null} onClick={o.deshacer} aria-label={`Deshacer: ${o.que}`}><Undo2 size={18} aria-hidden /></button>}
    </li>
  )
  const hechas = [
    ...movs.filter(m => m.hecho).map(m => {
      const { r, que } = m
      const nombre = cliente(r)?.nombre ?? '—'
      return hechoFila(`${que}-${r.id}`, <><b style={{ color: 'var(--color-text)' }}>{nombre}</b> {que === 'llega' ? 'ya llegó a' : 'ya se fue de'} {nombreDe(r)}{m.falta > 0 && <> · <span className="alh-tarde">falta cobrar {pesos(m.falta)}</span></>}</>, {
        que: `${nombre} ${que === 'llega' ? 'todavía no llegó' : 'todavía no se fue'}`, deshacer: anotador && r.estado !== 'completada' ? () => deshacer(m) : undefined,
        extra: m.falta > 0 && <button type="button" className="rv-btn alh-plata" style={{ minHeight: 44 }} onClick={() => setCobrando(r.id)}>Cobrar</button>,
      })
    }),
    ...limpiezas.filter(t => t.registro?.estado === 'lista').map(t => hechoFila(`limpiar-${t.clave}`, <><b style={{ color: 'var(--color-text)' }}>{t.unidad}</b> ya está limpia</>, { que: `falta limpiar ${t.unidad}`, deshacer: () => limpia(t, false) })),
  ]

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
            {muchas && (
              <div className="alh-cuentas" role="group" aria-label="Ver solo">
                {cuentas.map(c => <button key={c.id} type="button" className="alh-cuenta" aria-pressed={solo === c.id} disabled={c.n === 0} onClick={() => setSolo(solo === c.id ? null : c.id)}><b>{c.n}</b>{c.n === 1 ? c.uno : c.varios}</button>)}
              </div>
            )}
            <div className="alh-llaves" data-compacto={compacto} style={{ '--n': Math.max(muchas ? 2 : 1, visibles.length) } as React.CSSProperties}>
              {visibles.map(l => {
                const que = ETIQUETA[l.estado]
                const e = que ? QUE[que] : null
                return (
                  <button key={l.p.id} type="button" className="alh-puesto" data-hoy={!!e} onClick={() => tocar(l)} aria-label={`${l.p.nombre}: ${dice(l)}. ${l.r ? 'Ver la reserva' : l.estado === 'libre' ? 'Cargar una reserva' : l.inquilino ? 'Ver sus pagos' : 'Ver el calendario'}`}>
                    <LlaveColgada i={l.forma} sigla={l.sigla} esta={l.estado !== 'afuera' && l.estado !== 'volver'} />
                    {/* "Cabaña 12" ya se lee en el llavero: chica, no hace falta repetirlo. */}
                    {!(compacto && nombreCorto(l.p.nombre) === l.sigla) && <b>{compacto ? nombreCorto(l.p.nombre) : l.p.nombre}</b>}
                    {e && <span className="alh-etiqueta" data-que={que}><e.Icon size={compacto ? 12 : 14} strokeWidth={2.6} aria-hidden />{e.label}</span>}
                    {e ? !compacto && l.r && <span>{l.estado === 'limpiar' ? `llega ${corto(l.r)}` : corto(l.r)}</span> : <span>{compacto ? (l.estado === 'libre' ? 'Libre' : l.estado === 'cerrada' ? 'Cerrada' : l.inquilino ? 'Por mes' : `al ${numero(l)}`) : dice(l)}</span>}
                  </button>
                )
              })}
            </div>
            {!solo && llaves.length > CHICAS_A_LA_VISTA && <button type="button" className="alh-mas" onClick={() => setTodas(!todas)}>{todas ? 'Ver menos' : `Ver las ${llaves.length}`}</button>}
          </section>
          {pendientes.length + hechas.length > 0 && <ul className="alh-movs" aria-label="Lo de hoy">{pendientes.map((t, i) => tarjeta(t, i, pendientes.length))}{hechas}</ul>}
        </div>
        <div className="alh-lado">
          {cobros.length + meses.length > 0 && (
            <section className="alh-panel" aria-label="Falta cobrar">
              <div className="alh-panel-cab"><h2>{movs.some(m => m.falta > 0) ? 'Además falta cobrar' : 'Falta cobrar'}</h2><strong>{pesos(porCobrar)}</strong></div>
              {meses.map(({ clave, c, q }) => (
                <div key={clave} className="alh-cobro"><button type="button" className="alh-cobro-info" onClick={onVerContratos}><b>{c.datos.inquilino}<span>{pesos(q.falta)}</span></b><small>Alquiler de {MESES[Number(q.periodo.slice(5)) - 1]} · {negocio.propiedades.find(p => p.id === c.recursoId)?.nombre}, vencía el {fechaCorta(q.vence)}</small></button></div>
              ))}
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
