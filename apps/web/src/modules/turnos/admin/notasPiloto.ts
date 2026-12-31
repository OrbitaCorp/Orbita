// Las notas del cuadro de comentarios de un negocio piloto (ComentariosPiloto.tsx): se guardan en el navegador de quien
// prueba hasta que las envía, para que cambiar de pantalla o recargar no las borre. Módulo puro, salvo el guardado.

export interface NotaPiloto { pantalla: string; texto: string }

export interface Borrador {
  abierto: boolean
  /** Quién escribe: varias personas pueden entrar con la misma cuenta. */
  quien: string
  /** Lo que está escribiendo ahora. */
  texto: string
  notas: NotaPiloto[]
}

/** Los mismos topes que la API (dto/comentarios-piloto.dto.ts). */
export const TOPE_NOTAS = 50
export const TOPE_TEXTO = 2000

const clave = (cuentaId: string) => `orbita:comentarios-piloto:${cuentaId}`

/** Suma lo escrito a la lista, con la pantalla en la que estaba. En blanco o con la lista llena, queda igual. */
export function anotar(b: Borrador, pantalla: string): Borrador {
  const texto = b.texto.trim().slice(0, TOPE_TEXTO)
  if (!texto || b.notas.length >= TOPE_NOTAS) return b
  return { ...b, texto: '', notas: [...b.notas, { pantalla, texto }] }
}

export const quitar = (b: Borrador, i: number): Borrador => ({ ...b, notas: b.notas.filter((_, j) => j !== i) })

/** Lo que se envía: las notas y, si quedó algo escrito sin anotar, eso también. */
export const paraEnviar = (b: Borrador, pantalla: string): NotaPiloto[] => anotar(b, pantalla).notas

const esNota = (n: unknown): n is NotaPiloto => !!n && typeof (n as NotaPiloto).texto === 'string' && typeof (n as NotaPiloto).pantalla === 'string'

/** `abierto`: cómo arranca la primera vez. En el celular taparía la pantalla, así que arranca minimizado. */
export function leerBorrador(cuentaId: string, abierto: boolean): Borrador {
  const vacio: Borrador = { abierto, quien: '', texto: '', notas: [] }
  try {
    const g = JSON.parse(window.localStorage.getItem(clave(cuentaId)) ?? 'null') as Partial<Borrador> | null
    if (!g || typeof g !== 'object') return vacio
    return {
      abierto: typeof g.abierto === 'boolean' ? g.abierto : abierto,
      quien: typeof g.quien === 'string' ? g.quien : '',
      texto: typeof g.texto === 'string' ? g.texto : '',
      notas: Array.isArray(g.notas) ? g.notas.filter(esNota) : [],
    }
  } catch { return vacio }
}

export function guardarBorrador(cuentaId: string, b: Borrador): void {
  try { window.localStorage.setItem(clave(cuentaId), JSON.stringify(b)) } catch { /* queda en memoria */ }
}
