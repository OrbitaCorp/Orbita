// Las piezas que comparten Contratos, Aumentos y Arreglos: la ventana que no se
// cierra hasta que quedó guardado, la fila de una lista con sus acciones y el
// link de WhatsApp.
import { useState, type ReactNode } from 'react'
import { Check, MessageCircle } from 'lucide-react'
import { Modal } from '@/design-system/reservas/piezas'
import { linkWhatsApp } from '../../datos/textos'
import { BotonFinal, Facil } from '../facil'

export const CSS_CONTRATOS = `
  .alct-fila { display: flex; align-items: center; gap: 10px 14px; flex-wrap: wrap; padding: 14px 0; min-width: 0; }
  .alct-cuerpo { flex: 1 1 240px; min-width: 0; overflow-wrap: anywhere; }
  .alct-titulo { display: flex; align-items: center; gap: 4px 8px; flex-wrap: wrap; font-size: 14.5px; font-weight: 600; color: var(--color-text); }
  .alct-sub { margin: 3px 0 0; font-size: 13px; line-height: 1.45; color: var(--color-muted); }
  .alct-monto { font-family: var(--rv-mono); font-size: 15px; font-weight: 600; color: var(--color-text); white-space: nowrap; }
  .alct-acciones { display: flex; gap: 8px; flex-wrap: wrap; }
  .alct-datos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 16px; margin: 0; }
  .alct-datos dd { margin: 3px 0 0; font-size: 14px; color: var(--color-text); overflow-wrap: anywhere; }
  .alct-check { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: 14px; color: var(--color-text); cursor: pointer; }
  .alct-check input { width: 20px; height: 20px; flex-shrink: 0; accent-color: var(--color-primary); }
  /* Los meses de un contrato: verde pagó, amarillo una parte, rojo venció. */
  .ctr-meses { display: grid; grid-template-columns: repeat(auto-fill, minmax(62px, 1fr)); gap: 6px; }
  .ctr-meses button { appearance: none; min-height: 58px; border: 2px solid transparent; border-radius: 11px; font: inherit; font-size: 13px; line-height: 1.2; cursor: pointer; background: var(--color-surface-alt); color: var(--color-text); }
  .ctr-meses b { display: block; font-size: 16px; text-transform: capitalize; }
  .ctr-meses button[data-estado='pagada'] { background: #15935D; color: #FFFFFF; } .ctr-meses button[data-estado='parcial'] { background: #FFE3A3; color: #4A3300; } .ctr-meses button[data-estado='vencida'] { background: #C8372D; color: #FFFFFF; }
  .ctr-meses button[aria-pressed='true'] { border-color: var(--color-text); } .ctr-meses button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .ctr-mes { margin-top: 12px; padding: 14px; border-radius: 14px; background: var(--color-surface-alt); font-size: 15px; line-height: 1.45; } .ctr-mes p { margin: 0; } .ctr-mes b { color: var(--color-text); }
  .ctr-pago { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 10px; } .ctr-pago > span { flex: 1 1 200px; } .ctr-pago .rv-btn { min-height: 44px; }
  .ctr-cobre.rv-btn, .ctr-cobre.rv-btn:not(:disabled):hover { width: 100%; min-height: 50px; margin-top: 12px; border-radius: 13px; font-size: 16px; background: #FFC83D; color: #2E1D00; border-color: transparent; }
  @media (max-width: 640px) { .alct-acciones { flex: 1 1 100%; } .alct-acciones > .rv-btn { flex: 1 1 auto; } }
  @media (max-width: 420px) { .alct-datos { grid-template-columns: minmax(0, 1fr); } }
`

/** `onListo` es a dónde ir cuando quedó guardado; sin eso, se cierra. */
export function Ventana({ titulo, bajada, boton, plata, bloqueado, ancho = 560, onCerrar, onListo, onGuardar, children }: {
  titulo: string; bajada?: ReactNode; boton: string; /** Si es para cobrar: el botón va en amarillo. */ plata?: boolean; bloqueado?: string | null; ancho?: number
  onCerrar: () => void; onListo?: () => void; onGuardar: () => Promise<string | null>; children: ReactNode
}) {
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const guardar = async () => {
    if (guardando) return
    if (bloqueado) { setError(bloqueado); return }
    setError(''); setGuardando(true)
    const motivo = await onGuardar()
    if (motivo === null) { (onListo ?? onCerrar)(); return }
    setGuardando(false); setError(motivo)
  }
  return (
    <Modal titulo={titulo} bajada={bajada} ancho={ancho} onCerrar={() => { if (!guardando) onCerrar() }} onEnviar={() => void guardar()} pie={<>
      {error && <span className="rv-modal-izq rv-error" role="alert" style={{ fontSize: 14 }}>{error}</span>}
      <BotonFinal plata={plata} disabled={guardando} aria-busy={guardando} onClick={() => void guardar()}><Check size={19} aria-hidden /> {guardando ? 'Guardando…' : boton}</BotonFinal>
    </>}>
      {/* El botón grande no es de envío: este hace que Enter guarde. */}
      <button type="submit" hidden tabIndex={-1} aria-hidden />
      <Facil>{children}</Facil>
    </Modal>
  )
}

/** Abre WhatsApp con el mensaje escrito. Sin un teléfono que sirva, no aparece. */
export function BotonWhatsApp({ telefono, texto, quien, children = 'WhatsApp', className = 'rv-btn rv-btn--sm' }: { telefono?: string; texto: string; quien: string; children?: ReactNode; className?: string }) {
  const href = linkWhatsApp(telefono ?? '', texto)
  return href ? <a className={className} href={href} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${quien} por WhatsApp`}><MessageCircle size={15} aria-hidden /> {children}</a> : null
}

export const Dato = ({ label, children }: { label: string; children: ReactNode }) => <div><dt className="rv-rotulo">{label}</dt><dd>{children}</dd></div>
