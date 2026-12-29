// Lo que comparten las pantallas de la caja: los datos (con lo pendiente ya sumado), quién está y la venta a medio armar.
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useAviso } from '@/design-system/reservas/piezas'
import type { Local, Mostrador } from '../datos/local'
import { Motor, pendientes, puestoDe, type Estado } from '../datos/motor'
import { posApi } from '../datos/api'
import { pesos } from '../datos/plata'
import { escalasDe } from '../datos/producto'
import { alcanza, diaDeHoy, estaVigente, terminosDe } from '../datos/promos'
import { VACIO, totales, type Ticket, type Totales } from '../datos/ticket'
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
  /** Lo que da la venta, con las promociones que valen en este momento. */
  cuentaDe: (t: Omit<Ticket, 'clienteId'>) => Totales
  /** Lo que conviene decir de un producto: "2x1", "12 por $9.000". */
  ofertasDe: (varianteId: string) => string[]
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
export function funcionesDe(base: Base): Pick<Pos, 'modulos' | 'tiene' | 'vista' | 'cuentaDe' | 'ofertasDe'> {
  const { negocio: { subrubros }, config } = base
  const modulos = config.modulos ?? modulosDe(subrubros)
  const tiene = (m: Modulo) => CONSTRUIDAS.has(m) && modulos.includes(m)
  const hoy = diaDeHoy()
  const promos = tiene('promos') ? (base.promos ?? []).filter(p => estaVigente(p, hoy)) : []
  const categorias = new Map(promos.length ? base.productos.map(p => [p.id, p.categoriaId]) : [])
  const porMedida = new Set(promos.length ? base.productos.filter(p => p.unidad).map(p => p.id) : [])
  const categoriaDe = (id: string) => categorias.get(id) ?? null
  // La docena y el bulto son de lo que va por unidad, y solo con su función prendida.
  const porCantidad = tiene('docena') || tiene('bulto')
    ? base.productos.filter(p => !p.unidad && (p.docena || p.bulto)).map(p => ({ ...p, docena: tiene('docena') ? p.docena : null, bulto: tiene('bulto') ? p.bulto : null })) : []
  const escalas = porCantidad.flatMap(escalasDe)
  const cantidad = new Map(porCantidad.map(p => [p.id, [...(p.docena ? [`12 por ${pesos(p.docena)}`] : []), ...(p.bulto ? [`${p.bulto.unidades} por ${pesos(p.bulto.precio)}`] : [])]]))
  return {
    modulos, tiene, vista: config.vista ?? vistaDe(subrubros),
    // El precio mayorista y el de un encargo ya están arreglados: no se les suma ninguna promoción.
    cuentaDe: t => (t.mayor || t.documento ? totales(t) : totales(t, promos, categoriaDe, escalas)),
    ofertasDe: id => [...promos.filter(p => !porMedida.has(id) && alcanza(p, id, categoriaDe(id))).map(terminosDe), ...(cantidad.get(id) ?? [])],
  }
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
  const [motor] = useState(() => new Motor(local, posApi, quien, clave, puestoDe(quien.negocioId)))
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
