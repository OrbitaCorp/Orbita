// El WhatsApp de Órbita donde el dueño maneja su tienda con Orbi (apps/api/src/whatsapp/whatsapp-dueno-asistente.ts).
// Lo usan el botón de la barra superior (BotonWhatsappOrbi.tsx), la novedad «Manejá tu tienda por WhatsApp» y la tarjeta
// del Inicio. Un solo pedido por carga del panel: el número no cambia mientras se navega.
//
// `null` = no está disponible: el superadmin lo tiene apagado, falta el plan Avanzado, o quien entra no es propietario ni administrador (la API
// le contesta 403). En ese caso no se muestra nada.

import { useEffect, useState } from 'react'
import { getWhatsappPorOrbita } from '@/lib/api'

let pedido: Promise<string | null> | null = null

export function numeroDeOrbi(): Promise<string | null> {
  pedido ??= getWhatsappPorOrbita()
    .then((e) => (e.disponible === false ? null : e.numero))
    .catch(() => {
      pedido = null // sin conexión: se vuelve a probar en la próxima pantalla
      return null
    })
  return pedido
}

/** El chat con Orbi, con el primer mensaje escrito (lo reconoce por el celular cargado en la tienda). */
export const enlaceDeOrbi = (numero: string, texto = 'Hola Orbi') =>
  `https://wa.me/${numero.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`

/** El número de Orbi, o null mientras carga o si no está disponible. `activo` en false no pide nada. */
export function useNumeroDeOrbi(activo = true): string | null {
  const [numero, setNumero] = useState<string | null>(null)
  useEffect(() => {
    if (!activo) return
    let vivo = true
    void numeroDeOrbi().then((n) => { if (vivo) setNumero(n) })
    return () => { vivo = false }
  }, [activo])
  return numero
}
