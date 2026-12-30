// Las piezas de los modales del panel: lo que se elige con el pulgar en vez de
// con un desplegable. Una persona (se busca o se agrega), una propiedad (por su
// llavero), un medio de pago, un motivo, una respuesta a una pregunta. Las usan
// nueva reserva, la ficha, cobrar, cambiar y bloquear, así todos se manejan
// igual: lo elegido queda en un renglón y se toca para cambiarlo.
import { useState, type ReactNode } from 'react'
import { ArrowLeftRight, Banknote, ChevronRight, CreditCard, Pencil, Smartphone, UserPlus, Wallet, type LucideIcon } from 'lucide-react'
import { Campo, Modal } from '@/design-system/reservas/piezas'
import { HOY, cuenta, fechaDeReserva, type Cliente, type MetodoDePago, type Propiedad, type Reserva } from '../datos'
import { idNuevo } from './configuracion/comun'
import { Llavero } from './LlaveDibujo'
import { siglaDeUnidad } from './llaves'

const CSS = `
  .aln { display: flex; flex-direction: column; gap: 10px; }
  .aln-hecho { appearance: none; border: 1px solid var(--color-border); background: var(--color-surface); border-radius: 14px; font: inherit; color: var(--color-text); text-align: left; cursor: pointer; display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 8px 14px; font-size: 16px; font-weight: 600; width: 100%; }
  .aln-hecho > span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .aln-hecho small { display: block; font-size: 13px; font-weight: 500; color: var(--color-body); }
  .aln-hecho svg:last-child { color: var(--color-muted); flex-shrink: 0; }
  .aln h3 { margin: 6px 0 12px; font-size: 26px; line-height: 1.05; font-weight: 700; letter-spacing: -0.03em; color: var(--color-text); text-wrap: balance; }
  .aln h4 { margin: 10px 0 8px; font-size: 15px; font-weight: 700; color: var(--color-text); }
  .aln-falta { margin: 0; padding: 4px 2px; font-size: 16px; font-weight: 600; color: var(--color-muted); }
  .aln-atajos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 14px; }
  .aln-atajo { appearance: none; border: 0; background: var(--color-primary-bg); color: var(--chip-primary-fg); border-radius: 12px; font: inherit; font-size: 14.5px; line-height: 1.2; font-weight: 700; min-height: 58px; padding: 6px 4px; cursor: pointer; }
  .aln-atajo small { display: block; font-size: 13px; font-weight: 500; margin-top: 2px; }
  .aln-atajo:disabled { background: var(--color-surface-alt); color: var(--color-muted); cursor: not-allowed; }
  .aln .rv-cal { max-width: none; }
  .aln-guia { margin: 10px 0 0; font-size: 14.5px; line-height: 1.4; color: var(--color-body); min-height: 22px; }
  .aln-gente { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; font-size: 16px; color: var(--color-text); }
  .aln-gente > span { flex: 1; }
  .aln-gente b { font-size: 22px; min-width: 28px; text-align: center; font-variant-numeric: tabular-nums; }
  .aln .rv-btn--icono { width: 48px; min-height: 48px; }
  .aln-lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .aln-op { appearance: none; border: 1px solid var(--color-border); background: var(--color-bg); border-radius: 14px; font: inherit; color: var(--color-text); text-align: left; width: 100%; cursor: pointer; display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 8px 14px 8px 10px; }
  .aln-op > span { flex: 1; min-width: 0; font-size: 16px; font-weight: 600; overflow-wrap: anywhere; }
  .aln-op small { display: block; font-size: 13.5px; font-weight: 400; line-height: 1.35; color: var(--color-body); }
  .aln-op strong { font-size: 18px; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .aln-op:disabled { background: transparent; border-style: dashed; cursor: not-allowed; }
  .aln-op:disabled :is(.alh-llavero, strong) { opacity: 0.45; }
  .aln-op[data-peligro='true'] > span { color: var(--chip-error-fg); }
  @media (hover: hover) { .aln-op:not(:disabled):hover, .aln-hecho:hover { border-color: var(--color-primary); } }
  .aln :is(.aln-op, .aln-hecho, .aln-atajo, .aln-medio, .aln-llave):focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .aln .rv-input { min-height: 52px; font-size: 17px; border-radius: 12px; }
  .aln-total { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin: 0 0 4px; font-size: 16px; color: var(--color-body); }
  .aln-total b { font-size: 34px; line-height: 1; letter-spacing: -0.04em; font-variant-numeric: tabular-nums; color: var(--color-text); }
  .aln-total s { font-size: 17px; color: var(--color-muted); font-variant-numeric: tabular-nums; margin-right: 8px; }
  .aln-dos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .aln-medios { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px; }
  .aln-medio { appearance: none; border: 2px solid var(--color-border); background: var(--color-bg); color: var(--color-text); border-radius: 12px; font: inherit; font-size: 15px; line-height: 1.2; font-weight: 600; min-height: 50px; padding: 7px 10px; cursor: pointer; text-align: center; }
  .aln-medios .aln-medio { padding: 7px 4px; font-size: 14px; }
  .aln-medio svg { display: block; margin: 0 auto 4px; color: var(--color-muted); }
  .aln-medio small { display: block; font-size: 14px; font-weight: 500; margin-top: 2px; color: var(--color-body); font-variant-numeric: tabular-nums; }
  .aln-medio[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); }
  .aln-medio[aria-pressed='true'] svg { color: var(--color-primary); }
  .aln-llaves { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 8px; }
  .aln-llave { appearance: none; border: 2px solid transparent; background: var(--color-surface-alt); border-radius: 14px; font: inherit; font-size: 13px; line-height: 1.15; font-weight: 600; color: var(--color-text); min-height: 84px; padding: 8px 4px; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 6px; overflow-wrap: anywhere; text-align: center; }
  .aln-llave[aria-pressed='true'] { border-color: var(--color-primary); background: var(--color-primary-bg); }
  .aln-llave:disabled { cursor: not-allowed; background: transparent; border: 2px dashed var(--color-border); color: var(--color-muted); }
  .aln-llave:disabled .alh-llavero { opacity: 0.45; }
  .aln-plata.rv-btn, .aln-plata.rv-btn:not(:disabled):hover { background: #FFC83D; color: #2E1D00; border-color: transparent; }
`

/** El cuerpo de un modal con estas piezas. */
export const Facil = ({ children }: { children: ReactNode }) => <div className="aln"><style>{CSS}</style>{children}</div>

/** El botón que cierra un modal: uno solo, ancho, al alcance del pulgar. `plata`: es para cobrar. */
export const BotonFinal = ({ children, plata, ...resto }: { children: ReactNode; plata?: boolean; disabled?: boolean; onClick: () => void; 'aria-busy'?: boolean }) =>
  <button type="button" {...resto} className={`rv-btn ${plata ? 'aln-plata' : 'rv-btn--primario'}`} style={{ minHeight: 54, fontSize: 17, flex: '1 1 100%', borderRadius: 14 }}>{children}</button>

/** Lo ya elegido, en un renglón: tocarlo es cambiarlo. */
export const Hecho = ({ children, dibujo, onCambiar }: { children: ReactNode; dibujo?: ReactNode; onCambiar: () => void }) =>
  <button type="button" className="aln-hecho" onClick={onCambiar}>{dibujo}<span>{children}</span><Pencil size={17} aria-label="Cambiar" /></button>

export const MEDIOS: { id: MetodoDePago; label: string; Icon: LucideIcon }[] = [
  { id: 'EFECTIVO', label: 'Efectivo', Icon: Banknote }, { id: 'TRANSFERENCIA', label: 'Transferencia', Icon: ArrowLeftRight }, { id: 'MERCADOPAGO', label: 'Mercado Pago', Icon: Smartphone },
  { id: 'TARJETA', label: 'Tarjeta', Icon: CreditCard }, { id: 'OTRO', label: 'Otro', Icon: Wallet },
]
export function ElegirMetodo({ valor, onChange, titulo = '¿Cómo pagó?' }: { valor: MetodoDePago | null; onChange: (m: MetodoDePago) => void; titulo?: string }) {
  return (
    <div role="group" aria-label={titulo}>
      <h4>{titulo}</h4>
      <div className="aln-medios">{MEDIOS.map(({ id, label, Icon }) => <button key={id} type="button" className="aln-medio" aria-pressed={valor === id} onClick={() => onChange(id)}><Icon size={20} aria-hidden />{label}</button>)}</div>
    </div>
  )
}

/** Un motivo de los de siempre, o uno escrito. */
export function ElegirMotivo({ opciones, valor, onChange }: { opciones: string[]; valor: string; onChange: (v: string) => void }) {
  const [otro, setOtro] = useState(!opciones.includes(valor))
  return (
    <div role="group" aria-label="Motivo">
      <h4>¿Por qué?</h4>
      <div className="aln-medios" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        {opciones.map(o => <button key={o} type="button" className="aln-medio" aria-pressed={!otro && valor === o} onClick={() => { setOtro(false); onChange(o) }}>{o}</button>)}
        <button type="button" className="aln-medio" aria-pressed={otro} onClick={() => { setOtro(true); onChange('') }}>Otro motivo</button>
      </div>
      {otro && <div style={{ marginTop: 10 }}><Campo label="Cuál" value={valor} onChange={onChange} maxLength={80} /></div>}
    </div>
  )
}

/** Una o varias propiedades, por su llavero. `motivoDe` dice por qué una no se puede. */
export function ElegirLlaves({ propiedades, elegidas, onTocar, motivoDe, titulo }: { propiedades: { p: Propiedad; i: number }[]; elegidas: string[]; onTocar: (id: string) => void; motivoDe?: (p: Propiedad) => string | null; titulo: string }) {
  return (
    <div role="group" aria-label={titulo}>
      <h4>{titulo}</h4>
      <div className="aln-llaves">
        {propiedades.map(({ p, i }) => { const motivo = motivoDe?.(p) ?? null; return <button key={p.id} type="button" className="aln-llave" aria-pressed={elegidas.includes(p.id)} disabled={!!motivo} onClick={() => onTocar(p.id)}><Llavero i={i} sigla={siglaDeUnidad(p.nombre)} size={36} />{p.nombre}{motivo && <small style={{ fontWeight: 500 }}>{motivo}</small>}</button> })}
      </div>
    </div>
  )
}

const plano = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
/** Los que coinciden con lo escrito, por nombre o teléfono. */
export function buscarClientes(clientes: Cliente[], texto: string): Cliente[] {
  const q = plano(texto), tel = q.replace(/\D/g, '')
  return q ? clientes.filter(c => plano(c.nombre).includes(q) || (tel.length >= 3 && c.telefono.replace(/\D/g, '').includes(tel))) : []
}

/** A quién es: se escribe y se toca, o se agrega a alguien nuevo en el mismo lugar. Sin escribir, los últimos que reservaron. */
export function ElegirPersona({ clientes, reservas, onElegir }: { clientes: Cliente[]; reservas: Reserva[]; onElegir: (c: Cliente) => void }) {
  const [busca, setBusca] = useState('')
  const [nuevo, setNuevo] = useState<{ nombre: string; telefono: string } | null>(null)
  const recientes = [...reservas].sort((a, b) => b.creada.localeCompare(a.creada)).map(r => clientes.find(c => c.id === r.clienteId)).filter((c, i, l): c is Cliente => !!c && l.indexOf(c) === i).slice(0, 4)
  const sugeridos = busca.trim() ? buscarClientes(clientes, busca).slice(0, 6) : recientes
  const abrirNuevo = () => setNuevo(/^[\d\s()+-]{6,}$/.test(busca.trim()) ? { nombre: '', telefono: busca.trim() } : { nombre: busca.trim(), telefono: '' })
  if (nuevo) {
    return (
      <div className="rv-pila">
        <Campo label="Nombre" value={nuevo.nombre} onChange={nombre => setNuevo({ ...nuevo, nombre })} />
        <Campo label="Celular" value={nuevo.telefono} onChange={telefono => setNuevo({ ...nuevo, telefono })} inputMode="tel" ayuda="Para escribirle por WhatsApp." />
        <div className="aln-dos">
          <button type="button" className="rv-btn" style={{ minHeight: 48 }} onClick={() => setNuevo(null)}>Volver a buscar</button>
          <button type="button" className="rv-btn rv-btn--primario" style={{ minHeight: 48 }} disabled={nuevo.nombre.trim().length < 3} onClick={() => onElegir({ id: idNuevo('ka'), nombre: nuevo.nombre.trim(), telefono: nuevo.telefono.trim() })}>Listo</button>
        </div>
      </div>
    )
  }
  return (
    <>
      <Campo label="Nombre o teléfono" value={busca} onChange={setBusca} placeholder="Escribí para buscar" />
      <ul className="aln-lista" style={{ marginTop: 12 }}>
        <li><button type="button" className="aln-op" onClick={abrirNuevo}><UserPlus size={22} aria-hidden style={{ margin: '0 8px', color: 'var(--color-primary)' }} /><span>{busca.trim() ? `Agregar a ${busca.trim()}` : 'Alguien nuevo'}</span><ChevronRight size={18} aria-hidden /></button></li>
        {sugeridos.map(c => {
          const veces = reservas.filter(r => r.clienteId === c.id && r.estado !== 'cancelada' && fechaDeReserva(r) < HOY).length
          return <li key={c.id}><button type="button" className="aln-op" style={{ paddingLeft: 14 }} onClick={() => onElegir(c)}><span>{c.nombre}<small>{[c.telefono, veces ? `ya vino ${cuenta(veces, 'vez', 'veces')}` : ''].filter(Boolean).join(' · ')}</small></span><ChevronRight size={18} aria-hidden /></button></li>
        })}
      </ul>
    </>
  )
}

export interface Respuesta { label: string; detalle?: string; peligro?: boolean; Icon?: LucideIcon; onElegir: () => void }
/** Una pregunta con sus respuestas, cada una con lo que pasa si se la toca. Reemplaza a la ventana que la hizo. */
export function Pregunta({ titulo, texto, respuestas, volver = 'No, volver', onVolver, children }: { titulo: string; texto?: ReactNode; respuestas: Respuesta[]; volver?: string; onVolver: () => void; children?: ReactNode }) {
  return (
    <Modal titulo={titulo} sinCabecera onCerrar={onVolver} ancho={480} pie={<button type="button" className="rv-btn" style={{ flex: '1 1 100%', minHeight: 52, fontSize: 16, borderRadius: 14 }} onClick={onVolver}>{volver}</button>}>
      <Facil>
        <h3 aria-hidden style={{ paddingRight: 48 }}>{titulo}</h3>
        {texto && <p className="aln-guia" style={{ margin: '-4px 0 8px' }}>{texto}</p>}
        {children}
        <ul className="aln-lista">{respuestas.map((r, i) => <li key={`${i}-${r.label}`}><button type="button" className="aln-op" style={{ paddingLeft: 14 }} data-peligro={r.peligro} onClick={r.onElegir}>{r.Icon && <r.Icon size={22} aria-hidden style={{ flexShrink: 0, color: r.peligro ? 'var(--chip-error-fg)' : 'var(--color-primary)' }} />}<span>{r.label}{r.detalle && <small>{r.detalle}</small>}</span><ChevronRight size={18} aria-hidden /></button></li>)}</ul>
      </Facil>
    </Modal>
  )
}
