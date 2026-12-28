// Qué pantalla abre cada módulo y con qué ícono. Un módulo nuevo se suma acá y en datos/modulos.ts.
import type { ComponentType } from 'react'
import { BookOpen, Brush, Calculator, CalendarClock, ClipboardList, CloudRain, FileText, Gift, Hourglass, IdCard, KeyRound, Megaphone, Receipt, Repeat, ShoppingBasket, Speaker, Ticket, TrendingDown, TrendingUp, UserX, Users, Wrench, type LucideIcon } from 'lucide-react'
import type { ModuloId } from '../../datos/modulos'
import type { PropsModulo } from './comunes'
import Contratos from './Contratos'
import Aumentos from './Aumentos'
import Presupuestos from './Presupuestos'
import Fijos from './Fijos'
import Huecos from './Huecos'
import Lluvia from './Lluvia'
import Jugadores from './Jugadores'
import Entradas from './Entradas'
import Hoja from './Hoja'
import Equipos from './Equipos'
import Consumos from './Consumos'
import Cuentas from './Cuentas'
import Packs from './Packs'
import Fidelidad from './Fidelidad'
import Faltas from './Faltas'
import Cuotas from './Cuotas'
import Entrega from './Entrega'
import Limpieza from './Limpieza'
import Huespedes from './Huespedes'
import Guia from './Guia'
import Gastos from './Gastos'
import Arreglos from './Arreglos'

export const MODULOS_PANTALLAS: Record<ModuloId, ComponentType<PropsModulo>> = {
  contratos: Contratos, aumentos: Aumentos, presupuestos: Presupuestos, fijos: Fijos, huecos: Huecos, lluvia: Lluvia, jugadores: Jugadores, entradas: Entradas, hoja: Hoja, equipos: Equipos, consumos: Consumos, cuentas: Cuentas, packs: Packs, fidelidad: Fidelidad, faltas: Faltas, cuotas: Cuotas, entrega: Entrega, limpieza: Limpieza, huespedes: Huespedes, guia: Guia, gastos: Gastos, arreglos: Arreglos,
}
export const ICONOS_DE_MODULO: Record<ModuloId, LucideIcon> = {
  contratos: FileText, aumentos: TrendingUp, presupuestos: Calculator, fijos: Repeat, huecos: Megaphone, lluvia: CloudRain, jugadores: Users, entradas: Ticket, hoja: ClipboardList, equipos: Speaker, consumos: ShoppingBasket, cuentas: Receipt, packs: Hourglass, fidelidad: Gift, faltas: UserX, cuotas: CalendarClock, entrega: KeyRound, limpieza: Brush, huespedes: IdCard, guia: BookOpen, gastos: TrendingDown, arreglos: Wrench,
}
/** Los que guardan algo de una reserva: su ficha lleva a ellos. */
export const DE_LA_RESERVA: ModuloId[] = ['jugadores', 'hoja', 'equipos', 'consumos', 'fidelidad', 'cuotas', 'entrega', 'huespedes']
