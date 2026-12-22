import { requireOptionalNativeModule } from 'expo'

// La parte de JavaScript del módulo nativo de Android de la app: guardar las
// cookies de la vista web y mandar la app al fondo con el botón atrás. El
// porqué de cada cosa está en
// android/src/main/java/site/orbita/nativo/OrbitaNativoModule.kt.
//
// El módulo existe solo en Android y solo en una app compilada (un build de
// EAS o `expo run:android`). En iOS no hace falta, y en Expo Go no está: por
// eso se carga como opcional y, si falta, cada función avisa que no pudo.

interface ModuloNativo {
  guardarCookies(): Promise<void>
  alFondo(): Promise<boolean>
}

const nativo = requireOptionalNativeModule<ModuloNativo>('OrbitaNativo')

/** true si la app trae el módulo (Android compilado). */
export const hayModuloNativo = nativo !== null

/** Escribe en disco las cookies de la vista web. No falla nunca. */
export function guardarCookies(): void {
  nativo?.guardarCookies().catch(() => {})
}

/** Manda la app al fondo sin cerrarla. Devuelve false si no se pudo (y entonces conviene cerrarla). */
export async function alFondo(): Promise<boolean> {
  if (!nativo) return false
  try {
    return await nativo.alFondo()
  } catch {
    return false
  }
}
