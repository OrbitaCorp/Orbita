// El WhatsApp de Órbita donde el dueño maneja su tienda con Orbi (apps/api/src/whatsapp/whatsapp-dueno-asistente.ts).
// Lo usan el botón de la barra superior (BotonWhatsappOrbi.tsx), la novedad «Manejá tu tienda por WhatsApp» y la tarjeta
// del Inicio. Un solo pedido por carga del panel: el número no cambia mientras se navega.
//
// `null` = no está disponible: el superadmin lo tiene apagado, o quien entra no es propietario ni administrador (la API
// le contesta 403). En ese caso no se muestra nada. `sinPlan` = tiene el plan Base: se muestra igual, pero en vez de abrir
// el chat le cuenta qué podría hacer con el Avanzado (SabiasQueAvanzado.tsx).

import { useEffect, useState } from 'react'
import { getWhatsappPorOrbita, type PorOrbitaEstado } from '@/lib/api'

export interface OrbiEnWhatsapp { numero: string; sinPlan: boolean }

/** Lo que el panel necesita de la respuesta. Una API anterior no manda `disponible`: valía para todos los planes. */
export const aOrbiEnWhatsapp = (e: Pick<PorOrbitaEstado, 'numero' | 'disponible'>): OrbiEnWhatsapp | null =>
  e.numero ? { numero: e.numero, sinPlan: e.disponible === false } : null

let pedido: Promise<OrbiEnWhatsapp | null> | null = null

function orbiEnWhatsapp(): Promise<OrbiEnWhatsapp | null> {
  pedido ??= getWhatsappPorOrbita()
    .then(aOrbiEnWhatsapp)
    .catch(() => {
      pedido = null // sin conexión: se vuelve a probar en la próxima pantalla
      return null
    })
  return pedido
}

/** El chat con Orbi, con el primer mensaje escrito (lo reconoce por el celular cargado en la tienda). */
export const enlaceDeOrbi = (numero: string, texto = 'Hola Orbi') =>
  `https://wa.me/${numero.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`

/** Orbi en WhatsApp, o null mientras carga o si no está disponible. `activo` en false no pide nada. */
export function useOrbiEnWhatsapp(activo = true): OrbiEnWhatsapp | null {
  const [orbi, setOrbi] = useState<OrbiEnWhatsapp | null>(null)
  useEffect(() => {
    if (!activo) return
    let vivo = true
    void orbiEnWhatsapp().then((o) => { if (vivo) setOrbi(o) })
    return () => { vivo = false }
  }, [activo])
  return orbi
}

/** El número para abrir el chat: null también con el plan Base. */
export function useNumeroDeOrbi(activo = true): string | null {
  const orbi = useOrbiEnWhatsapp(activo)
  return orbi && !orbi.sinPlan ? orbi.numero : null
}
