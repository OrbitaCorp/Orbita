// Las listas de la caja. En una pantalla ancha son una tabla, para comparar de un vistazo, o tarjetas si la persona lo
// prefiere («Ver como», Cabeza.tsx); en el celular, cada fila pasa a dos renglones y se queda con lo principal.
import { useId, type ReactNode, type Ref } from 'react'
import { Search } from 'lucide-react'
import { Miniatura, VerComo, useForma } from './Cabeza'

export interface Columna<T> {
  titulo: string
  de: (x: T) => ReactNode
  /** Números y plata, alineados a la derecha. */
  der?: boolean
  /** Dónde va en el celular y en las tarjetas: a la derecha, arriba o abajo. Sin esto, ahí no se ve. */
  movil?: 'lado' | 'lado2'
}
interface Datos<T> {
  label: string
  filas: T[]
  clave: (x: T) => string
  columnas: [Columna<T>, ...Columna<T>[]]
  bajo?: (x: T) => ReactNode
  onAbrir?: (x: T) => void
  /** Con esto cada fila lleva su foto, o sus letras. */
  foto?: (x: T) => { foto?: string | null; nombre: string }
}

/** Las que tiene una lista cualquiera; las que además se ven por etapas suman 'tablero'. */
export const LISTA_Y_TARJETAS = ['lista', 'tarjetas'] as const
export const CON_TABLERO = ['lista', 'tarjetas', 'tablero'] as const

/**
 * La primera columna es el nombre: con `onAbrir`, es el botón que abre la fila. `bajo`: lo que en el celular va debajo del
 * nombre, porque su columna no entra. `comoVer`: es la lista principal del módulo y sigue lo que la persona eligió;
 * `etapas` la reparte en columnas cuando se mira como tablero.
 */
export function Tabla<T>({ comoVer, etapas, ...d }: Datos<T> & { comoVer?: boolean; etapas?: { nombres: string[]; de: (x: T) => string } }) {
  const forma = useForma(CON_TABLERO)
  if (comoVer && forma === 'tablero' && etapas) return (
    <div className="pos-tablero">
      {etapas.nombres.map(n => { const suyas = d.filas.filter(x => etapas.de(x) === n); return <section key={n}><h2 className="rv-h2">{n} <span className="pos-n">{suyas.length}</span></h2><Tarjetas {...d} label={`${d.label}: ${n}`} filas={suyas} /></section> })}
    </div>
  )
  if (comoVer && forma === 'tarjetas') return <Tarjetas {...d} grilla />
  const { label, filas, clave, columnas: [primera, ...resto], bajo, onAbrir, foto } = d
  return (
    <div className="pos-tabla-caja">
      <table className="pos-tabla" aria-label={label}>
        <thead><tr><th scope="col">{primera.titulo}</th>{resto.map(c => <th key={c.titulo} scope="col" data-der={c.der || undefined}>{c.titulo}</th>)}</tr></thead>
        <tbody>
          {filas.map(x => {
            const texto = <>{primera.de(x)}{bajo && <small className="pos-solo-movil">{bajo(x)}</small>}</>
            const nombre = foto ? <><Miniatura {...foto(x)} /><span className="pos-abre">{texto}</span></> : texto
            const clase = foto ? 'pos-abre pos-abre--foto' : 'pos-abre'
            // El clic en cualquier parte de la fila abre; con el teclado y el lector de pantalla se llega al botón, que burbujea hasta acá.
            return <tr key={clave(x)} data-abre={onAbrir ? true : undefined} onClick={onAbrir && (() => onAbrir(x))}>
              <td>{onAbrir ? <button type="button" className={clase}>{nombre}</button> : <span className={clase}>{nombre}</span>}</td>
              {resto.map(c => <td key={c.titulo} data-der={c.der || undefined} data-movil={c.movil}>{c.de(x)}</td>)}
            </tr>
          })}
        </tbody>
      </table>
    </div>
  )
}

function Tarjetas<T>({ label, filas, clave, columnas: [primera, ...resto], bajo, onAbrir, foto, grilla }: Datos<T> & { grilla?: boolean }) {
  const [lado, lado2] = (['lado', 'lado2'] as const).map(m => resto.find(c => c.movil === m))
  return (
    <ul className="pos-tarjetas" data-grilla={grilla || undefined} aria-label={label}>
      {filas.map(x => {
        const adentro = <>
          <span className="pos-tj-cab">{foto && <Miniatura {...foto(x)} grande />}<span className="pos-abre">{primera.de(x)}</span>{lado && <span className="pos-n">{lado.de(x)}</span>}</span>
          {(bajo || lado2) && <span className="pos-tj-pie"><span>{bajo?.(x)}</span>{lado2 && <span>{lado2.de(x)}</span>}</span>}
        </>
        return <li key={clave(x)}>{onAbrir ? <button type="button" className="pos-tj" onClick={() => onAbrir(x)}>{adentro}</button> : <div className="pos-tj">{adentro}</div>}</li>
      })}
    </ul>
  )
}

/** Lo de arriba de una lista: buscar, filtrar y elegir cómo verla. */
export function Barra({ children, formas = LISTA_Y_TARJETAS }: { children?: ReactNode; formas?: readonly ('lista' | 'tarjetas' | 'tablero' | 'planilla')[] }) {
  return <div className="pos-barra">{children}<VerComo opciones={formas} /></div>
}

export function Buscador({ label, placeholder, valor, onCambio, ref }: { label: string; placeholder: string; valor: string; onCambio: (v: string) => void; ref?: Ref<HTMLInputElement> }) {
  const id = useId()
  return (
    <div className="pos-busca">
      <Search size={18} strokeWidth={1.7} aria-hidden />
      <input ref={ref} id={id} type="search" className="rv-input" value={valor} onChange={e => onCambio(e.target.value)} placeholder={placeholder} aria-label={label} autoComplete="off" />
    </div>
  )
}

/** Los filtros de una lista, con cuántos hay en cada uno. */
export function Filtro<T extends string>({ label, valor, onCambio, opciones }: { label: string; valor: T; onCambio: (v: T) => void; opciones: { id: T; label: string; cuantos?: number }[] }) {
  return (
    <div className="pos-filtro" role="group" aria-label={label}>
      {opciones.map(o => <button key={o.id} type="button" aria-pressed={valor === o.id} onClick={() => onCambio(o.id)}>{o.label}{o.cuantos !== undefined && <span className="pos-n">{o.cuantos}</span>}</button>)}
    </div>
  )
}

/** Partes de un total, de mayor a menor. */
export function Partes({ partes, formato }: { partes: { nombre: string; total: number; nota?: string }[]; formato: (n: number) => string }) {
  return (
    <ul className="pos-partes">
      {partes.map(p => <li key={p.nombre}><span>{p.nombre}{p.nota && <small> · {p.nota}</small>}</span><b className="pos-n">{formato(p.total)}</b></li>)}
    </ul>
  )
}
