// Arriba de cada pantalla: el nombre del módulo, sus acciones y, si tiene más de una parte, las pestañas para pasar de una a
// otra. También guarda cómo prefiere ver sus listas cada persona: vale para todas las pestañas del módulo.
import { createContext, useContext, useState, type ReactNode } from 'react'
import { Columns3, Image as Foto, LayoutGrid, List, Table2, type LucideIcon } from 'lucide-react'

export type Forma = 'lista' | 'tarjetas' | 'tablero' | 'planilla' | 'fotos' | 'botones'
const FORMAS: Record<Forma, { label: string; Icon: LucideIcon }> = {
  lista: { label: 'Lista', Icon: List },
  tarjetas: { label: 'Tarjetas', Icon: LayoutGrid },
  tablero: { label: 'Tablero', Icon: Columns3 },
  planilla: { label: 'Planilla de precios', Icon: Table2 },
  fotos: { label: 'Fotos', Icon: Foto },
  botones: { label: 'Botones', Icon: LayoutGrid },
}

/** Una pantalla del módulo. */
export interface Parte { id: string; label: string; badge?: number }
export interface Lugar {
  titulo: string
  partes: Parte[]
  activa: string
  ir: (id: string) => void
  /** Cómo eligió ver las listas de este módulo; null: todavía no eligió, y cada una usa la suya. En el celular, siempre lista. */
  forma: Forma | null
  ponerForma: (f: Forma) => void
  celular: boolean
}
/** Sin esto (en las pruebas, o una pantalla suelta) se ve el título propio y la lista. */
export const DondeEstoy = createContext<Lugar | null>(null)

/** Lo que eligió cada persona en este dispositivo, por módulo. */
export function useFormas(quien: string): [(modulo: string) => Forma | null, (modulo: string, f: Forma) => void] {
  const clave = `pos:ver:${quien}`
  const [formas, setFormas] = useState<Record<string, Forma>>(() => {
    try { return JSON.parse(localStorage.getItem(clave) ?? '{}') as Record<string, Forma> } catch { return {} }
  })
  return [m => (Object.hasOwn(FORMAS, formas[m] ?? '') ? formas[m] : null), (m, f) => {
    const n = { ...formas, [m]: f }
    setFormas(n)
    try { localStorage.setItem(clave, JSON.stringify(n)) } catch { /* sin lugar: vale mientras esté abierta */ }
  }]
}

/** La forma en la que va esta lista: la elegida, si acá existe; si no, la primera. */
export function useForma<T extends Forma>(opciones: readonly T[], porDefecto: T = opciones[0]): T {
  const f = useContext(DondeEstoy)?.forma
  return opciones.find(o => o === f) ?? porDefecto
}

/** «Ver como»: los íconos para cambiar la forma. En el celular no va. */
export function VerComo<T extends Forma>({ opciones, porDefecto = opciones[0] }: { opciones: readonly T[]; porDefecto?: T }) {
  const lugar = useContext(DondeEstoy)
  const forma = useForma(opciones, porDefecto)
  if (lugar?.celular || opciones.length < 2) return null
  return (
    <div className="pos-ver-como" role="group" aria-label="Ver como">
      {opciones.map(o => { const { label, Icon } = FORMAS[o]; return <button key={o} type="button" aria-pressed={o === forma} aria-label={label} title={label} onClick={() => lugar?.ponerForma(o)}><Icon size={18} strokeWidth={1.7} aria-hidden /></button> })}
    </div>
  )
}

export function Encabezado({ titulo, bajada, acciones }: { titulo: ReactNode; bajada?: ReactNode; acciones?: ReactNode }) {
  const lugar = useContext(DondeEstoy)
  const partes = lugar && lugar.partes.length > 1 ? lugar.partes : null
  return (
    <div className="pos-cab">
      <div className="pos-cab-fila">
        <h1 className="rv-h1">{partes ? lugar!.titulo : titulo}</h1>
        {acciones && <div className="pos-cab-acciones">{acciones}</div>}
      </div>
      {partes && (
        <nav className="pos-tabs" aria-label={lugar!.titulo}>
          {partes.map(p => <button key={p.id} type="button" aria-current={p.id === lugar!.activa ? 'page' : undefined} onClick={() => lugar!.ir(p.id)}>{p.label}{!!p.badge && <small className="pos-n">{p.badge}</small>}</button>)}
        </nav>
      )}
      {bajada && <p className="pos-dicho">{bajada}</p>}
    </div>
  )
}

/** Una foto o, si no hay, las dos primeras letras. `alt` vacío: el nombre ya está escrito al lado. */
export function Miniatura({ foto, nombre, grande }: { foto?: string | null; nombre: string; grande?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element -- la guarda el navegador para vender sin internet; next/image pasa por el servidor.
  return foto ? <img className="pos-mini" data-grande={grande || undefined} src={foto} alt="" loading="lazy" decoding="async" /> : <span className="pos-mini" data-grande={grande || undefined} aria-hidden>{dosLetras(nombre)}</span>
}
export const dosLetras = (nombre: string) => { const l = nombre.replace(/[^\p{L}\p{N}]/gu, ''); return (l.charAt(0).toUpperCase() + l.charAt(1).toLowerCase()) || '?' }

/** Las cifras de arriba: el número y, abajo, qué es. Sin tarjetas ni íconos. */
export function Cifras({ de }: { de: ({ valor: ReactNode; que: ReactNode; tono?: 'mal' | 'alerta' } | false | null | undefined)[] }) {
  return <div className="pos-cifras">{de.map((c, i) => c && <div key={i} data-tono={c.tono}><b className="pos-n">{c.valor}</b><span>{c.que}</span></div>)}</div>
}
