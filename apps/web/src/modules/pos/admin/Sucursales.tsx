// Más de un local, o un depósito: cada lugar con su stock y sus cajas, y los pases de mercadería entre ellos. Con uno solo,
// nada de esto se ve fuera de Configuración.
import { useState } from 'react'
import { ArrowRight, Plus, Trash2 } from 'lucide-react'
import { Campo, Chip, Encabezado, FilaSwitch, Modal, Nota, Seccion, Selector, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { posApi, type Pase, type SucursalConStock } from '../datos/api'
import { UNIDADES, stockEnTexto } from '../datos/medida'
import { pesos } from '../datos/plata'
import { nombreCompleto } from '../datos/producto'
import type { Producto } from '../datos/tipos'
import { BuscarProducto } from './BuscarProducto'
import { cuando, leerCantidad, useGuardar } from './Mercaderia'
import { Tabla } from './Tabla'
import { usePos } from './usePos'
import { useTraer } from './useTraer'

/** En Configuración: los lugares del negocio. */
export function Sucursales() {
  const { base } = usePos()
  const { datos, error, recargar } = useTraer(posApi.sucursales, String(base.sucursales?.length ?? 0))
  const [abierta, setAbierta] = useState<SucursalConStock | 'nueva' | null>(null)
  return (
    <Seccion titulo="Sucursales y depósitos" bajada="Si tenés más de un local, o un depósito aparte. Cada uno lleva su stock y sus cajas; los productos y los clientes son los mismos.">
      {!datos ? error ? <Nota tono="aviso">{error}</Nota> : <Cargando texto="Buscando las sucursales…" /> : <div className="pos-pila">
        <div className="rv-lista">
          {datos.map(s => (
            <button key={s.id} type="button" className="pos-fila" onClick={() => setAbierta(s)}>
              <b>{s.nombre}</b><small>{[s.direccion, s.productos ? `${s.productos} ${s.productos === 1 ? 'producto' : 'productos'} en stock` : 'sin stock', s.cajasAbiertas > 0 && (s.cajasAbiertas === 1 ? 'caja abierta' : `${s.cajasAbiertas} cajas abiertas`)].filter(Boolean).join(' · ')}</small>
              <span className="pos-der">{s.principal ? <Chip tono="gris">Principal</Chip> : s.deposito ? <Chip tono="gris">Depósito</Chip> : null}</span>
            </button>
          ))}
        </div>
        <div><button type="button" className="rv-btn" onClick={() => setAbierta('nueva')}><Plus size={16} aria-hidden /> Agregar una sucursal o un depósito</button></div>
        {datos.length > 1 && <p className="rv-bajada" style={{ margin: 0, fontSize: 13 }}>En qué sucursal está cada computadora se elige en Caja.</p>}
      </div>}
      {abierta && <FormSucursal key={abierta === 'nueva' ? 'nueva' : abierta.id} sucursal={abierta === 'nueva' ? undefined : abierta} onCerrar={() => setAbierta(null)} onListo={() => { setAbierta(null); recargar() }} />}
    </Seccion>
  )
}

export function FormSucursal({ sucursal: s, onCerrar, onListo }: { sucursal?: SucursalConStock; onCerrar: () => void; onListo: () => void }) {
  const { avisar } = usePos()
  const [nombre, setNombre] = useState(s?.nombre ?? '')
  const [direccion, setDireccion] = useState(s?.direccion ?? '')
  const [deposito, setDeposito] = useState(s?.deposito ?? false)
  const [cerrar, setCerrar] = useState(false)
  const [mal, setMal] = useState('')
  const { guardando, error, setError, guardar } = useGuardar()
  const enviar = async () => {
    if (!nombre.trim()) { setMal('Poné el nombre.'); return }
    if (await guardar(() => posApi.guardarSucursal(s?.id ?? null, { nombre: nombre.trim(), direccion: direccion.trim() || null, deposito }))) { avisar(s ? 'Cambios guardados' : deposito ? 'Depósito agregado' : 'Sucursal agregada', nombre.trim()); onListo() }
  }
  return (
    <>
      <Modal titulo={s ? s.nombre : 'Agregar un lugar'} bajada={s && s.costo > 0 ? `Tiene ${pesos(s.costo)} en mercadería, al costo` : undefined} onCerrar={onCerrar} onEnviar={() => void enviar()} ancho={460} pie={<>
        {s && !s.principal && <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => { setError(''); setCerrar(true) }}>{s.deposito ? 'Cerrar el depósito' : 'Cerrar la sucursal'}</button>}
        <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </>}>
        <div className="pos-pila">
          <Campo label="Nombre" value={nombre} onChange={v => { setNombre(v); setMal('') }} error={mal} placeholder="Centro" maxLength={60} autoComplete="off" />
          <Campo label="Dirección (opcional)" value={direccion} onChange={setDireccion} ayuda="Sale en el ticket de ese local." maxLength={200} autoComplete="off" />
          {!s?.principal && <FilaSwitch titulo="Es un depósito" ayuda={deposito ? 'Guarda mercadería. Ahí no se vende.' : 'Tiene sus cajas y vende.'} on={deposito} onChange={setDeposito} />}
          {error && !cerrar && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
        </div>
      </Modal>
      {cerrar && (
        <Modal titulo={`¿Cerrar ${s!.nombre}?`} encima onCerrar={() => setCerrar(false)} ancho={420} pie={<>
          <button type="button" className="rv-btn" onClick={() => setCerrar(false)}>Volver</button>
          <button type="button" className="rv-btn rv-btn--primario" disabled={guardando} onClick={() => void guardar(() => posApi.cerrarSucursal(s!.id)).then(ok => { if (ok) { avisar('Quedó cerrada', s!.nombre); onListo() } })}>Sí, cerrar</button>
        </>}>
          <p className="rv-bajada" style={{ margin: 0 }}>Deja de aparecer para vender. Sus ventas y sus cajas siguen en los reportes. Antes hay que pasar la mercadería a otro lado.</p>
          {error && <p className="rv-error" role="alert">{error}</p>}
        </Modal>
      )}
    </>
  )
}

/** Para Vender, cuando la computadora está en un depósito. */
export function EnDeposito({ children }: { children: React.ReactNode }) {
  const { sucursal } = usePos()
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado titulo={sucursal?.nombre ?? 'Depósito'} bajada="Esta computadora está en un depósito." />
      <div className="rv-pila">
        <Vacio titulo="En un depósito no se vende" texto="Desde acá podés cargar compras, contar el stock y mandar mercadería a las sucursales. Para vender, elegí abajo en qué sucursal está esta computadora." />
        {children}
      </div>
    </div>
  )
}

/** Cuánto hay de un producto en cada lugar. */
export function EnCadaSucursal({ producto: p }: { producto: Producto }) {
  const { sucursal } = usePos()
  const { datos, error } = useTraer(() => posApi.enCadaSucursal(p.id), `${p.id}:${p.stock}`)
  return (
    <div>
      <h3 className="rv-h3">En cada lugar</h3>
      {datos ? <dl className="pos-cuenta" style={{ marginTop: 8 }}>{datos.map(s => <div key={s.id}><dt>{s.nombre}{s.id === sucursal?.id && ' (acá)'}</dt><dd className="pos-n">{s.stock === null ? 'No se cuenta' : stockEnTexto(s.stock, p.unidad)}</dd></div>)}</dl>
        : error ? <p className="rv-bajada" style={{ margin: 0 }}>Se ve con internet.</p> : <Cargando texto="Buscando en cada lugar…" />}
    </div>
  )
}

const queLleva = (p: Pase) => p.renglones.map(r => (r.unidad ? `${stockEnTexto(r.cantidad, r.unidad)} de ${r.nombre}` : `${r.cantidad} ${r.nombre}`)).join(', ')

export default function Pases() {
  const { sucursal } = usePos()
  const { datos, error, recargar } = useTraer(posApi.pases, sucursal?.id)
  const [nuevo, setNuevo] = useState(false)
  const [abierto, setAbierto] = useState<Pase | null>(null)
  const boton = <button type="button" className="rv-btn rv-btn--primario" onClick={() => setNuevo(true)}><Plus size={16} aria-hidden /> Pasar mercadería</button>
  return (
    <div className="rv-pagina">
      <Encabezado titulo="Pases" bajada="La mercadería que va de un lugar a otro. Baja del stock de uno y sube en el otro." acciones={datos?.length ? boton : undefined} />
      {!datos ? error ? <Vacio titulo="No pudimos traer los pases" texto={error} accion={<button type="button" className="rv-btn" onClick={recargar}>Probar de nuevo</button>} /> : <Cargando texto="Buscando los pases…" forma="pagina" />
        : !datos.length ? <Vacio titulo="Todavía no hay pases" texto="Cuando mandes mercadería del depósito a un local, o entre locales, anotala acá." accion={boton} /> : (
          <section className="rv-card pos-caja-lista">
            <Tabla label="Pases" filas={datos} clave={p => p.id} onAbrir={setAbierto} bajo={p => `${cuando(p.fecha)} · ${queLleva(p)}`} columnas={[
              { titulo: 'De dónde a dónde', de: p => <b>{p.desde} a {p.hasta}</b> },
              { titulo: 'Qué se pasó', de: queLleva },
              { titulo: 'Cuándo', de: p => cuando(p.fecha) },
              { titulo: 'Quién', de: p => p.quien ?? '—' },
              ...(datos.some(p => p.deshecho) ? [{ titulo: 'Estado', de: (p: Pase) => (p.deshecho ? <Chip tono="gris">Deshecho</Chip> : null), movil: 'lado' as const }] : []),
            ]} />
          </section>
        )}
      {nuevo && <PaseNuevo onCerrar={() => setNuevo(false)} onListo={() => { setNuevo(false); recargar() }} />}
      {abierto && <VerPase pase={abierto} onCerrar={() => setAbierto(null)} onCambio={() => { setAbierto(null); recargar() }} />}
    </div>
  )
}

function VerPase({ pase: p, onCerrar, onCambio }: { pase: Pase; onCerrar: () => void; onCambio: () => void }) {
  const { avisar } = usePos()
  const [seguro, setSeguro] = useState(false)
  const { guardando, error, guardar } = useGuardar()
  return (
    <Modal titulo={seguro ? '¿Deshacer este pase?' : `${p.desde} a ${p.hasta}`} bajada={seguro ? undefined : [cuando(p.fecha), p.quien].filter(Boolean).join(' · ')} onCerrar={onCerrar} ancho={460} pie={seguro ? <>
      <button type="button" className="rv-btn" onClick={() => setSeguro(false)}>Volver</button>
      <button type="button" className="rv-btn rv-btn--primario" disabled={guardando} onClick={() => void guardar(() => posApi.deshacerPase(p.id)).then(ok => { if (ok) { avisar('Pase deshecho', `La mercadería volvió a ${p.desde}.`); onCambio() } })}>Sí, deshacer</button>
    </> : <>
      {!p.deshecho && <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => setSeguro(true)}>Deshacer</button>}
      <button type="button" className="rv-btn rv-btn--primario" onClick={onCerrar}>Listo</button>
    </>}>
      <div className="pos-pila">
        {seguro ? <p className="rv-bajada" style={{ margin: 0 }}>La mercadería vuelve a {p.desde} y sale de {p.hasta}.</p> : <>
          {p.deshecho && <Nota tono="info">Se deshizo el {cuando(p.deshecho)}.</Nota>}
          <dl className="pos-cuenta">{p.renglones.map(r => <div key={r.varianteId}><dt>{r.nombre}</dt><dd className="pos-n">{stockEnTexto(r.cantidad, r.unidad)}</dd></div>)}</dl>
          {p.nota && <p className="rv-bajada" style={{ margin: 0 }}>{p.nota}</p>}
        </>}
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
}

export function PaseNuevo({ onCerrar, onListo }: { onCerrar: () => void; onListo: () => void }) {
  const { base, sucursal, avisar } = usePos()
  const lugares = base.sucursales ?? []
  // Lo más común: sale del depósito, o de donde está esta computadora.
  const [desde, setDesde] = useState(() => (sucursal?.deposito ? sucursal : lugares.find(s => s.deposito) ?? sucursal ?? lugares[0]).id)
  const [hasta, setHasta] = useState(() => (sucursal && sucursal.id !== desde ? sucursal : lugares.find(s => s.id !== desde)!).id)
  const [lineas, setLineas] = useState<{ p: Producto; cantidad: string }[]>([])
  const [nota, setNota] = useState('')
  const { datos: hay } = useTraer(() => posApi.stockDe(desde), desde)
  const { guardando, error, setError, guardar } = useGuardar()
  const stock = new Map(hay?.map(x => [x.varianteId, x.stock]))
  const opciones = lugares.map(s => ({ id: s.id, label: s.nombre }))
  const enviar = async () => {
    if (!lineas.length) { setError('Agregá qué vas a pasar.'); return }
    const leidas = lineas.map(l => ({ l, n: leerCantidad(l.cantidad, l.p.unidad) }))
    const mal = leidas.find(x => !x.n || (hay && x.n > (stock.get(x.l.p.id) ?? 0)))
    if (mal) { setError(mal.n ? `No hay tanto de ${nombreCompleto(mal.l.p)} en ${lugares.find(s => s.id === desde)?.nombre}.` : `Poné cuánto pasás de ${nombreCompleto(mal.l.p)}.`); return }
    if (await guardar(() => posApi.pasar({ desde, hasta, nota: nota.trim() || null, renglones: leidas.map(x => ({ varianteId: x.l.p.id, cantidad: x.n! })) }))) { avisar('Pase guardado', `Ya está en el stock de ${lugares.find(s => s.id === hasta)?.nombre}.`); onListo() }
  }
  return (
    <Modal titulo="Pasar mercadería" onCerrar={onCerrar} onEnviar={() => void enviar()} ancho={580} pie={<button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar el pase'}</button>}>
      <div className="pos-pila">
        <div className="pos-de-a">
          <Selector label="Sale de" valor={desde} onChange={v => { if (v === hasta) setHasta(desde); setDesde(v); setError('') }} opciones={opciones} />
          <ArrowRight size={18} aria-hidden />
          <Selector label="Va a" valor={hasta} onChange={v => { if (v === desde) setDesde(hasta); setHasta(v); setError('') }} opciones={opciones} />
        </div>
        {lineas.length > 0 && <div>
          {lineas.map(({ p, cantidad }) => (
            <div key={p.id} className="pos-corte">
              <span><b>{nombreCompleto(p)}</b><small>{!hay ? ' ' : stock.has(p.id) ? `Hay ${stockEnTexto(stock.get(p.id)!, p.unidad)}` : 'Ahí no se le lleva el stock'}</small></span>
              <input className="rv-input" aria-label={`Cuánto pasás de ${nombreCompleto(p)}${p.unidad ? `, en ${UNIDADES[p.unidad].nombre}s` : ''}`} inputMode={p.unidad ? 'decimal' : 'numeric'} placeholder="0" maxLength={8} autoComplete="off" value={cantidad}
                onChange={e => { const v = e.target.value.replace(p.unidad ? /[^\d.,]/g : /\D/g, ''); setLineas(l => l.map(x => (x.p.id === p.id ? { ...x, cantidad: v } : x))); setError('') }} />
              <button type="button" className="rv-btn rv-btn--fantasma rv-btn--icono" aria-label={`Quitar ${nombreCompleto(p)}`} onClick={() => setLineas(l => l.filter(x => x.p.id !== p.id))}><Trash2 size={16} /></button>
            </div>
          ))}
        </div>}
        <div className="pos-elegir" style={{ marginTop: 0 }}><BuscarProducto label="Agregar un producto al pase" yaEstan={lineas.map(l => l.p.id)} onElegir={p => { setLineas(l => [...l, { p, cantidad: '' }]); setError('') }} /></div>
        <Campo label="Nota (opcional)" value={nota} onChange={setNota} placeholder="Quién lo lleva, número de remito" maxLength={160} autoComplete="off" />
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
}
