import { useSyncExternalStore, type ReactNode } from 'react'
import { PageLoader } from '@/components/PageLoader'
import { enApp } from '@/lib/app/enApp'

// ─── El diseño nuevo, por ahora solo en la computadora ──────────────────────
//
// En el teléfono y adentro de la app se sigue viendo el de siempre (la carpeta
// `anterior`, una copia tal cual) hasta que el nuevo se revise en un celular.
// Para verlo ahí antes: /superadmin?diseno=nuevo, que vale para esa pestaña.
//
// Es provisorio: cuando se apruebe, se borran este archivo y `anterior`, y las
// cuatro páginas de pages/superadmin vuelven a dibujar lo suyo directo.

const CLAVE = 'orbita-superadmin-diseno'

// Se anota apenas carga la página: si falta iniciar sesión, el login vuelve sin el parámetro.
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('diseno') === 'nuevo') {
  try { window.sessionStorage.setItem(CLAVE, 'nuevo') } catch { /* sin almacenamiento, vale hasta recargar */ }
}

let elAnterior: boolean | undefined

function vaElAnterior(): boolean {
  // Una vez por carga: girar el teléfono o achicar la ventana no cambia de diseño con algo a medio escribir.
  if (elAnterior === undefined) {
    let pidioElNuevo = new URLSearchParams(window.location.search).get('diseno') === 'nuevo'
    try { pidioElNuevo ||= window.sessionStorage.getItem(CLAVE) === 'nuevo' } catch { /* igual que arriba */ }
    // El tamaño de la pantalla y no el de la ventana, y con el dedo como puntero: una notebook con la letra grande no es un teléfono.
    const telefono = window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 600
    elAnterior = (enApp() || telefono) && !pidioElNuevo
  }
  return elAnterior
}

const sinCambios = () => () => {}

export function SegunElEquipo({ nuevo, anterior }: { nuevo: ReactNode; anterior: ReactNode }) {
  // En el servidor no se sabe quién mira: el mismo cargando que muestra RequireAuth.
  const cual = useSyncExternalStore<boolean | null>(sinCambios, vaElAnterior, () => null)
  if (cual === null) return <PageLoader visible />
  return cual ? anterior : nuevo
}
