// Qué novedades le faltan ver a este teléfono, y el registro de las que ya vio. El porqué está en lista.ts.

import type { DatosDeApp } from '@/lib/app/enApp'
import { NOVEDADES, type Cambio, type Novedad } from './lista'

export interface LoNuevo {
  /** Las entradas que se dan por vistas al cerrar el cartel. */
  ids: string[]
  /** La versión instalada, si alguno de los cambios vino con ella. */
  version: string | null
  cambios: Cambio[]
}

/** Quien pasó meses sin abrir la app ve lo último, no una lista interminable. */
const TOPE = 4

/** ¿La app instalada ya es esa versión, o una más nueva? La 1.0.10 viene después de la 1.0.9. */
export function yaTiene(instalada: string, version: string): boolean {
  const a = instalada.split('.').map(Number)
  const b = version.split('.').map(Number)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diferencia = (a[i] ?? 0) - (b[i] ?? 0)
    if (diferencia !== 0) return diferencia > 0
  }
  return true
}

/** Lo que cambió y este teléfono todavía no vio, de lo más nuevo a lo más viejo. null: nada para contar. */
export function loNuevo(app: DatosDeApp, vistas: readonly string[], todas: readonly Novedad[] = NOVEDADES): LoNuevo | null {
  const sinVer = todas.filter((n) => !vistas.includes(n.id) && (!n.version || yaTiene(app.version, n.version)))
  const cambios = sinVer.flatMap((n) => n.cambios).filter((c) => !c.solo || c.solo === app.plataforma)
  if (!cambios.length) return null
  return { ids: sinVer.map((n) => n.id), version: sinVer.some((n) => n.version) ? app.version : null, cambios: cambios.slice(0, TOPE) }
}

const CLAVE = 'orbita:novedades-vistas'
// Por si el teléfono no deja guardar: vale mientras la app siga abierta.
let enMemoria: string[] = []

export function leerVistas(): string[] {
  try {
    const guardadas: unknown = JSON.parse(window.localStorage.getItem(CLAVE) ?? '[]')
    return Array.isArray(guardadas) ? [...enMemoria, ...guardadas.filter((id) => typeof id === 'string')] : enMemoria
  } catch {
    return enMemoria
  }
}

export function anotarVistas(ids: readonly string[]): void {
  enMemoria = [...new Set([...leerVistas(), ...ids])]
  try { window.localStorage.setItem(CLAVE, JSON.stringify(enMemoria)) } catch { /* queda en memoria */ }
}
