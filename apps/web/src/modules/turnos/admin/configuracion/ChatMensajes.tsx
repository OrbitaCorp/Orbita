// Los mensajes como los ve quien los recibe: un chat, en el orden en que pasan las cosas. Se toca un globo y se
// edita: al costado si hay lugar, o abajo del globo en el celular. Lo usan la demo y el negocio real (Mensajes.tsx),
// que dicen qué se puede cambiar de cada uno.
import { useId, useRef, useState, type ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import { useAnchoDesde } from '../useAncho'
import { Desplegable } from './ui'

const CSS = `
  .tuc-chat-dos { display: grid; gap: 16px; align-items: start; }
  .tuc-chat-dos > * { min-width: 0; }
  .tuc-chat-lado { display: grid; gap: 14px; }
  .tuc-chat { display: flex; flex-direction: column; gap: 14px; padding: 24px; border: 1px solid var(--color-border); border-radius: 22px; }
  .tuc-chat-cuando { align-self: center; padding: 6px 14px; border-radius: 999px; background: var(--tuf-pieza); font-size: 13px; line-height: 1.4; color: var(--color-body); }
  .tuc-chat-msj { width: min(100%, 500px); }
  .tuc-globo { display: block; width: 100%; padding: 15px 18px; border: 2px solid transparent; border-radius: 18px 18px 18px 5px; background: color-mix(in srgb, var(--color-primary) 14%, var(--tuf-pieza)); color: var(--color-text); font: inherit; font-size: 15px; line-height: 1.5; text-align: left; cursor: pointer; transition: border-color 200ms ease, background 200ms ease; }
  .tuc-globo > span { display: block; white-space: pre-wrap; overflow-wrap: anywhere; }
  .tuc-globo > small { display: block; margin-top: 8px; font-size: 13px; line-height: 1.4; color: var(--chip-primary-fg); }
  .tuc-globo[data-elegido='true'] { border-color: var(--color-primary); }
  /* El que no sale se ve, pero sin relleno. */
  .tuc-globo[data-sale='false'] { border: 2px dashed var(--color-border-strong); background: none; color: var(--color-body); }
  .tuc-globo[data-sale='false'] > small { color: var(--color-body); }
  .tuc-globo[data-sale='false'][data-elegido='true'] { border-color: var(--color-primary); }
  .tuc-globo:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 3px; }
  @media (hover: hover) { .tuc-globo:not([data-elegido='true']):hover { border-color: var(--color-border-strong); } }
  .tuc-globo-link { color: var(--chip-primary-fg); }
  .tuc-globo-mal { color: var(--color-error); }

  .tuc-editor { display: flex; flex-direction: column; gap: 22px; }
  .tuc-chat-lado > .tuc-editor { scroll-margin: 20px; padding: 24px; }
  .tuc-chat-msj .tuc-editor { margin-top: 10px; }
  .tuf-pieza.tuc-editor > h2 { margin: 0; font-size: 20px; font-weight: 600; }
  .tuc-editor > p { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--color-body); }
  .tuc-editor label { display: block; margin-bottom: 10px; font-size: 15px; font-weight: 600; color: var(--color-text); }
  .tuc-datos { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 10px; font-size: 13.5px; color: var(--color-body); }
  .tuc-datos > button { min-height: 36px; padding: 0 12px; border: 1px solid transparent; border-radius: 10px; background: var(--tuf-dentro); color: var(--color-body); font: inherit; font-size: 13.5px; cursor: pointer; }
  .tuc-datos > button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  @media (hover: hover) { .tuc-datos > button:hover { border-color: var(--color-border-strong); color: var(--color-text); } }
  /* Al cambiar de mensaje, lo de adentro entra suave. */
  .tuc-editor-entra { display: flex; flex-direction: column; gap: 22px; animation: tuc-entra 220ms ease; }
  @keyframes tuc-entra { from { opacity: 0; transform: translateY(6px); } }
  @media (min-width: 1080px) { .tuc-chat-dos { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px; } }
  @media (max-width: 768px) { .tuc-chat { gap: 12px; padding: 18px 12px; } .tuc-chat-msj { width: 100%; } .tuc-datos > button { min-height: 44px; } }
  @media (prefers-reduced-motion: reduce) { .tuc-globo { transition: none; } .tuc-editor-entra { animation: none; } }
`

export interface MensajeDelChat {
  id: string
  titulo: string
  /** El momento, arriba del globo: "24 h antes", "Si no vino". */
  cuando: string
  texto: string
  /** Quién lo manda o por dónde sale, abajo del globo. */
  pie: string
  /** Apagado: se ve, pero no sale. */
  sale?: boolean
  editor: ReactNode
}

/** El texto con los datos de ejemplo puestos. Un {dato} que no existe queda en rojo. */
function ConDatos({ texto, ejemplo }: { texto: string; ejemplo: Record<string, string> }) {
  if (!texto.trim()) return <>Sin texto todavía.</>
  return <>{texto.split(/(\{[a-z]+\})/g).map((p, i) => {
    const dato = /^\{([a-z]+)\}$/.exec(p)?.[1]
    if (!dato) return p
    return ejemplo[dato] ? <span key={i} className={dato === 'link' ? 'tuc-globo-link' : undefined}>{ejemplo[dato]}</span> : <span key={i} className="tuc-globo-mal">{p}</span>
  })}</>
}

export function ChatMensajes({ mensajes, ejemplo, inicial, children }: {
  mensajes: MensajeDelChat[]; ejemplo: Record<string, string>
  /** El que se edita al entrar, cuando el editor va al costado. */
  inicial: string
  /** Lo que va abajo del editor, al costado del chat. */
  children?: ReactNode
}) {
  const alLado = useAnchoDesde(1080)
  const [tocado, setTocado] = useState<string | null>(null)
  const editor = useRef<HTMLElement>(null)
  const base = useId()
  const elegido = mensajes.find(m => m.id === tocado) ?? (alLado ? mensajes.find(m => m.id === inicial) : undefined)
  const tocar = (id: string) => {
    if (!alLado) { setTocado(t => (t === id ? null : id)); return }
    setTocado(id)
    // El último globo queda abajo de todo: que el editor no quede fuera de la vista.
    const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    requestAnimationFrame(() => editor.current?.scrollIntoView({ block: 'nearest', behavior: suave ? 'smooth' : 'auto' }))
  }
  return (
    <div className="tuc-chat-dos">
      <style>{CSS}</style>
      <section className="tuc-chat" aria-label="Los mensajes, en orden" data-ayuda="mensajes-chat">
        {mensajes.map(m => {
          const abierto = elegido?.id === m.id
          return [
            <div key={`${m.id}-cuando`} className="tuc-chat-cuando">{m.cuando}</div>,
            <div key={m.id} className="tuc-chat-msj">
              <button type="button" className="tuc-globo" data-elegido={abierto} data-sale={m.sale !== false} onClick={() => tocar(m.id)}
                {...(alLado ? { 'aria-pressed': abierto } : { 'aria-expanded': abierto, 'aria-controls': `${base}${m.id}` })}>
                <span><ConDatos texto={m.texto} ejemplo={ejemplo} /></span>
                <small>{m.pie}</small>
              </button>
              {!alLado && <Desplegable id={`${base}${m.id}`} abierto={abierto}><div className="tuf-pieza tuc-editor"><h2>{m.titulo}</h2>{m.editor}</div></Desplegable>}
            </div>,
          ]
        })}
      </section>
      <div className="tuc-chat-lado">
        {alLado && elegido && (
          <section ref={editor} className="tuf-pieza tuc-editor" aria-label={`Cambiar: ${elegido.titulo}`} data-ayuda="mensajes-editor">
            <h2>{elegido.titulo}</h2>
            <div key={elegido.id} className="tuc-editor-entra">{elegido.editor}</div>
          </section>
        )}
        {children}
      </div>
    </div>
  )
}

/** El texto de un mensaje, con los datos que se pueden sumar y cómo volver al sugerido. */
export function TextoDelMensaje({ texto, original, datos, onCambio }: {
  texto: string; original: string; datos: readonly string[]; onCambio: (texto: string) => void
}) {
  const area = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  // Inserta el dato donde está el cursor (o al final) y deja el cursor después.
  const insertar = (nombre: string) => {
    const el = area.current
    const dato = `{${nombre}}`
    const ini = el?.selectionStart ?? texto.length
    const fin = el?.selectionEnd ?? texto.length
    onCambio(texto.slice(0, ini) + dato + texto.slice(fin))
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(ini + dato.length, ini + dato.length) })
  }
  return (
    <div>
      <label htmlFor={id}>Qué dice</label>
      <textarea id={id} ref={area} value={texto} onChange={e => onCambio(e.target.value)} rows={5} maxLength={600} className="rv-textarea" />
      <div className="tuc-datos">
        Sumar:
        {datos.map(n => <button key={n} type="button" onClick={() => insertar(n)} aria-label={`Sumar ${n}`}>{n}</button>)}
      </div>
      {texto !== original && (
        <button type="button" onClick={() => onCambio(original)} className="tuc-link" style={{ marginTop: 10 }}>
          <RotateCcw size={12} aria-hidden /> Volver al texto sugerido
        </button>
      )}
    </div>
  )
}
