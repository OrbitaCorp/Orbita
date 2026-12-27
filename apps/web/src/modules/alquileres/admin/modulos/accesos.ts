// Los botones que la ficha de una reserva muestra para ir a sus módulos (sus
// consumos, sus jugadores, su hoja). Va por contexto: la ficha se abre desde
// muchas pantallas y ninguna tiene que saber qué módulos hay.
import { createContext } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { ModuloId } from '../../datos/modulos'

export const AccesosDeReserva = createContext<{ accesos: { id: ModuloId; label: string; Icon: LucideIcon }[]; onIr: (id: ModuloId, reservaId: string) => void }>({ accesos: [], onIr: () => {} })
