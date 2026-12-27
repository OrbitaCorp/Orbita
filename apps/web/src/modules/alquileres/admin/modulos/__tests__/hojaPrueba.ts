// Lo que recibe la pantalla de un módulo en las pruebas: la demo de un subrubro.
import { sumarDias } from '@/lib/reservas/fechas'
import { CLIENTES, HOY } from '../../../datos'
import { negocioDeEjemplo, registrosDeEjemplo, reservasDeEjemplo } from '../../../datos/ejemplos'
import { infoDeModulo, type ModuloId } from '../../../datos/modulos'
import type { PropsModulo } from '../comunes'

export { HOY, RUBROS_ALQUILERES } from '../../../datos'
export const sumarDiasDePrueba = (n: number) => sumarDias(HOY, n)
const bien = async () => null
export const props = (rubro: string, modulo: ModuloId, extra: Partial<PropsModulo> = {}): PropsModulo => ({
  negocio: negocioDeEjemplo(rubro), reservas: reservasDeEjemplo(rubro), clientes: CLIENTES, real: false, modulo: infoDeModulo(rubro, modulo), registros: registrosDeEjemplo(rubro),
  crear: bien, cambiar: bien, borrar: bien, crearSerie: bien, terminarSerie: bien, onCambiarReserva: bien, onVerReserva: () => {}, ...extra,
})
