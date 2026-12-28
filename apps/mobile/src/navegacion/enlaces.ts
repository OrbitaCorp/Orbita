// ─── Links que abren la app en una pantalla ─────────────────────────────────
//
// La app se puede abrir desde afuera apuntando a una pantalla del superadmin
// (un link que alguien del equipo le pasa a otro). Dos formas:
//
//   orbita://abrir?url=<la URL del superadmin, codificada>
//   https://www.orbita.site/superadmin/...   (cuando estén los links universales, ver README)
//
// Cualquiera puede armar un link así y hacer que el teléfono lo abra, así que
// la URL de adentro tiene que ser una pantalla del superadmin, por https. Ni la
// API ni las rutas internas de la web ni el panel de un negocio: lo demás se
// ignora. La pantalla igual exige su sesión y el bloqueo del teléfono, como siempre.

import { esDelEquipo, esLaEntrada, RUTA_DEL_EQUIPO, type Reglas } from './clasificar'
import { origenDe, partirUrl } from './url'

export const ESQUEMA_DE_LA_APP = 'orbita'

/**
 * La URL del superadmin a la que apunta un link de entrada, o null si no hay que abrir nada.
 * `webSinCifrar`: la app corre contra una web por http, que es solo al probarla contra la
 * web de la computadora (ver config/entorno.ts). Ahí el superadmin también es http.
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
  return esDelEquipo(url, reglas) ? url : null
}

/**
 * La pantalla del superadmin a la que lleva la entrada de la app (`/app`, o
 * `/app?ir=<pantalla>` si viene de una notificación), para abrirla sin pasar por
 * ella cuando la sesión ya está hecha. La entrada es una página más: se carga,
 * pregunta por la sesión y recién ahí carga el superadmin, que vuelve a
 * preguntar. Eran unos dos segundos y medio en cada apertura (28/12/2026).
 */
export function sinPasarPorLaEntrada(url: string, reglas: Reglas): string {
  if (!esLaEntrada(url, reglas)) return url
  const origen = origenDe(url)
  const inicio = `${origen}${RUTA_DEL_EQUIPO}`
  const m = /[?&]ir=([^&#]*)/.exec(url)
  if (!m) return inicio
  try {
    const pantalla = `${origen}${decodeURIComponent(m[1])}`
    return esDelEquipo(pantalla, reglas) && !pantalla.includes('..') ? pantalla : inicio
  } catch {
    return inicio
  }
}
