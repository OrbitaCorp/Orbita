// Lo que entra y lo que se pierde sin ser una venta: compras, vencimientos, merma y desposte. Cada pestaña aparece con su
// función prendida.
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Campo, Chip, Encabezado, FilaSwitch, Modal, Nota, Seccion, Segmentado, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { posApi, type Entrada, type Vencimiento } from '../datos/api'
import { costosPorKilo } from '../datos/desposte'
import { UNIDADES, leerMilesimas, stockEnTexto } from '../datos/medida'
import { DIAS_AVISO, cuandoVence, diasHasta, porVencer, precioSugerido } from '../datos/mercaderia'
import { aCentavos, aPesos, leerImporte, paraCampo, pesos, sumar } from '../datos/plata'
import { nombreCompleto } from '../datos/producto'
import { diaDeHoy } from '../datos/promos'
import type { Modulo } from '../datos/subrubros'
import type { Producto } from '../datos/tipos'
import { BuscarProducto } from './BuscarProducto'
import { Importe } from './Importe'
import { usePos } from './usePos'
import { useTraer } from './useTraer'

const dia = (iso: string) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', ...(a !== new Date().getFullYear() && { year: 'numeric' }) }) }
const cuando = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
/** Cuánto se escribió de un producto, en lo que se cuenta: kilos y metros con decimales, lo demás entero. */
export function leerCantidad(texto: string, unidad: Producto['unidad']): number | null {
  if (unidad) { const n = leerMilesimas(texto); return n === null ? null : n / 1000 }
  return /^\d{1,6}$/.test(texto.trim()) && Number(texto) > 0 ? Number(texto) : null
}
const soloCantidad = (v: string, unidad: Producto['unidad']) => (unidad ? v.replace(/[^\d.,]/g, '') : v.replace(/\D/g, ''))
const rotuloCantidad = (unidad: Producto['unidad']) => (unidad ? `Cuántos ${UNIDADES[unidad].nombre}s` : 'Cuántos')

const PESTANAS = [
  { id: 'compras', label: 'Compras', con: 'prov' }, { id: 'vencimientos', label: 'Vencimientos', con: 'venc' }, { id: 'merma', label: 'Merma', con: 'merma' }, { id: 'desposte', label: 'Desposte', con: 'desposte' },
] as const satisfies readonly { id: string; label: string; con: Modulo }[]
type Pestana = (typeof PESTANAS)[number]['id']
export const hayMercaderia = (tiene: (m: Modulo) => boolean): boolean => PESTANAS.some(p => tiene(p.con))
/** Si es una sola, la sección se llama como ella. */
export const nombreMercaderia = (tiene: (m: Modulo) => boolean): string => { const v = PESTANAS.filter(p => tiene(p.con)); return v.length === 1 ? v[0].label : 'Mercadería' }

export default function Mercaderia() {
  const { tiene } = usePos()
  const ver = PESTANAS.filter(p => tiene(p.con))
  const [pedida, setPedida] = useState<Pestana | null>(null)
  const actual = ver.find(p => p.id === pedida)?.id ?? ver[0]?.id
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado titulo={nombreMercaderia(tiene)} />
      <div className="rv-pila">
        {ver.length > 1 && actual && <Segmentado label="Qué ver" valor={actual} onChange={setPedida} lleno opciones={ver.map(({ id, label }) => ({ id, label }))} />}
        {actual === 'compras' && <Compras />}
        {actual === 'vencimientos' && <Vencimientos />}
        {actual === 'merma' && <Mermas />}
        {actual === 'desposte' && <Despostes />}
      </div>
    </div>
  )
}

/** Guardar algo y traer cómo quedó el stock. Devuelve si salió bien, y deja el error para mostrarlo. */
function useGuardar() {
  const { motor } = usePos()
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const guardar = async (accion: () => Promise<unknown>): Promise<boolean> => {
    if (guardando) return false
    setGuardando(true)
    setError('')
    try { await accion(); void motor.refrescar(); return true } catch (e) { setError((e as Error).message); return false } finally { setGuardando(false) }
  }
  return { guardando, error, setError, guardar }
}

// ─── Compras ───

function Compras() {
  const { datos, error, recargar } = useTraer(posApi.compras)
  const [nueva, setNueva] = useState(false)
  const [abierta, setAbierta] = useState<Entrada | null>(null)
  if (error && !datos) return <Vacio titulo="No pudimos traer las compras" texto={error} accion={<button type="button" className="rv-btn" onClick={recargar}>Probar de nuevo</button>} />
  if (!datos) return <Cargando texto="Buscando las compras…" />
  const deudas = datos.proveedores.filter(p => p.debe > 0)
  return (
    <>
      {deudas.length > 0 && <Seccion titulo="Les debés"><div className="rv-lista">{deudas.map(p => <div key={p.id} className="pos-fila"><b>{p.nombre}</b><span className="pos-der pos-n">{pesos(p.debe)}</span></div>)}</div></Seccion>}
      <Seccion titulo="Compras" acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setNueva(true)}>Anotar una compra</button>}>
        {!datos.entradas.length ? <p className="rv-bajada" style={{ margin: 0 }}>Al anotar una compra sube el stock, queda el costo nuevo y la caja te sugiere el precio.</p> : (
          <div className="rv-lista">
            {datos.entradas.map(e => <button key={e.id} type="button" className="pos-fila" onClick={() => setAbierta(e)}><b>{e.proveedor ?? 'Sin proveedor'}</b><small>{[dia(e.fecha), e.renglones.map(r => r.nombre).join(', ')].join(' · ')}</small><span className="pos-der"><span className="pos-n">{pesos(e.total)}</span>{e.pagado < e.total && <Chip tono="aviso">Debés {pesos(sumar(e.total, -e.pagado))}</Chip>}</span></button>)}
          </div>
        )}
      </Seccion>
      {nueva && <CompraNueva proveedores={datos.proveedores.map(p => p.nombre)} onCerrar={() => setNueva(false)} onLista={() => { setNueva(false); recargar() }} />}
      {abierta && <VerEntrada entrada={abierta} onCerrar={() => setAbierta(null)} onCambio={() => { setAbierta(null); recargar() }} />}
    </>
  )
}

interface Linea { p: Producto; cantidad: string; costo: string; precio: string; vence: string }

function CompraNueva({ proveedores, onCerrar, onLista }: { proveedores: string[]; onCerrar: () => void; onLista: () => void }) {
  const { avisar, tiene } = usePos()
  const [proveedor, setProveedor] = useState('')
  const [comprobante, setComprobante] = useState('')
  const [fecha, setFecha] = useState(() => diaDeHoy().fecha)
  const [pagada, setPagada] = useState(true)
  const [lineas, setLineas] = useState<Linea[]>([])
  const { guardando, error, setError, guardar } = useGuardar()
  const cambiar = (id: string, c: Partial<Linea>) => { setLineas(l => l.map(x => (x.p.id === id ? { ...x, ...c } : x))); setError('') }
  const leidas = lineas.map(l => ({ l, cantidad: leerCantidad(l.cantidad, l.p.unidad), costo: leerImporte(l.costo), precio: l.precio.trim() ? leerImporte(l.precio) : l.p.precio }))
  const total = sumar(...leidas.map(x => (x.cantidad && x.costo ? aPesos(Math.round(aCentavos(x.costo) * x.cantidad)) : 0)))
  const enviar = async () => {
    if (!lineas.length) { setError('Agregá lo que compraste.'); return }
    const mal = leidas.find(x => !x.cantidad || x.costo === null || !x.precio)
    if (mal) { setError(`Revisá ${nombreCompleto(mal.l.p)}: falta cuántos, el costo o el precio.`); return }
    if (!pagada && !proveedor.trim()) { setError('Poné el proveedor, para saber a quién le debés.'); return }
    if (await guardar(() => posApi.comprar({
      proveedor: proveedor.trim() || null, comprobante: comprobante.trim() || null, fecha: fecha || diaDeHoy().fecha, pagada,
      renglones: leidas.map(({ l, cantidad, costo, precio }) => ({ varianteId: l.p.id, cantidad: cantidad!, costo: costo!, precio: precio === l.p.precio ? null : precio, vence: l.vence || null })),
    }))) { avisar('Compra anotada', `${pesos(total)}. Ya sumó al stock.`); onLista() }
  }
  return (
    <Modal titulo="Anotar una compra" bajada={lineas.length ? <span className="pos-n">Total {pesos(total)}</span> : undefined} onCerrar={onCerrar} onEnviar={() => void enviar()} ancho={680}
      pie={<button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar compra'}</button>}>
      <div className="pos-pila">
        <div className="pos-form">
          <Campo label="Proveedor (opcional)" value={proveedor} onChange={v => { setProveedor(v); setError('') }} maxLength={80} autoComplete="off" />
          <Campo label="Fecha" type="date" value={fecha} onChange={setFecha} max={diaDeHoy().fecha} />
          {proveedores.length > 0 && !proveedor.trim() && <div className="pos-entero pos-rubros" role="group" aria-label="Proveedores">{proveedores.slice(0, 8).map(p => <button key={p} type="button" className="rv-chip" onClick={() => setProveedor(p)}>{p}</button>)}</div>}
          <div className="pos-entero"><Campo label="Número de factura o remito (opcional)" value={comprobante} onChange={setComprobante} maxLength={40} autoComplete="off" /></div>
        </div>
        <div>
          {leidas.map(({ l, costo }) => {
            const sugerido = precioSugerido(l.p, costo)
            return (
              <div key={l.p.id} className="pos-carga">
                <b>{nombreCompleto(l.p)}</b>
                <label>{rotuloCantidad(l.p.unidad)}<input className="rv-input" inputMode={l.p.unidad ? 'decimal' : 'numeric'} autoComplete="off" maxLength={8} value={l.cantidad} onChange={e => cambiar(l.p.id, { cantidad: soloCantidad(e.target.value, l.p.unidad) })} /></label>
                <label>{l.p.unidad ? `Costo del ${UNIDADES[l.p.unidad].nombre}` : 'Costo de cada uno'}<input className="rv-input" inputMode="decimal" autoComplete="off" maxLength={14} value={l.costo} onChange={e => cambiar(l.p.id, { costo: e.target.value })} /></label>
                <label>Precio de venta<input className="rv-input" inputMode="decimal" autoComplete="off" maxLength={14} placeholder={paraCampo(l.p.precio)} value={l.precio} onChange={e => cambiar(l.p.id, { precio: e.target.value })} /></label>
                <button type="button" className="rv-btn rv-btn--fantasma rv-btn--icono" aria-label={`Quitar ${nombreCompleto(l.p)}`} onClick={() => setLineas(x => x.filter(y => y.p.id !== l.p.id))}><Trash2 size={16} /></button>
                {tiene('venc') && <label>Vence (opcional)<input type="date" className="rv-input" value={l.vence} onChange={e => cambiar(l.p.id, { vence: e.target.value })} /></label>}
                {sugerido && l.precio !== paraCampo(sugerido) && <small>Antes costaba {pesos(l.p.costo!)}. Para ganar lo mismo, vendelo a {pesos(sugerido)}. <button type="button" className="rv-link" onClick={() => cambiar(l.p.id, { precio: paraCampo(sugerido) })}>Usar ese precio</button></small>}
              </div>
            )
          })}
        </div>
        <div className="pos-elegir"><BuscarProducto label="Agregar un producto a la compra" yaEstan={lineas.map(l => l.p.id)} onElegir={p => { setLineas(l => [...l, { p, cantidad: p.unidad ? '' : '1', costo: p.costo ? paraCampo(p.costo) : '', precio: '', vence: '' }]); setError('') }} /></div>
        <FilaSwitch titulo="Ya está pagada" ayuda={pagada ? 'Si salió del cajón, anotalo también en Caja, con Sacar plata.' : 'Queda anotado lo que le debés.'} on={pagada} onChange={setPagada} />
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
}

/** Una compra o un desposte ya anotado: qué entró, pagarlo o borrarlo. */
function VerEntrada({ entrada: e, onCerrar, onCambio }: { entrada: Entrada; onCerrar: () => void; onCambio: () => void }) {
  const { avisar } = usePos()
  const [borrar, setBorrar] = useState(false)
  const [pago, setPago] = useState('')
  const { guardando, error, setError, guardar } = useGuardar()
  const debe = sumar(e.total, -e.pagado)
  const pagar = async () => {
    const monto = pago.trim() ? leerImporte(pago) : debe
    if (!monto || monto > debe) { setError(monto ? 'Es más de lo que se debe.' : 'Escribí el importe en números.'); return }
    if (await guardar(() => posApi.pagarCompra(e.id, monto))) { avisar('Pago anotado', pesos(monto)); onCambio() }
  }
  const nombre = e.nombre ?? e.proveedor ?? 'Compra'
  return (
    <>
      <Modal titulo={nombre} bajada={[dia(e.fecha), e.comprobante && `Nº ${e.comprobante}`, e.kilos && stockEnTexto(e.kilos, 'KG'), e.quien].filter(Boolean).join(' · ')} onCerrar={onCerrar} ancho={480}
        pie={<><button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => setBorrar(true)}>Borrar</button><button type="button" className="rv-btn rv-btn--primario" onClick={onCerrar}>Listo</button></>}>
        <div className="pos-pila">
          <dl className="pos-cuenta">
            {e.renglones.map(r => <div key={r.varianteId}><dt>{r.nombre}<br /><small className="rv-muted">{r.unidad ? stockEnTexto(r.cantidad, r.unidad) : `${r.cantidad} ${r.cantidad === 1 ? 'unidad' : 'unidades'}`} a {pesos(r.costo)}{r.vence && ` · vence el ${dia(r.vence)}`}</small></dt><dd className="pos-n">{pesos(aPesos(Math.round(aCentavos(r.costo) * r.cantidad)))}</dd></div>)}
            <div data-total><dt>Total</dt><dd className="pos-n">{pesos(e.total)}</dd></div>
            {debe > 0 && <div><dt>Falta pagar</dt><dd className="pos-n">{pesos(debe)}</dd></div>}
          </dl>
          {debe > 0 && <div className="pos-form" style={{ alignItems: 'end' }}>
            <Importe grande={false} label="Le pagás" value={pago} onChange={v => { setPago(v); setError('') }} placeholder={paraCampo(debe)} />
            <button type="button" className="rv-btn" disabled={guardando} onClick={() => void pagar()}>Anotar el pago</button>
          </div>}
          {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
        </div>
      </Modal>
      {borrar && (
        <Modal titulo={`¿Borrar ${nombre}?`} encima onCerrar={() => setBorrar(false)} ancho={420} pie={<>
          <button type="button" className="rv-btn" onClick={() => setBorrar(false)}>Volver</button>
          <button type="button" className="rv-btn rv-btn--primario" disabled={guardando} onClick={() => void guardar(() => posApi.borrarEntrada(e.id)).then(ok => { if (ok) { avisar('Borrado', 'Lo que había entrado salió del stock.'); onCambio() } })}>Sí, borrar</button>
        </>}>
          <p className="rv-bajada" style={{ margin: 0 }}>Lo que entró sale del stock. Los costos y los precios quedan como están ahora.</p>
          {error && <p className="rv-error" role="alert">{error}</p>}
        </Modal>
      )}
    </>
  )
}

// ─── Vencimientos ───

function Vencimientos() {
  const { avisar } = usePos()
  const { datos, error, recargar } = useTraer(posApi.vencimientos)
  const [nuevo, setNuevo] = useState(false)
  const [abierto, setAbierto] = useState<Vencimiento | null>(null)
  const { guardando, error: falla, guardar } = useGuardar()
  if (error && !datos) return <Vacio titulo="No pudimos traer los vencimientos" texto={error} accion={<button type="button" className="rv-btn" onClick={recargar}>Probar de nuevo</button>} />
  if (!datos) return <Cargando texto="Buscando los vencimientos…" />
  const pronto = porVencer(datos)
  const despues = datos.filter(v => !pronto.includes(v))
  const lista = (l: Vencimiento[]) => <div className="rv-lista">{l.map(v => { const d = diasHasta(v.vence); return (
    <button key={v.id} type="button" className="pos-fila" onClick={() => setAbierto(v)}><b>{v.nombre}</b><small>{dia(v.vence)}</small><span className="pos-der"><span className="pos-n">{v.unidad ? stockEnTexto(v.queda, v.unidad) : `${v.queda} u.`}</span>{d <= DIAS_AVISO && <Chip tono={d < 0 ? 'error' : 'aviso'}>{cuandoVence(v.vence)}</Chip>}</span></button>) })}</div>
  const cerrar = async (accion: () => Promise<unknown>, que: string) => { if (await guardar(accion)) { avisar(que, abierto?.nombre); setAbierto(null); recargar() } }
  return (
    <>
      <Seccion titulo="Vence pronto" bajada={`En los próximos ${DIAS_AVISO} días.`} acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setNuevo(true)}>Anotar un vencimiento</button>}>
        {pronto.length ? lista(pronto) : <p className="rv-bajada" style={{ margin: 0 }}>{datos.length ? 'Nada por ahora.' : 'Anotá la fecha de lo que vence y te avisamos antes. Lo vendido se descuenta solo, primero lo más viejo.'}</p>}
      </Seccion>
      {despues.length > 0 && <Seccion titulo="Más adelante">{lista(despues)}</Seccion>}
      {nuevo && <VencimientoNuevo onCerrar={() => setNuevo(false)} onListo={() => { setNuevo(false); recargar() }} />}
      {abierto && (
        <Modal titulo={abierto.nombre} bajada={`${cuandoVence(abierto.vence)}. Quedan ${stockEnTexto(abierto.queda, abierto.unidad)}.`} onCerrar={() => setAbierto(null)} ancho={440}>
          <div className="pos-pila">
            <button type="button" className="rv-btn rv-btn--ancho" disabled={guardando} onClick={() => void cerrar(() => posApi.tirarVencido(abierto.id), 'Dado de baja')}>Tirar lo que queda</button>
            <p className="rv-bajada" style={{ margin: 0, fontSize: 13 }}>Baja del stock y queda anotado en la merma.</p>
            <button type="button" className="rv-btn rv-btn--ancho" disabled={guardando} onClick={() => void cerrar(() => posApi.sacarVencimiento(abierto.id), 'Sacado de la lista')}>Ya no queda: sacarlo de la lista</button>
            <p className="rv-bajada" style={{ margin: 0, fontSize: 13 }}>No cambia el stock. Para rebajarlo, armale una promoción o cambiale el precio.</p>
            {falla && <p className="rv-error" role="alert" style={{ margin: 0 }}>{falla}</p>}
          </div>
        </Modal>
      )}
    </>
  )
}

/** Elegir un solo producto: buscarlo, y después se ve cuál es. */
function UnProducto({ producto, onCambio, label, error, sirve }: { producto: Producto | null; onCambio: (p: Producto | null) => void; label: string; error?: string; sirve?: (p: Producto) => boolean }) {
  return (
    <div className="rv-campo"><span className="pos-rotulo">{label}</span>
      {producto ? <div className="rv-entre"><b>{nombreCompleto(producto)}</b><button type="button" className="rv-btn rv-btn--sm" onClick={() => onCambio(null)}>Cambiar</button></div>
        : <div className="pos-elegir"><BuscarProducto label={label} onElegir={onCambio} sirve={sirve} /></div>}
      {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
    </div>
  )
}

function VencimientoNuevo({ onCerrar, onListo }: { onCerrar: () => void; onListo: () => void }) {
  const { avisar } = usePos()
  const [p, setP] = useState<Producto | null>(null)
  const [cantidad, setCantidad] = useState('')
  const [vence, setVence] = useState('')
  const { guardando, error, setError, guardar } = useGuardar()
  const enviar = async () => {
    const n = p && leerCantidad(cantidad, p.unidad)
    if (!p || !n || !vence) { setError(!p ? 'Elegí el producto.' : !n ? 'Poné cuántos vencen ese día.' : 'Poné la fecha.'); return }
    if (await guardar(() => posApi.anotarVencimiento({ varianteId: p.id, vence, cantidad: n }))) { avisar('Vencimiento anotado', nombreCompleto(p)); onListo() }
  }
  return (
    <Modal titulo="Anotar un vencimiento" onCerrar={onCerrar} onEnviar={() => void enviar()} ancho={460} pie={<button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>Guardar</button>}>
      <div className="pos-pila">
        <UnProducto label="Producto" producto={p} onCambio={x => { setP(x); setCantidad(x?.stock && x.stock > 0 ? String(x.stock).replace('.', ',') : ''); setError('') }} />
        <div className="pos-form">
          <Campo label="Vence el" type="date" value={vence} onChange={v => { setVence(v); setError('') }} />
          <Campo label={rotuloCantidad(p?.unidad)} value={cantidad} onChange={v => { setCantidad(soloCantidad(v, p?.unidad)); setError('') }} inputMode={p?.unidad ? 'decimal' : 'numeric'} maxLength={8} autoComplete="off" />
        </div>
        <p className="rv-bajada" style={{ margin: 0, fontSize: 13 }}>No cambia el stock: es la fecha de lo que ya tenés.</p>
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
}

// ─── Merma ───

const MOTIVOS = ['Se rompió', 'Se echó a perder', 'Venció', 'Consumo propio', 'Falta'] as const

function Mermas() {
  const { datos, error, recargar } = useTraer(posApi.merma)
  const [nueva, setNueva] = useState(false)
  if (error && !datos) return <Vacio titulo="No pudimos traer la merma" texto={error} accion={<button type="button" className="rv-btn" onClick={recargar}>Probar de nuevo</button>} />
  if (!datos) return <Cargando texto="Buscando la merma…" />
  const costo = sumar(...datos.map(m => m.costo))
  return (
    <>
      <Seccion titulo="Merma de los últimos 30 días" bajada={costo > 0 ? <>Al costo, son <b className="pos-n">{pesos(costo)}</b>.</> : undefined} acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setNueva(true)}>Anotar merma</button>}>
        {!datos.length ? <p className="rv-bajada" style={{ margin: 0 }}>Lo que se tira, se rompe o se consume en el local. Baja del stock y queda anotado cuánto costó.</p> : (
          <div className="rv-lista">{datos.map(m => <div key={m.id} className="pos-fila"><b>{m.nombre}</b><small>{[m.motivo, cuando(m.fecha), m.quien].filter(Boolean).join(' · ')}</small><span className="pos-der"><span className="pos-n">{m.unidad ? stockEnTexto(m.cantidad, m.unidad) : `${m.cantidad} u.`}</span>{m.costo > 0 && <small className="pos-n">{pesos(m.costo)}</small>}</span></div>)}</div>
        )}
      </Seccion>
      {nueva && <MermaNueva onCerrar={() => setNueva(false)} onListo={() => { setNueva(false); recargar() }} />}
    </>
  )
}

function MermaNueva({ onCerrar, onListo }: { onCerrar: () => void; onListo: () => void }) {
  const { avisar } = usePos()
  const [p, setP] = useState<Producto | null>(null)
  const [cantidad, setCantidad] = useState('')
  const [motivo, setMotivo] = useState('')
  const { guardando, error, setError, guardar } = useGuardar()
  const enviar = async () => {
    const n = p && leerCantidad(cantidad, p.unidad)
    if (!p || !n || !motivo.trim()) { setError(!p ? 'Elegí el producto.' : !n ? 'Poné cuánto se perdió.' : 'Poné qué pasó.'); return }
    if (await guardar(() => posApi.anotarMerma({ varianteId: p.id, cantidad: n, motivo: motivo.trim() }))) { avisar('Merma anotada', nombreCompleto(p)); onListo() }
  }
  return (
    <Modal titulo="Anotar merma" onCerrar={onCerrar} onEnviar={() => void enviar()} ancho={460} pie={<button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>Guardar</button>}>
      <div className="pos-pila">
        <UnProducto label="Producto" producto={p} onCambio={x => { setP(x); setError('') }} />
        <Campo label={rotuloCantidad(p?.unidad)} value={cantidad} onChange={v => { setCantidad(soloCantidad(v, p?.unidad)); setError('') }} inputMode={p?.unidad ? 'decimal' : 'numeric'} maxLength={8} autoComplete="off" ayuda={p && p.stock !== null ? `Quedan ${stockEnTexto(p.stock, p.unidad)}.` : undefined} />
        <Campo label="Qué pasó" value={motivo} onChange={v => { setMotivo(v); setError('') }} maxLength={60} autoComplete="off" />
        <div className="pos-rubros" role="group" aria-label="Motivos">{MOTIVOS.map(m => <button key={m} type="button" className="rv-chip" aria-pressed={motivo === m} onClick={() => { setMotivo(m); setError('') }}>{m}</button>)}</div>
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
}

// ─── Desposte ───

function Despostes() {
  const { datos, error, recargar } = useTraer(posApi.despostes)
  const [nuevo, setNuevo] = useState(false)
  const [abierto, setAbierto] = useState<Entrada | null>(null)
  if (error && !datos) return <Vacio titulo="No pudimos traer los despostes" texto={error} accion={<button type="button" className="rv-btn" onClick={recargar}>Probar de nuevo</button>} />
  if (!datos) return <Cargando texto="Buscando los despostes…" />
  return (
    <>
      <Seccion titulo="Desposte" acciones={<button type="button" className="rv-btn rv-btn--primario" onClick={() => setNuevo(true)}>Anotar un desposte</button>}>
        {!datos.entradas.length ? <p className="rv-bajada" style={{ margin: 0 }}>Poné cuánto pesó y costó la media res, y cuántos kilos salieron de cada corte. Suman al stock y cada uno queda con su costo.</p> : (
          <div className="rv-lista">{datos.entradas.map(e => <button key={e.id} type="button" className="pos-fila" onClick={() => setAbierto(e)}><b>{e.nombre}</b><small>{[dia(e.fecha), e.kilos && stockEnTexto(e.kilos, 'KG'), `${e.renglones.length} ${e.renglones.length === 1 ? 'corte' : 'cortes'}`].filter(Boolean).join(' · ')}</small><span className="pos-der pos-n">{pesos(e.total)}</span></button>)}</div>
        )}
      </Seccion>
      {nuevo && <DesposteNuevo anteriores={datos.entradas} onCerrar={() => setNuevo(false)} onListo={() => { setNuevo(false); recargar() }} />}
      {abierto && <VerEntrada entrada={abierto} onCerrar={() => setAbierto(null)} onCambio={() => { setAbierto(null); recargar() }} />}
    </>
  )
}

function DesposteNuevo({ anteriores, onCerrar, onListo }: { anteriores: Entrada[]; onCerrar: () => void; onListo: () => void }) {
  const { base, avisar } = usePos()
  const [nombre, setNombre] = useState('')
  const [kilos, setKilos] = useState('')
  const [costo, setCosto] = useState('')
  const [fecha, setFecha] = useState(() => diaDeHoy().fecha)
  const [cortes, setCortes] = useState<{ p: Producto; kilos: string }[]>([])
  const { guardando, error, setError, guardar } = useGuardar()
  const total = leerImporte(costo)
  const entero = leerMilesimas(kilos)
  const leidos = cortes.map(c => ({ ...c, milesimas: leerMilesimas(c.kilos) ?? 0 }))
  const costos = costosPorKilo(total ?? 0, leidos.map(c => ({ milesimas: c.milesimas, precio: c.p.precio })))
  const suman = leidos.reduce((t, c) => t + c.milesimas, 0)
  const seFue = entero ? entero - suman : null
  const nombres = [...new Set(anteriores.map(e => e.nombre).filter((n): n is string => !!n))].slice(0, 5)
  // Los mismos cortes que la vez anterior: es lo que más se repite.
  const repetir = (n: string) => {
    setNombre(n)
    const antes = anteriores.find(e => e.nombre === n)
    if (antes && !cortes.length) setCortes(antes.renglones.flatMap(r => { const p = base.productos.find(x => x.id === r.varianteId && x.unidad === 'KG'); return p ? [{ p, kilos: '' }] : [] }))
  }
  const enviar = async () => {
    const mal = !nombre.trim() ? 'Poné qué despostaste.' : !entero ? 'Poné cuántos kilos pesó entera.' : total === null || !costo.trim() ? 'Poné cuánto costó.' : !cortes.length ? 'Agregá los cortes.'
      : leidos.some(c => !c.milesimas) ? 'Falta el peso de un corte. Si no salió, quitalo.' : seFue! < 0 ? 'Los cortes pesan más que el entero.' : null
    if (mal) { setError(mal); return }
    if (await guardar(() => posApi.despostar({ nombre: nombre.trim(), kilos: entero! / 1000, costo: total!, fecha: fecha || diaDeHoy().fecha, cortes: leidos.map(c => ({ varianteId: c.p.id, cantidad: c.milesimas / 1000 })) }))) { avisar('Desposte anotado', 'Los cortes ya sumaron al stock.'); onListo() }
  }
  return (
    <Modal titulo="Anotar un desposte" onCerrar={onCerrar} onEnviar={() => void enviar()} ancho={600} pie={<button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar desposte'}</button>}>
      <div className="pos-pila">
        <div className="pos-form">
          <Campo label="Qué despostaste" value={nombre} onChange={v => { setNombre(v); setError('') }} placeholder="Media res" maxLength={120} autoComplete="off" />
          <Campo label="Fecha" type="date" value={fecha} onChange={setFecha} max={diaDeHoy().fecha} />
          {nombres.length > 0 && !nombre.trim() && <div className="pos-entero pos-rubros" role="group" aria-label="Los de antes">{nombres.map(n => <button key={n} type="button" className="rv-chip" onClick={() => repetir(n)}>{n}</button>)}</div>}
          <Campo label="Kilos enteros" value={kilos} onChange={v => { setKilos(soloCantidad(v, 'KG')); setError('') }} inputMode="decimal" placeholder="110" maxLength={8} autoComplete="off" />
          <Importe grande={false} label="Costó" value={costo} onChange={v => { setCosto(v); setError('') }} />
        </div>
        <div>
          <span className="pos-rotulo">Cortes</span>
          {leidos.map((c, i) => (
            <div key={c.p.id} className="pos-corte">
              <span><b>{nombreCompleto(c.p)}</b><small className="pos-n">{total && c.milesimas ? `Cuesta ${pesos(costos[i])} el kilo · se vende a ${pesos(c.p.precio)}` : `Se vende a ${pesos(c.p.precio)} el kilo`}</small></span>
              <input className="rv-input" inputMode="decimal" autoComplete="off" maxLength={8} placeholder="kg" aria-label={`Kilos de ${nombreCompleto(c.p)}`} value={c.kilos} onChange={e => { const v = soloCantidad(e.target.value, 'KG'); setCortes(l => l.map(x => (x.p.id === c.p.id ? { ...x, kilos: v } : x))); setError('') }} />
              <button type="button" className="rv-btn rv-btn--fantasma rv-btn--icono" aria-label={`Quitar ${nombreCompleto(c.p)}`} onClick={() => setCortes(l => l.filter(x => x.p.id !== c.p.id))}><Trash2 size={16} /></button>
            </div>
          ))}
          <div className="pos-elegir" style={{ marginTop: 10 }}><BuscarProducto label="Agregar un corte" sirve={p => p.unidad === 'KG'} yaEstan={cortes.map(c => c.p.id)} onElegir={p => { setCortes(l => [...l, { p, kilos: '' }]); setError('') }} /></div>
        </div>
        {seFue !== null && suman > 0 && <Nota tono={seFue < 0 ? 'aviso' : undefined}>{seFue < 0 ? 'Los cortes pesan más que el entero.' : seFue === 0 ? 'Los cortes suman justo el entero.' : `Hueso, grasa y lo que se pierde: ${stockEnTexto(seFue / 1000, 'KG')}. Ese costo ya está repartido entre los cortes.`}</Nota>}
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
}
