// Lo de la API de reservas que es solo de Turnos: las membresías por mes con sus pagos y el QR del mostrador
// (apps/api/src/reservas/turnos-panel.controller.ts y turnos-mostrador-publico.controller.ts). Como cliente.ts, tiene
// las dos mitades: `panelTurnos` con la sesión del panel y `mostrador(slug)` sin sesión.
import { authedFetch } from '@/lib/auth/authClient'
import { API_BASE, json, leer, query } from './cliente'
import type { PuntosDePersona, Reserva } from './tipos'

/** "4 cortes por mes": de qué servicios (vacío = cualquiera) y cuántas veces (0 = las que quiera). */
export interface Renglon { id: string; servicios: string[]; cantidad: number }

export interface PlanMembresia {
  id: string
  nombre: string
  precio: number
  incluye: Renglon[]
  /** Qué días de la semana vale (0 = domingo). null = todos. */
  dias: number[] | null
  /** Entre qué horas empieza el turno, en minutos. null = todo el día. */
  desde: number | null
  hasta: number | null
  /** Con quiénes vale. null = con todos. */
  recursos: string[] | null
  /** Lo que no usó en el mes pasa al siguiente (uno solo: no se junta de por vida). */
  seJuntan: boolean
  /** Descuento en % en lo que el plan no cubre. */
  descuento: number
  /** Lo que además da y no pasa por la agenda. */
  beneficios: string
  /** Uno apagado no se ofrece más; quien ya lo tiene lo sigue usando. */
  activo: boolean
}


// ─── Membresías ──────────────────────────────────────────────────────────────

export type SituacionMembresia = 'SIN_PAGAR' | 'AL_DIA' | 'POR_VENCER' | 'EN_GRACIA' | 'VENCIDA' | 'PAUSADA' | 'CANCELADA'
/** Lo que lleva usado de un renglón del plan. `quedan` null: sin límite. */
export interface UsoMembresia { renglon: string; servicios: string[]; total: number; usados: number; quedan: number | null }
/** Hasta qué día corre el mes y lo usado en él. */
export interface UsoDelMes { hasta: string; renglones: UsoMembresia[] }

export interface Membresia {
  id: string
  /** La ficha: también es su clave en Clientes. */
  clienteId: string
  cliente: { nombre: string; telefono: string | null; email: string | null }
  plan: PlanMembresia
  situacion: SituacionMembresia
  /** Desde cuándo corre y el último día pago, AAAA-MM-DD. */
  desde: string | null
  hasta: string | null
  pausadaEl: string | null
  uso: UsoDelMes | null
  ultimoPago: { fecha: string; monto: number; medio: string } | null
}
export interface PagoMembresia { id: string; fecha: string; monto: number; medio: string; nota: string | null; meses: number; plan: string; desde: string; hasta: string; ultimo: boolean }
export interface MembresiaDeCliente { membresia: Membresia | null; pagos: PagoMembresia[]; puedeCobrar: boolean; puedeCambiar: boolean }
export interface IngresosMembresias { total: number; pagos: { id: string; fecha: string; monto: number; medio: string; plan: string; cliente: string }[] }
/** `clave` (la ficha) o `pedidoId` (quien la pidió desde el sitio o el mostrador). `intento`: un uuid por formulario. */
export interface PagarMembresia { clave?: string; pedidoId?: string; planId: string; meses: number; monto: number; medio: string; fecha: string; nota?: string; intento: string }

/** Vista por quien la tiene. */
export interface MiMembresia { plan: string; planId: string; precio: number; beneficios: string; descuento: number; situacion: SituacionMembresia; hasta: string | null; uso: UsoDelMes | null }
export type PlanPublico = Omit<PlanMembresia, 'activo'>

// ─── El mostrador ────────────────────────────────────────────────────────────

export type TipoPedido = 'ENTRAR' | 'CANJE' | 'LLEGADA' | 'MEMBRESIA'
export interface PedidoMostrador {
  id: string
  tipo: TipoPedido
  /** Cuatro números que ven los dos, para saber de quién es. */
  numero: string
  nombre: string
  telefono: string | null
  email: string | null
  en: string
  datos: { premio?: string; puntos?: number; servicioId?: string; servicio?: string; planId?: string; plan?: string; precio?: number; pagoMp?: number }
  cliente: { id: string; nombre: string; telefono: string | null } | null
  turnoDeHoy: { id: string; hora: number } | null
}

export interface PaginaMostrador {
  negocio: string
  /** Apagado, la página solo muestra las membresías. */
  mostrador: boolean
  puntos: boolean
  llegada: { servicios: { id: string; nombre: string }[] } | null
  resena: string | null
  membresias: { planes: PlanPublico[]; servicios: { id: string; nombre: string }[]; recursos: { id: string; nombre: string }[]; comoPagar: string; mercadoPago: boolean } | null
}
/** CODIGO: espera el código que le llegó por correo; el negocio todavía no lo ve. */
export type EstadoPedido = 'CODIGO' | 'PENDIENTE' | 'ACEPTADO' | 'RECHAZADO' | 'VENCIDO'
export interface MiPedido { token: string; tipo: TipoPedido; estado: EstadoPedido; numero: string; nombre: string; que: string | null; /** Solo cuando se identificó. */ sesion: string | null }
export interface MiMostrador { nombre: string; puntos: PuntosDePersona | null; membresia: MiMembresia | null; pedidos: MiPedido[] }
/** Con sesión no hace falta decir quién es. */
export interface QuienSoy { sesion?: string; nombre?: string; telefono?: string; email?: string }

const delPanel = async <T>(path: string, init: RequestInit = {}): Promise<T> => leer<T>(await authedFetch(`${API_BASE}/turnos${path}`, init))

export const panelTurnos = {
  membresias: () => delPanel<Membresia[]>('/membresias'),
  /** La de una persona, por su clave de Clientes. null: el negocio no las usa y nunca tuvo, o no tiene ficha. */
  membresiaDe: (clave: string) => delPanel<MembresiaDeCliente | null>(`/membresias/de${query({ clave })}`),
  /** Lo que entró por membresías entre dos fechas (AAAA-MM-DD, incluidas). */
  ingresosMembresias: (desde: string, hasta: string) => delPanel<IngresosMembresias>(`/membresias/ingresos${query({ desde, hasta })}`),
  /** Se la da sin anotar un pago todavía. */
  darMembresia: (clave: string, planId: string) => delPanel<MembresiaDeCliente | null>('/membresias', json({ clave, planId })),
  pagarMembresia: (datos: PagarMembresia) => delPanel<MembresiaDeCliente | null>('/membresias/pago', json(datos)),
  cambiarMembresia: (id: string, accion: 'pausar' | 'retomar' | 'baja') => delPanel<MembresiaDeCliente | null>(`/membresias/${id}/${accion}`, json({})),
  deshacerPago: (id: string, pagoId: string) => delPanel<MembresiaDeCliente | null>(`/membresias/${id}/pagos/${pagoId}/deshacer`, json({})),

  /** ¿Es un piloto donde se juntan comentarios? */
  comentariosActivos: () => delPanel<{ activo: boolean }>('/comentarios'),
  /** Todas las notas juntas, en un solo correo al equipo de Órbita. */
  enviarComentarios: (datos: { quien?: string; notas: { pantalla: string; texto: string }[] }) => delPanel<{ ok: true }>('/comentarios', json(datos)),

  pedidos: () => delPanel<PedidoMostrador[]>('/mostrador/pedidos'),
  responderPedido: (id: string, que: 'aceptar' | 'rechazar') => delPanel<{ ok: true }>(`/mostrador/pedidos/${id}/${que}`, json({})),
  /** Vino sin turno y ya se lo atendió: queda anotado como un turno atendido. */
  atendido: (id: string, datos: { recursoId: string; servicioId: string }) => delPanel<Reserva>(`/mostrador/pedidos/${id}/atendido`, json(datos)),
}

async function delSitio<T>(slug: string, path: string, body?: unknown): Promise<T> {
  return leer<T>(await fetch(`${API_BASE}/storefront/${encodeURIComponent(slug)}/mostrador${path}`, { cache: 'no-store', ...(body === undefined ? {} : { ...json(body), headers: { 'Content-Type': 'application/json' } }) }))
}

/** La página del QR de un negocio. Un pedido se sigue por su token; la sesión dice quién es sin volver a pedirle los datos. */
export const mostrador = (slug: string) => ({
  pagina: () => delSitio<PaginaMostrador>(slug, ''),
  /** Pide entrar: se confirma con el código del correo o con el negocio enfrente. */
  entrar: (quien: QuienSoy) => delSitio<MiPedido>(slug, '/entrar', quien),
  mio: (sesion: string) => delSitio<MiMostrador>(slug, '/mio', { sesion }),
  premio: (sesion: string, premioId: string) => delSitio<MiPedido>(slug, '/premio', { sesion, premioId }),
  llegada: (datos: QuienSoy & { servicioId?: string }) => delSitio<MiPedido>(slug, '/llegada', datos),
  membresia: (datos: QuienSoy & { planId: string }) => delSitio<MiPedido>(slug, '/membresia', datos),
  pedido: (token: string) => delSitio<MiPedido>(slug, `/pedido/${token}`),
  codigo: (token: string, codigo: string) => delSitio<MiPedido>(slug, `/pedido/${token}/codigo`, { codigo }),
  enElLocal: (token: string) => delSitio<MiPedido>(slug, `/pedido/${token}/en-el-local`, {}),
  cancelar: (token: string) => delSitio<unknown>(slug, `/pedido/${token}/cancelar`, {}),
  /** El link de Mercado Pago de una membresía pedida. */
  pagar: (token: string) => delSitio<{ url: string }>(slug, `/pedido/${token}/pagar`, {}),
  confirmarPago: (token: string, pago: string) => delSitio<MiPedido>(slug, `/pedido/${token}/pago`, { pago }),
})
