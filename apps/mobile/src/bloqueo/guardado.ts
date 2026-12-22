// ─── Lo que la app recuerda entre una apertura y la otra ────────────────────
//
// Una sola cosa: si la última sesión que vio era del equipo de Órbita. Con eso
// la app se traba desde el primer instante, antes de que la página cargue, en
// vez de esperar a que la web se lo diga.
//
// No es un secreto ni decide nada por sí solo: si el archivo falta, la web avisa
// de quién es la sesión antes de que el panel llegue a verse y la app se traba
// igual (regla.ts). Por eso va en un archivo común de la app y no en el llavero
// del teléfono: acá no se guardan contraseñas ni tokens.

import { File, Paths } from 'expo-file-system'
import type { Cuenta } from './regla'

const archivo = () => new File(Paths.document, 'bloqueo.json')

/** Lo guardado, o null si no hay nada o no se puede leer. Va de una, sin esperar: se usa en el primer dibujo. */
export function leerCuenta(): Cuenta | null {
  try {
    const a = archivo()
    if (!a.exists) return null
    const dato: unknown = JSON.parse(a.textSync())
    return typeof dato === 'object' && dato !== null && (dato as { cuenta?: unknown }).cuenta === 'equipo' ? 'equipo' : null
  } catch {
    return null
  }
}

/** Solo se anota el equipo: lo demás se abre sin bloqueo, y no hace falta recordarlo. */
export function guardarCuenta(cuenta: Cuenta | null): void {
  try {
    const a = archivo()
    if (cuenta !== 'equipo') {
      if (a.exists) a.delete()
      return
    }
    a.create({ overwrite: true })
    a.write(JSON.stringify({ cuenta })).catch(() => {})
  } catch {
    // Si no se pudo guardar, la próxima apertura se traba un instante más tarde: cuando avise la web.
  }
}
