// ─── ¿La guía está pidiendo el primer producto? ──────────────────────────────
//
// Se lo cuenta la guía (AyudaHost, en el layout) al formulario de producto. Con
// "Cargar otro después" tildado el formulario se queda abierto, y ahí el paso 3
// no puede aparecer sin arriesgar lo que se esté escribiendo. Así que durante la
// guía el primer producto siempre vuelve a la lista; lo que la persona eligió en
// ese check queda guardado y vuelve a valer después.

import { useSyncExternalStore } from 'react'
import { getSnapshot, subscribe } from '@/lib/productUploadTracker'

let activa = false
const oyentes = new Set<() => void>()

export function marcarGuiaPrimerProducto(valor: boolean): void {
    if (valor === activa) return
    activa = valor
    for (const avisar of oyentes) avisar()
}

export function guiaPrimerProductoActiva(): boolean {
    return activa
}

function suscribir(avisar: () => void): () => void {
    oyentes.add(avisar)
    return () => { oyentes.delete(avisar) }
}

export function useGuiaPrimerProducto(): boolean {
    return useSyncExternalStore(suscribir, guiaPrimerProductoActiva, () => false)
}

// El producto se crea en segundo plano (ver productUploadTracker.ts). La guía
// lee solo estos dos datos y no la lista: así no se redibuja con cada foto.
export const hayProductoCreandose = () => getSnapshot().some(s => s.phase !== 'error')
/** Los que la API ya confirmó, aunque sigan subiendo sus fotos. */
export const productosConfirmados = () => getSnapshot().filter(s => s.productId !== null).length

export function useProductoEnCamino(): { creandoProducto: boolean; creados: number } {
    const creandoProducto = useSyncExternalStore(subscribe, hayProductoCreandose, () => false)
    const creados = useSyncExternalStore(subscribe, productosConfirmados, () => 0)
    return { creandoProducto, creados }
}
