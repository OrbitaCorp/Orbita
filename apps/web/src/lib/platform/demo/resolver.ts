// ─── Quién contesta cada pedido en la demostración ──────────────────────────
//
// Con el modo demostración activo (./modo.ts), el cliente de plataforma
// (lib/platform/api.ts) no sale a la red: le pasa el método y la ruta a
// `resolverDemo` y devuelve lo que salga de acá. Las reglas son tres:
//
//   - Leer (GET) lo que muestran Resumen, Negocios, la ficha de un negocio,
//     Soporte y «Notificaciones» se contesta con los datos de ejemplo. Un GET
//     de cualquier otra ruta da 404: las pantallas ya saben mostrar "no se
//     pudo cargar", y es mejor eso que inventar una respuesta con la forma
//     equivocada.
//   - Cambiar algo (POST, PUT, PATCH, DELETE) da 403 con un mensaje que se
//     puede leer, salvo responder, cerrar y reabrir una consulta de Soporte
//     (./soporte.ts) y elegir qué notificaciones llegan (./avisos.ts), que
//     funcionan en memoria.
//   - Nada se guarda: al recargar la página todo vuelve al punto de partida.
//
// No tira errores: devuelve `ok: false` con el código y el mensaje, y el
// cliente arma el PlatformApiError de siempre. Así este directorio no importa
// nada de lib/platform/api.ts más que tipos.
//
// Una ruta nueva en una de esas pantallas se suma a RUTAS. Las pruebas avisan:
// __tests__/cliente.test.ts lee qué piden esas pantallas y falla si aparece un
// pedido que acá no tiene respuesta.

import { avisosDeEjemplo, elegirAvisoDeEjemplo, misAvisosDeEjemplo } from './avisos'
import {
  diasPedidos, fichaDeNegocio, googleDeNegocio, listaDeNegocios, productosDeNegocio, resenasDeNegocio, resumenDePlataforma,
  serieDeAltas, serieDeIngresos, serieDeNegocio, suscripciones,
} from './negocios'
import {
  MAX_RESPUESTA, MIN_RESPUESTA, cambiarEstadoDeConsulta, consultaDeEjemplo, listaDeConsultas, resumenDeSoporte, responderConsulta,
} from './soporte'

export type MetodoDemo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
export type RespuestaDemo = { ok: true; datos: unknown } | { ok: false; status: number; mensaje: string }

export const NO_SE_CAMBIA_EN_LA_DEMO = 'Esto no se puede cambiar en la demostración.'
export const NO_ESTA_EN_LA_DEMO = 'Esto no está en la demostración.'
const SIN_LINK_DE_PAGO = 'En la demostración no se generan links de pago.'

/**
 * Lo único que la cuenta de demostración le pide de verdad a la API: cambiar su
 * contraseña temporal por una propia. Sin eso no podría salir de la pantalla
 * «Elegí tu contraseña» (la API se lo permite solo mientras tiene la temporal).
 */
export const SIEMPRE_A_LA_API = '/platform/me/change-password'

type Pedido = { ids: string[]; q: URLSearchParams; cuerpo: unknown; ahora: Date }
type Ruta = { metodo: MetodoDemo; patron: string; responder: (p: Pedido) => RespuestaDemo }

const dato = (datos: unknown): RespuestaDemo => ({ ok: true, datos })
const error = (status: number, mensaje: string): RespuestaDemo => ({ ok: false, status, mensaje })
/** null = eso no existe en la demostración: un negocio o una consulta que no es de ejemplo. */
const oNoExiste = (datos: unknown | null, mensaje: string): RespuestaDemo => (datos === null ? error(404, mensaje) : dato(datos))

const SIN_NEGOCIO = 'Negocio no encontrado'
const SIN_CONSULTA = 'Consulta no encontrada'

// Las rutas van sin el `/platform/` del comienzo. `:id` es un tramo cualquiera.
// El orden importa donde dos patrones tienen el mismo largo: `support/summary`
// va antes que `support/:id`, igual que en el controlador de la API.
const RUTAS: Ruta[] = [
  // ── Resumen ──
  { metodo: 'GET', patron: 'overview', responder: (p) => dato(resumenDePlataforma(p.ahora)) },
  { metodo: 'GET', patron: 'growth-series', responder: (p) => dato(serieDeAltas(diasPedidos(p.q), p.ahora)) },
  { metodo: 'GET', patron: 'revenue-series', responder: (p) => dato(serieDeIngresos(diasPedidos(p.q), p.ahora)) },
  { metodo: 'GET', patron: 'subscriptions', responder: (p) => dato(suscripciones(p.ahora)) },

  // ── Negocios y la ficha de cada uno ──
  { metodo: 'GET', patron: 'businesses', responder: (p) => dato(listaDeNegocios(p.q, p.ahora)) },
  { metodo: 'GET', patron: 'businesses/:id', responder: (p) => oNoExiste(fichaDeNegocio(p.ids[0], p.ahora), SIN_NEGOCIO) },
  { metodo: 'GET', patron: 'businesses/:id/series', responder: (p) => oNoExiste(serieDeNegocio(p.ids[0], diasPedidos(p.q), p.ahora), SIN_NEGOCIO) },
  { metodo: 'GET', patron: 'businesses/:id/products', responder: (p) => oNoExiste(productosDeNegocio(p.ids[0]), SIN_NEGOCIO) },
  { metodo: 'GET', patron: 'businesses/:id/reviews', responder: (p) => oNoExiste(resenasDeNegocio(p.ids[0], p.ahora), SIN_NEGOCIO) },
  { metodo: 'GET', patron: 'businesses/:id/search-console', responder: (p) => oNoExiste(googleDeNegocio(p.ids[0], p.ahora), SIN_NEGOCIO) },
  // Es un GET, pero arma un link para cobrarle a un negocio: en la demostración no hay a quién.
  { metodo: 'GET', patron: 'subscriptions/:id/link-de-pago', responder: () => error(403, SIN_LINK_DE_PAGO) },

  // ── Soporte ──
  { metodo: 'GET', patron: 'support', responder: (p) => dato(listaDeConsultas(p.q, p.ahora)) },
  { metodo: 'GET', patron: 'support/summary', responder: (p) => dato(resumenDeSoporte(p.ahora)) },
  { metodo: 'GET', patron: 'support/:id', responder: (p) => oNoExiste(consultaDeEjemplo(p.ids[0], p.ahora), SIN_CONSULTA) },
  {
    metodo: 'POST',
    patron: 'support/:id/reply',
    responder: (p) => {
      const crudo = (p.cuerpo as { message?: unknown } | null | undefined)?.message
      const mensaje = typeof crudo === 'string' ? crudo.trim() : ''
      if (mensaje.length < MIN_RESPUESTA || mensaje.length > MAX_RESPUESTA) {
        return error(400, `La respuesta tiene que tener entre ${MIN_RESPUESTA} y ${MAX_RESPUESTA} caracteres.`)
      }
      return oNoExiste(responderConsulta(p.ids[0], mensaje, p.ahora), SIN_CONSULTA)
    },
  },
  {
    metodo: 'PUT',
    patron: 'support/:id/status',
    responder: (p) => {
      const nuevo = (p.cuerpo as { status?: unknown } | null | undefined)?.status
      if (nuevo !== 'OPEN' && nuevo !== 'CLOSED') return error(400, 'Una consulta se puede cerrar o reabrir, nada más.')
      return oNoExiste(cambiarEstadoDeConsulta(p.ids[0], nuevo, p.ahora), SIN_CONSULTA)
    },
  },

  // ── «Notificaciones», al pie del menú ──
  { metodo: 'GET', patron: 'me/avisos', responder: () => dato(misAvisosDeEjemplo()) },
  { metodo: 'GET', patron: 'me/avisos/recibidos', responder: (p) => dato(avisosDeEjemplo(p.ahora)) },
  {
    metodo: 'PUT',
    patron: 'me/avisos',
    responder: (p) => {
      const { tipo, recibe } = (p.cuerpo ?? {}) as { tipo?: unknown; recibe?: unknown }
      const elegido = elegirAvisoDeEjemplo(tipo, recibe)
      return elegido ? dato(elegido) : error(400, 'Ese aviso no le corresponde a tu cuenta')
    },
  },
]

/** Lo que la demostración contesta, como «MÉTODO /platform/ruta». Para las pruebas y para quien quiera ver la lista de un vistazo. */
export const RUTAS_DE_LA_DEMO: string[] = RUTAS.map((r) => `${r.metodo} /platform/${r.patron}`)

/** Los tramos de una ruta de /platform, sin ese comienzo. null si no es de /platform o viene mal escrita. */
function tramosDe(camino: string): string[] | null {
  const tramos = camino.split('/').filter(Boolean)
  if (tramos[0] !== 'platform') return null
  try {
    return tramos.slice(1).map(decodeURIComponent)
  } catch {
    return null
  }
}

/** Los `:id` de la ruta si calza con el patrón; null si no. */
function calza(patron: string, tramos: string[]): string[] | null {
  const esperados = patron.split('/')
  if (esperados.length !== tramos.length) return null
  const ids: string[] = []
  for (let i = 0; i < esperados.length; i++) {
    if (esperados[i].startsWith(':')) ids.push(tramos[i])
    else if (esperados[i] !== tramos[i]) return null
  }
  return ids
}

/**
 * Contesta un pedido del superadmin con los datos de ejemplo.
 * `ruta` es la misma que iría a la API, con su `?consulta` (por ejemplo
 * `/platform/businesses?tipo=reales&limit=50`). `ahora` se inyecta en las pruebas.
 */
export function resolverDemo(metodo: MetodoDemo, ruta: string, cuerpo?: unknown, ahora: Date = new Date()): RespuestaDemo {
  const corte = ruta.indexOf('?')
  const tramos = tramosDe(corte === -1 ? ruta : ruta.slice(0, corte))
  if (tramos) {
    const q = new URLSearchParams(corte === -1 ? '' : ruta.slice(corte + 1))
    for (const r of RUTAS) {
      if (r.metodo !== metodo) continue
      const ids = calza(r.patron, tramos)
      if (ids) return r.responder({ ids, q, cuerpo, ahora })
    }
  }
  return metodo === 'GET' ? error(404, NO_ESTA_EN_LA_DEMO) : error(403, NO_SE_CAMBIA_EN_LA_DEMO)
}
