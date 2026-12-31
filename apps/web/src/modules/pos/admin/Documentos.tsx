// Encargos (para otro día, con seña) y presupuestos (se guardan sin cobrar). Son lo mismo por dentro: productos con sus
// precios a nombre de alguien. Al cobrarlos van a Vender con los precios que se le dijeron, aunque hayan cambiado.
import { useRef, useState, type ReactNode } from 'react'
import { Area, Campo, Chip, FilaSwitch, Modal, Nota, Segmentado, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { posApi } from '../datos/api'
import { nuevoId } from '../datos/motor'
import type { DatosDelPapel } from '../datos/papel'
import { MEDIOS, leerImporte, nombreMedio, pesos, sumar } from '../datos/plata'
import { diaDeHoy } from '../datos/promos'
import { VACIO, paraGuardar, ticketDe } from '../datos/ticket'
import type { ClaseDocumento, Documento, Metodo } from '../datos/tipos'
import { Importe } from './Importe'
import { Papel, type PapelRef } from './Papel'
import { Barra, CON_TABLERO, Filtro, Tabla } from './Tabla'
import { usePos } from './usePos'
import { useTraer } from './useTraer'
import { Encabezado } from './Cabeza'

const PALABRAS = {
  ENCARGO: { uno: 'Encargo', varios: 'Encargos', vacio: 'Todavía no hay encargos', como: 'Armá la venta en Vender y tocá «Encargo» en lugar de cobrar.' },
  PRESUPUESTO: { uno: 'Presupuesto', varios: 'Presupuestos', vacio: 'Todavía no hay presupuestos', como: 'Armá la venta en Vender y tocá «Presupuesto» en lugar de cobrar.' },
} as const
const enFecha = (iso: string) => new Date(iso).toLocaleString('es-AR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
const enDia = (dia: string) => { const [a, m, d] = dia.split('-').map(Number); return new Date(a, m - 1, d).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }) }
const mas = (dias: number) => { const d = new Date(); d.setDate(d.getDate() + dias); return diaDeHoy(d).fecha }

/** Los encargos que había que tener listos hoy o antes. */
export const paraHoy = (documentos: Documento[] | undefined): number => (documentos ?? []).filter(d => d.clase === 'ENCARGO' && d.entrega && diaDeHoy(new Date(d.entrega)).fecha <= diaDeHoy().fecha).length

export function papelDe(d: Documento): DatosDelPapel {
  const sena = d.sena?.monto ?? 0
  return {
    titulo: PALABRAS[d.clase].uno, numero: null, fecha: d.fecha, vendedor: d.quien, cliente: d.nombre, renglones: d.renglones, descuento: d.descuento, total: d.total, pagos: [], fiado: 0, recibido: null,
    pie: [
      ...(d.entrega ? [['Para el', enFecha(d.entrega)] as [string, string]] : []), ...(d.vence ? [['Vale hasta el', enDia(d.vence)] as [string, string]] : []),
      ...(sena ? [['Seña', pesos(sena)], ['Falta pagar', pesos(sumar(d.total, -sena))]] as [string, string][] : []), ...(d.nota ? [['Nota', d.nota] as [string, string]] : []),
    ],
  }
}

/** Guardar la venta que está armada como encargo o presupuesto, en lugar de cobrarla. */
export function GuardarDocumento({ clase, onCerrar, onListo }: { clase: ClaseDocumento; onCerrar: () => void; onListo: (d: Documento) => void }) {
  const { base, mostrador, setTicket, hacer, cuentaDe, quien } = usePos()
  const { ticket } = mostrador
  const cliente = base.clientes.find(c => c.id === ticket.clienteId)
  const [cuenta] = useState(() => cuentaDe(ticket))
  const [nombre, setNombre] = useState(cliente?.nombre ?? '')
  const [telefono, setTelefono] = useState(cliente?.telefono ?? '')
  const [dia, setDia] = useState(() => mas(clase === 'ENCARGO' ? 1 : 7))
  const [hora, setHora] = useState('10:00')
  const [sena, setSena] = useState('')
  const [medio, setMedio] = useState<Metodo>('CASH')
  const [nota, setNota] = useState('')
  const [error, setError] = useState<{ nombre?: string; dia?: string; sena?: string }>({})
  const [guardando, setGuardando] = useState(false)
  const encargo = clase === 'ENCARGO'
  const guardar = async () => {
    if (guardando) return
    const monto = sena.trim() ? leerImporte(sena) : 0
    const mal = {
      ...(!nombre.trim() && { nombre: 'Poné a nombre de quién.' }), ...((!dia || dia < diaDeHoy().fecha || (encargo && !hora)) && { dia: 'Poné un día de hoy en adelante.' }),
      ...((monto === null || monto > cuenta.total) && { sena: monto === null ? 'Escribila en números.' : 'Es más que el total.' }),
    }
    if (Object.keys(mal).length) { setError(mal); return }
    setGuardando(true)
    const op = await hacer({
      tipo: 'documento', id: nuevoId(), clase, cajaId: base.caja?.id ?? null, clienteId: ticket.clienteId, nombre: nombre.trim(), telefono: telefono.trim() || null, nota: nota.trim() || null,
      // Las promociones de hoy quedan como un descuento fijo: el día que se cobra pueden no estar.
      renglones: paraGuardar(ticket.renglones, []), descuento: sumar(cuenta.subtotal, -cuenta.conPromos, cuenta.descuento, cuenta.cupon?.monto ?? 0), total: cuenta.total,
      sena: encargo && monto ? { metodo: medio, monto } : null, entrega: encargo ? new Date(`${dia}T${hora}`).toISOString() : null, vence: encargo ? null : dia,
    })
    setGuardando(false)
    if (!op || op.tipo !== 'documento') return
    setTicket(() => VACIO)
    onListo({ ...op, estado: 'PENDIENTE', quien: quien.nombre, venta: null })
  }
  return (
    <Modal titulo={encargo ? 'Guardar un encargo' : 'Guardar un presupuesto'} bajada={<span className="pos-n">Total {pesos(cuenta.total)}</span>} onCerrar={onCerrar} onEnviar={() => void guardar()} ancho={520}
      pie={<button type="submit" className="rv-btn rv-btn--primario rv-btn--lg rv-btn--ancho" disabled={guardando}>{encargo ? 'Guardar encargo' : 'Guardar presupuesto'}</button>}>
      <div className="pos-form">
        <Campo label="A nombre de" value={nombre} onChange={v => { setNombre(v); setError({}) }} error={error.nombre} maxLength={80} autoComplete="off" />
        <Campo label="Teléfono (opcional)" value={telefono} onChange={setTelefono} inputMode="tel" maxLength={30} autoComplete="off" />
        <Campo label={encargo ? 'Para qué día' : 'Vale hasta el'} type="date" value={dia} onChange={v => { setDia(v); setError({}) }} min={diaDeHoy().fecha} error={error.dia} />
        {encargo && <Campo label="A qué hora" type="time" value={hora} onChange={setHora} />}
        {encargo && <>
          <Importe grande={false} label="Seña (opcional)" value={sena} onChange={v => { setSena(v); setError({}) }} error={error.sena} ayuda="Entra a la caja hoy." />
          <div className="rv-campo"><label htmlFor="pos-sena-medio">Cómo la paga</label><select id="pos-sena-medio" className="rv-select" value={medio} onChange={e => setMedio(e.target.value as Metodo)}>{MEDIOS.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select></div>
        </>}
        <div className="pos-entero"><Area label="Nota (opcional)" value={nota} onChange={setNota} maxLength={300} placeholder={encargo ? 'Lo que haya que saber para prepararlo' : ''} /></div>
      </div>
    </Modal>
  )
}

/** El papel de uno, para imprimirlo o mandarlo. */
export function VerDocumento({ documento: d, onCerrar, titulo, pie }: { documento: Documento; onCerrar: () => void; titulo?: string; pie?: ReactNode }) {
  const papel = useRef<PapelRef>(null)
  const texto = [`${PALABRAS[d.clase].uno} de ${d.nombre}`, ...d.renglones.map(r => `${r.cantidad > 1 ? `${r.cantidad} x ` : ''}${[r.nombre, r.detalle].filter(Boolean).join(' ')}: ${pesos(r.precio * r.cantidad)}`), ...(d.descuento ? [`Descuento: ${pesos(-d.descuento)}`] : []), `Total: ${pesos(d.total)}`, ...(papelDe(d).pie ?? []).map(([a, b]) => `${a}: ${b}`)].join('\n')
  return (
    <Modal titulo={titulo ?? `${PALABRAS[d.clase].uno} de ${d.nombre}`} bajada={[d.telefono, d.venta && `Se cobró en la venta Nº ${d.venta}`, d.estado === 'CANCELADO' && 'Cancelado'].filter(Boolean).join(' · ') || undefined} onCerrar={onCerrar} ancho={460} lateral pie={pie ?? <button type="button" className="rv-btn rv-btn--primario" onClick={onCerrar}>Listo</button>}>
      <div className="pos-pila">
        <Papel ref={papel} datos={papelDe(d)} />
        <div className="pos-dos">
          <button type="button" className="rv-btn" onClick={() => papel.current?.imprimir()}>Imprimir</button>
          <a className="rv-btn" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer">Mandar por WhatsApp</a>
        </div>
      </div>
    </Modal>
  )
}

const loQueLleva = (d: Documento) => d.renglones.map(r => r.nombre).join(', ')

function Lista({ clase, ir }: { clase: ClaseDocumento; ir: (vista: string) => void }) {
  const { base } = usePos()
  const p = PALABRAS[clase]
  const [ver, setVer] = useState<'pendientes' | 'anteriores'>('pendientes')
  const [abierto, setAbierto] = useState<Documento | null>(null)
  const hoy = diaDeHoy().fecha
  const pendientes = (base.documentos ?? []).filter(d => d.clase === clase).sort((a, b) => (clase === 'ENCARGO' ? (a.entrega ?? '').localeCompare(b.entrega ?? '') : b.fecha.localeCompare(a.fecha)))
  return (
    <div className="rv-pagina">
      <Encabezado titulo={p.varios} acciones={pendientes.length || ver === 'anteriores' ? <button type="button" className="rv-btn rv-btn--primario" onClick={() => ir('vender')}>Armar uno</button> : undefined} />
      <section className="pos-caja-lista">
        <Barra formas={clase === 'ENCARGO' && ver === 'pendientes' ? CON_TABLERO : undefined}>
          <Filtro label={p.varios} valor={ver} onCambio={setVer} opciones={[{ id: 'pendientes', label: 'Pendientes', cuantos: pendientes.length }, { id: 'anteriores', label: 'Anteriores' }]} />
        </Barra>
        {ver === 'anteriores' ? <Anteriores clase={clase} onAbrir={setAbierto} /> : !pendientes.length ? <Vacio titulo={p.vacio} texto={p.como} accion={<button type="button" className="rv-btn rv-btn--primario" onClick={() => ir('vender')}>Armar uno</button>} /> : (
          <>
            <Tabla comoVer etapas={clase === 'ENCARGO' ? { nombres: ['Atrasados', 'Para hoy', 'Más adelante'], de: d => { const dia = d.entrega ? diaDeHoy(new Date(d.entrega)).fecha : null; return dia && dia < hoy ? 'Atrasados' : dia === hoy ? 'Para hoy' : 'Más adelante' } } : undefined} label={p.varios} filas={pendientes} clave={d => d.id} onAbrir={setAbierto} bajo={d => (d.entrega ? enFecha(d.entrega) : d.vence ? `Vale hasta el ${enDia(d.vence)}` : loQueLleva(d))} columnas={[
              { titulo: 'A nombre de', de: d => <b>{d.nombre}</b> },
              { titulo: clase === 'ENCARGO' ? 'Entrega' : 'Vale hasta', de: d => (d.entrega ? enFecha(d.entrega) : d.vence ? enDia(d.vence) : '—') },
              { titulo: 'Qué lleva', de: loQueLleva },
              ...(clase === 'ENCARGO' ? [{ titulo: 'Ya pagó', de: (d: Documento) => (d.sena ? `Seña ${pesos(d.sena.monto)}` : '—') }] : []),
              { titulo: 'Total', de: d => <b>{pesos(d.total)}</b>, der: true, movil: 'lado' },
              { titulo: 'Estado', movil: 'lado2', de: d => { const dia = d.entrega ? diaDeHoy(new Date(d.entrega)).fecha : null; return dia && dia < hoy ? <Chip tono="aviso">Atrasado</Chip> : dia === hoy ? <Chip tono="ok">Hoy</Chip> : d.vence && d.vence < hoy ? <Chip tono="gris">Venció</Chip> : null } },
            ]} />
          </>
        )}
      </section>
      {abierto && (abierto.estado === 'PENDIENTE' ? <Pendiente d={abierto} ir={ir} onCerrar={() => setAbierto(null)} /> : <VerDocumento documento={abierto} onCerrar={() => setAbierto(null)} />)}
    </div>
  )
}

function Anteriores({ clase, onAbrir }: { clase: ClaseDocumento; onAbrir: (d: Documento) => void }) {
  const { datos, error } = useTraer(posApi.documentos)
  if (error) return <Vacio titulo="No pudimos traerlos" texto={error} />
  if (!datos) return <Cargando texto="Buscando…" />
  const lista = datos.filter(d => d.clase === clase)
  if (!lista.length) return <Vacio titulo="Todavía no hay anteriores" texto="Acá quedan los que se cobraron o se cancelaron." />
  return (
    <>
      <Tabla comoVer label="Anteriores" filas={lista} clave={d => d.id} onAbrir={onAbrir} bajo={d => enFecha(d.fecha)} columnas={[
        { titulo: 'A nombre de', de: d => <b>{d.nombre}</b> },
        { titulo: 'Fecha', de: d => enFecha(d.fecha) },
        { titulo: 'Qué lleva', de: loQueLleva },
        { titulo: 'Total', de: d => <b>{pesos(d.total)}</b>, der: true, movil: 'lado' },
        { titulo: 'Cómo terminó', de: d => (d.estado === 'HECHO' ? `Venta Nº ${d.venta}` : 'Cancelado'), movil: 'lado2' },
      ]} />
    </>
  )
}

function Pendiente({ d, ir, onCerrar }: { d: Documento; ir: (vista: string) => void; onCerrar: () => void }) {
  const { base, setMostrador, hacer, avisar } = usePos()
  const [cancelar, setCancelar] = useState(false)
  const [devolver, setDevolver] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const uno = PALABRAS[d.clase].uno.toLowerCase()
  const cobrar = () => {
    // Si había una venta a medio armar, pasa a la espera: no se pierde.
    setMostrador(m => ({ ticket: ticketDe(d, base.productos), espera: m.ticket.renglones.length && m.ticket.documento?.id !== d.id ? [...m.espera, { id: nuevoId(), nombre: m.ticket.documento?.nombre ?? '', desde: new Date().toISOString(), ticket: m.ticket }] : m.espera }))
    ir('vender')
  }
  const confirmar = async () => {
    if (guardando) return
    setGuardando(true)
    const op = await hacer({ tipo: 'cancelar_documento', id: nuevoId(), documentoId: d.id })
    if (op && d.sena && devolver) await hacer({ tipo: 'movimiento', id: nuevoId(), cajaId: base.caja?.id ?? null, clase: 'RETIRO', monto: d.sena.monto, concepto: `Seña devuelta a ${d.nombre}` })
    setGuardando(false)
    if (op) { avisar(`${PALABRAS[d.clase].uno} cancelado`, d.nombre); onCerrar() }
  }
  return (
    <>
      <VerDocumento documento={d} onCerrar={onCerrar} pie={<>
        <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => setCancelar(true)}>Cancelar {uno}</button>
        <button type="button" className="rv-btn rv-btn--primario" onClick={cobrar}>Cobrar</button>
      </>} />
      {cancelar && (
        <Modal titulo={`¿Cancelar el ${uno} de ${d.nombre}?`} encima onCerrar={() => setCancelar(false)} ancho={420} pie={<>
          <button type="button" className="rv-btn" onClick={() => setCancelar(false)}>Volver</button>
          <button type="button" className="rv-btn rv-btn--primario" disabled={guardando || (!!d.sena && devolver && !base.caja)} onClick={() => void confirmar()}>Sí, cancelarlo</button>
        </>}>
          <div className="pos-pila">
            <p className="rv-bajada" style={{ margin: 0 }}>Queda en Anteriores. No se puede deshacer.</p>
            {d.sena && <>
              <FilaSwitch titulo={`Devolver la seña de ${pesos(d.sena.monto)}`} ayuda={devolver ? 'Sale en efectivo de la caja abierta.' : 'La plata queda en el negocio.'} on={devolver} onChange={setDevolver} />
              {devolver && d.sena.metodo !== 'CASH' && <Nota tono="aviso">La pagó con {nombreMedio(d.sena.metodo).toLowerCase()}. Si se la devolvés por ahí, apagá esto.</Nota>}
              {devolver && !base.caja && <Nota tono="aviso">Para sacar la plata hay que abrir la caja.</Nota>}
            </>}
          </div>
        </Modal>
      )}
    </>
  )
}

export const Encargos = ({ ir }: { ir: (vista: string) => void }) => <Lista clase="ENCARGO" ir={ir} />
export const Presupuestos = ({ ir }: { ir: (vista: string) => void }) => <Lista clase="PRESUPUESTO" ir={ir} />
