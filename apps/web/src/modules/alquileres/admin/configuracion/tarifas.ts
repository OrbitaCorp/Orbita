// Lo que no se puede guardar de los precios de una propiedad: un precio en $0
// (el sitio la ofrecía gratis) o una temporada que termina antes de empezar
// (nunca se aplicaba y se cobraba el precio base sin que nadie se enterara).
import { esMensual, type Propiedad } from '../../datos'

export const alReves = (t: { desde: string; hasta: string }) => t.hasta < t.desde

/** El primer problema, dicho para mostrar al lado de Guardar; undefined si está todo bien. */
export function problemaDePrecios(lista: Propiedad[]): string | undefined {
  for (const p of lista) {
    const quien = p.nombre.trim() || 'una propiedad'
    if (esMensual(p)) {
      if (!p.mensual || p.mensual.precioMes <= 0) return `Falta el precio por mes de ${quien}.`
      continue
    }
    if (p.tarifa.precioNoche <= 0) return `Falta el precio por noche de ${quien}.`
    for (const t of p.tarifa.temporadas) {
      const cual = `${t.nombre.trim() || 'Una temporada'} (${quien})`
      if (alReves(t)) return `${cual} termina antes de empezar.`
      if (t.precioNoche <= 0) return `${cual} no tiene precio.`
    }
  }
  return undefined
}
