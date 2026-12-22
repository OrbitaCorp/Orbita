// ─── Links que abren la app en una pantalla ─────────────────────────────────
//
// La app se puede abrir desde afuera apuntando a una pantalla del panel: es lo
// que va a usar una notificación ("tenés un pedido nuevo" → ese pedido). Dos
// formas:
//
//   orbita://abrir?url=<la URL del panel, codificada>
//   https://<negocio>.orbita.site/admin/...   (cuando estén los links universales, ver README)
//
// Cualquiera puede armar un link así y hacer que el teléfono lo abra, así que
// la URL de adentro tiene que ser una pantalla del panel (de un negocio o del
// superadmin), por https. Ni la API ni las rutas internas de la web: lo demás
// se ignora. La pantalla igual exige su sesión, como siempre.

import { esPantallaDelPanel, type Reglas } from './clasificar'
import { partirUrl } from './url'

export const ESQUEMA_DE_LA_APP = 'orbita'

/**
 * La URL del panel a la que apunta un link de entrada, o null si no hay que abrir nada.
 * `webSinCifrar`: la app corre contra una web por http, que es solo al probarla contra la
 * web de la computadora (ver config/entorno.ts). Ahí el panel también es http.
 */
export function urlDeEnlace(enlace: string | null | undefined, reglas: Reglas, webSinCifrar = false): string | null {
  const p = partirUrl(enlace)
  if (!p) return null

  let url: string | null = null
  if (p.esquema === ESQUEMA_DE_LA_APP && p.host === 'abrir') {
    const m = /[?&]url=([^&]*)/.exec(p.consulta)
    if (!m) return null
    try {
      url = decodeURIComponent(m[1])
    } catch {
      return null
    }
  } else if (p.esquema === 'https') {
    url = enlace!.trim()
  }

  if (!url) return null
  const destino = partirUrl(url)
  // Solo https: un link de afuera no puede hacer que la app cargue una página sin cifrar.
  // La excepción es la app de prueba contra la web local, que ya es toda http.
  const sirve = destino && (destino.esquema === 'https' || (webSinCifrar && destino.esquema === 'http'))
  if (!sirve) return null
  return esPantallaDelPanel(url, reglas) ? url : null
}
