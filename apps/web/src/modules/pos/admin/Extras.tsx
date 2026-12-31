// Las ventanas de Vender que solo aparecen en algunos rubros: elegir el talle, el número de serie y los cambios.
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Campo, Modal } from '@/design-system/reservas/piezas'
import { nuevoId } from '../datos/motor'
import { pesos } from '../datos/plata'
import { nombreCompleto, type Ficha } from '../datos/producto'
import { totalRenglon, type Ticket } from '../datos/ticket'
import type { Producto } from '../datos/tipos'
import { BuscarProducto } from './BuscarProducto'

/** Los talles y colores de un producto, para tocar uno. */
export function ElegirTalle({ ficha, onCerrar, onElegir }: { ficha: Ficha; onCerrar: () => void; onElegir: (p: Producto) => void }) {
  const { producto, variantes } = ficha
  const iguales = variantes.every(v => v.precio === producto.precio)
  return (
    <Modal titulo={producto.nombre} bajada={iguales ? pesos(producto.precio) : undefined} onCerrar={onCerrar} ancho={480}>
      <div className="pos-talles">
        {variantes.map(v => (
          <button key={v.id} type="button" className="rv-btn" onClick={() => onElegir(v)}>
            <b>{v.detalle ?? 'Único'}</b>
            <small className="pos-n">{[!iguales && pesos(v.precio), v.stock === null ? null : v.stock > 0 ? `Quedan ${v.stock}` : 'Sin stock'].filter(Boolean).join(' · ') || ' '}</small>
          </button>
        ))}
      </div>
    </Modal>
  )
}

/** El IMEI o el número de serie de lo que se vende. Se lee con el lector o se escribe. */
export function PedirSerie({ producto, serie, onCerrar, onListo }: { producto: Producto; serie: string | null; onCerrar: () => void; onListo: (serie: string | null) => void }) {
  const [texto, setTexto] = useState(serie ?? '')
  const [error, setError] = useState('')
  const enviar = () => { if (!texto.trim()) { setError('Leelo de la caja o escribilo.'); return } onListo(texto.trim()) }
  return (
    <Modal titulo={nombreCompleto(producto)} bajada="El número queda en el ticket: con él se busca la venta si vuelve por la garantía." onCerrar={onCerrar} onEnviar={enviar} ancho={440} pie={<>
      <button type="button" className="rv-btn" onClick={() => onListo(null)}>Seguir sin número</button>
      <button type="submit" className="rv-btn rv-btn--primario">{serie ? 'Cambiar' : 'Agregar a la venta'}</button>
    </>}>
      <Campo label="IMEI o número de serie" value={texto} onChange={v => { setTexto(v); setError('') }} error={error || undefined} maxLength={60} autoComplete="off" />
    </Modal>
  )
}

/** Lo que el cliente trajo para cambiar. Se descuenta de lo que se lleva y vuelve al stock. */
export function Cambio({ devueltos, onCambio, onCerrar }: { devueltos: NonNullable<Ticket['devueltos']>; onCambio: (d: NonNullable<Ticket['devueltos']>) => void; onCerrar: () => void }) {
  return (
    <Modal titulo="¿Qué trae para cambiar?" bajada="Vuelve al stock y se descuenta de lo que se lleva. Se toma al precio de hoy." onCerrar={onCerrar} ancho={480}
      pie={<button type="button" className="rv-btn rv-btn--primario" onClick={onCerrar}>Listo</button>}>
      <div className="pos-pila">
        {devueltos.length > 0 && <div className="rv-lista">
          {devueltos.map(d => (
            <div key={d.clave} className="rv-entre" style={{ minHeight: 48 }}>
              <span>{nombreCompleto(d)}</span>
              <span className="rv-fila"><b className="pos-n">{pesos(totalRenglon(d))}</b>
                <button type="button" className="rv-btn rv-btn--fantasma rv-btn--icono" aria-label={`Quitar ${nombreCompleto(d)}`} onClick={() => onCambio(devueltos.filter(x => x.clave !== d.clave))}><Trash2 size={16} /></button></span>
            </div>
          ))}
        </div>}
        <div className="pos-elegir">
          <BuscarProducto label="Buscar lo que trae" sirve={p => !p.unidad} onElegir={p => onCambio([...devueltos, { clave: nuevoId(), varianteId: p.id, nombre: p.nombre, detalle: p.detalle, cantidad: 1, precio: p.precio }])} />
        </div>
      </div>
    </Modal>
  )
}
