// Qué módulos se pueden crear desde el alta real (14/12): los prende y los
// apaga el superadmin (Superadmin → Wizard) y llegan de GET /onboarding/modulos.
// Reemplaza a la lista fija MODULOS_PROXIMAMENTE y a NEXT_PUBLIC_ALTA_TURNOS.
//
// Se pide una sola vez por pestaña. Mientras no llega (o si la API no
// responde) vale el de fábrica: Tienda y Traslados. `cargado` dice si ya se sabe de
// verdad: el alta no tira atrás un recorrido empezado (estadoAlta.ts) con el
// valor de fábrica, solo con la respuesta de la API.
import { useEffect, useSyncExternalStore } from 'react'
import type { Modulo } from './modelo'

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'

type Abiertos = Record<Modulo, boolean>
const DE_FABRICA: Abiertos = { tienda: true, turnos: false, alquileres: false, gimnasio: false, traslados: true, pos: false }

// Lo que la API no nombra está cerrado: durante una publicación puede contestar una API que todavía no conoce el módulo.
const segun = (d: Partial<Abiertos>): Abiertos => ({ tienda: true, turnos: false, alquileres: false, gimnasio: false, traslados: false, pos: false, ...d })

let estado: { abiertos: Abiertos; cargado: boolean } = { abiertos: DE_FABRICA, cargado: false }
let pedido: Promise<void> | null = null
const oyentes = new Set<() => void>()

function cargar() {
  if (pedido || typeof window === 'undefined') return
  pedido = fetch(`${API}/onboarding/modulos`)
    .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d: Partial<Abiertos>) => {
      estado = { abiertos: segun(d), cargado: true }
      oyentes.forEach(f => f())
    })
    .catch(() => { pedido = null })
}

const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f) } }
const leer = () => estado
const EN_SERVIDOR = { abiertos: DE_FABRICA, cargado: false }
const leerServidor = () => EN_SERVIDOR

/** Lo mismo desde el servidor (páginas de orbita.site y su mapa). Nunca falla: sin respuesta a tiempo, el de fábrica. */
export async function pedirModulosAlta(esperaMs = 3000): Promise<Abiertos> {
  try {
    const r = await fetch(`${API}/onboarding/modulos`, { signal: AbortSignal.timeout(esperaMs) })
    return r.ok ? segun((await r.json()) as Partial<Abiertos>) : DE_FABRICA
  } catch {
    return DE_FABRICA
  }
}

/** Si el módulo se puede crear en el alta real, con lo que se sepa hasta ahora. */
export const moduloAbierto = (m: Modulo) => estado.abiertos[m]
export const modulosCargados = () => estado.cargado

/** Lo mismo, como hook: pide los módulos la primera vez y vuelve a dibujar cuando llegan. */
export function useModulosAlta() {
  useEffect(cargar, [])
  return useSyncExternalStore(suscribir, leer, leerServidor)
}
