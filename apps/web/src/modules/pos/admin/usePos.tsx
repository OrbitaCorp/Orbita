// Lo que comparten las pantallas de la caja: los datos (con lo pendiente ya sumado), quién está y la venta a medio armar.
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useAviso } from '@/design-system/reservas/piezas'
import type { Local, Mostrador } from '../datos/local'
import { Motor, pendientes, type Estado } from '../datos/motor'
import { posApi } from '../datos/api'
import { VACIO, type Ticket } from '../datos/ticket'
import { CONSTRUIDAS, modulosDe, vistaDe, type Modulo, type Vista } from '../datos/subrubros'
import type { Base, Operacion, OperacionNueva, Quien } from '../datos/tipos'

export interface Pos {
  estado: Estado
  base: Base
  quien: Quien
  /** Puede tocar precios, stock y configuración, y anular. */
  gestiona: boolean
  /** Las funciones prendidas de este negocio, también las que todavía no están construidas. */
  modulos: Modulo[]
  /** Si una función está prendida y ya anda. Es el punto de enganche de cada módulo: lo suyo se dibuja solo con esto. */
  tiene: (m: Modulo) => boolean
  vista: Vista
  motor: Motor
  hacer: (op: OperacionNueva) => Promise<Operacion | null>
  mostrador: Mostrador
  setMostrador: (f: (m: Mostrador) => Mostrador) => void
  setTicket: (f: (t: Ticket) => Ticket) => void
  avisar: ReturnType<typeof useAviso>[0]
}
/** Se exporta para las pruebas: las pantallas usan `usePos`. */
export const Contexto = createContext<Pos | null>(null)
/** Lo que cambia de un negocio a otro según sus subrubros. */
export function funcionesDe(base: Base): Pick<Pos, 'modulos' | 'tiene' | 'vista'> {
  const { negocio: { subrubros }, config } = base
  const modulos = config.modulos ?? modulosDe(subrubros)
  return { modulos, tiene: m => CONSTRUIDAS.has(m) && modulos.includes(m), vista: config.vista ?? vistaDe(subrubros) }
}
export function usePos(): Pos {
  const p = useContext(Contexto)
  if (!p) throw new Error('usePos va adentro de PosProvider')
  return p
}

const SIN_NADA: Mostrador = { ticket: VACIO, espera: [] }
const CADA_MS = 90_000

export function PosProvider({ local, clave, quien, mostradorGuardado, mientras, children }: {
  local: Local; clave: string; quien: Quien; mostradorGuardado: Mostrador | null
  /** Qué se ve hasta que hay algo para vender. */
  mientras: (falla: string | null, probar: () => void) => ReactNode
  children: ReactNode
}) {
  const [motor] = useState(() => new Motor(local, posApi, quien, clave))
  const estado = useSyncExternalStore(motor.escuchar, motor.leer, motor.leer)
  const [mostrador, ponerMostrador] = useState<Mostrador>(mostradorGuardado ?? SIN_NADA)
  const [avisar, aviso] = useAviso()

  useEffect(() => {
    void motor.arrancar()
    const volvio = () => motor.probarAhora()
    const corto = () => motor.seCortoInternet()
    const mira = () => { if (document.visibilityState === 'visible') motor.refrescarSiHaceRato(20_000) }
    const reloj = setInterval(() => { if (document.visibilityState === 'visible') motor.refrescarSiHaceRato(CADA_MS) }, 30_000)
    // Solo si el navegador no deja guardar: ahí, cerrar la pestaña sí pierde lo que no se mandó.
    const irse = (e: BeforeUnloadEvent) => { if (!motor.durable && pendientes(motor.leer().cola).length) e.preventDefault() }
    window.addEventListener('online', volvio)
    window.addEventListener('offline', corto)
    window.addEventListener('beforeunload', irse)
    document.addEventListener('visibilitychange', mira)
    return () => {
      motor.apagar()
      clearInterval(reloj)
      window.removeEventListener('online', volvio)
      window.removeEventListener('offline', corto)
      window.removeEventListener('beforeunload', irse)
      document.removeEventListener('visibilitychange', mira)
    }
  }, [motor])

  // La venta a medio armar sobrevive a un corte de luz o a que se cierre la pestaña.
  useEffect(() => { void local.guardarMostrador(mostrador).catch(() => {}) }, [local, mostrador])

  const hacer = async (op: OperacionNueva) => {
    try { return await motor.hacer(op) } catch {
      avisar('No se pudo guardar', 'Este dispositivo no tiene lugar para guardar. Liberá espacio y probá de nuevo.', 'error')
      return null
    }
  }
  if (!estado.base) return <>{mientras(estado.falla, () => motor.probarAhora())}</>
  return (
    <Contexto.Provider value={{
      estado, base: estado.base, quien, gestiona: estado.base.permisos.gestiona, ...funcionesDe(estado.base), motor, hacer, mostrador, avisar,
      setMostrador: ponerMostrador, setTicket: f => ponerMostrador(m => ({ ...m, ticket: f(m.ticket) })),
    }}>
      {children}
      {aviso}
    </Contexto.Provider>
  )
}
