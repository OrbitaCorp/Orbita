const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

const pesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 })
const numero = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 })

export function plata(n: number): string {
  return pesos.format(Math.round(n))
}

export function cantidad(n: number): string {
  return numero.format(n)
}

// "Del 9 al 15 de noviembre" o "Del 30 de noviembre al 6 de diciembre".
export function rangoDeSemana(desde: string, hasta: string): string {
  const [, m1, d1] = desde.split('-').map(Number)
  const [, m2, d2] = hasta.split('-').map(Number)
  if (m1 === m2) return `Del ${d1} al ${d2} de ${MESES[m2 - 1]}`
  return `Del ${d1} de ${MESES[m1 - 1]} al ${d2} de ${MESES[m2 - 1]}`
}

// Variación contra la semana anterior, en %. null cuando no hay contra qué
// comparar (la semana anterior fue cero): un "+100 %" ahí no dice nada.
export function variacion(actual: number, anterior: number): number | null {
  if (anterior <= 0) return null
  return Math.round(((actual - anterior) / anterior) * 100)
}

export function plural(n: number, uno: string, varios: string): string {
  return `${cantidad(n)} ${n === 1 ? uno : varios}`
}
