// Los botones que la ficha de una reserva muestra para ir a sus módulos (sus
// consumos, sus jugadores, su hoja). Va por contexto: la ficha se abre desde
// muchas pantallas y ninguna tiene que saber qué módulos hay.
import { createContext } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { ModuloId } from '../../datos/modulos'
import type { Persona } from '../../datos/fidelidad'

export interface Accesos {
  accesos: { id: ModuloId; label: string; Icon: LucideIcon }[]
  onIr: (id: ModuloId, reservaId: string) => void
  /** Con Fidelidad o Faltas prendido: quién tiene un premio listo y quién faltó. */
  personas?: Persona[]
  conFidelidad?: boolean
  conFaltas?: boolean
}
export const AccesosDeReserva = createContext<Accesos>({ accesos: [], onIr: () => {} })
