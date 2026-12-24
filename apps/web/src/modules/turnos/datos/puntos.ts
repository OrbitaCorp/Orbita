// Puntos y premios de Turnos: el otro modo de la tarjeta de fidelidad (Avanzado).
// Cada turno atendido da puntos según el servicio y la persona los cambia por
// premios. Las reglas las aplica la API (apps/api/src/reservas/dominio/
// puntos-turnos.ts, que es la fuente); acá está la lectura de lo guardado, con
// los mismos límites, y lo que necesitan las pantallas para mostrarlo y editarlo.

export interface Premio { id: string; nombre: string; puntos: number }

export interface ConfigPuntos {
  /** Lo que da un turno atendido, salvo que su servicio diga otra cosa. */
  porTurno: number
  /** Los servicios que dan otra cantidad (0 = no suma), por id. */
  servicios: Record<string, number>
  /** De regalo con el primer turno atendido. 0 = nada. */
  bienvenida: number
  /** Cuántos meses valen. 0 = no vencen. */
  venceMeses: 0 | 6 | 12
  premios: Premio[]
}

export const PUNTOS_DE_FABRICA: ConfigPuntos = { porTurno: 100, servicios: {}, bienvenida: 0, venceMeses: 12, premios: [] }

/** Los mismos límites que acepta la API. */
export const LIMITES_PUNTOS = { porTurno: [0, 100_000], bienvenida: [0, 100_000], premio: [1, 1_000_000], ajuste: [1, 1_000_000], premios: 20, nombre: 60 } as const

/**
 * Los rubros donde se ofrece: los que se repiten seguido y además venden algo en el local que sirve de premio. En los
 * demás que tienen tarjeta de fidelidad, solo los sellos.
 */
const CON_PUNTOS = ['barberia', 'peluqueria', 'unas', 'pestanas', 'depilacion', 'estetica', 'spa', 'estilista', 'electro', 'medicina-alternativa']
export const ofrecePuntos = (r: { key: string }) => CON_PUNTOS.includes(r.key)

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
type Rango = readonly [number, number]
const enRango = (v: unknown, [min, max]: Rango): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max

/** Lo guardado, campo por campo: lo que no tiene forma vale lo de fábrica. */
export function leerPuntos(guardado: unknown): ConfigPuntos {
  const p = obj(guardado) ?? {}
  const d = PUNTOS_DE_FABRICA
  const servicios: Record<string, number> = {}
  for (const [id, n] of Object.entries(obj(p.servicios) ?? {})) if (enRango(n, LIMITES_PUNTOS.porTurno)) servicios[id] = n
  const premios: Premio[] = []
  for (const x of Array.isArray(p.premios) ? p.premios : []) {
    const o = obj(x)
    const id = typeof o?.id === 'string' ? o.id : ''
    const nombre = typeof o?.nombre === 'string' ? o.nombre.trim().slice(0, LIMITES_PUNTOS.nombre) : ''
    if (!id || !nombre || !enRango(o?.puntos, LIMITES_PUNTOS.premio) || premios.some(y => y.id === id) || premios.length >= LIMITES_PUNTOS.premios) continue
    premios.push({ id, nombre, puntos: o.puntos })
  }
  return {
    porTurno: enRango(p.porTurno, LIMITES_PUNTOS.porTurno) ? p.porTurno : d.porTurno,
    servicios,
    bienvenida: enRango(p.bienvenida, LIMITES_PUNTOS.bienvenida) ? p.bienvenida : d.bienvenida,
    venceMeses: p.venceMeses === 0 || p.venceMeses === 6 || p.venceMeses === 12 ? p.venceMeses : d.venceMeses,
    premios,
  }
}

// ─── Editar ───────────────────────────────────────────────────────────────────

/** Lo que se está escribiendo en la pantalla: los números, como texto (un campo puede quedar vacío un rato). */
export interface BorradorPuntos {
  porTurno: string
  /** null = todos los servicios dan lo mismo. Uno vacío da lo de siempre. */
  servicios: Record<string, string> | null
  bienvenida: string
  venceMeses: ConfigPuntos['venceMeses']
  premios: { id: string; nombre: string; puntos: string }[]
}

export const borradorDe = (c: ConfigPuntos): BorradorPuntos => ({
  porTurno: String(c.porTurno),
  servicios: Object.keys(c.servicios).length ? Object.fromEntries(Object.entries(c.servicios).map(([id, n]) => [id, String(n)])) : null,
  bienvenida: c.bienvenida ? String(c.bienvenida) : '',
  venceMeses: c.venceMeses,
  premios: c.premios.map(p => ({ ...p, puntos: String(p.puntos) })),
})

const numero = (t: string): number | null => (/^\d{1,9}$/.test(t.trim()) ? Number(t) : null)

/** Lo escrito, listo para guardar; o qué falta corregir. `servicios` son los ids de los que existen hoy. */
export function deBorrador(b: BorradorPuntos, servicios: string[]): { config: ConfigPuntos } | { error: string } {
  const tope = LIMITES_PUNTOS.porTurno[1].toLocaleString('es-AR')
  const porTurno = numero(b.porTurno)
  if (porTurno === null || !enRango(porTurno, LIMITES_PUNTOS.porTurno)) return { error: `Los puntos por turno van de 0 a ${tope}.` }
  const propios: Record<string, number> = {}
  for (const [id, t] of Object.entries(b.servicios ?? {})) {
    if (!t.trim() || !servicios.includes(id)) continue
    const n = numero(t)
    if (n === null || !enRango(n, LIMITES_PUNTOS.porTurno)) return { error: `Los puntos de cada servicio van de 0 a ${tope}.` }
    propios[id] = n
  }
  const algunoDa = servicios.length ? servicios.some(id => (propios[id] ?? porTurno) > 0) : porTurno > 0
  if (!algunoDa) return { error: 'Así ningún servicio da puntos.' }
  const bienvenida = b.bienvenida.trim() ? numero(b.bienvenida) : 0
  if (bienvenida === null || !enRango(bienvenida, LIMITES_PUNTOS.bienvenida)) return { error: `Los puntos de bienvenida van de 0 a ${tope}.` }
  const premios: Premio[] = []
  for (const p of b.premios) {
    const nombre = p.nombre.trim().replace(/\s+/g, ' ')
    if (!nombre && !p.puntos.trim()) continue // un renglón que quedó vacío
    if (!nombre) return { error: 'A un premio le falta el nombre.' }
    const n = numero(p.puntos)
    if (n === null || !enRango(n, LIMITES_PUNTOS.premio)) return { error: `Decí cuántos puntos cuesta «${nombre}».` }
    premios.push({ id: p.id, nombre: nombre.slice(0, LIMITES_PUNTOS.nombre), puntos: n })
  }
  if (!premios.length) return { error: 'Cargá al menos un premio: sin premios, los puntos no sirven para nada.' }
  return { config: { porTurno, servicios: propios, bienvenida, venceMeses: b.venceMeses, premios } }
}

/** Cuántos turnos hacen falta para un premio (con lo que da un turno común). null si no se puede decir. */
export const turnosPara = (premio: number, porTurno: number): number | null => (premio > 0 && porTurno > 0 ? Math.ceil(premio / porTurno) : null)

// ─── Textos ───────────────────────────────────────────────────────────────────

export const puntosTxt = (n: number) => `${n.toLocaleString('es-AR')} ${Math.abs(n) === 1 ? 'punto' : 'puntos'}`

/** "24/6/2027", de AAAA-MM-DD. */
export const diaTxt = (iso: string) => { const [a, m, d] = iso.split('-').map(Number); return `${d}/${m}/${a}` }

/** "100 puntos vencen el 24/6/2027". */
export const venceTxt = (v: { puntos: number; hasta: string }) => `${puntosTxt(v.puntos)} ${v.puntos === 1 ? 'vence' : 'vencen'} el ${diaTxt(v.hasta)}`
