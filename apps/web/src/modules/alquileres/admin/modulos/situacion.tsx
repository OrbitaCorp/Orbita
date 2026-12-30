// Lo que Fidelidad y Faltas dicen de una persona donde el dueño la ve: en la
// ficha de su reserva, en Clientes y al cargarle una reserva. Sale del contexto
// del panel: con los dos módulos apagados no se dibuja nada.
import { useContext } from 'react'
import { Chip, Nota } from '@/design-system/reservas/piezas'
import { cuenta } from '../../datos'
import { personaDe } from '../../datos/fidelidad'
import { AccesosDeReserva } from './accesos'

function useSituacion(clienteId: string) {
  const { personas, conFaltas, conFidelidad } = useContext(AccesosDeReserva)
  const p = personas && clienteId ? personaDe(personas, clienteId) : undefined
  return p ? { faltas: conFaltas ? p.faltas.length : 0, frenado: !!conFaltas && p.frenado, bloqueado: p.bloqueado, premio: !!conFidelidad && p.premios > 0 } : null
}

export function ChipsDeCliente({ id }: { id: string }) {
  const s = useSituacion(id)
  if (!s) return null
  return <>
    {s.premio && <Chip tono="ok">Premio listo</Chip>}
    {s.frenado ? <Chip tono="error">{s.bloqueado ? 'Bloqueado' : cuenta(s.faltas, 'falta', 'faltas')}</Chip> : s.faltas > 0 && <Chip tono="aviso">{cuenta(s.faltas, 'falta', 'faltas')}</Chip>}
  </>
}

export function AvisoDeCliente({ id }: { id: string }) {
  const s = useSituacion(id)
  if (!s || (!s.premio && !s.frenado && !s.faltas)) return null
  return (
    <div style={{ marginBottom: 12 }}>
      <Nota tono={s.frenado || s.faltas ? 'aviso' : 'info'}><span>{[
        s.frenado ? (s.bloqueado ? 'Lo bloqueaste: no puede reservar por tu sitio.' : `Reservó y no vino ${s.faltas === 1 ? 'una vez' : `${s.faltas} veces`}: no puede reservar por tu sitio.`) : s.faltas ? `Reservó y no vino ${s.faltas === 1 ? 'una vez' : `${s.faltas} veces`}.` : '',
        s.premio ? 'Tiene un premio listo para usar.' : '',
      ].filter(Boolean).join(' ')}</span></Nota>
    </div>
  )
}
