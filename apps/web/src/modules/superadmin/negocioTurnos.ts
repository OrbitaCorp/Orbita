// Lo puro del formulario "Crear negocio de Turnos" de Superadmin: qué rubros y
// tamaños se ofrecen, hasta cuándo va la cortesía y qué le falta al formulario.
// La pantalla está en CrearNegocioTurnos.tsx; la API valida todo de nuevo
// (apps/api/src/platform/negocios-turnos.service.ts).
import { FAMILIAS, RUBROS_TURNOS, rubroPorKey } from '@/modules/turnos/datos'
import { NOMBRE_PLAN, PLANES_TURNOS, tamanoTxt, type PlanTurnos } from '@/modules/turnos/datos/planes'
import { erroresDeNegocio, type FormNegocio } from './negocioAlquileres'

/** Los rubros de Turnos, por familia, como en el alta. */
export const RUBROS_POR_FAMILIA = FAMILIAS.map(f => ({ label: f.label, rubros: RUBROS_TURNOS.filter(r => r.familia === f.id).map(r => ({ key: r.key, label: r.label })) }))

export const TAMANOS = (rubro: string) => PLANES_TURNOS.map(plan => ({ plan, label: `${NOMBRE_PLAN[plan]}: ${tamanoTxt(rubroPorKey(rubro), plan)}` }))

export interface FormTurnos extends FormNegocio {
  plan: PlanTurnos
  /** AAAA-MM-DD */
  hasta: string
  motivo: string
}

const dia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Tres meses, lo mismo que propone «Ceder licencia de cortesía». */
export function hastaSugerido(hoy = new Date()): string {
  const d = new Date(hoy)
  d.setMonth(d.getMonth() + 3)
  return dia(d)
}

/** Hasta el final de ese día en Argentina. */
export const finDeCortesia = (hasta: string) => new Date(`${hasta}T23:59:59-03:00`).toISOString()

/** Qué le falta al formulario, por campo. Vacío = se puede enviar. */
export function erroresDeTurnos(f: FormTurnos, hoy = new Date()): Partial<Record<keyof FormTurnos, string>> {
  const e: Partial<Record<keyof FormTurnos, string>> = erroresDeNegocio(f)
  // Ese formulario mira los rubros de Alquileres: acá valen los de Turnos.
  if (RUBROS_TURNOS.some(r => r.key === f.rubro)) delete e.rubro
  else e.rubro = 'Elegí el rubro.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.hasta) || f.hasta < dia(hoy)) e.hasta = 'Elegí una fecha de hoy en adelante.'
  if (f.motivo.trim().length < 3) e.motivo = 'Escribí por qué no paga.'
  return e
}
