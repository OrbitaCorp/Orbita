// Después de soltar un turno en otro lugar de la agenda: de dónde a dónde va y
// si a la persona le llega el aviso. Se pregunta porque mover le escribe al
// cliente, y un arrastre sin querer no se puede desavisar.
import { useRef, useState } from 'react'
import { Modal } from '@/design-system/reservas/piezas'
import { horaTxt, type Recurso } from '@/modules/turnos/datos'
import { cuandoTxt, type TurnoAgenda } from '../datos/agenda'
import type { Destino } from '../datos/arrastre'

export function ConfirmarMover({ turno, destino, cliente, recurso, esPersona, onCerrar, onMover }: {
  turno: TurnoAgenda
  destino: Destino
  cliente: string
  /** La agenda a la que pasa, solo si es otra. */
  recurso?: Recurso
  esPersona: boolean
  onCerrar: () => void
  onMover: () => Promise<void>
}) {
  const [moviendo, setMoviendo] = useState(false)
  const si = useRef<HTMLButtonElement>(null)
  const pila = cliente.split(' ')[0]
  const cuando = (dia: number, inicio: number) => <>{cuandoTxt(dia)}, <span className="rv-num">{horaTxt(inicio)}</span></>
  const mover = async () => {
    setMoviendo(true)
    try { await onMover() } finally { onCerrar() }
  }
  return (
    <Modal
      ancho={440}
      titulo={`¿Mover el turno de ${cliente}?`}
      foco={si}
      onCerrar={moviendo ? () => {} : onCerrar}
      pie={<>
        <button type="button" className="rv-btn" disabled={moviendo} onClick={onCerrar}>Dejarlo como está</button>
        <button ref={si} type="button" className="rv-btn rv-btn--primario" disabled={moviendo} onClick={mover}>{moviendo ? 'Moviendo…' : 'Mover turno'}</button>
      </>}
    >
      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, fontWeight: 600, color: 'var(--color-text)' }}>
        {cuando(destino.dia, destino.inicio)}{recurso ? `, ${esPersona ? 'con' : 'en'} ${recurso.nombre}` : ''}
      </p>
      <p style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.5, color: 'var(--color-muted)' }}>
        Estaba: {cuando(turno.dia ?? 0, turno.inicio)}. {turno.conEmail === false ? `${pila} no dejó email: avisale vos.` : turno.conEmail ? `Le avisamos a ${pila} por email.` : `Le avisamos a ${pila}.`}
      </p>
    </Modal>
  )
}
