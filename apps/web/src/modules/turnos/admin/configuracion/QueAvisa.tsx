// "Qué avisa Órbita": los correos que salen solos, por quién los recibe, y cuáles apagar. Cada interruptor se guarda
// al tocarlo. Qué dice cada uno y cuándo sale: datos/avisos.ts (y la API, reservas/turnos-avisos.service.ts).
import { useState } from 'react'
import { AVISOS_DE_FABRICA, gruposDeAvisos, type AvisosGuardados, type AvisoTurnos } from '@/modules/turnos/datos/avisos'
import type { Voz } from './datos'
import { FilaSwitch, Mas, SecCard } from './ui'

const CSS = `
  /* Quién los recibe: un bloque por grupo, con cuántos están prendidos. */
  .tuc-avisa { display: flex; flex-direction: column; gap: 8px; }
  .tuc-avisa > .tuc-mas { padding: 4px 16px; border-radius: 12px; background: var(--tuf-dentro); }
  .tuc-avisa > .tuc-mas > button { width: 100%; min-height: 48px; font-size: 14px; }
  .tuc-avisa .tuc-mas-dentro { padding: 6px 0 14px; }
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
      await onGuardar({ ...avisos, [id]: on })
    } catch (e) {
      avisar('No se guardó el cambio', e instanceof Error && e.message ? e.message : 'Probá de nuevo en un rato.')
    } finally { setEnCurso(null) }
  }
  return (
    <SecCard titulo="Qué avisa Órbita por correo" bajada="Salen solos y son gratis.">
      <style>{CSS}</style>
      <div className="tuc-avisa">
      {gruposDeAvisos(voz, conEquipo).map(g => (
        <Mas key={g.id} titulo={g.titulo} dato={`${g.avisos.filter(a => v[a.id]).length} de ${g.avisos.length}`}>
          {g.siempre && <p className="rv-ayuda" style={{ margin: '0 0 6px' }}>{g.siempre}</p>}
          {g.avisos.map(a => <FilaSwitch key={a.id} titulo={a.titulo} ayuda={a.ayuda} on={v[a.id]} onChange={x => void cambiar(a.id, x)} />)}
        </Mas>
      ))}
      </div>
    </SecCard>
  )
}
