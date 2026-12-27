// En qué forma se ve el contenido de cada módulo ("Ver como"). La elige cada persona y queda
// guardada en su navegador, por negocio: el dueño puede ver la agenda en columnas y un barbero
// como libreta, aunque entren desde la misma computadora.
//
// La primera forma de cada módulo es la de fábrica. En el celular no se elige: va siempre esa.

export const FORMAS_DE = {
  agenda: ['columnas', 'tablero', 'libreta', 'estados'],
  clientes: ['renglones', 'tablero', 'libreta'],
  servicios: ['renglones', 'tablero'],
  equipo: ['renglones', 'tablero'],
  espacios: ['renglones', 'tablero'],
  ganancias: ['renglones', 'tablero', 'libreta'],
  reglas: ['palabras', 'renglones', 'tablero'],
} as const

export type Modulo = keyof typeof FORMAS_DE
export type FormaDe<M extends Modulo> = (typeof FORMAS_DE)[M][number]
export type Forma = FormaDe<Modulo>
export type Elegidas = Partial<Record<Modulo, Forma>>

export const NOMBRE_FORMA: Record<Forma, string> = {
  columnas: 'Columnas', tablero: 'Tablero', libreta: 'Libreta', estados: 'Por estado', renglones: 'Renglones', palabras: 'En palabras',
}

/** `memberId`: la persona en ese negocio (en otro negocio tiene otro). Sin él, la demo. */
export const claveDeFormas = (memberId?: string) => `orbita:turnos-ver-como:${memberId ?? 'demo'}`

/** Tolerante: un valor roto, o una forma que ese módulo ya no tiene, se ignora. */
export function parsearFormas(crudo: string | null): Elegidas {
  if (!crudo) return {}
  try {
    const o = JSON.parse(crudo) as Record<string, unknown> | null
    const out: Elegidas = {}
    for (const m of Object.keys(FORMAS_DE) as Modulo[]) {
      const f = (FORMAS_DE[m] as readonly Forma[]).find(x => x === o?.[m])
      if (f) out[m] = f
    }
    return out
  } catch {
    return {}
  }
}

export function leerFormas(clave: string): Elegidas {
  try { return parsearFormas(window.localStorage.getItem(clave)) } catch { return {} }
}
/** Guarda la de un módulo sin tocar las de los demás (se vuelve a leer: puede haber otra pestaña abierta). */
export function guardarForma(clave: string, modulo: Modulo, forma: Forma): void {
  try { window.localStorage.setItem(clave, JSON.stringify({ ...leerFormas(clave), [modulo]: forma })) } catch { /* sin storage, dura lo que dura la pantalla */ }
}
