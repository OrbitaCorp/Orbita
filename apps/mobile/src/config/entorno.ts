// ─── Contra qué web corre la app ────────────────────────────────────────────
//
// La app no tiene pantallas propias del negocio: muestra el panel web. Lo
// único que necesita saber es dónde está esa web. Sale de tres variables que
// Expo resuelve al empaquetar (las EXPO_PUBLIC_* quedan escritas en el código
// de la app: no van secretos acá):
//
//   EXPO_PUBLIC_ORBITA_WEB      Origen de la web. Por defecto, producción.
//                               Staging: https://caudaliguazu.com.ar
//                               Local:   http://localhost:3001 (con `adb reverse`, ver README)
//   EXPO_PUBLIC_ORBITA_DOMINIO  Dominio del que cuelgan los negocios, si no es
//                               el de la web sin "www." (casi nunca hace falta).
//   EXPO_PUBLIC_ORBITA_API      Orígenes de la API separados por coma, si la
//                               API no está en "api.<dominio>" (staging: el
//                               *.run.app de Cloud Run; local: http://localhost:3000).
//   EXPO_PUBLIC_ORBITA_DEPURAR  "1" deja inspeccionar la página desde la
//                               computadora (chrome://inspect) en una app ya
//                               compilada. Contra producción no hace nada.
//   EXPO_PUBLIC_ORBITA_PUSH_PRUEBA  Solo para probar en una computadora: dónde
//                               está el servidor que hace de Expo (README,
//                               § Probar las notificaciones). La app usa un
//                               token de prueba y muestra lo que ese servidor
//                               recibió de la API. Contra una web con https
//                               (staging, producción) no hace nada.
//
// Los perfiles de `eas.json` las definen para cada tipo de build; en
// desarrollo van en `.env.local` (ver .env.example).

import { partirUrl } from '../navegacion/url'
import type { Reglas } from '../navegacion/clasificar'

export const WEB_DE_PRODUCCION = 'https://www.orbita.site'

// La entrada de la app en la web (apps/web/src/pages/app/index.tsx) y el
// login común, que hace de respaldo mientras la web publicada no tenga la primera.
const RUTA_DE_ENTRADA = '/app'
const RUTA_DE_RESPALDO = '/login'

export interface Entorno {
  /** "https://www.orbita.site" */
  origenDeLaWeb: string
  urlDeEntrada: string
  urlDeRespaldo: string
  /** Las reglas de navegación, sin el dato de si se está usando el respaldo (eso lo sabe el armazón). */
  reglas: Omit<Reglas, 'entradaDeRespaldo'>
  /** true si la web va por http (desarrollo local). */
  sinCifrar: boolean
  /** true si la página se puede inspeccionar desde la computadora en una app compilada. Nunca contra producción. */
  depurable: boolean
  /** El servidor que hace de Expo al probar en una computadora. Solo con la web por http; si no, null. */
  pushDePrueba: string | null
}

function origen(url: string | undefined): { origen: string; host: string; hostConPuerto: string; esquema: string } | null {
  const p = partirUrl(url?.trim())
  if (!p || !p.host || (p.esquema !== 'http' && p.esquema !== 'https')) return null
  const hostConPuerto = p.puerto ? `${p.host}:${p.puerto}` : p.host
  return { origen: `${p.esquema}://${hostConPuerto}`, host: p.host, hostConPuerto, esquema: p.esquema }
}

export function armarEntorno(variables: { web?: string; dominio?: string; api?: string; depurar?: string; pushDePrueba?: string }): Entorno {
  // Una variable mal escrita no puede dejar la app apuntando a cualquier lado: se cae a producción.
  const web = origen(variables.web) ?? origen(WEB_DE_PRODUCCION)!

  const dominio = variables.dominio?.trim().toLowerCase().replace(/^\.+|\.+$/g, '')
  const dominioRaiz = dominio && /^[a-z0-9.-]+$/.test(dominio) ? dominio : web.host.replace(/^www\./, '')

  const hostsDeLaApi = (variables.api ?? '')
    .split(',')
    .map(o => origen(o)?.hostConPuerto)
    .filter((h): h is string => !!h)

  return {
    origenDeLaWeb: web.origen,
    urlDeEntrada: `${web.origen}${RUTA_DE_ENTRADA}`,
    urlDeRespaldo: `${web.origen}${RUTA_DE_RESPALDO}`,
    reglas: { hostDeLaWeb: web.hostConPuerto, dominioRaiz, hostsDeLaApi },
    sinCifrar: web.esquema === 'http',
    // Quien inspecciona la página ve todo lo que hay en ella, también la sesión:
    // en la app que usa la gente contra producción, nunca.
    depurable: variables.depurar?.trim() === '1' && web.origen !== WEB_DE_PRODUCCION,
    // Una app que sale a las tiendas va por https: ahí esto no existe.
    pushDePrueba: web.esquema === 'http' ? origen(variables.pushDePrueba)?.origen ?? null : null,
  }
}

export const ENTORNO: Entorno = armarEntorno({
  web: process.env.EXPO_PUBLIC_ORBITA_WEB,
  dominio: process.env.EXPO_PUBLIC_ORBITA_DOMINIO,
  api: process.env.EXPO_PUBLIC_ORBITA_API,
  depurar: process.env.EXPO_PUBLIC_ORBITA_DEPURAR,
  pushDePrueba: process.env.EXPO_PUBLIC_ORBITA_PUSH_PRUEBA,
})
