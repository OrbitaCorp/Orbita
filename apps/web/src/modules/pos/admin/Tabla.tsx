// Las listas de la caja. En una pantalla ancha son una tabla, para comparar de un vistazo; en el celular, cada fila pasa a
// dos renglones y se queda con lo principal.
import { useId, type ReactNode, type Ref } from 'react'
import { Search } from 'lucide-react'

export interface Columna<T> {
  titulo: string
  de: (x: T) => ReactNode
  /** Números y plata, alineados a la derecha. */
  der?: boolean
  /** Dónde va en el celular: a la derecha, arriba o abajo. Sin esto, ahí no se ve. */
  movil?: 'lado' | 'lado2'
}

/** La primera columna es el nombre: con `onAbrir`, es el botón que abre la fila. `bajo`: lo que en el celular va debajo del nombre, porque su columna no entra. */
export function Tabla<T>({ label, filas, clave, columnas: [primera, ...resto], bajo, onAbrir }: { label: string; filas: T[]; clave: (x: T) => string; columnas: [Columna<T>, ...Columna<T>[]]; bajo?: (x: T) => ReactNode; onAbrir?: (x: T) => void }) {
  return (
    <div className="pos-tabla-caja">
      <table className="pos-tabla" aria-label={label}>
        <thead><tr><th scope="col">{primera.titulo}</th>{resto.map(c => <th key={c.titulo} scope="col" data-der={c.der || undefined}>{c.titulo}</th>)}</tr></thead>
        <tbody>
          {filas.map(x => {
            const nombre = <>{primera.de(x)}{bajo && <small className="pos-solo-movil">{bajo(x)}</small>}</>
            // El clic en cualquier parte de la fila abre; con el teclado y el lector de pantalla se llega al botón, que burbujea hasta acá.
            return <tr key={clave(x)} data-abre={onAbrir ? true : undefined} onClick={onAbrir && (() => onAbrir(x))}>
              <td>{onAbrir ? <button type="button" className="pos-abre">{nombre}</button> : <span className="pos-abre">{nombre}</span>}</td>
              {resto.map(c => <td key={c.titulo} data-der={c.der || undefined} data-movil={c.movil}>{c.de(x)}</td>)}
            </tr>
          })}
        </tbody>
      </table>
    </div>
  )
}

export function Buscador({ label, valor, onCambio, placeholder, ref }: { label: string; valor: string; onCambio: (v: string) => void; placeholder: string; ref?: Ref<HTMLInputElement> }) {
  const id = useId()
  return (
    <div className="pos-busca">
      <Search size={17} aria-hidden />
      <input ref={ref} id={id} type="search" className="rv-input" value={valor} onChange={e => onCambio(e.target.value)} placeholder={placeholder} aria-label={label} autoComplete="off" />
    </div>
  )
}

/** Los filtros de una lista, con cuántos hay en cada uno. */
export function Filtro<T extends string>({ label, valor, onCambio, opciones }: { label: string; valor: T; onCambio: (v: T) => void; opciones: { id: T; label: string; cuantos?: number }[] }) {
  return (
    <div className="pos-filtro" role="group" aria-label={label}>
      {opciones.map(o => <button key={o.id} type="button" className="rv-chip" aria-pressed={valor === o.id} onClick={() => onCambio(o.id)}>{o.label}{o.cuantos !== undefined && <span className="pos-n">{o.cuantos}</span>}</button>)}
    </div>
  )
}

/** Partes de un total, de mayor a menor: la barra es el peso de cada una. */
export function Partes({ partes, formato }: { partes: { nombre: string; total: number; nota?: string }[]; formato: (n: number) => string }) {
  const max = Math.max(1, ...partes.map(p => p.total))
  return (
    <ul className="pos-partes">
      {partes.map(p => <li key={p.nombre}><span>{p.nombre}{p.nota && <small> · {p.nota}</small>}</span><b className="pos-n">{formato(p.total)}</b><i aria-hidden style={{ width: `${Math.max(2, (Math.max(0, p.total) / max) * 100)}%` }} /></li>)}
    </ul>
  )
}
