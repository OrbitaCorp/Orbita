// ─── Soporte en la demostración ─────────────────────────────────────────────
//
// Las consultas de ejemplo de ./datos.ts, con la forma que devuelve la API
// (apps/api/src/support) y con lo único de la demostración que se puede
// cambiar: responder una consulta, cerrarla y reabrirla. Es lo que hace que
// Soporte se pueda probar de punta a punta sin tocar nada real.
//
// Los cambios viven en memoria, en este módulo: no hay nada guardado en el
// navegador ni en la API, así que al recargar la página todo vuelve al punto
// de partida. A diferencia de los negocios (que calculan sus fechas en cada
// pedido), acá las fechas se fijan una vez, la primera vez que se pide algo:
// una respuesta que se manda a las 10:00 tiene que seguir quedando después del
// mensaje que contesta aunque la pantalla siga abierta a la tarde.

import type {
  AdminSupportDetail, AdminSupportRow, SupportList, SupportMessageDto, SupportRequestStatus, SupportSummary,
} from '../api'
import { entero, plano } from './comun'
import { CONSULTAS_DE_EJEMPLO, EQUIPO_DE_EJEMPLO, FIRMA_DE_LA_DEMOSTRACION, OPINIONES_DEL_MANUAL } from './datos'
import { negocioDeEjemplo } from './negocios'

const MINUTO = 60_000
const DIA = 24 * 60 * MINUTO
/** Lo mismo que valida la API (AdminReplyDto). */
export const MIN_RESPUESTA = 10
export const MAX_RESPUESTA = 5000
/** Lo que se ve del último mensaje en la lista (LARGO_EXTRACTO en la API). */
const LARGO_EXTRACTO = 120

type Mensaje = Omit<SupportMessageDto, 'createdAt'> & { cuando: number }
type Consulta = Omit<AdminSupportRow, 'createdAt' | 'lastMessageAt' | 'messagesCount' | 'lastMessage'> & {
  contactPhone: string | null
  mensajes: Mensaje[]
}
type Estado = { inicio: number; consultas: Consulta[]; respuestas: number }

let estado: Estado | null = null

function alEmpezar(ahora: Date): Estado {
  const inicio = ahora.getTime()
  const consultas = CONSULTAS_DE_EJEMPLO.map((c): Consulta => {
    const negocio = c.negocio ? negocioDeEjemplo(c.negocio) : undefined
    // Por el panel y por WhatsApp escribe el propietario; por el formulario de la web, quien lo haya llenado.
    const quien = c.contacto ?? (negocio ? { nombre: negocio.propietario.nombre, email: negocio.propietario.email } : { nombre: 'Alguien del negocio', email: '' })
    return {
      id: c.id,
      number: c.numero,
      category: c.categoria,
      subject: c.asunto,
      status: c.estado,
      source: c.origen,
      hasAccount: !!negocio,
      business: negocio ? { id: negocio.id, name: negocio.nombre, subdomain: negocio.subdominio } : null,
      contact: { name: quien.nombre, email: quien.email, memberId: negocio ? `${negocio.id}-m1` : null },
      contactPhone: c.telefono ?? null,
      mensajes: c.mensajes.map((m, i): Mensaje => ({
        id: `${c.id}-m${i + 1}`,
        author: m.de === 'negocio' ? 'MEMBER' : 'ADMIN',
        authorName: m.de === 'negocio' ? quien.nombre : EQUIPO_DE_EJEMPLO[m.de].name,
        authorTitle: m.de === 'negocio' ? null : EQUIPO_DE_EJEMPLO[m.de].cargo,
        body: m.texto,
        attachments: [],
        cuando: inicio - m.hace * MINUTO,
      })),
    }
  })
  return { inicio, consultas, respuestas: 0 }
}

function soporte(ahora: Date): Estado {
  estado ??= alEmpezar(ahora)
  return estado
}

/** Solo para los tests: vuelve al punto de partida, como al recargar la página. */
export function _reiniciarSoporteDeEjemplo(): void {
  estado = null
}

// ─── Con la forma de la API ─────────────────────────────────────────────────

const iso = (ms: number): string => new Date(ms).toISOString()

function extracto(texto: string): string {
  const liso = texto.replace(/\s+/g, ' ').trim()
  return liso.length > LARGO_EXTRACTO ? `${liso.slice(0, LARGO_EXTRACTO - 1)}…` : liso
}

// Lo que sale de acá son copias: la pantalla no puede tocar por accidente lo que queda en memoria.
function fila(c: Consulta): AdminSupportRow {
  const ultimo = c.mensajes[c.mensajes.length - 1]
  return {
    id: c.id,
    number: c.number,
    category: c.category,
    subject: c.subject,
    status: c.status,
    createdAt: iso(c.mensajes[0].cuando),
    lastMessageAt: iso(ultimo.cuando),
    messagesCount: c.mensajes.length,
    source: c.source,
    hasAccount: c.hasAccount,
    business: c.business ? { ...c.business } : null,
    contact: { ...c.contact },
    lastMessage: { author: ultimo.author, excerpt: extracto(ultimo.body), createdAt: iso(ultimo.cuando) },
  }
}

function detalle(c: Consulta): AdminSupportDetail {
  return {
    ...fila(c),
    contactPhone: c.contactPhone,
    messages: c.mensajes.map(({ cuando, ...m }) => ({ ...m, attachments: [...m.attachments], createdAt: iso(cuando) })),
  }
}

// Las que esperan al equipo primero y, dentro de cada estado, la de actividad más reciente arriba.
const ORDEN: Record<SupportRequestStatus, number> = { OPEN: 0, ANSWERED: 1, CLOSED: 2 }

/** GET /platform/support: con los filtros de la pantalla (estado, categoría, con o sin cuenta, buscador) y su paginación. */
export function listaDeConsultas(q: URLSearchParams, ahora: Date): SupportList {
  const { consultas } = soporte(ahora)
  const estadoPedido = q.get('status')
  const categoria = q.get('category')
  const negocio = q.get('businessId')
  const cuenta = q.get('account')
  const buscado = plano(q.get('q') ?? '').trim()

  const filtradas = consultas
    .filter((c) => !estadoPedido || c.status === estadoPedido)
    .filter((c) => !categoria || c.category === categoria)
    .filter((c) => !negocio || c.business?.id === negocio)
    .filter((c) => !cuenta || c.hasAccount === (cuenta === 'with'))
    .filter((c) => !buscado || buscado === `#${c.number}` || [c.subject, c.business?.name ?? '', c.contact.name, c.contact.email].some((campo) => plano(campo).includes(buscado)))
    .map(fila)
    .sort((a, b) => ORDEN[a.status] - ORDEN[b.status] || b.lastMessageAt.localeCompare(a.lastMessageAt))

  const page = entero(q.get('page'), 1, 10_000)
  const limit = entero(q.get('limit'), 20, 100)
  return {
    data: filtradas.slice((page - 1) * limit, page * limit),
    total: filtradas.length,
    page,
    limit,
    // Las abiertas de todo Soporte, no las de esta búsqueda: es lo que le toca al equipo.
    openCount: consultas.filter((c) => c.status === 'OPEN').length,
  }
}

/** GET /platform/support/summary: los tres conteos y lo que opinan los negocios del manual. */
export function resumenDeSoporte(ahora: Date): SupportSummary {
  const { consultas, inicio } = soporte(ahora)
  const cuantas = (s: SupportRequestStatus) => consultas.filter((c) => c.status === s).length
  return {
    open: cuantas('OPEN'),
    answered: cuantas('ANSWERED'),
    closed: cuantas('CLOSED'),
    manual: OPINIONES_DEL_MANUAL.map((o) => ({
      chapterId: o.capitulo,
      helpful: o.util,
      notHelpful: o.noUtil,
      comments: o.comentarios.map((k) => ({
        businessName: negocioDeEjemplo(k.negocio)?.nombre ?? 'Un negocio',
        comment: k.texto,
        helpful: k.util,
        createdAt: iso(inicio - k.hace * DIA),
      })),
    })),
  }
}

/** GET /platform/support/:id. null = no existe. */
export function consultaDeEjemplo(id: string, ahora: Date): AdminSupportDetail | null {
  const c = soporte(ahora).consultas.find((x) => x.id === id)
  return c ? detalle(c) : null
}

/**
 * POST /platform/support/:id/reply. Como en la API: el mensaje queda en el hilo
 * y la consulta pasa a «Respondida» (también si estaba cerrada). Acá no sale
 * ningún mail: no hay a quién.
 */
export function responderConsulta(id: string, mensaje: string, ahora: Date): AdminSupportDetail | null {
  const s = soporte(ahora)
  const c = s.consultas.find((x) => x.id === id)
  if (!c) return null
  s.respuestas += 1
  c.mensajes.push({
    id: `${c.id}-respuesta-${s.respuestas}`,
    author: 'ADMIN',
    authorName: FIRMA_DE_LA_DEMOSTRACION,
    authorTitle: null,
    body: mensaje,
    attachments: [],
    // Nunca antes que el mensaje que contesta, aunque el reloj del teléfono atrase.
    cuando: Math.max(ahora.getTime(), c.mensajes[c.mensajes.length - 1].cuando + 1),
  })
  c.status = 'ANSWERED'
  return detalle(c)
}

/** PUT /platform/support/:id/status: cerrar o reabrir. «Respondida» no se elige a mano: la pone responder. */
export function cambiarEstadoDeConsulta(id: string, nuevo: 'OPEN' | 'CLOSED', ahora: Date): AdminSupportDetail | null {
  const c = soporte(ahora).consultas.find((x) => x.id === id)
  if (!c) return null
  c.status = nuevo
  return detalle(c)
}
