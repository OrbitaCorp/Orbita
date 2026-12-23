// Lo que comparten los negocios y las consultas de la demostración al leer lo que pide una ruta.

/**
 * El texto sin mayúsculas ni tildes, para los buscadores. En el celular casi
 * nadie escribe "barbería" con tilde, y la demostración tiene que encontrarla
 * igual: es lo primero que prueba quien revisa.
 */
export const plano = (texto: string): string => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/**
 * Un número de la consulta de una ruta (`?page=2`, `?limit=50`, `?days=90`):
 * `porDefecto` si falta o no es un entero desde 1, y nunca más que `tope`.
 */
export function entero(valor: string | null, porDefecto: number, tope: number): number {
  const n = Number.parseInt(valor ?? '', 10)
  return Number.isFinite(n) && n >= 1 ? Math.min(n, tope) : porDefecto
}
