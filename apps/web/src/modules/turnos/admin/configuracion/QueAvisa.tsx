// Los correos que salen solos, por quién los recibe: cada uno se prende y se apaga con un toque, y se guarda en el
// momento. Qué dice cada uno y cuándo sale: datos/avisos.ts (y la API, reservas/turnos-avisos.service.ts).
import { useState } from 'react'
import { Check } from 'lucide-react'
import { AVISOS_DE_FABRICA, conAviso, gruposDeAvisos, type AvisosGuardados, type AvisoTurnos } from '@/modules/turnos/datos/avisos'
import type { Voz } from './datos'

const CSS = `
  .tuc-avisa { display: flex; flex-wrap: wrap; gap: 8px; }
  .tuc-aviso { display: inline-flex; align-items: center; gap: 9px; min-height: 44px; padding: 0 16px 0 11px; border: 1px solid var(--color-border-strong); border-radius: 999px; background: none; color: var(--color-body); font: inherit; font-size: 14px; font-weight: 500; text-align: left; cursor: pointer; transition: background 180ms ease, border-color 180ms ease, color 180ms ease; }
  .tuc-aviso > span { flex: none; width: 22px; height: 22px; display: grid; place-items: center; border: 2px solid var(--color-border-strong); border-radius: 50%; color: transparent; transition: background 180ms ease, border-color 180ms ease; }
  .tuc-aviso[aria-pressed='true'] { border-color: color-mix(in srgb, var(--color-primary) 55%, transparent); background: var(--color-primary-bg); color: var(--color-text); }
  .tuc-aviso[aria-pressed='true'] > span { border-color: var(--color-primary); background: var(--color-primary); color: var(--color-on-primary); }
  .tuc-aviso:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .tuc-avisa-nota { margin: 12px 0 0; font-size: 13.5px; line-height: 1.5; color: var(--color-body); }
  @media (prefers-reduced-motion: reduce) { .tuc-aviso, .tuc-aviso > span { transition: none; } }
`

export default function QueAvisa({ voz, conEquipo, avisos, onGuardar, avisar }: {
  voz: Voz
  /** Si hay alguien más que el dueño: sin equipo no se muestra ese grupo. */
  conEquipo: boolean
  avisos: AvisosGuardados
  onGuardar: (a: AvisosGuardados) => Promise<void>
  avisar: (titulo: string, detalle?: string) => void
}) {
  // Lo que se tocó y todavía se está guardando: se ve cambiado enseguida y vuelve atrás si falla.
  const [enCurso, setEnCurso] = useState<AvisosGuardados | null>(null)
  const v = { ...AVISOS_DE_FABRICA, ...avisos, ...enCurso }
  const cambiar = async (id: AvisoTurnos, on: boolean) => {
    if (enCurso) return // de a uno: cada guardado parte de lo último guardado
    setEnCurso({ [id]: on })
    try {
      await onGuardar(conAviso(avisos, id, on))
    } catch (e) {
      avisar('No se guardó el cambio', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
    } finally { setEnCurso(null) }
  }
  return (
    <div className="tuc-chat-lado" data-ayuda="mensajes-avisos">
    <style>{CSS}</style>
    {gruposDeAvisos(voz, conEquipo).map(g => (
      <section key={g.id} className="tuf-pieza" aria-label={g.titulo}>
        <h2>{g.titulo}</h2>
        <div className="tuc-avisa">
          {g.avisos.map(a => (
            <button key={a.id} type="button" className="tuc-aviso" aria-pressed={v[a.id]} title={a.ayuda} onClick={() => void cambiar(a.id, !v[a.id])}>
              <span aria-hidden><Check size={13} strokeWidth={3} /></span>{a.titulo}
            </button>
          ))}
        </div>
        {g.siempre && <p className="tuc-avisa-nota">{g.siempre}</p>}
      </section>
    ))}
    </div>
  )
}
