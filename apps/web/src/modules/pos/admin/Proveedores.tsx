// A quién se le compra: sus datos, lo que se le compró y lo que se le debe.
import { useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { Campo, Chip, Encabezado, Modal, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { posApi, type Entrada, type ProveedorDeCompras as Proveedor } from '../datos/api'
import { leerImporte, paraCampo, pesos, sumar } from '../datos/plata'
import { Importe } from './Importe'
import { CompraNueva, faltaPagar, VerEntrada, dia, useGuardar } from './Mercaderia'
import { Buscador, Tabla } from './Tabla'
import { usePos } from './usePos'
import { useTraer } from './useTraer'

const plano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function Proveedores() {
  const { datos, error, recargar } = useTraer(posApi.proveedores)
  const [ventana, setVentana] = useState<{ es: 'nuevo' } | { es: 'ver'; id: string } | null>(null)
  if (error && !datos) return <div className="rv-pagina"><Encabezado titulo="Proveedores" /><Vacio titulo="No pudimos traer los proveedores" texto={error} accion={<button type="button" className="rv-btn" onClick={recargar}>Probar de nuevo</button>} /></div>
  const abierto = ventana?.es === 'ver' ? datos?.find(p => p.id === ventana.id) : undefined
  return (
    <>
      <ListaProveedores lista={datos} onNuevo={() => setVentana({ es: 'nuevo' })} onAbrir={p => setVentana({ es: 'ver', id: p.id })} />
      {ventana?.es === 'nuevo' && <FormProveedor onCerrar={() => setVentana(null)} onListo={() => { setVentana(null); recargar() }} />}
      {abierto && <Detalle proveedor={abierto} todos={datos!.map(p => p.nombre)} onCerrar={() => setVentana(null)} onCambio={recargar} />}
    </>
  )
}

export function ListaProveedores({ lista, onNuevo, onAbrir }: { lista: Proveedor[] | null; onNuevo: () => void; onAbrir: (p: Proveedor) => void }) {
  const [q, setQ] = useState('')
  const conDeuda = lista?.filter(p => p.debe > 0) ?? []
  const nuevo = <button type="button" className="rv-btn rv-btn--primario" onClick={onNuevo}><Plus size={16} aria-hidden /> Proveedor nuevo</button>
  const ver = lista?.filter(p => plano([p.nombre, p.contacto, p.telefono].join(' ')).includes(plano(q.trim()))) ?? []
  return (
    <div className="rv-pagina">
      <Encabezado titulo="Proveedores" acciones={lista?.length ? nuevo : undefined}
        bajada={!lista?.length ? undefined : conDeuda.length ? <>{conDeuda.length === 1 ? 'Le' : 'Les'} debés <b className="pos-n">{pesos(sumar(...conDeuda.map(p => p.debe)))}</b> a {conDeuda.length === 1 ? conDeuda[0].nombre : `${conDeuda.length} proveedores`}.</> : 'No le debés a nadie.'} />
      {!lista ? <Cargando texto="Buscando los proveedores…" /> : !lista.length ? <Vacio titulo="Todavía no hay proveedores" texto="Anotá a quienes les comprás, con su teléfono. Vas a ver qué les compraste y cuánto les debés." accion={nuevo} /> : (
        <section className="rv-card pos-caja-lista">
          <div className="pos-barra"><Buscador label="Buscar un proveedor" placeholder="Nombre, contacto o teléfono" valor={q} onCambio={setQ} /></div>
          {ver.length ? <Tabla label="Proveedores" filas={ver} clave={p => p.id} onAbrir={onAbrir} bajo={p => p.telefono ?? (p.ultima ? `Última compra: ${dia(p.ultima)}` : 'Sin compras')} columnas={[
            { titulo: 'Proveedor', de: p => <><b>{p.nombre}</b>{p.contacto && <small>{p.contacto}</small>}</> },
            { titulo: 'Teléfono', de: p => p.telefono ?? '—' },
            { titulo: 'Última compra', de: p => (p.ultima ? dia(p.ultima) : '—') },
            { titulo: 'Le compraste', de: p => pesos(p.total), der: true },
            { titulo: 'Le debés', de: p => (p.debe > 0 ? <Chip tono="aviso">{pesos(p.debe)}</Chip> : p.debe < 0 ? <Chip tono="ok">A favor {pesos(-p.debe)}</Chip> : 'Al día'), der: true, movil: 'lado' },
          ]} /> : <p className="pos-nada">Ningún proveedor coincide con “{q.trim()}”.</p>}
        </section>
      )}
    </div>
  )
}

function Detalle({ proveedor: p, todos, onCerrar, onCambio }: { proveedor: Proveedor; todos: string[]; onCerrar: () => void; onCambio: () => void }) {
  const { datos, error, recargar } = useTraer(() => posApi.comprasDe(p.id), p.id)
  const [ventana, setVentana] = useState<'editar' | 'pagar' | 'comprar' | null>(null)
  const [abierta, setAbierta] = useState<Entrada | null>(null)
  const cambio = () => { setVentana(null); setAbierta(null); recargar(); onCambio() }
  const contacto = [p.contacto, p.telefono, p.email].filter(Boolean).join(' · ')
  return (
    <>
      <Modal titulo={p.nombre} bajada={contacto || undefined} onCerrar={onCerrar} ancho={560} pie={<>
        <button type="button" className="rv-btn rv-modal-izq" onClick={() => setVentana('editar')}>Editar</button>
        {p.debe > 0 && <button type="button" className="rv-btn" onClick={() => setVentana('pagar')}>Pagarle</button>}
        <button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana('comprar')}>Anotar una compra</button>
      </>}>
        <div className="pos-pila">
          <dl className="pos-cifras">
            <div><dt>{p.debe < 0 ? 'Tenés a favor' : 'Le debés'}</dt><dd className="pos-n">{pesos(Math.abs(p.debe))}</dd></div>
            <div><dt>Le compraste</dt><dd className="pos-n">{pesos(p.total)}</dd></div>
          </dl>
          {datos ? datos.length ? (
            <div className="rv-lista">{datos.map(e => <button key={e.id} type="button" className="pos-fila" onClick={() => setAbierta(e)}><b>{dia(e.fecha)}{e.comprobante && ` · Nº ${e.comprobante}`}</b><small>{e.renglones.map(r => r.nombre).join(', ')}</small><span className="pos-der"><span className="pos-n">{pesos(e.total)}</span>{faltaPagar(e) > 0 && <Chip tono="aviso">Debés {pesos(faltaPagar(e))}</Chip>}</span></button>)}</div>
          ) : <p className="rv-bajada" style={{ margin: 0 }}>Todavía no le anotaste ninguna compra.</p> : error ? <p className="rv-bajada" style={{ margin: 0 }}>{error}</p> : <Cargando texto="Buscando sus compras…" />}
        </div>
      </Modal>
      {ventana === 'editar' && <FormProveedor proveedor={p} onCerrar={() => setVentana(null)} onListo={() => { setVentana(null); onCambio() }} onBorrado={() => { onCerrar(); onCambio() }} />}
      {ventana === 'pagar' && <Pagar proveedor={p} onCerrar={() => setVentana(null)} onListo={cambio} />}
      {ventana === 'comprar' && <CompraNueva encima proveedor={p.nombre} proveedores={todos} onCerrar={() => setVentana(null)} onLista={cambio} />}
      {abierta && <VerEntrada encima entrada={abierta} onCerrar={() => setAbierta(null)} onCambio={cambio} />}
    </>
  )
}

function Pagar({ proveedor: p, onCerrar, onListo }: { proveedor: Proveedor; onCerrar: () => void; onListo: () => void }) {
  const { avisar } = usePos()
  const [texto, setTexto] = useState(paraCampo(p.debe))
  const campo = useRef<HTMLInputElement>(null)
  const { guardando, error, setError, guardar } = useGuardar()
  const monto = leerImporte(texto)
  const enviar = async () => {
    if (!monto || monto > p.debe) { setError(monto ? 'Es más de lo que le debés.' : 'Escribí cuánto le pagás.'); return }
    if (await guardar(() => posApi.pagarProveedor(p.id, monto))) { avisar('Pago anotado', `${pesos(monto)} a ${p.nombre}.`); onListo() }
  }
  return (
    <Modal titulo={`Pagarle a ${p.nombre}`} encima onCerrar={onCerrar} onEnviar={() => void enviar()} foco={campo} ancho={440} pie={<button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Anotar el pago'}</button>}>
      <div className="pos-pila">
        <Importe ref={campo} label="Cuánto le pagás" value={texto} onChange={v => { setTexto(v); setError('') }} error={error || undefined} ayuda="Va cubriendo las compras más viejas." />
        {monto !== null && monto > 0 && monto <= p.debe && <dl className="pos-cuenta"><div data-total><dt>Le quedás debiendo</dt><dd className="pos-n">{pesos(sumar(p.debe, -monto))}</dd></div></dl>}
      </div>
    </Modal>
  )
}

export function FormProveedor({ proveedor: p, onCerrar, onListo, onBorrado }: { proveedor?: Proveedor; onCerrar: () => void; onListo: () => void; onBorrado?: () => void }) {
  const { avisar } = usePos()
  const [d, setD] = useState({ nombre: p?.nombre ?? '', contacto: p?.contacto ?? '', telefono: p?.telefono ?? '', email: p?.email ?? '' })
  const [borrar, setBorrar] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const { guardando, error, setError, guardar } = useGuardar()
  const poner = (c: Partial<typeof d>) => { setD(x => ({ ...x, ...c })); setError('') }
  const enviar = async () => {
    if (!d.nombre.trim()) { setError('Escribí el nombre.'); return }
    if (await guardar(() => posApi.guardarProveedor(p?.id ?? null, d))) { avisar(p ? 'Proveedor guardado' : 'Proveedor anotado', d.nombre.trim()); onListo() }
  }
  const eliminar = async () => { if (await guardar(() => posApi.borrarProveedor(p!.id))) { avisar('Proveedor borrado', p!.nombre); onBorrado?.() } }
  return (
    <Modal titulo={p ? 'Editar proveedor' : 'Proveedor nuevo'} encima={!!p} onCerrar={onCerrar} onEnviar={() => void enviar()} foco={campo} ancho={480} pie={<>
      {p && p.compras === 0 && (borrar
        ? <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" disabled={guardando} onClick={() => void eliminar()}>Sí, borrarlo</button>
        : <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => setBorrar(true)}>Borrar</button>)}
      <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
    </>}>
      <div className="pos-form">
        <div className="pos-entero"><Campo ref={campo} label="Nombre" value={d.nombre} onChange={nombre => poner({ nombre })} placeholder="Distribuidora Norte" maxLength={80} autoComplete="off" /></div>
        <Campo label="Con quién hablás (opcional)" value={d.contacto} onChange={contacto => poner({ contacto })} maxLength={80} autoComplete="off" />
        <Campo label="Teléfono (opcional)" value={d.telefono} onChange={telefono => poner({ telefono })} inputMode="tel" maxLength={30} autoComplete="off" />
        <div className="pos-entero"><Campo label="Email (opcional)" value={d.email} onChange={email => poner({ email })} inputMode="email" maxLength={120} autoComplete="off" /></div>
        {error && <p className="rv-error pos-entero" role="alert" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
}
