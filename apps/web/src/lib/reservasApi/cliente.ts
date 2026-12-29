// El cliente de la API de reservas (apps/api/src/reservas), para los tres
// módulos. Dos mitades:
//
// - `panel`: las rutas del panel (/reservas/...), con la sesión del panel
//   (authedFetch: token, X-Business-Slug y renovación), igual que lib/api.ts.
// - `sitio(slug)`: las rutas públicas del sitio del negocio
//   (/storefront/:slug/reservas/...), sin sesión. Lo único que identifica una
//   reserva es el token del enlace personal.
//
// Los errores salen como ReservasApiError con el `message` de la API, que ya
// viene en castellano y listo para mostrar: "Ese horario se acaba de ocupar.
// Elegí otro." es un 409; "Hay que reservar con al menos 1 hora de
// anticipación." es un 400. Ver apps/api/src/reservas/README.md.
import { authedFetch } from '@/lib/auth/authClient'
import { mensajeDeError } from '@/lib/api'
import type { MovimientoReservas,
  AnotadaEnEspera, AnotarseEnEspera, Bloqueo, CalendarioExterno, CambioDeEstado, Cancelar, ClienteReservas, ConectarCalendario, Config, ConfigPublica, Confirmar, CrearBloqueo, CrearDesdePanel,
  DisponibilidadDia, DisponibilidadRango, Espera, FiltroAgenda, GuardarConfig, GuardarRecurso, GuardarServicio, Historial, MiEspera,
  MiReserva, MisReservas, Modulo, Noches, Pago, Paginado, ParaVolver, PuntosDeCliente, PuntosDePersona, Recurso, Reprogramar, Reserva, ReservaConToken, Reservar, Resumen, Retener, SenaAlCancelar,
  Servicio, Tarjeta,
} from './tipos'

export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'

export class ReservasApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
  /** El lugar se ocupó o la reserva cambió: hay que volver a mirar. */
  get esConflicto() { return this.status === 409 }
}

/**
 * Un uuid por intento de reserva: se manda como `clave` y, si hay que
 * reintentar, se repite el mismo. `crypto.randomUUID` solo existe en un
 * contexto seguro (https o localhost): en un subdominio por http, como
 * <slug>.orbita.local en desarrollo, se arma el v4 con getRandomValues.
 */
export function claveDeIntento(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** Arma el query string sin los valores vacíos; las listas van separadas por coma. */
export function query(params: object): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params as Record<string, unknown>)) {
    if (v === undefined || v === null || v === '') continue
    q.set(k, Array.isArray(v) ? v.join(',') : String(v))
  }
  const s = q.toString()
  return s ? `?${s}` : ''
}

export async function leer<T>(res: Response): Promise<T> {
  const esJson = res.headers.get('content-type')?.includes('application/json')
  const body = esJson ? await res.json().catch(() => null) : null
  if (!res.ok) throw new ReservasApiError(res.status, mensajeDeError(res.status, body))
  return body as T
}

/** Los datos de alguien de Clientes. */
export interface DatosDeFicha { nombre: string; telefono?: string; email?: string }

/** Lo que devuelve cancelar: la reserva, con `sena` diciendo qué pasó con la seña (pisa el monto). */
export type Cancelada = Omit<Reserva, 'sena'> & { sena: SenaAlCancelar }

export const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

async function delPanel<T>(path: string, init: RequestInit = {}): Promise<T> {
  return leer<T>(await authedFetch(`${API_BASE}/reservas${path}`, init))
}

async function delSitio<T>(slug: string, path: string, init: RequestInit = {}): Promise<T> {
  const headers = { 'Content-Type': 'application/json', ...(init.headers as Record<string, string> | undefined) }
  return leer<T>(await fetch(`${API_BASE}/storefront/${encodeURIComponent(slug)}/reservas${path}`, { ...init, headers }))
}

/**
 * El sitio con la sesión del cliente. Solo para las rutas que la exigen: sin
 * sesión contestan 401, y así un acceso vencido se renueva y se reintenta.
 */
async function delCliente<T>(slug: string, path: string, init: RequestInit = {}): Promise<T> {
  return leer<T>(await authedFetch(`${API_BASE}/storefront/${encodeURIComponent(slug)}/reservas${path}`, init))
}

// ─── Panel ───────────────────────────────────────────────────────────────────

export const panel = {
  config: (modulo: Modulo) => delPanel<Config | null>(`/config${query({ modulo })}`),
  guardarConfig: (datos: GuardarConfig) => delPanel<Config>('/config', { method: 'PUT', body: JSON.stringify(datos) }),

  recursos: (modulo: Modulo, inactivos = false) => delPanel<Recurso[]>(`/recursos${query({ modulo, inactivos: inactivos || undefined })}`),
  crearRecurso: (datos: GuardarRecurso) => delPanel<Recurso>('/recursos', json(datos)),
  /**
   * En una clase con lugares tomados por delante la API responde 400 (con la fecha) si el cupo baja de lo ya tomado o si se
   * le saca o se le mueve una sesión que tiene reservas. El panel puede avisarlo antes, pero la que decide es la API.
   */
  editarRecurso: (id: string, datos: GuardarRecurso) => delPanel<Recurso>(`/recursos/${id}`, { method: 'PUT', body: JSON.stringify(datos) }),
  /** Con reservas por delante, 400: hay que moverlas o cancelarlas antes. */
  borrarRecurso: (id: string) => delPanel<{ ok: true }>(`/recursos/${id}`, { method: 'DELETE' }),

  servicios: (modulo: Modulo, inactivos = false) => delPanel<Servicio[]>(`/servicios${query({ modulo, inactivos: inactivos || undefined })}`),
  crearServicio: (datos: GuardarServicio) => delPanel<Servicio>('/servicios', json(datos)),
  editarServicio: (id: string, datos: GuardarServicio) => delPanel<Servicio>(`/servicios/${id}`, { method: 'PUT', body: JSON.stringify(datos) }),
  borrarServicio: (id: string) => delPanel<{ ok: true }>(`/servicios/${id}`, { method: 'DELETE' }),

  bloqueos: (modulo: Modulo, desde?: string, hasta?: string) => delPanel<Bloqueo[]>(`/bloqueos${query({ modulo, desde, hasta })}`),
  /** Devuelve cuántas reservas activas quedaron adentro: no las cancela, el panel avisa. */
  crearBloqueo: (datos: CrearBloqueo) => delPanel<{ id: string; inicio: string; fin: string; afectadas: number }>('/bloqueos', json(datos)),
  borrarBloqueo: (id: string) => delPanel<{ ok: true }>(`/bloqueos/${id}`, { method: 'DELETE' }),

  /** Gastos y adelantos de Turnos: devuelve solo lo que esa cuenta puede ver. */
  movimientos: (modulo: Modulo, desde: string, hasta: string) => delPanel<MovimientoReservas[]>(`/movimientos${query({ modulo, desde, hasta })}`),
  crearMovimiento: (datos: Omit<MovimientoReservas, 'id' | 'personaId'> & { modulo: Modulo; personaId?: string }) => delPanel<MovimientoReservas>('/movimientos', json(datos)),
  borrarMovimiento: (modulo: Modulo, id: string) => delPanel<{ ok: true }>(`/movimientos/${id}${query({ modulo })}`, { method: 'DELETE' }),

  calendarios: (modulo: Modulo) => delPanel<CalendarioExterno[]>(`/calendarios${query({ modulo })}`),
  /** Lo conecta y lo baja en el momento: la respuesta ya trae si el enlace sirvió (`ultimoError`). */
  conectarCalendario: (datos: ConectarCalendario) => delPanel<CalendarioExterno>('/calendarios', json(datos)),
  /** Se lleva sus bloqueos: devuelve cuántos eran. */
  desconectarCalendario: (id: string) => delPanel<{ ok: true; bloqueos: number }>(`/calendarios/${id}`, { method: 'DELETE' }),
  sincronizarCalendario: (id: string) => delPanel<CalendarioExterno>(`/calendarios/${id}/sincronizar`, json({})),

  disponibilidad: (p: { modulo: Modulo; recursoId: string; fecha: string; servicioId?: string; duracionMinutos?: number; salvo?: string }) =>
    delPanel<DisponibilidadDia>(`/disponibilidad${query(p)}`),
  disponibilidadRango: (p: { modulo: Modulo; recursoId: string; desde: string; hasta: string; servicioId?: string; duracionMinutos?: number }) =>
    delPanel<DisponibilidadRango>(`/disponibilidad/rango${query(p)}`),
  noches: (p: { modulo: Modulo; recursoId: string; desde: string; hasta: string }) => delPanel<Noches>(`/disponibilidad/noches${query(p)}`),

  agenda: (f: FiltroAgenda = {}) => delPanel<Paginado<Reserva>>(query(f)),
  detalle: (id: string) => delPanel<Reserva & { historial: Historial[] }>(`/${id}`),
  resumen: (modulo: Modulo, desde: string, hasta: string) => delPanel<Resumen>(`/resumen${query({ modulo, desde, hasta })}`),
  /** Quienes reservaron, con todo su historial; y lo que reservó una de esas personas, de lo más nuevo a lo más viejo. */
  clientes: (modulo: Modulo) => delPanel<ClienteReservas[]>(`/clientes${query({ modulo })}`),
  /** Turnos: alguien nuevo en la lista, sin turno. Si ya estaba, 409 con su nombre. */
  crearCliente: (datos: DatosDeFicha) => delPanel<ClienteReservas>('/clientes', json(datos)),
  /** Turnos: corrige sus datos, también en sus turnos. La clave que vuelve puede ser otra: quien no tenía ficha la estrena. */
  editarCliente: (datos: DatosDeFicha & { clave: string }) => delPanel<{ clave: string }>('/clientes', { method: 'PUT', body: JSON.stringify(datos) }),
  /** Turnos: une la ficha `clave` a `a`; sin `a`, la separa. */
  unirClientes: (datos: { clave: string; a?: string; nombre?: string; telefono?: string }) =>
    delPanel<{ unidos: Record<string, { a: string; nombre: string; telefono: string | null }> }>('/clientes/unidos', { method: 'PUT', body: JSON.stringify(datos) }),
  /** Avanzado de Turnos: la tarjeta de fidelidad de cada cliente (por su ficha) y a quiénes les toca volver. */
  tarjetas: () => delPanel<Record<string, Tarjeta>>('/avanzado/tarjetas'),
  paraVolver: () => delPanel<ParaVolver[]>('/avanzado/volver'),
  /** Los puntos de un cliente (por su clave de Clientes). null si el negocio no los usa o si no tiene ficha. */
  puntos: (clave: string) => delPanel<PuntosDeCliente | null>(`/puntos${query({ clave })}`),
  /** `puntos` es lo que costaba el premio en la pantalla: si cambió, 409. Repetir el mismo `intento` no canjea dos veces. */
  canjearPuntos: (datos: { clave: string; premioId: string; puntos: number; intento: string }) => delPanel<PuntosDePersona>('/puntos/canje', json(datos)),
  /** Suma (o resta, en negativo) a mano, con el motivo. */
  ajustarPuntos: (datos: { clave: string; puntos: number; motivo: string; intento: string }) => delPanel<PuntosDePersona>('/puntos/ajuste', json(datos)),
  historialCliente: (modulo: Modulo, clave: string) => delPanel<Reserva[]>(`/clientes/historial${query({ modulo, clave })}`),
  crear: (datos: CrearDesdePanel) => delPanel<Reserva>('', json(datos)),
  confirmar: (id: string, datos: CambioDeEstado = {}) => delPanel<Reserva>(`/${id}/confirmar`, json(datos)),
  completar: (id: string, datos: CambioDeEstado = {}) => delPanel<Reserva>(`/${id}/completar`, json(datos)),
  ausente: (id: string, datos: CambioDeEstado = {}) => delPanel<Reserva>(`/${id}/ausente`, json(datos)),
  cancelar: (id: string, datos: Cancelar = {}) => delPanel<Cancelada & { promovida: Reserva | null }>(`/${id}/cancelar`, json(datos)),
  reprogramar: (id: string, datos: Reprogramar) => delPanel<Reserva>(`/${id}/reprogramar`, json(datos)),
  /** Turnos: el mismo turno con otro servicio. El precio y la duración los pone la API. */
  cambiarServicio: (id: string, servicioId: string) => delPanel<Reserva>(`/${id}/servicio`, json({ servicioId })),
  pago: (id: string, datos: Pago) => delPanel<Reserva>(`/${id}/pago`, json(datos)),
  /** Turnos: saca un cobro que cargó el negocio (`pagoId`: su renglón del historial). */
  anularPago: (id: string, pagoId: string) => delPanel<Reserva>(`/${id}/pago/anular`, json({ pagoId })),
  /** Turnos: un descuento o un recargo para ese turno. Exige reservas.config. */
  precio: (id: string, precio: number) => delPanel<Reserva>(`/${id}/precio`, json({ precio })),
  /** Turnos: un «Atendido» o un «Ausente» marcado por error vuelve a estar confirmado. */
  reabrir: (id: string) => delPanel<Reserva>(`/${id}/reabrir`, json({})),
  /** Turnos: la dirección del enlace personal de ese turno, en el sitio del negocio. */
  enlace: (id: string) => delPanel<{ ruta: string }>(`/${id}/enlace`),
  nota: (id: string, notaInterna: string | null) => delPanel<Reserva>(`/${id}/nota`, { method: 'PATCH', body: JSON.stringify({ notaInterna }) }),

  /** Quiénes esperan. Con `fecha`, los de ese día; sin fecha, los de hoy en adelante (quien esperó un horario que ya pasó no vuelve). */
  espera: (modulo: Modulo, recursoId?: string, fecha?: string) => delPanel<Espera[]>(`/espera${query({ modulo, recursoId, fecha })}`),
  /**
   * El negocio anota a alguien en la espera de un horario lleno (hasta que empieza). Hace falta un teléfono o un email.
   * Si ya estaba, devuelve la misma fila.
   */
  anotarEnEspera: (datos: AnotarseEnEspera) => delPanel<Espera & { posicion: number | null }>('/espera', json(datos)),
  /**
   * "Darle el lugar": pasa de la espera a una reserva confirmada con las reglas de una reserva nueva. 409 si no queda
   * lugar o si la persona ya salió de la lista; 400 si el horario ya empezó, está bloqueado o el recurso está pausado.
   * Repetirlo devuelve la misma reserva.
   */
  darLugar: (id: string) => delPanel<Reserva>(`/espera/${id}/lugar`, json({})),
  /** Saca a alguien de la lista. Repetirlo no falla; si ya tomó su lugar, 409 (lo que queda es cancelar esa reserva). */
  quitarDeEspera: (id: string) => delPanel<{ ok: true }>(`/espera/${id}`, { method: 'DELETE' }),
}

/**
 * La dirección pública del .ics de un recurso, para pegar en Airbnb ("Importar
 * calendario"). Trae solo noches ocupadas, sin datos de nadie.
 */
export const urlDelCalendario = (slug: string, recursoId: string): string =>
  `${API_BASE}/storefront/${encodeURIComponent(slug)}/reservas/ical/${encodeURIComponent(recursoId)}.ics`

// ─── Sitio público ───────────────────────────────────────────────────────────

export const sitio = (slug: string) => ({
  config: (modulo: Modulo) => delSitio<ConfigPublica>(slug, `/config${query({ modulo })}`),
  recursos: (modulo: Modulo) => delSitio<Recurso[]>(slug, `/recursos${query({ modulo })}`),
  servicios: (modulo: Modulo) => delSitio<Servicio[]>(slug, `/servicios${query({ modulo })}`),
  // `tambien`: otros servicios seguidos, separados por coma. `mi`: el token del turno que se está cambiando (el suyo no cuenta como ocupado).
  disponibilidad: (p: { modulo: Modulo; recursoId: string; fecha: string; servicioId?: string; tambien?: string; mi?: string; duracionMinutos?: number }) =>
    delSitio<DisponibilidadDia>(slug, `/disponibilidad${query(p)}`),
  disponibilidadRango: (p: { modulo: Modulo; recursoId: string; desde: string; hasta: string; servicioId?: string; tambien?: string; mi?: string; duracionMinutos?: number }) =>
    delSitio<DisponibilidadRango>(slug, `/disponibilidad/rango${query(p)}`),
  noches: (p: { modulo: Modulo; recursoId: string; desde: string; hasta: string }) => delSitio<Noches>(slug, `/disponibilidad/noches${query(p)}`),

  /** Paso 1: tomar el lugar. Guardá el `token` de la respuesta: es lo único que identifica la reserva. */
  retener: (datos: Retener) => delSitio<ReservaConToken>(slug, '/retener', json(datos)),
  /** Paso 2. */
  confirmar: (token: string, datos: Confirmar) => delSitio<ReservaConToken>(slug, `/mi/${token}/confirmar`, json(datos)),
  /** En un paso. */
  reservar: (datos: Reservar) => delSitio<ReservaConToken>(slug, '/reservar', json(datos)),

  miReserva: (token: string) => delSitio<MiReserva>(slug, `/mi/${token}`),
  cancelar: (token: string, datos: Cancelar = {}) => delSitio<Cancelada>(slug, `/mi/${token}/cancelar`, json(datos)),
  reprogramar: (token: string, datos: Reprogramar) => delSitio<Reserva>(slug, `/mi/${token}/reprogramar`, json(datos)),
  /** Turnos: avisa que no va aunque ya pasó el plazo para cancelar. El horario queda libre; la seña no vuelve. */
  noVoy: (token: string) => delSitio<Cancelada>(slug, `/mi/${token}/no-voy`, json({})),
  /** Turnos: el mismo turno, a la misma hora, con otro servicio. */
  cambiarServicio: (token: string, datos: { servicioId: string; version?: number }) => delSitio<Reserva>(slug, `/mi/${token}/servicio`, json(datos)),
  /** El link de Mercado Pago para pagar lo que falta de la seña (vuelve al enlace personal con ?sena=mp). */
  pagarSena: (token: string) => delSitio<{ url: string; monto: number }>(slug, `/mi/${token}/sena`, json({})),
  /** Al volver de Mercado Pago, con el id del pago de la URL: lo acredita si MP dice que está aprobado. */
  confirmarSena: (token: string, pago: string) => delSitio<{ acreditada: boolean; reserva: Reserva }>(slug, `/mi/${token}/sena/confirmar`, json({ pago })),

  /** "Mis turnos": las reservas guardadas en la cuenta. Con la sesión del cliente; sin ella, 401. */
  mias: (p: { modulo: Modulo; pagina?: number }) => delCliente<MisReservas>(slug, `/mias${query(p)}`),
  /** Guarda esta reserva en la cuenta. Con la sesión del cliente. Repetirlo no falla; si ya es de otra cuenta, 409. */
  guardar: (token: string) => delCliente<{ guardada: true }>(slug, `/mi/${token}/guardar`, { method: 'POST' }),

  /** Guardá el `token` de la respuesta: viene una sola vez. Si la persona ya esperaba ese horario llega `yaEstaba: true` y `token: null`. */
  anotarseEnEspera: (datos: AnotarseEnEspera) => delSitio<AnotadaEnEspera>(slug, '/espera', json(datos)),
  miEspera: (token: string) => delSitio<MiEspera>(slug, `/espera/${token}`),
  salirDeEspera: (token: string) => delSitio<{ ok: true }>(slug, `/espera/${token}`, { method: 'DELETE' }),
})

export type ClientePanel = typeof panel
export type ClienteSitio = ReturnType<typeof sitio>
