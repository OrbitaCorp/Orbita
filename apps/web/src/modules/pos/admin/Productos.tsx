import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Campo, Encabezado, FilaSwitch, Modal, Segmentado, Vacio } from '@/design-system/reservas/piezas'
import { posApi, type DatosProducto } from '../datos/api'
import { leerImporte, paraCampo, pesos } from '../datos/plata'
import { categoriasDe, ejemploDe } from '../datos/subrubros'
import { buscar, indexar } from '../datos/ticket'
import type { Producto } from '../datos/tipos'
import { Importe } from './Importe'
import { usePos } from './usePos'

const POR_VEZ = 100
export const leFalta = (p: Producto) => p.stock !== null && p.stock <= p.stockMin

export default function Productos() {
  const { base, gestiona } = usePos()
  const [q, setQ] = useState('')
  const [soloFaltan, setSoloFaltan] = useState(false)
  const [tope, setTope] = useState(POR_VEZ)
  const [abierto, setAbierto] = useState<Producto | 'nuevo' | null>(null)
  const categorias = new Map(base.categorias.map(c => [c.id, c.nombre]))
  const faltan = base.productos.filter(leFalta).length
  const todos = q.trim() ? buscar(indexar(base.productos, categorias), q, 500) : [...base.productos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const lista = soloFaltan ? todos.filter(leFalta) : todos
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado titulo="Productos" bajada={`${base.productos.length} ${base.productos.length === 1 ? 'cargado' : 'cargados'}${faltan ? `, ${faltan} para reponer` : ''}.`} acciones={gestiona ? <button type="button" className="rv-btn rv-btn--primario" onClick={() => setAbierto('nuevo')}><Plus size={16} aria-hidden /> Producto nuevo</button> : undefined} />
      {!base.productos.length ? <Vacio titulo="Todavía no hay productos" texto="Cargá el primero con su nombre y su precio. También podés leer un código en Vender y cargarlo ahí." /> : (
        <section className="rv-card rv-card--pad">
          <div className="rv-fila" style={{ flexWrap: 'nowrap' }}>
            <input className="rv-input" value={q} onChange={e => { setQ(e.target.value); setTope(POR_VEZ) }} placeholder="Buscar o leer un código" aria-label="Buscar un producto" autoComplete="off" />
            {faltan > 0 && <button type="button" className="rv-chip" style={{ minHeight: 44, flexShrink: 0 }} aria-pressed={soloFaltan} onClick={() => setSoloFaltan(s => !s)}>Para reponer</button>}
          </div>
          <div className="rv-lista" style={{ marginTop: 8 }}>
            {lista.slice(0, tope).map(p => {
              const dentro = <><b>{p.nombre}</b><small>{[p.detalle, p.categoriaId && categorias.get(p.categoriaId), p.codigo].filter(Boolean).join(' · ') || 'Sin código'}</small>
                <span className="pos-der"><span className="pos-n">{pesos(p.precio)}</span>{p.stock !== null && <small style={leFalta(p) ? { color: 'var(--chip-warning-fg)' } : undefined}>{p.stock > 0 ? `Quedan ${p.stock}` : p.stock === 0 ? 'Sin stock' : `Stock ${p.stock}`}</small>}</span></>
              return gestiona ? <button key={p.id} type="button" className="pos-fila" onClick={() => setAbierto(p)}>{dentro}</button> : <div key={p.id} className="pos-fila">{dentro}</div>
            })}
            {!lista.length && <p className="rv-bajada" style={{ padding: '14px 4px', margin: 0 }}>Nada coincide.</p>}
          </div>
          {lista.length > tope && <button type="button" className="rv-btn rv-btn--ancho" style={{ marginTop: 12 }} onClick={() => setTope(t => t + POR_VEZ)}>Ver más</button>}
        </section>
      )}
      {abierto && <FormProducto key={abierto === 'nuevo' ? 'nuevo' : abierto.id} producto={abierto === 'nuevo' ? undefined : abierto} onCerrar={() => setAbierto(null)} onGuardado={() => setAbierto(null)} />}
    </div>
  )
}

/** Cargar o cambiar un producto. Lo usa también Vender cuando se lee un código que no está. */
export function FormProducto({ producto, codigo = '', onCerrar, onGuardado }: { producto?: Producto; codigo?: string; onCerrar: () => void; onGuardado: (p: Producto) => void }) {
  const { base, motor, avisar } = usePos()
  const rubros = base.negocio.subrubros
  // Las típicas de su rubro. Son sugerencias: una categoría existe recién cuando un producto la usa.
  const sugeridas = categoriasDe(rubros)
  const [nombre, setNombre] = useState(producto ? producto.nombre : '')
  const [precio, setPrecio] = useState(producto ? paraCampo(producto.precio) : '')
  const [costo, setCosto] = useState(producto?.costo != null ? paraCampo(producto.costo) : '')
  const [cod, setCod] = useState(producto?.codigo ?? codigo)
  const [categoria, setCategoria] = useState(base.categorias.find(c => c.id === producto?.categoriaId)?.nombre ?? '')
  const [minimo, setMinimo] = useState(producto?.stockMin ? String(producto.stockMin) : '')
  const [cuenta, setCuenta] = useState(producto ? producto.stock !== null : false)
  const [modo, setModo] = useState<'sumar' | 'contar'>('sumar')
  const [cantidad, setCantidad] = useState('')
  const [error, setError] = useState<{ nombre?: string; precio?: string; costo?: string; stock?: string; general?: string }>({})
  const [guardando, setGuardando] = useState(false)
  const [borrar, setBorrar] = useState(false)

  const guardar = async () => {
    if (guardando) return
    const p = leerImporte(precio)
    const c = costo.trim() ? leerImporte(costo) : null
    const n = cantidad.trim() ? Number(cantidad) : null
    const mal = {
      ...(!nombre.trim() && { nombre: 'Poné el nombre.' }), ...(!p && { precio: 'Poné el precio.' }), ...(costo.trim() && c === null && { costo: 'No es un importe.' }),
      ...(cuenta && n !== null && (!Number.isInteger(n) || (n < 0 && modo === 'contar')) && { stock: 'Tiene que ser un número entero.' }),
    }
    if (Object.keys(mal).length) { setError(mal); return }
    setGuardando(true)
    setError({})
    const datos: DatosProducto = { nombre: nombre.trim(), precio: p!, costo: c, codigo: cod.trim() || null, categoria: categoria.trim() || null, stockMin: Number(minimo) || 0 }
    try {
      let id = producto?.id
      if (!id) id = (await posApi.crearProducto({ ...datos, stock: cuenta ? n ?? 0 : null })).id
      else {
        await posApi.cambiarProducto(id, datos)
        if (!cuenta && producto!.stock !== null) await posApi.ajustarStock(id, { accion: 'dejar' })
        else if (cuenta && producto!.stock === null) await posApi.ajustarStock(id, { accion: 'contar', cantidad: n ?? 0 })
        else if (cuenta && n !== null && !(modo === 'sumar' && n === 0)) await posApi.ajustarStock(id, { accion: modo, cantidad: n })
      }
      await motor.refrescar()
      const quedo = motor.leer().base?.productos.find(x => x.id === id)
      avisar(producto ? 'Producto guardado' : 'Producto cargado', datos.nombre)
      if (quedo) onGuardado(quedo); else onCerrar()
    } catch (e) { setError({ general: (e as Error).message }); setGuardando(false) }
  }
  const eliminar = async () => {
    setGuardando(true)
    try { await posApi.borrarProducto(producto!.id); await motor.refrescar(); avisar('Producto borrado', producto!.nombre); onCerrar() } catch (e) { setError({ general: (e as Error).message }); setGuardando(false); setBorrar(false) }
  }
  const p = leerImporte(precio)
  const c = costo.trim() ? leerImporte(costo) : null
  return (
    <>
      <Modal titulo={producto ? 'Editar producto' : 'Producto nuevo'} onCerrar={onCerrar} onEnviar={() => void guardar()} ancho={560} pie={<>
        {producto && <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => setBorrar(true)}>Borrar</button>}
        <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </>}>
        <div className="pos-form">
          <div className="pos-entero"><Campo label="Nombre" value={nombre} onChange={setNombre} error={error.nombre} placeholder={ejemploDe(rubros)} maxLength={120} autoComplete="off" /></div>
          <Importe grande={false} label="Precio" value={precio} onChange={setPrecio} error={error.precio} />
          <Importe grande={false} label="Costo (opcional)" value={costo} onChange={setCosto} error={error.costo} ayuda={p && c && p > 0 ? `Ganás ${pesos(p - c)} por unidad` : 'Solo lo ve quien administra'} />
          <Campo label="Código de barras" value={cod} onChange={setCod} ayuda="Tocá acá y leelo con el lector." maxLength={64} autoComplete="off" />
          <div className="rv-campo"><label htmlFor="pos-cat">Categoría</label><input id="pos-cat" className="rv-input" list="pos-categorias" value={categoria} onChange={e => setCategoria(e.target.value)} placeholder={sugeridas[0]} maxLength={60} autoComplete="off" /><datalist id="pos-categorias">{[...new Set([...base.categorias.map(x => x.nombre), ...sugeridas])].map(x => <option key={x} value={x} />)}</datalist></div>
          <div className="pos-entero"><FilaSwitch titulo="Llevar el stock" ayuda="Baja solo con cada venta. Si no lo contás, se vende igual." on={cuenta} onChange={setCuenta} /></div>
          {cuenta && <>
            {producto && producto.stock !== null ? (
              <div className="rv-campo"><label htmlFor="pos-stock">{modo === 'sumar' ? `Entraron (hay ${producto.stock})` : 'Conté'}</label>
                <input id="pos-stock" className="rv-input" inputMode="numeric" value={cantidad} onChange={e => setCantidad(e.target.value)} autoComplete="off" maxLength={7} />
                <Segmentado label="Qué hacer con el stock" valor={modo} onChange={setModo} lleno opciones={[{ id: 'sumar', label: 'Sumar' }, { id: 'contar', label: 'Contar de nuevo' }]} />
                {error.stock && <span className="rv-error" role="alert">{error.stock}</span>}
              </div>
            ) : <Campo label="Cuántos hay" value={cantidad} onChange={setCantidad} error={error.stock} inputMode="numeric" placeholder="0" maxLength={7} autoComplete="off" />}
            <Campo label="Avisar cuando queden" value={minimo} onChange={v => setMinimo(v.replace(/\D/g, ''))} inputMode="numeric" placeholder="0" maxLength={6} autoComplete="off" />
          </>}
          {error.general && <p className="rv-error pos-entero" role="alert" style={{ margin: 0 }}>{error.general}</p>}
        </div>
      </Modal>
      {borrar && (
        <Modal titulo={`¿Borrar ${producto!.nombre}?`} encima onCerrar={() => setBorrar(false)} ancho={420} pie={<>
          <button type="button" className="rv-btn" onClick={() => setBorrar(false)}>Volver</button>
          <button type="button" className="rv-btn rv-btn--primario" disabled={guardando} onClick={() => void eliminar()}>Borrar producto</button>
        </>}><p className="rv-bajada" style={{ margin: 0 }}>No se va a poder vender más. Las ventas que ya se hicieron quedan como están.</p></Modal>
      )}
    </>
  )
}
