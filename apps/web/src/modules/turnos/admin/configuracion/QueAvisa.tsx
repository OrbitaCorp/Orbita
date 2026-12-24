// "Qué avisa Órbita": los correos que salen solos, por quién los recibe, y cuáles apagar. Cada interruptor se guarda
// al tocarlo. Qué dice cada uno y cuándo sale: datos/avisos.ts (y la API, reservas/turnos-avisos.service.ts).
import { useState } from 'react'
import { Mail } from 'lucide-react'
import { AVISOS_DE_FABRICA, gruposDeAvisos, type AvisosGuardados, type AvisoTurnos } from '@/modules/turnos/datos/avisos'
import type { Voz } from './datos'
import { FilaSwitch, SecCard } from './ui'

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
    <SecCard titulo="Qué avisa Órbita por correo" Icon={Mail} bajada="Salen solos y no tienen costo. Apagá los que no quieras.">
      {gruposDeAvisos(voz, conEquipo).map((g, i) => (
        <div key={g.id} role="group" aria-label={g.titulo} aria-busy={!!enCurso} style={{ marginTop: i ? 20 : 0 }}>
          <h3 className="rv-h3" style={{ margin: '0 0 4px' }}>{g.titulo}</h3>
          {g.siempre && <p className="rv-ayuda" style={{ margin: '0 0 6px' }}>{g.siempre}</p>}
          {g.avisos.map(a => <FilaSwitch key={a.id} titulo={a.titulo} ayuda={a.ayuda} on={v[a.id]} onChange={x => void cambiar(a.id, x)} />)}
        </div>
      ))}
    </SecCard>
  )
}
