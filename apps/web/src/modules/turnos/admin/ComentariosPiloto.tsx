// El cuadro para dejar comentarios en un negocio piloto: flota sobre el panel y, minimizado, queda como una pestaña en
// el costado. Se anota lo que se ve en cada pantalla y se manda todo junto: llega en un solo correo al equipo.
//
// Aparece solo en los negocios que dice la API (TURNOS_COMENTARIOS_NEGOCIOS). Si no contesta, no aparece. Lo usan el panel
// de Turnos y el de Traslados (layouts/components/ComentariosTraslados.tsx).
import { useEffect, useState } from 'react'
import { MessageSquareText, Minus, X } from 'lucide-react'
import { EstiloReservas } from '@/design-system/reservas/estilo'
import { panelTurnos } from '@/lib/reservasApi/turnos'
import { TOPE_NOTAS, TOPE_TEXTO, anotar, guardarBorrador, leerBorrador, paraEnviar, quitar, type Borrador } from './notasPiloto'

const CSS = `
  .tu-com-pestana { position: fixed; right: 0; top: 50%; transform: translateY(-50%); z-index: 125; writing-mode: vertical-rl; display: inline-flex; align-items: center; justify-content: center; gap: 8px; width: 44px; min-height: 132px; padding: 14px 0; border: 1px solid var(--color-border-strong); border-right: none; border-radius: 10px 0 0 10px; background: var(--color-surface); color: var(--color-text); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; box-shadow: 0 4px 16px rgba(0,0,0,0.12); transition: background 160ms ease; }
  .tu-com-pestana > svg { transform: rotate(90deg); }
  @media (hover: hover) { .tu-com-pestana:hover { background: var(--color-bg); } }
  .tu-com-pestana:focus-visible, .tu-com-ico:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .tu-com { position: fixed; right: 16px; bottom: calc(16px + var(--rv-pie, 0px)); z-index: 125; width: min(340px, calc(100vw - 32px)); max-height: min(560px, calc(100dvh - var(--rv-tope, 0px) - 96px)); display: flex; flex-direction: column; border: 1px solid var(--color-border-strong); border-radius: 12px; background: var(--color-bg); color: var(--color-text); box-shadow: 0 12px 40px rgba(0,0,0,0.18); animation: tuCom 200ms ease; }
  @keyframes tuCom { from { opacity: 0; transform: translateX(12px); } }
  .tu-com-cab { display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 16px; border-bottom: 1px solid var(--color-border); }
  .tu-com-cab > h2 { flex: 1; margin: 0; font-size: 14px; font-weight: 600; }
  .tu-com-ico { display: inline-grid; place-items: center; width: 44px; height: 44px; flex-shrink: 0; border: none; border-radius: 8px; background: transparent; color: var(--color-body); cursor: pointer; }
  @media (hover: hover) { .tu-com-ico:hover { background: var(--color-surface); } }
  .tu-com-cuerpo { flex: 1; min-height: 0; overflow-y: auto; display: grid; gap: 14px; padding: 14px 16px; }
  .tu-com-cuerpo .rv-textarea { min-height: 92px; padding: 10px 12px; resize: vertical; }
  .tu-com-lista { margin: 0; padding: 0; list-style: none; }
  .tu-com-lista > li { display: flex; align-items: flex-start; gap: 4px; padding: 8px 0; border-top: 1px solid var(--color-border); font-size: 13.5px; line-height: 1.5; }
  .tu-com-lista > li > div { flex: 1; min-width: 0; padding-top: 4px; white-space: pre-wrap; overflow-wrap: anywhere; }
  .tu-com-lista b { display: block; font-size: 12px; font-weight: 600; color: var(--color-body); }
  .tu-com-pie { display: grid; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--color-border); }
  .tu-com-pie .rv-btn { min-height: 44px; }
  .tu-com-pie p { margin: 0; font-size: 13px; line-height: 1.45; color: var(--color-body); }
  .tu-com-pie p[role='alert'] { color: var(--chip-error-fg); }
  @media (max-width: 768px) {
    .tu-com { right: 8px; left: 8px; width: auto; bottom: calc(8px + var(--rv-pie, 0px)); }
    /* En el celular, solo el ícono: el texto taparía la columna de la derecha. */
    .tu-com-pestana { min-height: 48px; padding: 0; }
    .tu-com-pestana > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    .tu-com .rv-input, .tu-com .rv-textarea { font-size: 16px; }
  }
  /* El aviso «¿Querés ver cómo funciona?» del tutorial va en la misma esquina y tapaba Enviar: mientras está, el cuadro sube. */
  @media (min-width: 640px) { body:has(.ayu-sug) .tu-com { bottom: 116px; max-height: min(560px, calc(100dvh - var(--rv-tope, 0px) - 196px)); } }
  @media (prefers-reduced-motion: reduce) { .tu-com { animation: none; } .tu-com-pestana { transition: none; } }
`

interface Props {
  /** La cuenta con la que se entró: es una por negocio. */
  cuentaId: string
  /** Cómo se llama la pantalla que está mirando: va con cada nota. */
  pantalla: string
}

/** `conEstilo`: para un panel que no tiene puesto el kit de reservas (rv-), del que salen los campos y los botones. */
export default function ComentariosPiloto({ cuentaId, pantalla, conEstilo }: Props & { conEstilo?: boolean }) {
  const [activoEn, setActivoEn] = useState<string | null>(null)
  useEffect(() => {
    let vigente = true
    panelTurnos.comentariosActivos().then(r => { if (vigente && r.activo) setActivoEn(cuentaId) }, () => { /* sin respuesta, no aparece */ })
    return () => { vigente = false }
  }, [cuentaId])
  if (activoEn !== cuentaId) return null
  const cuadro = <Cuadro key={cuentaId} cuentaId={cuentaId} pantalla={pantalla} />
  return conEstilo ? <div className="rv"><EstiloReservas />{cuadro}</div> : cuadro
}

function Cuadro({ cuentaId, pantalla }: Props) {
  const [b, setB] = useState<Borrador>(() => leerBorrador(cuentaId, window.innerWidth > 768))
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState<{ mal: boolean; texto: string } | null>(null)
  const cambiar = (nuevo: Borrador) => { setB(nuevo); guardarBorrador(cuentaId, nuevo) }

  const notas = paraEnviar(b, pantalla)
  const lleno = b.notas.length >= TOPE_NOTAS

  const enviar = async () => {
    if (!notas.length || enviando) return
    // Lo que quedó escrito pasa a la lista: si el envío falla, no se pierde.
    const conTodo = anotar(b, pantalla)
    cambiar(conTodo)
    setEnviando(true)
    setAviso(null)
    try {
      await panelTurnos.enviarComentarios({ quien: b.quien.trim() || undefined, notas })
      cambiar({ ...conTodo, texto: '', notas: [] })
      setAviso({ mal: false, texto: '¡Enviado! Gracias.' })
    } catch (e) {
      setAviso({ mal: true, texto: e instanceof Error && e.message ? e.message : 'No se pudo enviar. Tus notas siguen acá.' })
    } finally { setEnviando(false) }
  }

  if (!b.abierto) {
    return (
      <>
        <style>{CSS}</style>
        <button type="button" className="tu-com-pestana" onClick={() => cambiar({ ...b, abierto: true })} aria-expanded={false}>
          <MessageSquareText size={17} aria-hidden />
          <span>Comentarios{b.notas.length ? ` (${b.notas.length})` : ''}</span>
        </button>
      </>
    )
  }

  return (
    <section className="tu-com" aria-labelledby="tu-com-titulo">
      <style>{CSS}</style>
      <header className="tu-com-cab">
        <h2 id="tu-com-titulo">Tus comentarios</h2>
        <button type="button" className="tu-com-ico" onClick={() => cambiar({ ...b, abierto: false })} aria-label="Minimizar"><Minus size={18} aria-hidden /></button>
      </header>
      <div className="tu-com-cuerpo">
        <div className="rv-campo">
          <label htmlFor="tu-com-texto">Sobre esta pantalla: {pantalla}</label>
          <textarea id="tu-com-texto" className="rv-textarea" value={b.texto} maxLength={TOPE_TEXTO} disabled={enviando} placeholder="Qué mejorarías, qué no se entiende, qué está bien"
            onChange={e => { setAviso(null); cambiar({ ...b, texto: e.target.value }) }} />
          <button type="button" className="rv-btn" disabled={!b.texto.trim() || lleno || enviando} onClick={() => cambiar(anotar(b, pantalla))}>Anotar y seguir</button>
        </div>
        {b.notas.length > 0 && (
          <ul className="tu-com-lista" aria-label="Notas sin enviar">
            {b.notas.map((n, i) => (
              <li key={i}>
                <div><b>{n.pantalla}</b>{n.texto}</div>
                <button type="button" className="tu-com-ico" disabled={enviando} onClick={() => cambiar(quitar(b, i))} aria-label={`Borrar la nota de ${n.pantalla}`}><X size={16} aria-hidden /></button>
              </li>
            ))}
          </ul>
        )}
        <div className="rv-campo">
          <label htmlFor="tu-com-quien">Tu nombre</label>
          <input id="tu-com-quien" className="rv-input" value={b.quien} maxLength={80} autoComplete="given-name" onChange={e => cambiar({ ...b, quien: e.target.value })} />
        </div>
      </div>
      <footer className="tu-com-pie">
        {aviso && <p role={aviso.mal ? 'alert' : 'status'}>{aviso.texto}</p>}
        <button type="button" className="rv-btn rv-btn--primario rv-btn--ancho" disabled={!notas.length || enviando} onClick={() => void enviar()}>
          {enviando ? 'Enviando…' : notas.length > 1 ? `Enviar ${notas.length} notas` : 'Enviar'}
        </button>
      </footer>
    </section>
  )
}
