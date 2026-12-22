// ─── A dónde va cada link dentro de la app ──────────────────────────────────
//
// La app muestra el panel web de Órbita adentro de una vista web. Cada vez que
// esa vista está por cambiar de página (un link, una redirección, un
// `window.open`), esta función decide qué hacer. Es la frontera de la app: lo
// que se ve adentro tiene que ser el panel y nada más.
//
//   'vista'      Se abre adentro: el panel de un negocio, el superadmin, la
//                entrada de la app, las pantallas de cuenta (recuperar la
//                contraseña, aceptar una invitación).
//   'entrada'    No se abre: en su lugar se vuelve a la entrada de la app. Es
//                a donde manda la web cuando la sesión vence o se cierra
//                (/login), y lo que se hace con las páginas de Órbita que en la
//                app no existen: la portada, los planes, el alta.
//   'navegador'  Se abre en el navegador de la app (una hoja encima, con su
//                botón para cerrar): la tienda pública del negocio, los
//                legales, Mercado Pago, cualquier sitio de otro.
//   'sistema'    Se le pasa al teléfono: llamar, mandar un mail, WhatsApp,
//                Instagram, mapas. Abre la app que corresponda.
//   'compra'     No se abre y se avisa: es el pago del plan de Órbita. Las
//                tiendas de apps no permiten cobrar un servicio digital
//                adentro de una app por fuera de su sistema de pagos. La web ya
//                esconde esos botones dentro de la app; esto es la segunda
//                barrera, por si alguno queda.
//   'ignorar'    No se abre y no se hace nada: no es una URL que se pueda leer
//                con seguridad, o es un archivo local.
//
// Es lógica pura (sin React ni módulos nativos) para poder probar cada caso:
// ver __tests__/clasificar.test.ts.

import { esRutaDe, partirUrl, type PartesDeUrl } from './url'

export type Accion = 'vista' | 'entrada' | 'navegador' | 'sistema' | 'compra' | 'ignorar'

export interface Reglas {
  /** Host (con puerto si lo tiene) de la web de Órbita: "www.orbita.site", "localhost:3001". */
  hostDeLaWeb: string
  /** Dominio del que cuelgan los negocios: "orbita.site". Cada negocio es "<subdominio>.orbita.site". */
  dominioRaiz: string
  /** Hosts (con puerto si lo tienen) de la API. Navegar ahí se permite: son descargas y redirecciones. */
  hostsDeLaApi: readonly string[]
  /**
   * true mientras la web publicada todavía no tiene la entrada de la app (/app)
   * y se usa el login común (/login) en su lugar. Ver Armazon.tsx.
   */
  entradaDeRespaldo: boolean
}

// Rutas del dominio de Órbita que la app muestra adentro.
const RUTAS_DE_CUENTA = ['/forgot-password', '/restablecer-contrasena', '/aceptar-invitacion']
const RUTAS_DE_PANEL = ['/admin', '/panel', '/superadmin']
// Internas de la web: el BFF de sesión y los archivos de Next.
const RUTAS_INTERNAS = ['/api', '/_next']
// Texto legal: se puede leer, pero en el navegador de la app (no tiene cómo volver al panel).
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

// Mercado Pago y Mercado Libre, en cualquier país, y sus links cortos.
const ES_MERCADO_PAGO = /(^|\.)(mercadopago|mercadolibre)\.(com|cl)(\.[a-z]{2})?$|(^|\.)mpago\.(la|li)$/
// El cobro del plan de Órbita es una suscripción (preapproval) de Mercado Pago.
const PATRON_DE_SUSCRIPCION = /\/subscriptions?\/|preapproval/i

const esOSubdominioDe = (host: string, dominio: string) => host === dominio || host.endsWith(`.${dominio}`)

function hostConPuerto(p: PartesDeUrl): string {
  return p.puerto ? `${p.host}:${p.puerto}` : p.host
}

/** La ruta sin la barra del final ("/panel/" es "/panel"). */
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
    if (esRutaDe(ruta, '/app')) return 'vista'
    if (ruta === '/login') return reglas.entradaDeRespaldo ? 'vista' : 'entrada'
    if (es(RUTAS_DE_CUENTA) || es(RUTAS_DE_PANEL) || es(RUTAS_INTERNAS)) return 'vista'
    if (es(RUTAS_LEGALES)) return 'navegador'
    // En desarrollo sin subdominios la tienda vive en una ruta del mismo host.
    if (esRutaDe(ruta, '/tienda')) return 'navegador'
    // La portada, los planes, el alta: en la app no existen.
    return 'entrada'
  }

  if (lugar === 'negocio') {
    if (es(RUTAS_DE_PANEL) || es(RUTAS_INTERNAS) || es(RUTAS_DE_CUENTA)) return 'vista'
    // A donde manda el panel al cerrar la sesión: el login de clientes de la tienda.
    if (ruta === '/login') return 'entrada'
    // El resto del subdominio es la tienda pública.
    return 'navegador'
  }

  if (ES_MERCADO_PAGO.test(p.host)) {
    return PATRON_DE_SUSCRIPCION.test(p.ruta + p.consulta) ? 'compra' : 'navegador'
  }
  if (HOSTS_CON_APP.some(h => esOSubdominioDe(p.host, h)) && !PATRON_DE_AUTORIZACION.test(p.ruta)) return 'sistema'
  return 'navegador'
}

/**
 * ¿La página (o su origen) es de Órbita o de un negocio de Órbita? Es lo que se
 * le exige a quien manda un mensaje a la app. Alcanza con el origen: en Android
 * el mensaje llega con el origen de quien lo mandó, sin la ruta.
 */
export function esDeOrbita(url: string, reglas: Reglas): boolean {
  const p = partirUrl(url)
  if (!p || (p.esquema !== 'http' && p.esquema !== 'https')) return false
  const lugar = lugarDe(p, reglas)
  return lugar === 'orbita' || lugar === 'negocio'
}

/**
 * ¿Es una pantalla del panel (de un negocio o del superadmin)? Más estricto que
 * 'vista': deja afuera la API y las rutas internas. Es lo único que puede
 * abrir un link que viene de afuera de la app (enlaces.ts).
 */
export function esPantallaDelPanel(url: string, reglas: Reglas): boolean {
  const p = partirUrl(url)
  if (!p || (p.esquema !== 'http' && p.esquema !== 'https')) return false
  const lugar = lugarDe(p, reglas)
  if (lugar !== 'orbita' && lugar !== 'negocio') return false
  const ruta = rutaLimpia(p)
  return RUTAS_DE_PANEL.some(b => esRutaDe(ruta, b))
}

/**
 * ¿Es el panel de un negocio (Tienda, Turnos, Alquileres, Gimnasio…)? El
 * superadmin no: es del equipo de Órbita y no recibe los avisos de un negocio.
 * Es donde la app invita a activar las notificaciones (notificaciones/).
 */
export function esPanelDeUnNegocio(url: string, reglas: Reglas): boolean {
  if (!esPantallaDelPanel(url, reglas)) return false
  const ruta = rutaLimpia(partirUrl(url)!)
  return esRutaDe(ruta, '/admin') || esRutaDe(ruta, '/panel')
}

/**
 * ¿Es el superadmin, el panel del equipo de Órbita? Ahí la app pide la huella,
 * la cara o la clave del teléfono antes de mostrar nada (bloqueo/regla.ts). Es
 * la segunda señal: la primera es la web, que avisa de quién es la sesión.
 */
export function esDelEquipo(url: string, reglas: Reglas): boolean {
  const p = partirUrl(url)
  if (!p || (p.esquema !== 'http' && p.esquema !== 'https')) return false
  return lugarDe(p, reglas) === 'orbita' && esRutaDe(rutaLimpia(p), '/superadmin')
}

/**
 * ¿Es una página de paso? /panel solo mira el rubro del negocio y salta a su
 * panel: mientras se ve, la app deja su pantalla de carga puesta.
 */
export function esDePaso(url: string, reglas: Reglas): boolean {
  const p = partirUrl(url)
  if (!p || (p.esquema !== 'http' && p.esquema !== 'https')) return false
  const lugar = lugarDe(p, reglas)
  return (lugar === 'orbita' || lugar === 'negocio') && rutaLimpia(p) === '/panel'
}

/**
 * ¿Es a donde manda la web cuando la sesión se cierra o se vence? El /login de
 * Órbita o el de la tienda de un negocio. Ahí la app borra los avisos de la
 * cuenta que salió apenas sale, sin esperar a que la entrada termine de cargar.
 */
export function esElFinDeLaSesion(url: string, reglas: Reglas): boolean {
  const p = partirUrl(url)
  if (!p || (p.esquema !== 'http' && p.esquema !== 'https')) return false
  const lugar = lugarDe(p, reglas)
  return (lugar === 'orbita' || lugar === 'negocio') && rutaLimpia(p) === '/login'
}

/** ¿Es la entrada de la app (o el login común, mientras hace de respaldo)? */
export function esLaEntrada(url: string, reglas: Reglas): boolean {
  const p = partirUrl(url)
  if (!p || (p.esquema !== 'http' && p.esquema !== 'https')) return false
  if (lugarDe(p, reglas) !== 'orbita') return false
  const ruta = rutaLimpia(p)
  return ruta === '/app' || (reglas.entradaDeRespaldo && ruta === '/login')
}
