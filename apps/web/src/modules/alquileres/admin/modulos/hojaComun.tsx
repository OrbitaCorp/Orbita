// Lo que comparten Presupuestos, Hoja, Cuotas y Entrega: la ventana que guarda,
// el mensaje de WhatsApp con su copia y la impresión desde el navegador.
import { useState, type ReactNode } from 'react'
import { Check, Copy, MessageCircle } from 'lucide-react'
import { Modal } from '@/design-system/reservas/piezas'
import { linkWhatsApp } from '../../datos/textos'
import { BotonFinal, Facil } from '../facil'

/** Lo escrito por una persona, como texto adentro de un HTML: nada de lo que diga se vuelve una etiqueta. */
export const esc = (v: string | number) => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const CSS_IMPRESION = `
  * { box-sizing: border-box; } @page { margin: 16mm; }
  body { font: 14px/1.5 system-ui, sans-serif; color: #111; max-width: 720px; margin: 0 auto; padding: 16px; overflow-wrap: anywhere; }
  h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 16px; margin: 0 0 4px; } p { margin: 0 0 8px; } .gris { color: #555; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; } th, td { text-align: left; padding: 7px 6px; border-bottom: 1px solid #ccc; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; } tfoot td { font-weight: 700; font-size: 16px; border-bottom: 0; }
  section { border: 1px solid #bbb; border-radius: 6px; padding: 12px; margin: 14px 0; break-inside: avoid; }
  .alergia { border: 2px solid #111; padding: 6px 8px; font-weight: 700; } ul { list-style: none; margin: 8px 0 0; padding: 0; } li { padding: 2px 0; } .pre { white-space: pre-line; }
`
/** La página entera que se imprime. `cuerpo` ya es HTML: lo arma quien llama, con todo texto pasado por `esc`. */
export const paginaParaImprimir = (titulo: string, cuerpo: string) =>
  `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(titulo)}</title><style>${CSS_IMPRESION}</style></head><body>${cuerpo}</body></html>`

/** Abre una ventana solo con eso y el diálogo de imprimir (ahí también se guarda en PDF). Devuelve por qué no se pudo, o null. */
export function imprimir(titulo: string, cuerpo: string): string | null {
  const w = window.open('', '_blank')
  if (!w) return 'El navegador no dejó abrir la ventana para imprimir. Permití las ventanas emergentes y probá de nuevo.'
  w.opener = null
  w.document.write(paginaParaImprimir(titulo, cuerpo))
  w.document.close()
  w.focus()
  w.print()
  return null
}

export function BotonCopiar({ texto, label = 'Copiar mensaje' }: { texto: string; label?: string }) {
  const [estado, setEstado] = useState<'quieto' | 'copiado' | 'fallo'>('quieto')
  const copiar = async () => { try { await navigator.clipboard.writeText(texto); setEstado('copiado') } catch { setEstado('fallo') } }
  return (
    <button type="button" className="rv-btn rv-btn--sm" onClick={() => void copiar()}>
      {estado === 'copiado' ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} <span aria-live="polite">{estado === 'copiado' ? 'Copiado' : estado === 'fallo' ? 'No se pudo copiar' : label}</span>
    </button>
  )
}

/** WhatsApp con el mensaje escrito; sin un teléfono que sirva, deja elegir a quién. */
export const enlaceWhatsApp = (telefono: string, texto: string) => linkWhatsApp(telefono, texto) ?? `https://wa.me/?text=${encodeURIComponent(texto)}`
/** Abre WhatsApp con el mensaje escrito. Sin un teléfono que sirva, deja elegir a quién. */
export const BotonWhatsApp = ({ telefono, texto, quien }: { telefono: string; texto: string; quien: string }) => (
  <a className="rv-btn rv-btn--sm" href={enlaceWhatsApp(telefono, texto)} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${quien} por WhatsApp`}><MessageCircle size={15} aria-hidden /> WhatsApp</a>
)

/** Una ventana que guarda (con Enter no: acá se cierra una devolución o se anota plata): se cierra recién con null, y si no, muestra el motivo arriba del botón. `onListo` es a dónde ir cuando quedó; sin eso, se cierra. */
export function Ventana({ titulo, bajada, resumen, boton, plata, bloqueado, ancho = 560, onCerrar, onListo, onGuardar, otro, children }: {
  titulo: string; bajada?: ReactNode; resumen?: ReactNode; boton: string; /** Si es para cobrar: el botón va en amarillo. */ plata?: boolean; bloqueado?: string | null; ancho?: number
  onCerrar: () => void; onListo?: () => void; onGuardar: () => Promise<string | null>
  /** Un segundo modo de guardar ("Guardar sin devolver"). */
  otro?: { label: string; onGuardar: () => Promise<string | null> }
  children: ReactNode
}) {
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const guardar = async (como: () => Promise<string | null>, listo = onListo ?? onCerrar) => {
    if (guardando) return
    if (bloqueado) { setError(bloqueado); return }
    setError(''); setGuardando(true)
    const motivo = await como()
    if (motivo === null) { listo(); return }
    setGuardando(false); setError(motivo)
  }
  const cerrar = () => { if (!guardando) onCerrar() }
  return (
    <Modal titulo={titulo} bajada={bajada} ancho={ancho} onCerrar={cerrar} pie={<>
      {error ? <span className="rv-modal-izq rv-error" role="alert" style={{ fontSize: 14 }}>{error}</span> : resumen ? <span className="rv-modal-izq" style={{ fontSize: 16, color: 'var(--color-text)' }}>{resumen}</span> : null}
      <BotonFinal plata={plata} disabled={guardando} aria-busy={guardando} onClick={() => void guardar(onGuardar)}><Check size={19} aria-hidden /> {guardando ? 'Guardando…' : boton}</BotonFinal>
      {otro && <button type="button" className="rv-btn rv-btn--fantasma" style={{ flex: '1 1 100%', minHeight: 46, fontSize: 15 }} onClick={() => void guardar(otro.onGuardar, onCerrar)} disabled={guardando}>{otro.label}</button>}
    </>}>
      <Facil>{children}</Facil>
    </Modal>
  )
}

export const CSS_HOJA = `
  .alm-grilla { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; align-items: start; }
  .alm-txt { font-size: 14px; line-height: 1.5; margin: 0; color: var(--color-body); overflow-wrap: anywhere; white-space: pre-line; }
  .alm-botones { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }
  .alm-cab { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
  .alm-cab > div { min-width: 0; overflow-wrap: anywhere; }
  .alm-fila { display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; flex-wrap: wrap; padding: 12px 0; }
  .alm-fila > .rv-item-cuerpo { flex: 1 1 200px; }
  .alm-fila .rv-item-titulo { white-space: normal; overflow-wrap: anywhere; }
  .alm-fila > .alm-botones { margin-top: 0; }
  .alm-falta { color: var(--chip-warning-fg); font-weight: 600; }
  .alm-renglon { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 48px; gap: 8px; align-items: end; }
  .alm-renglon--item { grid-template-columns: minmax(0, 1fr) 84px 130px 48px; }
  .alm-renglon--cosa { grid-template-columns: minmax(0, 1fr) 84px 48px; }
  .alm-alergia { border-radius: 8px; padding: 10px 12px; margin: 12px 0 0; font-size: 14px; line-height: 1.45; overflow-wrap: anywhere; background: var(--color-error-bg); color: var(--chip-error-fg); }
  .alm-alergia[data-vacia='true'] { background: var(--color-warning-bg); color: var(--chip-warning-fg); }
  .alm-datos { margin: 12px 0 0; display: grid; gap: 8px; font-size: 14px; }
  .alm-datos dt { font-size: 12.5px; color: var(--color-muted); }
  .alm-datos dd { margin: 0; color: var(--color-text); white-space: pre-line; overflow-wrap: anywhere; }
  .alm-tareas { margin: 12px 0 0; padding: 0; list-style: none; }
  .alm-tareas label { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: 14px; color: var(--color-text); cursor: pointer; overflow-wrap: anywhere; }
  .alm-tareas input { width: 20px; height: 20px; flex-shrink: 0; accent-color: var(--color-primary); }
  .alm-tareas input:checked + span { color: var(--color-muted); text-decoration: line-through; }
  .aln .rv-h3 { margin: 10px 0 0; font-size: 18px; letter-spacing: -0.015em; }
  .alm-contador { display: inline-flex; align-items: center; gap: 6px; }
  .alm-contador output { min-width: 28px; text-align: center; }
  @media (max-width: 900px) { .alm-grilla { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 600px) {
    .alm-renglon--item { grid-template-columns: 84px minmax(0, 1fr) 48px; padding-bottom: 12px; border-bottom: 1px solid var(--color-border); }
    .alm-renglon--cuota { grid-template-columns: minmax(0, 1fr) 48px; padding-bottom: 12px; border-bottom: 1px solid var(--color-border); }
    .alm-renglon:is(.alm-renglon--item, .alm-renglon--cuota) > :first-child { grid-column: 1 / -1; }
  }
`
