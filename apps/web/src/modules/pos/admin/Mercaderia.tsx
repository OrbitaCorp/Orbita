// Lo que entra y lo que se pierde sin ser una venta: compras, vencimientos, merma y desposte. Cada una es una sección del
// menú y aparece con su función prendida.
import { useState, type ReactNode } from 'react'
import { Trash2 } from 'lucide-react'
import { Campo, Chip, FilaSwitch, Modal, Nota, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { posApi, type Entrada, type Vencimiento } from '../datos/api'
import { costosPorKilo } from '../datos/desposte'
import { UNIDADES, leerMilesimas, stockEnTexto } from '../datos/medida'
import { DIAS_AVISO, cuandoVence, diasHasta, porVencer, precioSugerido } from '../datos/mercaderia'
import { aCentavos, aPesos, leerImporte, paraCampo, pesos, sumar } from '../datos/plata'
import { nombreCompleto } from '../datos/producto'
import { diaDeHoy } from '../datos/promos'
import type { Producto } from '../datos/tipos'
import { BuscarProducto } from './BuscarProducto'
import { DevolverCompra } from './DevolverParte'
import { Importe } from './Importe'
import { Barra, CON_TABLERO, Filtro, Tabla } from './Tabla'
import { usePos } from './usePos'
import { useTraer } from './useTraer'
import { Encabezado } from './Cabeza'

export const dia = (iso: string) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', ...(a !== new Date().getFullYear() && { year: 'numeric' }) }) }
export const cuando = (iso: string) => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
/** Cuánto se escribió de un producto, en lo que se cuenta: kilos y metros con decimales, lo demás entero. */
export function leerCantidad(texto: string, unidad: Producto['unidad']): number | null {
  if (unidad) { const n = leerMilesimas(texto); return n === null ? null : n / 1000 }
  return /^\d{1,6}$/.test(texto.trim()) && Number(texto) > 0 ? Number(texto) : null
}
const soloCantidad = (v: string, unidad: Producto['unidad']) => (unidad ? v.replace(/[^\d.,]/g, '') : v.replace(/\D/g, ''))
const rotuloCantidad = (unidad: Producto['unidad']) => (unidad ? `Cuántos ${UNIDADES[unidad].nombre}s` : 'Cuántos')

/** El título, el botón de siempre y lo que trae la API, con su espera y su error. */
function Pagina({ titulo, bajada, accion, falla, cargando, children }: { titulo: string; bajada?: ReactNode; accion?: ReactNode; falla: { titulo: string; texto: string; reintentar: () => void } | null; cargando: string | null; children: ReactNode }) {
  return (
    <div className="rv-pagina">
      <Encabezado titulo={titulo} bajada={bajada} acciones={accion} />
      <div className="rv-pila">
        {falla ? <Vacio titulo={falla.titulo} texto={falla.texto} accion={<button type="button" className="rv-btn" onClick={falla.reintentar}>Probar de nuevo</button>} /> : cargando ? <Cargando texto={cargando} /> : children}
      </div>
    </div>
  )
}

/** Guardar algo y traer cómo quedó el stock. Devuelve si salió bien, y deja el error para mostrarlo. */
export function useGuardar() {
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

export function Compras() {
  const { datos, error, recargar } = useTraer(posApi.compras)
  const [nueva, setNueva] = useState(false)
  const [abierta, setAbierta] = useState<Entrada | null>(null)
  const deudas = datos?.proveedores.filter(p => p.debe > 0) ?? []
  const boton = <button type="button" className="rv-btn rv-btn--primario" onClick={() => setNueva(true)}>Anotar una compra</button>
  return (
    <Pagina titulo="Compras" falla={error && !datos ? { titulo: 'No pudimos traer las compras', texto: error, reintentar: recargar } : null} cargando={datos ? null : 'Buscando las compras…'} accion={datos?.entradas.length ? boton : undefined}
      bajada={deudas.length ? <>Debés <b className="pos-n">{pesos(sumar(...deudas.map(p => p.debe)))}</b> a {deudas.length === 1 ? deudas[0].nombre : `${deudas.length} proveedores`}.</> : 'La mercadería que entra para vender.'}>
      {datos && (!datos.entradas.length ? <Vacio titulo="Todavía no hay compras" texto="Al anotar una sube el stock, queda el costo nuevo y la caja te sugiere el precio." accion={boton} /> : (
        <section className="pos-caja-lista">
          <Barra />
          <Tabla comoVer label="Compras" filas={datos.entradas} clave={e => e.id} onAbrir={setAbierta} bajo={e => dia(e.fecha)} columnas={[
            { titulo: 'Compra', de: e => <><b>{e.proveedor ?? 'Sin proveedor'}</b><small>{e.renglones.map(r => r.nombre).join(', ')}</small></> },
            { titulo: 'Fecha', de: e => dia(e.fecha) },
            { titulo: 'Factura o remito', de: e => e.comprobante ?? '—' },
            { titulo: 'Pago', de: e => (faltaPagar(e) > 0 ? <Chip tono="aviso">Debés {pesos(faltaPagar(e))}</Chip> : e.devuelto ? 'Con devolución' : 'Pagada'), movil: 'lado2' },
            { titulo: 'Total', de: e => <b>{pesos(e.total)}</b>, der: true, movil: 'lado' },
          ]} />
        </section>
      ))}
      {nueva && datos && <CompraNueva proveedores={datos.proveedores.map(p => p.nombre)} onCerrar={() => setNueva(false)} onLista={() => { setNueva(false); recargar() }} />}
      {abierta && <VerEntrada entrada={abierta} onCerrar={() => setAbierta(null)} onCambio={() => { setAbierta(null); recargar() }} />}
    </Pagina>
  )
}

/** Lo que se debe de una compra, ya sin lo que se devolvió. */
export const faltaPagar = (e: Entrada) => sumar(e.total, -(e.devuelto ?? 0), -e.pagado)

interface Linea { p: Producto; cantidad: string; costo: string; precio: string; vence: string }

/** `proveedor`: a quién se le compra, si ya se sabe. */
export function CompraNueva({ proveedores, proveedor: inicial = '', encima, onCerrar, onLista }: { proveedores: string[]; proveedor?: string; encima?: boolean; onCerrar: () => void; onLista: () => void }) {
  const { avisar, tiene } = usePos()
  const [proveedor, setProveedor] = useState(inicial)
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
    <Modal titulo="Anotar una compra" encima={encima} bajada={lineas.length ? <span className="pos-n">Total {pesos(total)}</span> : undefined} onCerrar={onCerrar} onEnviar={() => void enviar()} ancho={680}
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
export function VerEntrada({ entrada: e, encima, onCerrar, onCambio }: { entrada: Entrada; encima?: boolean; onCerrar: () => void; onCambio: () => void }) {
  const { avisar } = usePos()
  const [borrar, setBorrar] = useState(false)
  const [devolver, setDevolver] = useState(false)
  const [pago, setPago] = useState('')
  const { guardando, error, setError, guardar } = useGuardar()
  const debe = faltaPagar(e)
  const pagar = async () => {
    const monto = pago.trim() ? leerImporte(pago) : debe
    if (!monto || monto > debe) { setError(monto ? 'Es más de lo que se debe.' : 'Escribí el importe en números.'); return }
    if (await guardar(() => posApi.pagarCompra(e.id, monto))) { avisar('Pago anotado', pesos(monto)); onCambio() }
  }
  const nombre = e.nombre ?? e.proveedor ?? 'Compra'
  return (
    <>
      <Modal lateral titulo={nombre} encima={encima} bajada={[dia(e.fecha), e.comprobante && `Nº ${e.comprobante}`, e.kilos && stockEnTexto(e.kilos, 'KG'), e.sucursal, e.quien].filter(Boolean).join(' · ')} onCerrar={onCerrar} ancho={480}
        pie={<><button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => setBorrar(true)}>Borrar</button>{!e.nombre && e.renglones.some(r => r.cantidad > (r.devuelta ?? 0)) && <button type="button" className="rv-btn" onClick={() => setDevolver(true)}>Devolver al proveedor</button>}<button type="button" className="rv-btn rv-btn--primario" onClick={onCerrar}>Listo</button></>}>
        <div className="pos-pila">
          <dl className="pos-cuenta">
            {e.renglones.map(r => <div key={r.varianteId}><dt>{r.nombre}<br /><small className="rv-muted">{r.unidad ? stockEnTexto(r.cantidad, r.unidad) : `${r.cantidad} ${r.cantidad === 1 ? 'unidad' : 'unidades'}`} a {pesos(r.costo)}{r.vence && ` · vence el ${dia(r.vence)}`}{!!r.devuelta && ` · devolviste ${stockEnTexto(r.devuelta, r.unidad)}`}</small></dt><dd className="pos-n">{pesos(aPesos(Math.round(aCentavos(r.costo) * r.cantidad)))}</dd></div>)}
            <div data-total><dt>Total</dt><dd className="pos-n">{pesos(e.total)}</dd></div>
            {!!e.devuelto && <div><dt>Devolviste</dt><dd className="pos-n">{pesos(-e.devuelto)}</dd></div>}
            {debe < 0 && <div><dt>Te queda a favor</dt><dd className="pos-n">{pesos(-debe)}</dd></div>}
            {debe > 0 && <div><dt>Falta pagar</dt><dd className="pos-n">{pesos(debe)}</dd></div>}
          </dl>
          {debe > 0 && <div className="pos-form" style={{ alignItems: 'end' }}>
            <Importe grande={false} label="Le pagás" value={pago} onChange={v => { setPago(v); setError('') }} placeholder={paraCampo(debe)} />
            <button type="button" className="rv-btn" disabled={guardando} onClick={() => void pagar()}>Anotar el pago</button>
          </div>}
          {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
        </div>
      </Modal>
      {devolver && <DevolverCompra entrada={e} onCerrar={() => setDevolver(false)} onListo={onCambio} />}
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

export function Vencimientos() {
  const { avisar } = usePos()
  const { datos, error, recargar } = useTraer(posApi.vencimientos)
  const [nuevo, setNuevo] = useState(false)
  const [abierto, setAbierto] = useState<Vencimiento | null>(null)
  const { guardando, error: falla, guardar } = useGuardar()
  const [ver, setVer] = useState<'todos' | 'pronto' | 'despues'>('todos')
  const pronto = porVencer(datos ?? [])
  const despues = (datos ?? []).filter(v => !pronto.includes(v))
  const boton = <button type="button" className="rv-btn rv-btn--primario" onClick={() => setNuevo(true)}>Anotar un vencimiento</button>
  const etapa = (v: Vencimiento) => (diasHasta(v.vence) < 0 ? 'Vencido' : pronto.includes(v) ? 'Vence pronto' : 'Más adelante')
  const lista = ver === 'pronto' ? pronto : ver === 'despues' ? despues : [...pronto, ...despues]
  const cerrar = async (accion: () => Promise<unknown>, que: string) => { if (await guardar(accion)) { avisar(que, abierto?.nombre); setAbierto(null); recargar() } }
  return (
    <Pagina titulo="Vencimientos" bajada={`Te avisamos ${DIAS_AVISO} días antes. Lo que se vende se descuenta solo, primero lo más viejo.`} accion={datos?.length ? boton : undefined}
      falla={error && !datos ? { titulo: 'No pudimos traer los vencimientos', texto: error, reintentar: recargar } : null} cargando={datos ? null : 'Buscando los vencimientos…'}>
      {!datos?.length && <Vacio titulo="Todavía no hay fechas anotadas" texto="Anotá cuándo vence lo que ya tenés. También se carga al anotar una compra." accion={boton} />}
      {!!datos?.length && (
        <section className="pos-caja-lista">
          <Barra formas={CON_TABLERO}>
            <Filtro label="Cuáles" valor={ver} onCambio={setVer} opciones={[{ id: 'todos', label: 'Todos', cuantos: datos.length }, { id: 'pronto', label: 'Vence pronto', cuantos: pronto.length }, { id: 'despues', label: 'Más adelante', cuantos: despues.length }]} />
          </Barra>
          {lista.length ? <Tabla comoVer etapas={{ nombres: ['Vencido', 'Vence pronto', 'Más adelante'], de: etapa }} label="Vencimientos" filas={lista} clave={v => v.id} onAbrir={setAbierto} bajo={v => dia(v.vence)} columnas={[
            { titulo: 'Producto', de: v => <b>{v.nombre}</b> },
            { titulo: 'Vence', de: v => dia(v.vence) },
            { titulo: 'Falta', de: v => (diasHasta(v.vence) <= DIAS_AVISO ? <Chip tono={diasHasta(v.vence) < 0 ? 'error' : 'aviso'}>{cuandoVence(v.vence)}</Chip> : cuandoVence(v.vence)), movil: 'lado2' },
            { titulo: 'Quedan', de: v => <b>{v.unidad ? stockEnTexto(v.queda, v.unidad) : `${v.queda} u.`}</b>, der: true, movil: 'lado' },
          ]} /> : <p className="pos-nada">{ver === 'pronto' ? 'Nada vence pronto.' : 'No hay ninguno.'}</p>}
        </section>
      )}
      {nuevo && <VencimientoNuevo onCerrar={() => setNuevo(false)} onListo={() => { setNuevo(false); recargar() }} />}
      {abierto && (
        <Modal lateral titulo={abierto.nombre} bajada={`${cuandoVence(abierto.vence)}. Quedan ${stockEnTexto(abierto.queda, abierto.unidad)}.`} onCerrar={() => setAbierto(null)} ancho={440}>
          <div className="pos-pila">
            <button type="button" className="rv-btn rv-btn--ancho" disabled={guardando} onClick={() => void cerrar(() => posApi.tirarVencido(abierto.id), 'Dado de baja')}>Tirar lo que queda</button>
            <p className="rv-bajada" style={{ margin: 0, fontSize: 13 }}>Baja del stock y queda anotado en la merma.</p>
            <button type="button" className="rv-btn rv-btn--ancho" disabled={guardando} onClick={() => void cerrar(() => posApi.sacarVencimiento(abierto.id), 'Sacado de la lista')}>Ya no queda: sacarlo de la lista</button>
            <p className="rv-bajada" style={{ margin: 0, fontSize: 13 }}>No cambia el stock. Para rebajarlo, armale una promoción o cambiale el precio.</p>
            {falla && <p className="rv-error" role="alert" style={{ margin: 0 }}>{falla}</p>}
          </div>
        </Modal>
      )}
    </Pagina>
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

export function Mermas() {
  const { datos, error, recargar } = useTraer(posApi.merma)
  const [nueva, setNueva] = useState(false)
  const costo = sumar(...(datos ?? []).map(m => m.costo))
  const boton = <button type="button" className="rv-btn rv-btn--primario" onClick={() => setNueva(true)}>Anotar merma</button>
  return (
    <Pagina titulo="Merma" bajada={costo > 0 ? <>En los últimos 30 días se perdieron <b className="pos-n">{pesos(costo)}</b>, al costo.</> : 'Lo que se tira, se rompe o se consume en el local.'} accion={datos?.length ? boton : undefined}
      falla={error && !datos ? { titulo: 'No pudimos traer la merma', texto: error, reintentar: recargar } : null} cargando={datos ? null : 'Buscando la merma…'}>
      {!datos?.length ? <Vacio titulo="Nada en los últimos 30 días" texto="Al anotarla baja del stock y queda cuánto costó, también en Reportes." accion={boton} /> : (
        <section className="pos-caja-lista">
          <Barra />
          <Tabla comoVer label="Merma" filas={datos} clave={m => m.id} bajo={m => [m.motivo, cuando(m.fecha)].join(' · ')} columnas={[
            { titulo: 'Producto', de: m => <b>{m.nombre}</b> },
            { titulo: 'Qué pasó', de: m => m.motivo },
            { titulo: 'Cuándo', de: m => cuando(m.fecha) },
            { titulo: 'Quién lo anotó', de: m => m.quien ?? '—' },
            { titulo: 'Cantidad', de: m => (m.unidad ? stockEnTexto(m.cantidad, m.unidad) : `${m.cantidad} u.`), der: true, movil: 'lado' },
            { titulo: 'Costó', de: m => (m.costo > 0 ? pesos(m.costo) : '—'), der: true, movil: 'lado2' },
          ]} />
        </section>
      )}
      {nueva && <MermaNueva onCerrar={() => setNueva(false)} onListo={() => { setNueva(false); recargar() }} />}
    </Pagina>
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

export function Despostes() {
  const { datos, error, recargar } = useTraer(posApi.despostes)
  const [nuevo, setNuevo] = useState(false)
  const [abierto, setAbierto] = useState<Entrada | null>(null)
  const boton = <button type="button" className="rv-btn rv-btn--primario" onClick={() => setNuevo(true)}>Anotar un desposte</button>
  return (
    <Pagina titulo="Desposte" bajada="De la media res a los cortes, cada uno con su costo." accion={datos?.entradas.length ? boton : undefined}
      falla={error && !datos ? { titulo: 'No pudimos traer los despostes', texto: error, reintentar: recargar } : null} cargando={datos ? null : 'Buscando los despostes…'}>
      {datos && (!datos.entradas.length ? <Vacio titulo="Todavía no hay despostes" texto="Poné cuánto pesó y costó la media res, y cuántos kilos salieron de cada corte. Suman al stock." accion={boton} /> : (
        <section className="pos-caja-lista">
          <Barra />
          <Tabla comoVer label="Despostes" filas={datos.entradas} clave={e => e.id} onAbrir={setAbierto} bajo={e => dia(e.fecha)} columnas={[
            { titulo: 'Desposte', de: e => <b>{e.nombre}</b> },
            { titulo: 'Fecha', de: e => dia(e.fecha) },
            { titulo: 'Cortes', de: e => e.renglones.length, der: true },
            { titulo: 'Pesó', de: e => (e.kilos ? stockEnTexto(e.kilos, 'KG') : '—'), der: true, movil: 'lado2' },
            { titulo: 'Costó', de: e => <b>{pesos(e.total)}</b>, der: true, movil: 'lado' },
          ]} />
        </section>
      ))}
      {nuevo && datos && <DesposteNuevo anteriores={datos.entradas} onCerrar={() => setNuevo(false)} onListo={() => { setNuevo(false); recargar() }} />}
      {abierto && <VerEntrada entrada={abierto} onCerrar={() => setAbierto(null)} onCambio={() => { setAbierto(null); recargar() }} />}
    </Pagina>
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
