// Jugadores: quién juega y quién ya puso su parte. La plata es de la reserva:
// cobrar una parte registra un pago ahí y, recién cuando quedó, marca a la
// persona. Lo que la reserva tenga pagado de más (la seña) se ve y se puede
// asignar a alguien sin cobrarlo de nuevo.
import { useState } from 'react'
import { Check, Divide, MessageCircle, Pencil, Trash2, Wallet } from 'lucide-react'
import { fechaCorta, hhmm } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Area, Campo, Modal, Nota, Vacio } from '@/design-system/reservas/piezas'
import { AHORA, HOY, METODOS_DE_PAGO, pagadoDe, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../../datos'
import { deReserva, type DatosDe, type Registro } from '../../datos/registros'
import { cambioPorPago } from '../CambiosReserva'
import { CampoNumero } from '../configuracion/comun'
import { Pregunta } from '../facil'
import { CSS_RESUMEN, Titular } from '../resumen'
import { Cobrar, ElegirReserva, dondeYCuando, idCorto, quienDe, reservasVigentes, type PropsModulo } from './comunes'

type Jugador = DatosDe['jugadores']['jugadores'][number]
const MAXIMO = 40

/** `total` en `n` partes que suman exacto. De a cien pesos si las partes son grandes (se paga en efectivo); lo que sobra, a los primeros. */
export function repartir(total: number, n: number): number[] {
  if (n <= 0) return []
  const paso = total / n >= 1000 ? 100 : 1
  const base = Math.floor(total / n / paso) * paso
  const sobra = total - base * n
  const conUnoMas = Math.floor(sobra / paso)
  return Array.from({ length: n }, (_, i) => base + (i < conUnoMas ? paso : 0) + (i === 0 ? sobra - conUnoMas * paso : 0))
}

/** Reparte `monto` entre los que no pagaron. A los que ya pagaron no se los toca. */
export function dividirEntre(jugadores: Jugador[], monto: number): Jugador[] {
  const partes = repartir(Math.max(0, monto), jugadores.filter(j => !j.pagado).length)
  let i = 0
  return jugadores.map(j => (j.pagado ? j : { ...j, monto: partes[i++] }))
}

/** Las cuentas de la lista contra la reserva. */
export function cuentasDe(r: Reserva, jugadores: Jugador[]) {
  const suma = (l: Jugador[]) => l.reduce((s, j) => s + j.monto, 0)
  const marcado = suma(jugadores.filter(j => j.pagado))
  const pagado = pagadoDe(r)
  return {
    pagado, marcado,
    /** Lo que falta cobrar de la reserva: el tope de cualquier cobro. */
    saldo: Math.max(0, r.total - pagado),
    /** Pagado en la reserva que no es de nadie de la lista: la seña, o un pago cuya marca falló. */
    sinAsignar: Math.max(0, pagado - marcado),
    /** Lo que suman las partes de los que faltan. */
    falta: suma(jugadores.filter(j => !j.pagado)),
    /** Para dividir el total: menos lo de los que ya están marcados. */
    porDividir: Math.max(0, r.total - marcado),
  }
}

/** Por qué no se le puede cobrar su parte, o null. */
export function motivoDeNoCobrar(j: Jugador, saldo: number): string | null {
  if (j.pagado) return 'Ya pagó.'
  if (j.monto <= 0) return 'Todavía no tiene su parte.'
  if (saldo <= 0) return 'La reserva ya está pagada entera.'
  if (j.monto > saldo) return `Su parte es más de lo que falta de la reserva (${pesos(saldo)}).`
  return null
}

/** Qué se le puede hacer a uno al tocar su camiseta. Con el pago ya hecho y sin marcar, solo marcarlo. */
export function quePuede(j: Jugador, c: Pick<ReturnType<typeof cuentasDe>, 'saldo' | 'sinAsignar'>, marcaPendiente: boolean): ('cobrar' | 'yaPago' | 'editar' | 'quitar')[] {
  if (j.pagado) return []
  if (marcaPendiente) return ['cobrar']
  return [...(motivoDeNoCobrar(j, c.saldo) ? [] : ['cobrar' as const]), ...(j.monto > 0 && j.monto <= c.sinAsignar ? ['yaPago' as const] : []), 'editar', 'quitar']
}

/** "Ana, Beto y uno por renglón" en una lista de nombres. */
export const leerNombres = (texto: string) => texto.split(/[\n,;]/).map(x => x.trim().slice(0, 60)).filter(Boolean)

const marcar = (registro: Registro<'jugadores'>, id: string, metodo?: MetodoDePago): DatosDe['jugadores'] =>
  ({ jugadores: registro.datos.jugadores.map(j => (j.id === id ? { ...j, pagado: true, ...(metodo ? { metodo } : {}) } : j)) })

/**
 * Cobra la parte de uno: primero el pago en la reserva y, si quedó, la marca. `yaCobrado` es el reintento de una marca que
 * falló: no vuelve a cobrar. Devuelve el motivo (o null) y si el pago quedó hecho.
 */
export async function cobrarParte(o: { reserva: Reserva; registro: Registro<'jugadores'>; jugador: Jugador; metodo: MetodoDePago; yaCobrado: boolean } & Pick<PropsModulo, 'onCambiarReserva' | 'cambiar'>): Promise<{ motivo: string | null; cobrado: boolean }> {
  const { reserva, registro, jugador, metodo } = o
  if (!o.yaCobrado) {
    const no = motivoDeNoCobrar(jugador, cuentasDe(reserva, registro.datos.jugadores).saldo)
    if (no) return { motivo: no, cobrado: false }
    const rechazo = await o.onCambiarReserva(reserva.id, cambioPorPago(reserva, jugador.monto, metodo))
    if (rechazo !== null) return { motivo: rechazo, cobrado: false }
  }
  const sinMarca = await o.cambiar(registro, { datos: marcar(registro, jugador.id, metodo) }, `Pagó ${jugador.nombre}. Quedó anotado en la reserva.`)
  if (sinMarca === null) return { motivo: null, cobrado: true }
  return { motivo: `El pago ya quedó anotado en la reserva, pero no se pudo marcar a ${jugador.nombre}: ${sinMarca} Probá de nuevo: no se cobra otra vez.`, cobrado: true }
}

/** Lo que se le manda al grupo: quién falta y cuánto, con el alias si se cobra por transferencia. */
export function resumenDeFaltan(n: NegocioAlquiler, r: Reserva, jugadores: Jugador[]): string {
  const faltan = jugadores.filter(j => !j.pagado)
  if (!faltan.length) return `${dondeYCuando(n, r)}\nYa pagaron todos. ¡Gracias!`
  const alias = n.pagos.formas.includes('transferencia') && n.pagos.alias ? `\nAlias: ${n.pagos.alias}${n.pagos.titular ? ` (${n.pagos.titular})` : ''}` : ''
  return `${dondeYCuando(n, r)}\n${faltan.length === 1 ? 'Falta pagar' : 'Faltan pagar'}:\n${faltan.map(j => `- ${j.nombre}: ${j.monto > 0 ? pesos(j.monto) : 'a definir'}`).join('\n')}\nEn total: ${pesos(faltan.reduce((s, j) => s + j.monto, 0))}${alias}`
}

function Agregar({ hay, onGuardar, onCerrar }: { hay: number; onGuardar: (nombres: string[]) => Promise<string | null>; onCerrar: () => void }) {
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const nombres = leerNombres(texto)
  const guardar = async () => {
    if (!nombres.length) { setError('Escribí al menos un nombre.'); return }
    if (hay + nombres.length > MAXIMO) { setError(`Entran hasta ${MAXIMO} por reserva.`); return }
    setError(''); setGuardando(true)
    const motivo = await onGuardar(nombres)
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }
  return (
    <Modal titulo="Agregar jugadores" ancho={460} onCerrar={onCerrar} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert">{error}</span>}
      <button type="button" className="rv-btn" onClick={onCerrar} disabled={guardando}>Volver</button>
      <button type="button" className="rv-btn rv-btn--primario" onClick={() => void guardar()} disabled={guardando}>{guardando ? 'Guardando…' : nombres.length > 1 ? `Agregar ${nombres.length}` : 'Agregar'}</button>
    </>}>
      <Area label="Nombres" value={texto} onChange={setTexto} maxLength={2000} placeholder={'Nico\nLucas\nMariano'} ayuda="Uno por renglón o separados por comas. Después dividís cuánto pone cada uno." />
    </Modal>
  )
}

function Editar({ jugador, onGuardar, onCerrar }: { jugador: Jugador; onGuardar: (c: Pick<Jugador, 'nombre' | 'monto'>) => Promise<string | null>; onCerrar: () => void }) {
  const [nombre, setNombre] = useState(jugador.nombre)
  const [monto, setMonto] = useState(jugador.monto)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const guardar = async () => {
    if (!nombre.trim()) { setError('Escribí el nombre.'); return }
    setError(''); setGuardando(true)
    const motivo = await onGuardar({ nombre: nombre.trim(), monto })
    if (motivo === null) { onCerrar(); return }
    setGuardando(false); setError(motivo)
  }
  return (
    <Modal titulo="Editar jugador" ancho={440} onCerrar={onCerrar} onEnviar={() => { if (!guardando) void guardar() }} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert">{error}</span>}
      <button type="button" className="rv-btn" onClick={onCerrar} disabled={guardando}>Volver</button>
      <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
    </>}>
      <div className="rv-pila">
        <Campo label="Nombre" value={nombre} onChange={setNombre} maxLength={60} />
        <CampoNumero label="Su parte" plata valor={monto} onValor={setMonto} />
      </div>
    </Modal>
  )
}

const CSS = `
  /* La formación: cada jugador es una camiseta en la cancha. Llena, pagó; en contorno, falta. */
  .jug { max-width: 760px; }
  .jug-turnos { display: flex; gap: 8px; margin: 0 0 16px; overflow-x: auto; scrollbar-width: none; padding: 2px; }
  .jug-turnos::-webkit-scrollbar { display: none; }
  .jug-turnos button { appearance: none; flex-shrink: 0; max-width: 190px; min-height: 58px; padding: 8px 14px; border: 0; border-radius: 14px; background: var(--color-bg); color: var(--color-body); font: inherit; font-size: 14px; line-height: 1.3; text-align: left; cursor: pointer; }
  .jug-turnos b { display: block; font-size: 16px; color: var(--color-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .jug-turnos button[aria-pressed='true'] { background: #12275A; color: #D5E2FB; } .jug-turnos button[aria-pressed='true'] b { color: #FFFFFF; }
  .jug-cancha { position: relative; border-radius: 22px; padding: 26px 12px 22px; background: repeating-linear-gradient(180deg, #14804F 0 64px, #117347 64px 128px); overflow: hidden; }
  .jug-cancha::before { content: ''; position: absolute; inset: 10px; border: 2px solid rgba(255,255,255,0.45); border-radius: 12px; pointer-events: none; }
  .jug-cancha::after { content: ''; position: absolute; left: 10px; right: 10px; top: 50%; border-top: 2px solid rgba(255,255,255,0.45); pointer-events: none; }
  .jug-cancha ul { position: relative; z-index: 1; list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; justify-content: center; gap: 12px 4px; }
  .jug-cancha li { width: 19%; min-width: 66px; }
  .jug-cancha button { appearance: none; width: 100%; border: 0; background: none; padding: 2px 0; font: inherit; color: #FFFFFF; cursor: pointer; display: grid; justify-items: center; gap: 2px; border-radius: 12px; }
  .jug-cancha button:focus-visible { outline: 3px solid #FFFFFF; outline-offset: 1px; }
  .jug-cancha svg { width: 52px; height: 48px; display: block; }
  .jug-cancha svg path { fill: rgba(6,48,31,0.35); stroke: #FFFFFF; stroke-width: 2.5; stroke-linejoin: round; stroke-dasharray: 5 4; } .jug-cancha svg text { fill: #FFFFFF; font-weight: 800; font-size: 19px; }
  .jug-cancha [data-pago='true'] svg path { fill: #FFFFFF; stroke-dasharray: none; } .jug-cancha [data-pago='true'] svg text { fill: #0B6B42; }
  .jug-cancha b { max-width: 100%; padding: 0 2px; font-size: 13.5px; line-height: 1.15; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; text-shadow: 0 1px 2px rgba(0,0,0,0.35); }
  .jug-cancha small { font-size: 13px; line-height: 1.2; font-variant-numeric: tabular-nums; text-shadow: 0 1px 2px rgba(0,0,0,0.35); }
  .jug-acciones { display: grid; gap: 8px; margin: 14px 0 0; } .jug-acciones .rv-btn { min-height: 52px; font-size: 16px; border-radius: 14px; }
  .jug-acciones > div { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .jug-acciones > div > :only-child { grid-column: 1 / -1; }
`
function Camiseta({ letra, pago }: { letra: string; pago: boolean }) {
  return <svg viewBox="0 0 64 58" aria-hidden><path d="M21 4C24 10 40 10 43 4L60 14L53 27L47 24V54H17V24L11 27L4 14Z" />{pago ? <text x="32" y="40" textAnchor="middle">✓</text> : <text x="32" y="40" textAnchor="middle">{letra}</text>}</svg>
}

export default function Jugadores({ negocio, reservas, clientes, modulo, registros, reservaInicial, crear, cambiar, onCambiarReserva, onVerReserva }: PropsModulo) {
  const [reservaId, setReservaId] = useState(() => {
    if (reservaInicial) return reservaInicial
    const vigentes = reservasVigentes(reservas)
    return (vigentes.find(r => (r.fecha ?? '') > HOY || (r.fin ?? 0) > AHORA) ?? vigentes[0])?.id ?? ''
  })
  const [ventana, setVentana] = useState<null | { que: 'agregar' } | { que: 'ver' | 'editar' | 'cobrar'; id: string }>(null)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  // Pagos que quedaron en la reserva y sin marcar acá: reintentar solo marca.
  const [sinMarcar, setSinMarcar] = useState<Record<string, MetodoDePago>>({})

  const reserva = reservas.find(r => r.id === reservaId)
  const registro = reserva ? deReserva(registros, 'jugadores', reserva.id)[0] : undefined
  const jugadores = registro?.datos.jugadores ?? []
  const c = reserva ? cuentasDe(reserva, jugadores) : null
  const pendientes = jugadores.filter(j => !j.pagado)
  const jugador = ventana && ventana.que !== 'agregar' ? jugadores.find(j => j.id === ventana.id) : undefined
  // Con una marca a medio hacer no se vuelve a dividir: le cambiaría el monto a alguien que ya puso el suyo.
  const aMedias = jugadores.some(j => sinMarcar[j.id] !== undefined)

  const guardar = async (lista: Jugador[], texto: string): Promise<string | null> => {
    if (registro) return cambiar(registro, { datos: { jugadores: lista } }, texto)
    return reserva ? crear({ tipo: 'jugadores', reservaId: reserva.id, datos: { jugadores: lista } }, texto) : 'Elegí una reserva.'
  }
  /** Los botones de la lista, sin ventana: el motivo se ve arriba de ella. */
  const directo = async (lista: Jugador[], texto: string) => {
    if (ocupado) return
    setError(''); setOcupado(true)
    const motivo = await guardar(lista, texto)
    setOcupado(false)
    if (motivo !== null) setError(motivo)
  }
  const cobrar = async (j: Jugador, metodo: MetodoDePago): Promise<string | null> => {
    if (!reserva || !registro) return 'Elegí una reserva.'
    const antes = sinMarcar[j.id]
    const x = await cobrarParte({ reserva, registro, jugador: j, metodo: antes ?? metodo, yaCobrado: antes !== undefined, onCambiarReserva, cambiar })
    if (x.cobrado) setSinMarcar(m => { const { [j.id]: _, ...resto } = m; void _; return x.motivo === null ? resto : { ...resto, [j.id]: antes ?? metodo } })
    return x.motivo
  }

  const vigentes = reservasVigentes(reservas).filter(r => (r.fecha ?? '') > HOY || (r.fin ?? 0) > AHORA)
  // La elegida primero si no está entre las próximas (se llegó desde su ficha).
  const turnos = [...(reserva && !vigentes.slice(0, 8).some(r => r.id === reserva.id) ? [reserva] : []), ...vigentes.slice(0, 8)]
  const texto = reserva ? resumenDeFaltan(negocio, reserva, jugadores) : ''
  const wa = pendientes.length ? `https://wa.me/?text=${encodeURIComponent(texto)}` : null
  const parejo = pendientes.length > 0 && pendientes.every(j => j.monto > 0)
  const marcaDe = (j: Jugador) => sinMarcar[j.id] !== undefined

  return (
    <div className="rv-pagina res jug"><style>{CSS_RESUMEN + CSS}</style>
      <Titular bajada={reserva && c && reserva.estado !== 'cancelada' ? <>{dondeYCuando(negocio, reserva)}. {c.saldo > 0 ? <>Faltan <b>{pesos(c.saldo)}</b> de {pesos(reserva.total)}.</> : <b>Está pagada entera.</b>}</> : modulo.para}>
        <span className="rv-sr">{modulo.label}: </span>{!reserva || !jugadores.length ? '¿Quiénes juegan?' : pendientes.length ? `${pendientes.length === 1 ? 'Falta que pague' : 'Faltan que paguen'} ${pendientes.length}` : 'Pagaron todos'}
      </Titular>
      {turnos.length > 0 && <div className="jug-turnos" role="group" aria-label="Qué reserva">{turnos.map(r => <button key={r.id} type="button" aria-pressed={r.id === reservaId} onClick={() => { setReservaId(r.id); setError('') }}><b>{quienDe(r, clientes)}</b>{r.fecha === HOY ? 'Hoy' : fechaCorta(r.fecha ?? HOY)}, {hhmm(r.inicio ?? 0)}</button>)}</div>}
      {vigentes.length > 8 && <details style={{ margin: '-4px 0 16px' }}><summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer', fontSize: 15, fontWeight: 600 }}>Es otra reserva</summary><ElegirReserva negocio={negocio} reservas={reservas} clientes={clientes} valor={reservaId} onChange={id => { setReservaId(id); setError('') }} /></details>}
      {!reserva || !c ? <Vacio titulo="Elegí una reserva" texto="Vas a ver quién juega y quién ya pagó su parte." /> : reserva.estado === 'cancelada' ? <Vacio titulo="Esa reserva está cancelada" texto="Elegí otra." /> : <>
        <section className="jug-cancha" aria-label="Jugadores">
          <ul>
            {jugadores.map(j => <li key={j.id}><button type="button" data-pago={j.pagado} disabled={ocupado} onClick={() => { setError(''); setVentana({ que: 'ver', id: j.id }) }} aria-label={`${j.nombre}: ${j.pagado ? 'pagó' : marcaDe(j) ? 'falta marcar su pago' : j.monto > 0 ? `falta ${pesos(j.monto)}` : 'sin su parte'}`}><Camiseta letra={j.nombre.trim().charAt(0).toUpperCase()} pago={j.pagado} /><b>{j.nombre}</b><small>{j.pagado ? 'Pagó' : marcaDe(j) ? 'Marcar' : j.monto > 0 ? pesos(j.monto) : 'Sin parte'}</small></button></li>)}
            <li><button type="button" onClick={() => setVentana({ que: 'agregar' })} aria-label="Agregar jugadores"><Camiseta letra="+" pago={false} /><b>Agregar</b></button></li>
          </ul>
        </section>
        {error && <p className="rv-error" role="alert" style={{ margin: '10px 0 0' }}>{error}</p>}
        {pendientes.length > 0 && <div className="jug-acciones">
          {!parejo && <button type="button" className="rv-btn rv-btn--primario" disabled={ocupado || aMedias} onClick={() => void directo(dividirEntre(jugadores, c.sinAsignar > 0 ? c.saldo : c.porDividir), 'Dividido en partes iguales')}><Divide size={18} aria-hidden /> Dividir {pesos(c.sinAsignar > 0 ? c.saldo : c.porDividir)} entre {pendientes.length}</button>}
          {parejo && wa && <a className="rv-btn rv-btn--primario" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={19} aria-hidden /> Mandar al grupo quién falta</a>}
          <div>
            {parejo && c.falta !== c.saldo && c.saldo > 0 && <button type="button" className="rv-btn" disabled={ocupado || aMedias} onClick={() => void directo(dividirEntre(jugadores, c.saldo), 'Lo que falta quedó dividido')}>Repartir los {pesos(c.saldo)}</button>}
            <button type="button" className="rv-btn" onClick={() => onVerReserva(reserva.id)}>Ver la reserva</button>
          </div>
        </div>}
        {c.sinAsignar > 0 && pendientes.length > 0 && <p style={{ margin: '14px 0 0', fontSize: 15, lineHeight: 1.45 }}>Hay <b style={{ color: 'var(--color-text)' }}>{pesos(c.sinAsignar)}</b> pagados que no son de nadie de la lista (la seña, por ejemplo). Si los puso uno de ellos, tocá su camiseta y elegí «Ya lo había pagado».</p>}
      </>}
      {ventana?.que === 'ver' && jugador && reserva && c && (() => {
        const no = marcaDe(jugador) ? null : motivoDeNoCobrar(jugador, c.saldo)
        const j = jugador
        const puede = quePuede(j, c, marcaDe(j))
        if (j.pagado) return <Pregunta titulo={`${j.nombre} ya pagó`} texto={`Puso ${pesos(j.monto)}${j.metodo ? `, ${(METODOS_DE_PAGO.find(m => m.id === j.metodo)?.label ?? '').toLowerCase()}` : ''}. Está anotado en la reserva.`} volver="Cerrar" onVolver={() => setVentana(null)} respuestas={[]} />
        return <Pregunta titulo={j.nombre} texto={marcaDe(j) ? 'El pago ya está en la reserva: falta marcarlo acá.' : j.monto > 0 ? `Le toca poner ${pesos(j.monto)}.${no ? ` ${no}` : ''}` : 'Todavía no tiene su parte.'} volver="Cerrar" onVolver={() => setVentana(null)} respuestas={[
          ...(puede.includes('cobrar') ? [{ label: marcaDe(j) ? 'Marcar que pagó' : `Cobrar ${pesos(j.monto)}`, detalle: 'Queda como un pago de la reserva.', Icon: Wallet, onElegir: () => setVentana({ que: 'cobrar', id: j.id }) }] : []),
          ...(puede.includes('yaPago') && registro ? [{ label: 'Ya lo había pagado', detalle: 'Se marca sin cobrarlo de nuevo.', Icon: Check, onElegir: () => { setVentana(null); void directo(marcar(registro, j.id, reserva.pagoMetodo).jugadores, `${j.nombre} quedó marcado. No se cobró de nuevo.`) } }] : []),
          ...(puede.includes('editar') ? [{ label: 'Cambiar nombre o monto', Icon: Pencil, onElegir: () => setVentana({ que: 'editar', id: j.id }) }, { label: 'Quitar de la lista', peligro: true, Icon: Trash2, onElegir: () => { setVentana(null); void directo(jugadores.filter(x => x.id !== j.id), 'Jugador quitado') } }] : []),
        ]} />
      })()}
      {ventana?.que === 'agregar' && reserva && <Agregar hay={jugadores.length} onCerrar={() => setVentana(null)} onGuardar={nombres => guardar([...jugadores, ...nombres.map(nombre => ({ id: idCorto(), nombre, monto: 0, pagado: false }))], nombres.length === 1 ? 'Jugador agregado' : 'Jugadores agregados')} />}
      {ventana?.que === 'editar' && jugador && !jugador.pagado && <Editar jugador={jugador} onCerrar={() => setVentana(null)} onGuardar={x => guardar(jugadores.map(j => (j.id === jugador.id ? { ...j, ...x } : j)), 'Jugador guardado')} />}
      {ventana?.que === 'cobrar' && jugador && !jugador.pagado && (
        <Cobrar titulo={`La parte de ${jugador.nombre}`} bajada="Se registra como un pago de la reserva." monto={jugador.monto} onCobrar={m => cobrar(jugador, m)} onCerrar={() => setVentana(null)}>
          {sinMarcar[jugador.id] !== undefined && <div style={{ marginBottom: 12 }}><Nota tono="aviso">El pago ya está en la reserva. Al confirmar solo se marca: no se cobra otra vez.</Nota></div>}
        </Cobrar>
      )}
    </div>
  )
}
