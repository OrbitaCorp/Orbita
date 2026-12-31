// Los clientes: qué compró cada uno, a quién se le fía, cuánto debe y sus pagos.
import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { Campo, Chip, Encabezado, Modal, Segmentado, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { PosApiError, posApi } from '../datos/api'
import { nuevoId } from '../datos/motor'
import { MEDIOS, leerImporte, nombreMedio, paraCampo, pesos, sumar } from '../datos/plata'
import type { Cliente, Cuenta, Metodo } from '../datos/tipos'
import { Importe } from './Importe'
import { Buscador, Filtro, Tabla } from './Tabla'
import { usePos } from './usePos'

const plano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const cuando = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
const coincide = (c: Cliente, q: string) => plano(`${c.nombre} ${c.telefono ?? ''}`).includes(plano(q.trim()))

/** Elegir a quién se le vende, o anotarlo si es nuevo. Anda sin internet. */
export function ElegirCliente({ onCerrar, onElegir, encima, soloConNombre }: { onCerrar: () => void; onElegir: (id: string | null) => void; encima?: boolean; soloConNombre?: boolean }) {
  const { base, mostrador } = usePos()
  const [q, setQ] = useState('')
  const [nuevo, setNuevo] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  if (nuevo) return <NuevoCliente encima={encima} nombre={q.trim()} onCerrar={() => setNuevo(false)} onListo={onElegir} />
  const lista = base.clientes.filter(c => coincide(c, q)).slice(0, 50)
  return (
    <Modal titulo="Cliente" onCerrar={onCerrar} encima={encima} foco={campo} onEnviar={() => { if (lista.length === 1) onElegir(lista[0].id); else if (!lista.length && q.trim()) setNuevo(true) }}
      pie={<>
        {!soloConNombre && mostrador.ticket.clienteId && <button type="button" className="rv-btn rv-modal-izq" onClick={() => onElegir(null)}>Consumidor final</button>}
        <button type="button" className="rv-btn" onClick={() => setNuevo(true)}><Plus size={16} aria-hidden /> Cliente nuevo</button>
      </>}>
      <div className="pos-pila">
        <input ref={campo} className="rv-input" value={q} onChange={e => setQ(e.target.value)} placeholder="Nombre o teléfono" aria-label="Buscar un cliente" autoComplete="off" />
        <div className="rv-lista">
          {lista.map(c => (
            <button key={c.id} type="button" className="pos-fila" onClick={() => onElegir(c.id)}>
              <b>{c.nombre}</b><small>{c.telefono || 'Sin teléfono'}</small>{c.saldo > 0 && <span className="pos-der pos-n">Debe {pesos(c.saldo)}</span>}
            </button>
          ))}
        </div>
        {!lista.length && <p className="rv-bajada" style={{ margin: 0 }}>{q.trim() ? `No hay nadie con “${q.trim()}”.` : 'Todavía no anotaste clientes.'}</p>}
      </div>
    </Modal>
  )
}

function NuevoCliente({ nombre: inicial, onCerrar, onListo, encima }: { nombre: string; onCerrar: () => void; onListo: (id: string) => void; encima?: boolean }) {
  const { hacer } = usePos()
  const esTelefono = /^[\d\s+()-]{6,}$/.test(inicial)
  const [nombre, setNombre] = useState(esTelefono ? '' : inicial)
  const [telefono, setTelefono] = useState(esTelefono ? inicial : '')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const guardar = async () => {
    if (guardando) return
    if (!nombre.trim()) { setError('Poné el nombre.'); return }
    setGuardando(true)
    const op = await hacer({ tipo: 'cliente', id: nuevoId(), nombre: nombre.trim(), telefono: telefono.trim() || null })
    setGuardando(false)
    if (op) onListo(op.id)
  }
  return (
    <Modal titulo="Cliente nuevo" onCerrar={onCerrar} encima={encima} onEnviar={() => void guardar()} ancho={420} pie={<button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>Guardar</button>}>
      <div className="pos-pila">
        <Campo label="Nombre" value={nombre} onChange={v => { setNombre(v); setError('') }} error={error || undefined} maxLength={80} autoComplete="off" />
        <Campo label="Teléfono (opcional)" value={telefono} onChange={setTelefono} maxLength={30} inputMode="tel" autoComplete="off" />
      </div>
    </Modal>
  )
}

export default function Clientes() {
  const { base, tiene } = usePos()
  const [q, setQ] = useState('')
  const [quienes, setQuienes] = useState<'todos' | 'deben'>('todos')
  const [abierto, setAbierto] = useState<string | null>(null)
  const [nuevo, setNuevo] = useState(false)
  const deben = base.clientes.filter(c => c.saldo > 0)
  const fia = tiene('fiado') || deben.length > 0
  const lista = base.clientes.filter(c => coincide(c, q) && (quienes === 'todos' || c.saldo > 0)).sort((a, b) => b.saldo - a.saldo || a.nombre.localeCompare(b.nombre, 'es'))
  const cliente = base.clientes.find(c => c.id === abierto)
  const boton = <button type="button" className="rv-btn rv-btn--primario" onClick={() => setNuevo(true)}><Plus size={16} aria-hidden /> Cliente nuevo</button>
  return (
    <div className="rv-pagina">
      <Encabezado titulo={fia ? 'Clientes y fiado' : 'Clientes'} acciones={base.clientes.length ? boton : undefined}
        bajada={deben.length ? `Te deben ${pesos(sumar(...deben.map(c => c.saldo)))} entre ${deben.length} ${deben.length === 1 ? 'cliente' : 'clientes'}.` : fia ? 'Nadie te debe nada.' : 'Quiénes te compran y qué se llevaron.'} />
      {base.clientes.length === 0
        ? <Vacio titulo="Todavía no hay clientes" texto={fia ? 'Anotá a quienes les fiás. También los podés anotar al cobrar una venta.' : 'Anotá a los de siempre, con su teléfono. En cada venta elegís a quién fue.'} accion={boton} />
        : <section className="rv-card pos-caja-lista">
          <div className="pos-barra">
            <Buscador label="Buscar un cliente" placeholder="Nombre o teléfono" valor={q} onCambio={setQ} />
            {deben.length > 0 && <Filtro label="Quiénes" valor={quienes} onCambio={setQuienes} opciones={[{ id: 'todos', label: 'Todos', cuantos: base.clientes.length }, { id: 'deben', label: 'Deben', cuantos: deben.length }]} />}
          </div>
          {lista.length ? <Tabla label="Clientes" filas={lista.slice(0, 200)} clave={c => c.id} onAbrir={c => setAbierto(c.id)} bajo={c => c.telefono || (c.ultimo ? `Último movimiento: ${cuando(c.ultimo)}` : 'Sin teléfono')} columnas={[
            { titulo: 'Cliente', de: c => <b>{c.nombre}</b> },
            { titulo: 'Teléfono', de: c => c.telefono || '—' },
            ...(fia ? [
              { titulo: 'Último movimiento', de: (c: Cliente) => (c.ultimo ? cuando(c.ultimo) : '—') },
              { titulo: 'Se le fía hasta', de: (c: Cliente) => (c.limite === null ? 'Sin límite' : pesos(c.limite)), der: true },
              { titulo: 'Debe', de: (c: Cliente) => (c.saldo > 0 ? <Chip tono="aviso">{pesos(c.saldo)}</Chip> : c.saldo < 0 ? `A favor ${pesos(-c.saldo)}` : 'Al día'), der: true, movil: 'lado' as const },
            ] : []),
          ]} /> : <p className="pos-nada">No hay nadie con “{q.trim()}”.</p>}
        </section>}
      {cliente && <CuentaDelCliente cliente={cliente} onCerrar={() => setAbierto(null)} />}
      {nuevo && <NuevoCliente nombre="" onCerrar={() => setNuevo(false)} onListo={id => { setNuevo(false); setAbierto(id) }} />}
    </div>
  )
}

function CuentaDelCliente({ cliente, onCerrar }: { cliente: Cliente; onCerrar: () => void }) {
  const { puede, estado } = usePos()
  const [cuenta, setCuenta] = useState<Cuenta | { error: string } | null>(null)
  const [ventana, setVentana] = useState<'cobrar' | 'editar' | null>(null)
  const [elegido, setVer] = useState<'cuenta' | 'compras' | null>(null)
  // A quien no se le fía nunca, lo que interesa es qué compró.
  const ver = elegido ?? (cuenta && !('error' in cuenta) && !cuenta.movimientos.length ? 'compras' : 'cuenta')
  const sinMandar = estado.cola.length
  // Con cada cambio del saldo (un pago recién cobrado) y cuando la cola se vacía, se vuelve a pedir.
  useEffect(() => {
    let vigente = true
    posApi.cuenta(cliente.id).then(c => { if (vigente) setCuenta(c) }, (e: PosApiError) => { if (vigente) setCuenta({ error: e.status === 404 ? 'Todavía no se guardó: aparece cuando vuelva internet.' : 'Los movimientos se ven con internet.' }) })
    return () => { vigente = false }
  }, [cliente.id, cliente.saldo, sinMandar])
  return (
    <>
      <Modal titulo={cliente.nombre} bajada={cliente.telefono ?? undefined} onCerrar={onCerrar} pie={<>
        {puede('clientes') && <button type="button" className="rv-btn rv-modal-izq" onClick={() => setVentana('editar')}>Editar</button>}
        <button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana('cobrar')}>Anotar un pago</button>
      </>}>
        <div className="pos-pila">
          <div>
            <div className="rv-muted" style={{ fontSize: 14 }}>{cliente.saldo < 0 ? 'Tiene a favor' : 'Debe'}{cliente.limite !== null && ` · límite ${pesos(cliente.limite)}`}</div>
            <div className="pos-grande pos-n">{pesos(Math.abs(cliente.saldo))}</div>
          </div>
          {cuenta && !('error' in cuenta) && <Segmentado label="Qué ver" valor={ver} onChange={setVer} lleno opciones={[{ id: 'cuenta', label: 'Cuenta' }, { id: 'compras', label: `Compras (${cuenta.compras.cantidad})` }]} />}
          {!cuenta ? <Cargando texto="Buscando sus movimientos…" /> : 'error' in cuenta ? <p className="rv-bajada" style={{ margin: 0 }}>{cuenta.error}</p> : ver === 'compras' ? <LoQueCompro {...cuenta.compras} /> : !cuenta.movimientos.length ? <p className="rv-bajada" style={{ margin: 0 }}>Todavía no tiene movimientos.</p> : (
            <div className="rv-lista">
              {cuenta.movimientos.map(m => (
                <div key={m.id} className="pos-fila">
                  <b>{m.tipo === 'PAGO' ? `Pagó${m.metodo ? ` con ${nombreMedio(m.metodo).toLowerCase()}` : ''}` : m.tipo === 'ANULACION' ? 'Venta anulada' : `Se llevó fiado${m.venta ? ` · Nº ${m.venta.numero}` : ''}`}</b>
                  <small>{[cuando(m.fecha), m.quien, m.venta?.detalle, m.nota].filter(Boolean).join(' · ')}</small>
                  <span className="pos-der pos-n" style={m.monto < 0 ? { color: 'var(--chip-success-fg)' } : undefined}>{m.monto > 0 ? `+${pesos(m.monto)}` : pesos(m.monto)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
      {ventana === 'cobrar' && <CobrarFiado cliente={cliente} onCerrar={() => setVentana(null)} />}
      {ventana === 'editar' && <EditarCliente cliente={cliente} onCerrar={() => setVentana(null)} />}
    </>
  )
}

function LoQueCompro({ cantidad, total, ultimas }: Cuenta['compras']) {
  if (!cantidad) return <p className="rv-bajada" style={{ margin: 0 }}>Todavía no compró. En Vender, elegilo arriba de la venta y queda a su nombre.</p>
  return (
    <>
      <dl className="pos-cifras"><div><dt>{cantidad === 1 ? 'Una compra' : `${cantidad} compras`}</dt><dd className="pos-n">{pesos(total)}</dd></div></dl>
      <div className="rv-lista">{ultimas.map(v => <div key={v.id} className="pos-fila"><b>{v.detalle}</b><small>{cuando(v.fecha)} · Nº {v.numero}</small><span className="pos-der pos-n">{pesos(v.total)}</span></div>)}</div>
    </>
  )
}

function CobrarFiado({ cliente, onCerrar }: { cliente: Cliente; onCerrar: () => void }) {
  const { base, hacer, avisar } = usePos()
  const [texto, setTexto] = useState(cliente.saldo > 0 ? paraCampo(cliente.saldo) : '')
  const [metodo, setMetodo] = useState<Metodo>('CASH')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const monto = leerImporte(texto)
  const guardar = async () => {
    if (guardando) return
    if (!monto) { setError('Poné cuánto pagó.'); return }
    setGuardando(true)
    const op = await hacer({ tipo: 'cobro_fiado', id: nuevoId(), cajaId: base.caja?.id ?? null, clienteId: cliente.id, monto, metodo, nota: null })
    setGuardando(false)
    if (op) { avisar('Pago anotado', `${cliente.nombre} pagó ${pesos(monto)}.`); onCerrar() }
  }
  return (
    <Modal titulo={`Pago de ${cliente.nombre}`} onCerrar={onCerrar} encima onEnviar={() => void guardar()} foco={campo} ancho={440} pie={<button type="submit" className="rv-btn rv-btn--primario rv-btn--lg rv-btn--ancho" disabled={guardando}>Anotar el pago</button>}>
      <div className="pos-pila">
        <Importe ref={campo} label="Cuánto paga" value={texto} onChange={v => { setTexto(v); setError('') }} error={error} />
        <div className="pos-opciones" role="group" aria-label="Medio de pago">{MEDIOS.map(m => <button key={m.id} type="button" className="rv-btn" aria-pressed={metodo === m.id} onClick={() => setMetodo(m.id)}>{m.nombre}</button>)}</div>
        {monto !== null && monto > 0 && <div className="pos-total"><span>{sumar(cliente.saldo, -monto) < 0 ? 'Le queda a favor' : 'Queda debiendo'}</span><strong className="pos-n" style={{ fontSize: 24 }}>{pesos(Math.abs(sumar(cliente.saldo, -monto)))}</strong></div>}
        {!base.caja && metodo === 'CASH' && <p className="rv-bajada" style={{ margin: 0 }}>La caja está cerrada: este efectivo no se va a sumar a ninguna.</p>}
      </div>
    </Modal>
  )
}

function EditarCliente({ cliente, onCerrar }: { cliente: Cliente; onCerrar: () => void }) {
  const { motor, avisar } = usePos()
  const [nombre, setNombre] = useState(cliente.nombre)
  const [telefono, setTelefono] = useState(cliente.telefono ?? '')
  const [limite, setLimite] = useState(cliente.limite === null ? '' : paraCampo(cliente.limite))
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const guardar = async () => {
    const l = limite.trim() ? leerImporte(limite) : null
    if (limite.trim() && l === null) { setError('El límite no es un importe.'); return }
    if (!nombre.trim()) { setError('Poné el nombre.'); return }
    setGuardando(true)
    try {
      await posApi.cambiarCliente(cliente.id, { nombre: nombre.trim(), telefono: telefono.trim() || null, limite: l })
      void motor.refrescar()
      avisar('Cliente guardado')
      onCerrar()
    } catch (e) { setError((e as Error).message); setGuardando(false) }
  }
  return (
    <Modal titulo="Editar cliente" onCerrar={onCerrar} encima onEnviar={() => void guardar()} ancho={440} pie={<button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>Guardar</button>}>
      <div className="pos-pila">
        <Campo label="Nombre" value={nombre} onChange={setNombre} maxLength={80} autoComplete="off" />
        <Campo label="Teléfono" value={telefono} onChange={setTelefono} maxLength={30} inputMode="tel" autoComplete="off" />
        <Importe grande={false} label="Hasta cuánto se le fía" value={limite} onChange={setLimite} placeholder="Sin límite" ayuda="Si se pasa, la caja avisa pero deja vender." />
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
}
