// Jugadores: quién juega y quién ya puso su parte. La plata es de la reserva:
// cobrar una parte registra un pago ahí y, recién cuando quedó, marca a la
// persona. Lo que la reserva tenga pagado de más (la seña) se ve y se puede
// asignar a alguien sin cobrarlo de nuevo.
import { useState } from 'react'
import { Check, Copy, Divide, MessageCircle, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { pesos } from '@/lib/reservas/precio'
import { Area, Campo, Chip, Encabezado, Modal, Nota, Seccion, Vacio } from '@/design-system/reservas/piezas'
import { AHORA, HOY, METODOS_DE_PAGO, clientePorId, cuenta, pagadoDe, type MetodoDePago, type NegocioAlquiler, type Reserva } from '../../datos'
import { deReserva, type DatosDe, type Registro } from '../../datos/registros'
import { linkWhatsApp } from '../../datos/textos'
import { cambioPorPago } from '../CambiosReserva'
import { CampoNumero } from '../configuracion/comun'
import { BotonConfirmar } from '../piezas'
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

function Resumen({ texto, telefono, quien }: { texto: string; telefono: string; quien: string }) {
  const [estado, setEstado] = useState<'quieto' | 'copiado' | 'fallo'>('quieto')
  const copiar = async () => { try { await navigator.clipboard.writeText(texto); setEstado('copiado') } catch { setEstado('fallo') } }
  const wa = linkWhatsApp(telefono, texto)
  return (
    <Seccion titulo="Quién falta, para mandar" bajada="WhatsApp lo abre escrito. No se manda solo.">
      <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 14 }}>{texto}</p>
      <div className="rv-fila" style={{ marginTop: 12 }}>
        <button type="button" className="rv-btn rv-btn--sm" onClick={() => void copiar()}>{estado === 'copiado' ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} <span aria-live="polite">{estado === 'copiado' ? 'Copiado' : 'Copiar'}</span></button>
        {wa && <a className="rv-btn rv-btn--sm" href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} aria-hidden /> WhatsApp a {quien}</a>}
      </div>
      {estado === 'fallo' && <p className="rv-error" role="alert" style={{ margin: '8px 0 0' }}>No se pudo copiar. Mantené apretado el texto para copiarlo.</p>}
    </Seccion>
  )
}

export default function Jugadores({ negocio, reservas, clientes, modulo, registros, reservaInicial, crear, cambiar, onCambiarReserva, onVerReserva }: PropsModulo) {
  const [reservaId, setReservaId] = useState(() => {
    if (reservaInicial) return reservaInicial
    const vigentes = reservasVigentes(reservas)
    return (vigentes.find(r => (r.fecha ?? '') > HOY || (r.fin ?? 0) > AHORA) ?? vigentes[0])?.id ?? ''
  })
  const [ventana, setVentana] = useState<null | { que: 'agregar' } | { que: 'editar' | 'cobrar'; id: string }>(null)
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
  const cliente = reserva ? clientePorId(reserva.clienteId, clientes) : undefined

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

  return (
    <div className="rv-pagina">
      <Encabezado titulo={modulo.label} bajada={modulo.para} />
      <div className="rv-pila">
        <div style={{ maxWidth: 560 }}><ElegirReserva negocio={negocio} reservas={reservas} clientes={clientes} valor={reservaId} onChange={id => { setReservaId(id); setError('') }} /></div>
        {!reserva || !c ? <Vacio titulo="Elegí una reserva" texto="Vas a ver quién juega y quién ya pagó su parte." /> : reserva.estado === 'cancelada' ? <Vacio titulo="Esa reserva está cancelada" texto="Elegí otra." /> : (
          <>
            <Seccion titulo={quienDe(reserva, clientes)} bajada={dondeYCuando(negocio, reserva)} acciones={<button type="button" className="rv-btn rv-btn--sm" onClick={() => onVerReserva(reserva.id)}>Ver reserva</button>}>
              <div className="rv-fila" style={{ gap: '6px 20px' }}>
                <span>Total <b className="rv-num">{pesos(reserva.total)}</b></span>
                <span>Pagado <b className="rv-num">{pesos(c.pagado)}</b></span>
                <span>{c.saldo > 0 ? <>Falta <b className="rv-num">{pesos(c.saldo)}</b></> : <Chip tono="ok">Pagada entera</Chip>}</span>
              </div>
            </Seccion>
            <Seccion titulo={jugadores.length ? cuenta(jugadores.length, 'jugador', 'jugadores') : 'Jugadores'} bajada={jugadores.length ? (pendientes.length ? `${pendientes.length === 1 ? 'Falta' : 'Faltan'} pagar ${pendientes.length}: ${pesos(c.falta)}` : 'Pagaron todos.') : undefined}
              acciones={<button type="button" className="rv-btn rv-btn--sm rv-btn--primario" onClick={() => setVentana({ que: 'agregar' })}><Plus size={15} aria-hidden /> Agregar</button>}>
              {jugadores.length === 0 ? <p className="rv-ayuda" style={{ margin: 0 }}>Agregá a los que juegan y dividí el total entre todos.</p> : (
                <>
                  {pendientes.length > 0 && (
                    <div className="rv-fila" style={{ marginBottom: 10, gap: 8 }}>
                      <button type="button" className="rv-btn rv-btn--sm" disabled={ocupado || aMedias} onClick={() => void directo(dividirEntre(jugadores, c.porDividir), 'Total dividido')}><Divide size={15} aria-hidden /> Dividir el total</button>
                      {c.sinAsignar > 0 && c.saldo > 0 && <button type="button" className="rv-btn rv-btn--sm" disabled={ocupado || aMedias} onClick={() => void directo(dividirEntre(jugadores, c.saldo), 'Lo que falta quedó dividido')}>Dividir solo lo que falta ({pesos(c.saldo)})</button>}
                      <span className="rv-ayuda">En partes iguales, entre los que no pagaron.</span>
                    </div>
                  )}
                  {c.sinAsignar > 0 && pendientes.length > 0 && <div style={{ marginBottom: 10 }}><Nota tono="info">La reserva tiene <b>{pesos(c.sinAsignar)}</b> pagados que no son de nadie de esta lista (la seña, por ejemplo). Si los puso alguien de acá, tocá «Ya lo pagó»: se marca sin cobrar de nuevo.</Nota></div>}
                  {c.falta !== c.saldo && pendientes.length > 0 && <p className="rv-ayuda" style={{ margin: '0 0 8px' }}>Las partes que faltan suman {pesos(c.falta)} y de la reserva {c.saldo > 0 ? `faltan ${pesos(c.saldo)}` : 'no falta nada'}.</p>}
                  {error && <p className="rv-error" role="alert" style={{ margin: '0 0 8px' }}>{error}</p>}
                  <ul className="rv-lista" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                    {jugadores.map(j => {
                      const marcaPendiente = sinMarcar[j.id] !== undefined
                      const no = marcaPendiente ? null : motivoDeNoCobrar(j, c.saldo)
                      return (
                        <li key={j.id} className="rv-item" style={{ flexWrap: 'wrap' }}>
                          <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                            <span className="rv-item-titulo" style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{j.nombre}</span>
                            <span className="rv-item-sub"><span className="rv-num">{pesos(j.monto)}</span>{!j.pagado && no ? ` · ${no}` : ''}{marcaPendiente ? ' · El pago está en la reserva: falta marcarlo.' : ''}</span>
                          </div>
                          {j.pagado ? <Chip tono="ok"><Check size={13} aria-hidden /> Pagó{j.metodo ? ` · ${(METODOS_DE_PAGO.find(m => m.id === j.metodo)?.label ?? '').toLowerCase()}` : ''}</Chip> : (
                            <div className="rv-fila" style={{ gap: 8 }}>
                              {!no && <button type="button" className="rv-btn rv-btn--sm" disabled={ocupado} onClick={() => { setError(''); setVentana({ que: 'cobrar', id: j.id }) }} aria-label={marcaPendiente ? `Marcar que pagó ${j.nombre}` : `Cobrar la parte de ${j.nombre}`}><Wallet size={15} aria-hidden /> {marcaPendiente ? 'Marcar' : 'Cobrar'}</button>}
                              {!marcaPendiente && j.monto > 0 && j.monto <= c.sinAsignar && registro && <button type="button" className="rv-btn rv-btn--sm" disabled={ocupado} onClick={() => void directo(marcar(registro, j.id, reserva.pagoMetodo).jugadores, `${j.nombre} quedó marcado. No se cobró de nuevo.`)} aria-label={`${j.nombre} ya lo pagó: marcar sin cobrar`}>Ya lo pagó</button>}
                              {!marcaPendiente && <>
                                <button type="button" className="rv-btn rv-btn--sm" disabled={ocupado} onClick={() => setVentana({ que: 'editar', id: j.id })} aria-label={`Editar a ${j.nombre}`}><Pencil size={15} aria-hidden /></button>
                                <BotonConfirmar pregunta="¿Quitar?" onConfirmar={() => void directo(jugadores.filter(x => x.id !== j.id), 'Jugador quitado')}><Trash2 size={15} aria-hidden /><span className="rv-sr">Quitar a {j.nombre}</span></BotonConfirmar>
                              </>}
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </>
              )}
            </Seccion>
            {pendientes.length > 0 && <Resumen key={reserva.id + c.falta} texto={resumenDeFaltan(negocio, reserva, jugadores)} telefono={cliente?.telefono ?? ''} quien={cliente?.nombre.split(' ')[0] ?? ''} />}
          </>
        )}
      </div>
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
