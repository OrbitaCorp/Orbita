// Los botones que la ficha de una reserva muestra para ir a sus módulos (sus
// consumos, sus jugadores, su hoja). Va por contexto: la ficha se abre desde
// muchas pantallas y ninguna tiene que saber qué módulos hay.
import { createContext } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { ModuloId } from '../../datos/modulos'
import type { Persona } from '../../datos/fidelidad'
import type { DatosDe, NuevaSerie } from '../../datos/registros'

export interface Accesos {
  accesos: { id: ModuloId; label: string; Icon: LucideIcon }[]
  onIr: (id: ModuloId, reservaId: string) => void
  /** Con Fidelidad o Faltas prendido: quién tiene un premio listo y quién faltó. */
  personas?: Persona[]
  conFidelidad?: boolean
  conFaltas?: boolean
  /** Con Llenar huecos prendido: ofrecer a otros el lugar que dejó una reserva cancelada. */
  onOfrecer?: (reservaId: string) => void
  /** Un turno fijo. Falta si ese rubro no los usa o la API todavía no los guarda. */
  crearSerie?: (s: NuevaSerie) => Promise<string | null>
  /** Alquilar por mes un alojamiento. Falta por lo mismo. */
  crearContrato?: (unidadId: string, datos: DatosDe['contrato']) => Promise<string | null>
  /** Si esa reserva es de un turno fijo, todas las suyas. */
  serieDe?: (reservaId: string) => string[]
}
export const AccesosDeReserva = createContext<Accesos>({ accesos: [], onIr: () => {} })
