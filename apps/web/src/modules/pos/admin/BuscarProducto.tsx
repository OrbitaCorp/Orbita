import { useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { UNIDADES } from '../datos/medida'
import { pesos } from '../datos/plata'
import { nombreCompleto } from '../datos/producto'
import { buscar, buscarCodigo, indexar } from '../datos/ticket'
import type { Producto } from '../datos/tipos'
import { usePos } from './usePos'

/** Buscar un producto por su nombre, o leerlo con el lector, y tocarlo. `sirve` deja afuera los que no van. */
export function BuscarProducto({ label, onElegir, sirve, yaEstan = [] }: { label: string; onElegir: (p: Producto) => void; sirve?: (p: Producto) => boolean; yaEstan?: string[] }) {
  const { base } = usePos()
  const [q, setQ] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `sirve` es una función nueva en cada dibujo, siempre la misma
  const indice = useMemo(() => indexar(sirve ? base.productos.filter(sirve) : base.productos, new Map(base.categorias.map(c => [c.id, c.nombre]))), [base.productos, base.categorias])
  const hallados = q.trim() ? buscar(indice, q, 40).filter(p => !yaEstan.includes(p.id)).slice(0, 8) : []
  const elegir = (p: Producto) => { if (!yaEstan.includes(p.id)) onElegir(p); setQ(''); campo.current?.focus() }
  return (
    <>
      <input ref={campo} className="rv-input" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar o leer un código" aria-label={label} autoComplete="off" maxLength={80}
        onKeyDown={e => {
          if (e.key !== 'Enter') return
          e.preventDefault() // el lector termina con Enter: no tiene que guardar el formulario
          const p = buscarCodigo(indice, q) ?? hallados[0]
          if (p) elegir(p)
        }} />
      {hallados.length > 0 && <div className="rv-lista">{hallados.map(p => <button key={p.id} type="button" className="pos-fila" onClick={() => elegir(p)}><b>{nombreCompleto(p)}</b><span className="pos-der pos-n">{pesos(p.precio)}{p.unidad && `/${UNIDADES[p.unidad].corto}`}</span></button>)}</div>}
      {q.trim() && !hallados.length && <p className="rv-bajada" style={{ margin: 0 }}>{buscar(indice, q, 1).length ? 'Ya está elegido.' : 'Nada coincide.'}</p>}
    </>
  )
}

/** Elegir varios. Los elegidos quedan arriba, para sacarlos con un toque. */
export function ElegirProductos({ elegidos, onCambio, label, sirve }: { elegidos: string[]; onCambio: (v: string[]) => void; label: string; sirve?: (p: Producto) => boolean }) {
  const { base } = usePos()
  return (
    <div className="pos-elegir">
      {elegidos.length > 0 && (
        <ul aria-label="Elegidos">
          {base.productos.filter(p => elegidos.includes(p.id)).map(p => <li key={p.id}><span>{nombreCompleto(p)}</span><button type="button" aria-label={`Sacar ${nombreCompleto(p)}`} onClick={() => onCambio(elegidos.filter(x => x !== p.id))}><X size={15} /></button></li>)}
        </ul>
      )}
      <BuscarProducto label={label} sirve={sirve} yaEstan={elegidos} onElegir={p => onCambio([...elegidos, p.id])} />
    </div>
  )
}
