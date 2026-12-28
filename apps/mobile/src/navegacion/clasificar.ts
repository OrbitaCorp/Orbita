// ─── A dónde va cada link dentro de la app ──────────────────────────────────
//
// La app es del equipo de Órbita: muestra el superadmin adentro de una vista
// web. Cada vez que esa vista está por cambiar de página (un link, una
// redirección, un `window.open`), esta función decide qué hacer. Es la
// frontera de la app: lo que se ve adentro tiene que ser el superadmin y nada
// más. El panel de un negocio no se abre acá: es de los clientes y se usa en
// el navegador.
//
//   'vista'      Se abre adentro: el superadmin, la entrada de la app y
//                recuperar la contraseña.
//   'entrada'    No se abre: en su lugar se vuelve a la entrada de la app. Es
//                a donde manda la web cuando la sesión vence o se cierra
//                (/login), y lo que se hace con las páginas de Órbita que en la
//                app no existen: la portada, los planes, el alta, el panel de
//                un negocio.
//   'navegador'  Se abre en el navegador de la app (una hoja encima, con su
//                botón para cerrar): la tienda o el panel de un negocio (un
//                link de su ficha en el superadmin), los legales, cualquier
//                sitio de otro.
//   'sistema'    Se le pasa al teléfono: llamar, mandar un mail, WhatsApp,
//                Instagram, mapas. Abre la app que corresponda.
//   'ignorar'    No se abre y no se hace nada: no es una URL que se pueda leer
//                con seguridad, o es un archivo local.
//
// Es lógica pura (sin React ni módulos nativos) para poder probar cada caso:
// ver __tests__/clasificar.test.ts.

import { esRutaDe, partirUrl, type PartesDeUrl } from './url'

export type Accion = 'vista' | 'entrada' | 'navegador' | 'sistema' | 'ignorar'

export interface Reglas {
  /** Host (con puerto si lo tiene) de la web de Órbita: "www.orbita.site", "localhost:3001". */
  hostDeLaWeb: string
  /** Dominio del que cuelgan los negocios: "orbita.site". Cada negocio es "<subdominio>.orbita.site". */
  dominioRaiz: string
  /** Hosts (con puerto si lo tienen) de la API. Navegar ahí se permite: son descargas y redirecciones. */
  hostsDeLaApi: readonly string[]
}

// Rutas del dominio de Órbita que la app muestra adentro.
const RUTA_DE_ENTRADA = '/app'
export const RUTA_DEL_EQUIPO = '/superadmin'
const RUTAS_DE_CUENTA = ['/forgot-password', '/restablecer-contrasena']
// Internas de la web: el BFF de sesión y los archivos de Next.
const RUTAS_INTERNAS = ['/api', '/_next']
// Texto legal: se puede leer, pero en el navegador de la app (no tiene cómo volver al superadmin).
const RUTAS_LEGALES = ['/terminos', '/privacidad', '/cookies', '/eliminacion-de-datos']

// Subdominios del dominio raíz que no son negocios.
const SUBDOMINIOS_RESERVADOS = new Set(['www', 'api'])

// Sitios que tienen su propia app: se le pasan al teléfono, que abre la app si
// está instalada y si no, el navegador.
const HOSTS_CON_APP = [
  'wa.me', 'whatsapp.com',
  'instagram.com', 'm.me', 'fb.me', 'tiktok.com',
  'youtube.com', 'youtu.be', 't.me', 'maps.app.goo.gl', 'maps.google.com',
]
// …salvo cuando es la pantalla para conectar una cuenta (Instagram, TikTok):
// eso es un trámite web, y la app del sitio no lo sabe abrir.
const PATRON_DE_AUTORIZACION = /\/(oauth2?|authorize|authorization|auth|dialog)(\/|$)/i

const esOSubdominioDe = (host: string, dominio: string) => host === dominio || host.endsWith(`.${dominio}`)

function hostConPuerto(p: PartesDeUrl): string {
  return p.puerto ? `${p.host}:${p.puerto}` : p.host
}

/** La ruta sin la barra del final ("/superadmin/" es "/superadmin"). */
function rutaLimpia(p: PartesDeUrl): string {
  return p.ruta.length > 1 && p.ruta.endsWith('/') ? p.ruta.slice(0, -1) : p.ruta
}

type Lugar = 'orbita' | 'negocio' | 'api' | 'afuera'

/** De quién es el host: del dominio de Órbita, de un negocio, de la API o de afuera. */
export function lugarDe(p: PartesDeUrl, reglas: Reglas): Lugar {
  const completo = hostConPuerto(p)
  if (reglas.hostsDeLaApi.includes(completo)) return 'api'
  if (completo === reglas.hostDeLaWeb) return 'orbita'

  // El puerto tiene que ser el de la web: en producción ninguno; en desarrollo, el mismo.
  const puertoDeLaWeb = reglas.hostDeLaWeb.includes(':') ? reglas.hostDeLaWeb.slice(reglas.hostDeLaWeb.lastIndexOf(':') + 1) : ''
  if (p.puerto !== puertoDeLaWeb) return 'afuera'

  const raiz = reglas.dominioRaiz
  if (p.host === raiz || p.host === `www.${raiz}`) return 'orbita'
  if (!p.host.endsWith(`.${raiz}`)) return 'afuera'

  const sub = p.host.slice(0, -(raiz.length + 1))
  // "www.tienda.orbita.site" es la tienda (misma regla que lib/tenant.ts de la web).
  const primero = (sub.startsWith('www.') ? sub.slice(4) : sub).split('.')[0]
  if (!primero || SUBDOMINIOS_RESERVADOS.has(primero)) return primero === 'api' ? 'api' : 'afuera'
  return 'negocio'
}

function partirWeb(url: string): PartesDeUrl | null {
  const p = partirUrl(url)
  return p && (p.esquema === 'http' || p.esquema === 'https') ? p : null
}

export function clasificar(url: string, reglas: Reglas): Accion {
  const p = partirUrl(url)
  if (!p) return 'ignorar'

  switch (p.esquema) {
    case 'http':
    case 'https':
      break
    // Páginas en blanco y contenido que arma la propia página (vistas previas, descargas).
    case 'about':
    case 'blob':
    case 'data':
    case 'javascript':
      return 'vista'
    // Nunca se navega a un archivo del teléfono.
    case 'file':
    case 'content':
      return 'ignorar'
    // tel:, mailto:, sms:, whatsapp:, intent:, market:, geo:…
    default:
      return 'sistema'
  }

  const lugar = lugarDe(p, reglas)
  const ruta = rutaLimpia(p)
  const es = (bases: readonly string[]) => bases.some(b => esRutaDe(ruta, b))

  if (lugar === 'api') return 'vista'

  if (lugar === 'orbita') {
    if (esRutaDe(ruta, RUTA_DE_ENTRADA) || esRutaDe(ruta, RUTA_DEL_EQUIPO)) return 'vista'
    if (es(RUTAS_DE_CUENTA) || es(RUTAS_INTERNAS)) return 'vista'
    if (es(RUTAS_LEGALES)) return 'navegador'
    // En desarrollo sin subdominios la tienda vive en una ruta del mismo host.
    if (esRutaDe(ruta, '/tienda')) return 'navegador'
    // El login común, la portada, los planes, el alta, el panel de un negocio: en la app no existen.
    return 'entrada'
  }

  // Todo lo de un negocio (su tienda, su panel, su login) va afuera: la app no lo muestra.
  if (lugar === 'negocio') return 'navegador'

  if (HOSTS_CON_APP.some(h => esOSubdominioDe(p.host, h)) && !PATRON_DE_AUTORIZACION.test(p.ruta)) return 'sistema'
  return 'navegador'
}

/**
 * ¿La página (o su origen) es de Órbita? Es lo que se le exige a quien manda un
 * mensaje a la app. Alcanza con el origen: en Android el mensaje llega con el
 * origen de quien lo mandó, sin la ruta. El subdominio de un negocio no cuenta:
 * sus páginas no se abren adentro de la app.
 */
export function esDeOrbita(url: string, reglas: Reglas): boolean {
  const p = partirWeb(url)
  return !!p && lugarDe(p, reglas) === 'orbita'
}

/**
 * ¿Es el superadmin, el panel del equipo de Órbita? Es lo único que puede abrir
 * un link que viene de afuera de la app (enlaces.ts), y donde la app pide la
 * huella, la cara o la clave del teléfono antes de mostrar nada (bloqueo/regla.ts):
 * es la segunda señal, la primera es la web, que avisa que hay una sesión del equipo.
 */
export function esDelEquipo(url: string, reglas: Reglas): boolean {
  const p = partirWeb(url)
  return !!p && lugarDe(p, reglas) === 'orbita' && esRutaDe(rutaLimpia(p), RUTA_DEL_EQUIPO)
}

/** ¿Es la entrada de la app? */
export function esLaEntrada(url: string, reglas: Reglas): boolean {
  const p = partirWeb(url)
  return !!p && lugarDe(p, reglas) === 'orbita' && rutaLimpia(p) === RUTA_DE_ENTRADA
}
