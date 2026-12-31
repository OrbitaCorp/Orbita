// Las funciones del Avanzado de Turnos que aplica la API con su configuración (las aplica
// la API: apps/api/src/reservas/dominio/avanzado-turnos.ts, que es la fuente):
//
//   fidelidad      tarjeta de sellos virtual ("tu 7.º turno es gratis") o puntos para canjear por premios (datos/puntos.ts)
//   ausencias      la regla para quien falta sin avisar
//   mantenimiento  "te toca volver": cada servicio con su "volver cada N días"
//   membresias     los planes que se pagan por mes (datos/membresias.ts)
//   mostrador      el QR del mostrador (datos/mostrador.ts)
//
// Se guardan en `ReservaConfig.datos.turnos.avanzado` (datosConfig.ts →
// conCambios). Lo que se lee se valida campo por campo igual que en la API:
// lo que no tiene forma vale lo de fábrica.
import { MEMBRESIAS_DE_FABRICA, leerMembresias, type ConfigMembresias } from './membresias'
import { MOSTRADOR_DE_FABRICA, leerMostrador, type ConfigMostrador } from './mostrador'
import { PUNTOS_DE_FABRICA, leerPuntos, type ConfigPuntos } from './puntos'

/**
 * En qué rubros se ofrece la tarjeta de fidelidad. En salud no ("la séptima consulta gratis" no va con un consultorio),
 * salvo medicina alternativa, que se vende por sesiones como un masaje.
 */
export const ofreceFidelidad = (r: { key: string; familia: string }) => r.familia !== 'salud' || r.key === 'medicina-alternativa'

export interface Fidelidad {
  activa: boolean
  /** Sellos o puntos: uno de los dos, nunca juntos. */
  modo: 'sellos' | 'puntos'
  /** Cada cuántos turnos uno es de premio: 7 = seis atendidos y el séptimo de premio. */
  cada: number
  /** Descuento del premio, en %: 100 = gratis. */
  premio: number
  /** Los servicios que suman. null = todos. */
  servicios: string[] | null
  /** Lo del modo puntos. */
  puntos: ConfigPuntos
}

export interface Ausencias {
  activa: boolean
  /** La seña que se pide a quien faltó, en %. */
  senaPct: number
  /** Con tantas faltas ya no reserva solo por el sitio. 0 = nunca. */
  bloquearTras: number
}

export interface Mantenimiento {
  activa: boolean
  /** Cada cuántos días conviene volver, por id de servicio. */
  dias: Record<string, number>
}

export interface AvanzadoGuardado {
  fidelidad: Fidelidad
  ausencias: Ausencias
  mantenimiento: Mantenimiento
  membresias: ConfigMembresias
  mostrador: ConfigMostrador
}

export const AVANZADO_DE_FABRICA: AvanzadoGuardado = {
  fidelidad: { activa: false, modo: 'sellos', cada: 7, premio: 100, servicios: null, puntos: PUNTOS_DE_FABRICA },
  ausencias: { activa: false, senaPct: 50, bloquearTras: 3 },
  mantenimiento: { activa: false, dias: {} },
  membresias: MEMBRESIAS_DE_FABRICA,
  mostrador: MOSTRADOR_DE_FABRICA,
}

/** Los mismos límites que acepta la API. */
export const LIMITES = { cada: [2, 30], premio: [1, 100], senaPct: [1, 100], bloquearTras: [0, 10], dias: [7, 365] } as const

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)
const entero = (v: unknown, [min, max]: readonly [number, number], porDefecto: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : porDefecto

/** Lo guardado en `datos.turnos.avanzado` (o lo de fábrica). */
export function leerAvanzado(guardado: unknown): AvanzadoGuardado {
  const a = obj(guardado) ?? {}
  const f = obj(a.fidelidad) ?? {}
  const s = obj(a.ausencias) ?? {}
  const m = obj(a.mantenimiento) ?? {}
  const d = AVANZADO_DE_FABRICA
  const servicios = Array.isArray(f.servicios) ? f.servicios.filter((x): x is string => typeof x === 'string' && x.length > 0) : null
  const dias: Record<string, number> = {}
  for (const [id, n] of Object.entries(obj(m.dias) ?? {})) {
    const v = entero(n, LIMITES.dias, 0)
    if (v) dias[id] = v
  }
  return {
    fidelidad: {
      activa: f.activa === true,
      modo: f.modo === 'puntos' ? 'puntos' : 'sellos',
      cada: entero(f.cada, LIMITES.cada, d.fidelidad.cada),
      premio: entero(f.premio, LIMITES.premio, d.fidelidad.premio),
      servicios: servicios && servicios.length ? servicios : null,
      puntos: leerPuntos(f.puntos),
    },
    ausencias: {
      activa: s.activa === true,
      senaPct: entero(s.senaPct, LIMITES.senaPct, d.ausencias.senaPct),
      bloquearTras: entero(s.bloquearTras, LIMITES.bloquearTras, d.ausencias.bloquearTras),
    },
    mantenimiento: { activa: m.activa === true, dias },
    membresias: leerMembresias(a.membresias),
    mostrador: leerMostrador(a.mostrador),
  }
}

/** "Volver cada" sugerido para un servicio, por su nombre (el dueño lo cambia). null = no se sugiere. */
export function diasSugeridos(nombre: string): number | null {
  const n = nombre.toLowerCase()
  if (/(service|mantenimiento|relleno|retoque)/.test(n)) return 21
  if (/(pesta|extensi|lifting|uñas|unas|esmaltado|semi|kapping|gel|acr[ií]lic)/.test(n)) return 21
  if (/(corte|barba|fade|perfilado)/.test(n)) return 28
  if (/(cejas|laminado|depila|cera)/.test(n)) return 30
  if (/(color|tintura|mechas|balayage|alisado|keratina|botox capilar)/.test(n)) return 45
  if (/(limpieza facial|facial|peeling|masaje)/.test(n)) return 30
  return null
}

/** El Avanzado de `datos` de la config entera (`datos.turnos.avanzado`). */
export const avanzadoDeDatos = (datos: unknown) => leerAvanzado(obj(obj(datos)?.turnos)?.avanzado)
