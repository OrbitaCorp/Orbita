// Cuánto hay de cada cosa, qué falta y por qué: cada venta, compra, merma o conteo deja su movimiento.
import { useState } from 'react'
import { Chip, Modal, Segmentado, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { posApi } from '../datos/api'
import { UNIDADES, stockEnTexto } from '../datos/medida'
import { aCentavos, aPesos, pesos } from '../datos/plata'
import { nombreCompleto } from '../datos/producto'
import { buscar, indexar } from '../datos/ticket'
import type { Producto } from '../datos/tipos'
import { cuando, useGuardar } from './Mercaderia'
import { leFalta, leerStock } from './Productos'
import { BajarProductos } from './DeUnaVez'
import { EnCadaSucursal } from './Sucursales'
import { Barra, Buscador, Filtro, Tabla } from './Tabla'
import { usePos } from './usePos'
import { useTraer } from './useTraer'
import { Cifras, Encabezado, Miniatura } from './Cabeza'

const POR_VEZ = 100
type Ver = 'todos' | 'faltan' | 'sin' | 'nocontados'

/** Lo que vale la mercadería que hay. Lo que quedó en negativo no resta: es un conteo que falta hacer. */
export function valorDelStock(productos: Pick<Producto, 'stock' | 'costo' | 'precio'>[]): { costo: number; venta: number; sinCosto: number } {
  let costo = 0, venta = 0, sinCosto = 0
  for (const p of productos) {
    if (!p.stock || p.stock < 0) continue
    venta += Math.round(aCentavos(p.precio) * p.stock)
    if (p.costo) costo += Math.round(aCentavos(p.costo) * p.stock)
    else sinCosto++
  }
  return { costo: aPesos(costo), venta: aPesos(venta), sinCosto }
}

export default function Stock({ ir }: { ir: (vista: string) => void }) {
  const { base, sucursal, puede, tiene } = usePos()
  const [bajando, setBajando] = useState(false)
  const [q, setQ] = useState('')
  const [ver, setVer] = useState<Ver>('todos')
  const [tope, setTope] = useState(POR_VEZ)
  const [abierto, setAbierto] = useState<string | null>(null)
  const contados = base.productos.filter(p => p.stock !== null)
  const filtros: Record<Ver, (p: Producto) => boolean> = { todos: p => p.stock !== null, faltan: leFalta, sin: p => p.stock !== null && p.stock <= 0, nocontados: p => p.stock === null }
  const cuantos = (v: Ver) => base.productos.filter(filtros[v]).length
  const categorias = new Map(base.categorias.map(c => [c.id, c.nombre]))
  const todos = q.trim() ? buscar(indexar(base.productos, categorias), q, 500) : [...base.productos].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const lista = todos.filter(filtros[ver])
  const { costo, venta, sinCosto } = valorDelStock(contados)
  const producto = base.productos.find(p => p.id === abierto)
  if (!base.productos.length) return <div className="rv-pagina"><Encabezado titulo="Stock" /><Vacio titulo="Todavía no hay productos" texto="Cuando los cargues, acá vas a ver cuánto queda de cada uno." accion={<button type="button" className="rv-btn rv-btn--primario" onClick={() => ir('productos')}>Ir a Productos</button>} /></div>
  return (
    <div className="rv-pagina">
      <Encabezado titulo="Stock" bajada={sucursal ? `Lo que hay en ${sucursal.nombre}. Baja con cada venta y sube con cada compra.` : 'Baja solo con cada venta y sube con cada compra.'} acciones={<>
        <button type="button" className="rv-btn" onClick={() => setBajando(true)}>Bajar Excel</button>
        {sucursal && <button type="button" className="rv-btn" onClick={() => ir('pases')}>Pasar mercadería</button>}
        {puede('compras') && tiene('prov') && <button type="button" className="rv-btn rv-btn--primario" onClick={() => ir('compras')}>Anotar una compra</button>}
      </>} />
      <div className="rv-pila">
        <Cifras de={[
          { valor: pesos(costo), que: sinCosto ? `vale lo que hay, sin contar ${sinCosto} sin costo` : 'vale lo que hay, al costo' },
          { valor: pesos(venta), que: 'si lo vendés todo a los precios de hoy' },
          { valor: cuantos('faltan'), que: cuantos('faltan') === 1 ? 'producto para reponer' : 'productos para reponer', tono: cuantos('faltan') ? 'alerta' : undefined },
        ]} />
        <section className="pos-caja-lista">
          <Barra>
            <Buscador label="Buscar un producto" placeholder="Buscá por nombre o pasá el lector" valor={q} onCambio={v => { setQ(v); setTope(POR_VEZ) }} />
            <Filtro label="Qué ver" valor={ver} onCambio={v => { setVer(v); setTope(POR_VEZ) }} opciones={[{ id: 'todos', label: 'Todo', cuantos: cuantos('todos') }, { id: 'faltan', label: 'Para reponer', cuantos: cuantos('faltan') }, { id: 'sin', label: 'Sin stock', cuantos: cuantos('sin') }, ...(cuantos('nocontados') ? [{ id: 'nocontados' as const, label: 'No se cuentan', cuantos: cuantos('nocontados') }] : [])]} />
          </Barra>
          {lista.length ? <Tabla comoVer foto={p => ({ foto: p.foto, nombre: p.nombre })} label="Stock" filas={lista.slice(0, tope)} clave={p => p.id} onAbrir={p => setAbierto(p.id)} columnas={[
            { titulo: 'Producto', de: p => <><b>{nombreCompleto(p)}</b>{p.categoriaId && <small>{categorias.get(p.categoriaId)}</small>}</> },
            { titulo: 'Avisa con', de: p => (p.stock === null ? '—' : stockEnTexto(p.stockMin, p.unidad)), der: true },
            { titulo: 'Vale al costo', de: p => (p.costo && p.stock && p.stock > 0 ? pesos(aPesos(Math.round(aCentavos(p.costo) * p.stock))) : '—'), der: true },
            { titulo: 'Estado', de: p => (p.stock === null ? <Chip tono="gris">No se cuenta</Chip> : p.stock <= 0 ? <Chip tono="error">Sin stock</Chip> : leFalta(p) ? <Chip tono="aviso">Para reponer</Chip> : null), movil: 'lado2' },
            { titulo: 'Hay', de: p => <b>{p.stock === null ? '—' : stockEnTexto(p.stock, p.unidad)}</b>, der: true, movil: 'lado' },
          ]} /> : <p className="pos-nada">{q.trim() ? `No está «${q.trim()}».` : ver === 'faltan' ? 'No falta nada: ninguno llegó al mínimo.' : 'No hay ninguno.'}</p>}
          {lista.length > tope && <div className="pos-mas-filas"><button type="button" className="rv-btn" onClick={() => setTope(t => t + POR_VEZ)}>Ver más</button></div>}
        </section>
      </div>
      {bajando && <BajarProductos onCerrar={() => setBajando(false)} />}
      {producto && <DetalleStock key={producto.id} producto={producto} onCerrar={() => setAbierto(null)} />}
    </div>
  )
}

export function DetalleStock({ producto: p, onCerrar }: { producto: Producto; onCerrar: () => void }) {
  const { avisar, sucursal } = usePos()
  const { datos, error, recargar } = useTraer(() => posApi.movimientos(p.id), `${p.id}:${p.stock}`)
  const [modo, setModo] = useState<'sumar' | 'contar'>(p.stock === null ? 'contar' : 'sumar')
  const [texto, setTexto] = useState('')
  const { guardando, error: falla, setError, guardar } = useGuardar()
  const enviar = async () => {
    const cantidad = leerStock(texto, p.unidad ?? null)
    if (cantidad === null || !texto.trim()) { setError(modo === 'sumar' ? 'Poné cuántos entraron. Con un menos adelante, los saca.' : 'Poné cuántos contaste.'); return }
    if (await guardar(() => posApi.ajustarStock(p.id, { accion: modo, cantidad }))) { avisar('Stock guardado', nombreCompleto(p)); setTexto(''); recargar() }
  }
  return (
    <Modal lateral titulo={nombreCompleto(p)} onCerrar={onCerrar} onEnviar={() => void enviar()} ancho={460}>
      <div className="pos-pila">
        <div className="pos-foto">
          <Miniatura foto={p.foto} nombre={p.nombre} grande />
          <Cifras de={[{ valor: p.stock === null ? 'No se cuenta' : stockEnTexto(p.stock, p.unidad), que: p.stock === null ? 'Contalo para llevarle el stock' : p.stockMin ? `hay ahora. Avisa cuando queden ${stockEnTexto(p.stockMin, p.unidad)}` : 'hay ahora', tono: leFalta(p) ? 'alerta' : undefined }]} />
        </div>
        <div className="pos-ajuste">
          {p.stock !== null && <Segmentado label="Qué hacer con el stock" valor={modo} onChange={m => { setModo(m); setError('') }} lleno opciones={[{ id: 'sumar', label: 'Sumar' }, { id: 'contar', label: 'Contar de nuevo' }]} />}
          <div className="pos-ajuste-fila">
            <input className="rv-input" aria-label={modo === 'sumar' ? 'Cuántos entraron' : 'Cuántos contaste'} placeholder={`${modo === 'sumar' ? 'Cuántos entraron' : 'Cuántos contaste'}${p.unidad ? `, en ${UNIDADES[p.unidad].nombre}s` : ''}`} inputMode={p.unidad ? 'decimal' : 'numeric'} maxLength={8} autoComplete="off" value={texto} onChange={e => { setTexto(e.target.value); setError('') }} />
            <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          </div>
          {falla && <p className="rv-error" role="alert" style={{ margin: 0 }}>{falla}</p>}
        </div>
        {sucursal && <EnCadaSucursal producto={p} />}
        <div>
          <h3 className="rv-h3">Qué entró y qué salió</h3>
          {datos ? datos.length ? <div className="rv-lista">{datos.map(m => <div key={m.id} className="pos-fila"><b>{m.motivo ?? 'Movimiento'}</b><small>{[cuando(m.fecha), m.quien].filter(Boolean).join(' · ')}</small><span className="pos-der pos-n" style={m.cantidad > 0 ? { color: 'var(--chip-success-fg)' } : undefined}>{m.cantidad > 0 ? '+' : ''}{stockEnTexto(m.cantidad, p.unidad)}</span></div>)}</div>
            : <p className="rv-bajada" style={{ margin: 0 }}>Todavía no se movió.</p> : error ? <p className="rv-bajada" style={{ margin: 0 }}>{error}</p> : <Cargando texto="Buscando los movimientos…" />}
        </div>
      </div>
    </Modal>
  )
}
