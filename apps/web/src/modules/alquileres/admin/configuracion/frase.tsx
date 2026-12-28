// Configurar leyendo: las reglas del negocio escritas como una frase, con un
// hueco en cada cosa que se puede cambiar. "Se cancela sin cargo hasta [un día
// antes]": se toca el hueco y se elige. Reemplaza a los formularios de
// desplegables, donde había que leer cinco etiquetas para armar la idea.
import { useState, type ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { DIAS_CORTOS, DIAS_SEMANA } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { Modal } from '@/design-system/reservas/piezas'
import { BotonFinal, Facil } from '../facil'
import { Llavero } from '../LlaveDibujo'
import { siglaDeUnidad } from '../llaves'
import { CampoNumero } from './comun'

/** El texto con huecos. Es un div: cada hueco abre una ventana. */
export const Frase = ({ children }: { children: ReactNode }) => <div className="fra">{children}</div>

const BotonHueco = ({ children, label, onClick }: { children: ReactNode; label: string; onClick: () => void }) =>
  <button type="button" className="fra-hueco" onClick={onClick} aria-haspopup="dialog"><span className="rv-sr">{label}: </span>{children}<ChevronDown size={18} aria-hidden /></button>

/** Un hueco que se llena eligiendo. `dice` es cómo se lee adentro de la frase, si no es igual a la opción. */
export function Hueco<T extends string | number>({ label, valor, opciones, onChange, dice, formato }: { label: string; valor: T; opciones: { id: T; label: string; detalle?: string; dice?: string }[]; onChange: (v: T) => void; dice?: ReactNode; /** Cómo se lee un valor guardado que no está entre las opciones. */ formato?: (v: T) => string }) {
  const [abierto, setAbierto] = useState(false)
  const o = opciones.find(x => x.id === valor)
  return <>
    <BotonHueco label={label} onClick={() => setAbierto(true)}>{dice ?? o?.dice ?? o?.label ?? formato?.(valor) ?? String(valor)}</BotonHueco>
    {abierto && <Modal titulo={label} ancho={440} onCerrar={() => setAbierto(false)}>
      <Facil><ul className="aln-lista">{opciones.map(x => <li key={String(x.id)}><button type="button" className="aln-op" style={{ paddingLeft: 14, ...(x.id === valor ? { borderColor: 'var(--color-primary)', background: 'var(--color-primary-bg)' } : {}) }} aria-pressed={x.id === valor} onClick={() => { onChange(x.id); setAbierto(false) }}><span>{x.label}{x.detalle && <small>{x.detalle}</small>}</span>{x.id === valor && <Check size={20} aria-hidden />}</button></li>)}</ul></Facil>
    </Modal>}
  </>
}

/** Un hueco con un número que se escribe. */
export function HuecoNumero({ label, valor, onChange, plata, dice, ayuda, min }: { label: string; valor: number; onChange: (n: number) => void; plata?: boolean; dice?: ReactNode; ayuda?: string; min?: number }) {
  const [borrador, setBorrador] = useState<number | null>(null)
  const listo = () => { if (borrador !== null) onChange(borrador); setBorrador(null) }
  return <>
    <BotonHueco label={label} onClick={() => setBorrador(valor)}>{dice ?? (plata ? pesos(valor) : valor)}</BotonHueco>
    {borrador !== null && <Modal titulo={label} ancho={420} onCerrar={() => setBorrador(null)} onEnviar={listo} pie={<BotonFinal onClick={listo}>Listo</BotonFinal>}>
      <button type="submit" hidden tabIndex={-1} aria-hidden />
      <Facil><CampoNumero label={label} valor={borrador} plata={plata} min={min} ayuda={ayuda} onValor={setBorrador} /></Facil>
    </Modal>}
  </>
}

/** "todos los días", "de lunes a viernes", "sábados y domingos". */
export function diasTxt(dias: number[]): string {
  const d = [...dias].sort((a, b) => a - b)
  if (d.length === 0 || d.length === 7) return 'todos los días'
  const plural = (i: number) => { const n = DIAS_SEMANA[i].toLowerCase(); return n.endsWith('s') ? n : `${n}s` }
  if (d.length > 2 && d[d.length - 1] - d[0] === d.length - 1) return `de ${DIAS_SEMANA[d[0]].toLowerCase()} a ${DIAS_SEMANA[d[d.length - 1]].toLowerCase()}`
  return `los ${d.map(plural).join(', ').replace(/, ([^,]*)$/, ' y $1')}`
}
/** Un hueco de días de la semana. Nunca queda ninguno; los siete se guardan como `[]` si `vacioEsTodos`. */
export function HuecoDias({ label, dias, onChange, vacioEsTodos }: { label: string; dias: number[]; onChange: (d: number[]) => void; vacioEsTodos?: boolean }) {
  const [abierto, setAbierto] = useState(false)
  const lista = dias.length === 0 && vacioEsTodos ? [0, 1, 2, 3, 4, 5, 6] : dias
  const tocar = (i: number) => { const n = lista.includes(i) ? lista.filter(x => x !== i) : [...lista, i].sort((a, b) => a - b); if (n.length) onChange(n.length === 7 && vacioEsTodos ? [] : n) }
  return <>
    <BotonHueco label={label} onClick={() => setAbierto(true)}>{diasTxt(lista)}</BotonHueco>
    {abierto && <Modal titulo={label} ancho={440} onCerrar={() => setAbierto(false)} pie={<BotonFinal onClick={() => setAbierto(false)}>Listo</BotonFinal>}>
      <Facil><div className="aln-medios" role="group" aria-label={label} style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>{DIAS_CORTOS.map((d, i) => <button key={d} type="button" className="aln-medio" aria-pressed={lista.includes(i)} aria-label={DIAS_SEMANA[i]} onClick={() => tocar(i)}>{d}</button>)}</div></Facil>
    </Modal>}
  </>
}

/** Cuál de las que se alquilan se está configurando, por su llavero. */
export const Llaves = ({ unidades, valor, onChange, label }: { unidades: { id: string; nombre: string }[]; valor: string; onChange: (id: string) => void; label: string }) => unidades.length < 2 ? null : (
  <div className="fra-llaves" role="group" aria-label={label}>{unidades.map((u, i) => <button key={u.id} type="button" aria-pressed={u.id === valor} onClick={() => onChange(u.id)}><Llavero i={i} sigla={siglaDeUnidad(u.nombre)} size={40} /><span>{u.nombre || 'Sin nombre'}</span></button>)}</div>
)

/** Una cosa de la lista: cerrada se lee, abierta se cambia. */
export const Plegable = ({ abierta, onAbrir, cab, children, className = '' }: { abierta: boolean; onAbrir: () => void; cab: ReactNode; children: ReactNode; className?: string }) => (
  <li className={`fra-ple ${className}`} data-abierta={abierta}><button type="button" className="fra-ple-cab" aria-expanded={abierta} onClick={onAbrir}>{cab}<ChevronDown size={22} aria-hidden /></button>{abierta && <div className="fra-ple-cuerpo">{children}</div>}</li>
)
