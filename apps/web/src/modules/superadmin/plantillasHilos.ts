import type { FlujoDePlantillas, HiloDelFlujo } from '@/lib/platform/api'

// Las cuentas del diagrama de Plantillas, sin React: por dónde pasa cada hilo y qué se resalta.

export interface Caja { x: number; y: number; ancho: number; alto: number }
export interface Trazo { hilo: HiloDelFlujo; d: string; baja: boolean }

/** De dónde sale un hilo: de un botón, o de la tarjeta (lo que pasa si no toca nada). */
export const claveDeSalida = (nodo: string, opcion?: string) => (opcion ? `${nodo}·${opcion}` : nodo)

/** Cuánto hay que achicar el diagrama para que se vea entero en el marco (nunca lo agranda). */
export function escalaQueEntra(o: { ancho: number; alto: number; marcoAncho: number; marcoAlto: number }): number {
  if (!o.ancho || !o.alto || !o.marcoAncho || !o.marcoAlto) return 1
  return Math.min(1, o.marcoAncho / o.ancho, o.marcoAlto / o.alto)
}

/** Lo que está señalado: una tarjeta entera o uno de sus botones. */
export interface Foco { nodo: string; opcion?: string }
export const estaEnFoco = (h: HiloDelFlujo, f: Foco) => (f.opcion ? h.de === f.nodo && h.opcion === f.opcion : h.de === f.nodo || h.a === f.nodo)

/**
 * `cajas`: dónde quedó cada tarjeta; `salidas`: dónde quedó cada fila de la que sale un hilo (ver claveDeSalida).
 * Lo que va a la columna de al lado sale por la derecha; lo que pasa solo con el tiempo baja a la tarjeta de abajo.
 */
export function trazar(flujo: Pick<FlujoDePlantillas, 'nodos' | 'hilos'>, cajas: Record<string, Caja>, salidas: Record<string, Caja>): Trazo[] {
  const columna = new Map(flujo.nodos.map((n) => [n.id, n.columna]))
  const baja = (h: HiloDelFlujo) => columna.get(h.de) === columna.get(h.a)
  const alturaDeSalida = (h: HiloDelFlujo) => {
    const s = salidas[claveDeSalida(h.de, h.opcion)] ?? cajas[h.de]
    return s ? s.y + s.alto / 2 : 0
  }
  return flujo.hilos.flatMap((h): Trazo[] => {
    const [de, a] = [cajas[h.de], cajas[h.a]]
    if (!de || !a) return []
    if (baja(h)) {
      const x = de.x + 22
      return [{ hilo: h, baja: true, d: `M${x} ${de.y + de.alto}V${a.y - 5}` }]
    }
    // Los que llegan a la misma tarjeta entran repartidos, en el orden en que salen: así no se cruzan justo en la punta.
    const llegan = flujo.hilos.filter((x) => x.a === h.a && !baja(x)).sort((p, q) => alturaDeSalida(p) - alturaDeSalida(q))
    const paso = Math.min(11, (a.alto - 20) / Math.max(1, llegan.length))
    const [x1, y1] = [de.x + de.ancho, alturaDeSalida(h)]
    const [x2, y2] = [a.x - 5, a.y + a.alto / 2 + (llegan.indexOf(h) - (llegan.length - 1) / 2) * paso]
    const medio = (x2 - x1) * 0.55
    return [{ hilo: h, baja: false, d: `M${x1} ${y1}C${x1 + medio} ${y1} ${x2 - medio} ${y2} ${x2} ${y2}` }]
  })
}
