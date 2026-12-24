// ─── Las notificaciones del equipo: la lógica que no necesita un teléfono ───
//
// La app es del equipo de Órbita. Las notificaciones las manda la API
// (apps/api/src/notificaciones-app, avisos-del-equipo.ts) por el servicio de
// Expo: una consulta de soporte, un negocio nuevo, un cobro para revisar. La
// app hace tres cosas, y no sabe qué es cada aviso:
//
//   1. Consigue el permiso del teléfono y su token de Expo, y se lo cuenta a la
//      página (EstadoDelTelefono). La que lo ata a la sesión del superadmin es
//      la web (apps/web/src/lib/app/telefono.ts): la sesión es suya.
//   2. Cuando llega una notificación con la app abierta, la muestra igual.
//   3. Al tocarla, abre la pantalla del aviso: /app?ir=<pantalla del superadmin>.
//      La entrada de la web decide (apps/web/src/lib/app/destino.ts): con
//      sesión va a esa pantalla; sin sesión pide la contraseña y después va.
//      El bloqueo del teléfono se pide igual antes de mostrar nada.
//
// Acá va lo que se puede probar sin teléfono (ver __tests__/aviso.test.ts).

export type Permiso = 'concedido' | 'denegado' | 'sin-preguntar'

/** Lo que la app le cuenta a la página. La misma forma que EstadoDelTelefono de la web (apps/web/src/lib/app/puente.ts). */
export interface EstadoDelTelefono {
  /** Esta app puede recibir notificaciones: está configurada para Expo (o es la de prueba). */
  disponible: boolean
  permiso: Permiso
  /** Si el sistema todavía puede mostrar su pedido de permiso; si no, solo queda ir a los ajustes. */
  puedePreguntar: boolean
  /** El token de Expo de este teléfono, cuando hay permiso. */
  token: string | null
}

export const SIN_NOTIFICACIONES: EstadoDelTelefono = { disponible: false, permiso: 'sin-preguntar', puedePreguntar: false, token: null }

/**
 * Si esta app puede recibir notificaciones: si tiene a quién pedirle su token.
 * Hace falta el proyecto de EAS y, en Android, que la app se haya compilado
 * con Firebase (google-services.json): sin él el teléfono no consigue token
 * nunca, y ofrecer activarlas sería pedir un permiso para nada. Con el
 * servidor de prueba de una computadora no hace falta ninguna de las dos.
 */
export function puedeRecibir({ prueba, proyecto, plataforma, firebase }: {
  /** Se compiló contra el servidor que hace de Expo en una computadora. */
  prueba: boolean
  /** Tiene el projectId de EAS. */
  proyecto: boolean
  /** Platform.OS. */
  plataforma: string
  /** Se compiló con el archivo de Firebase (lo dice app.config.js en `extra.conFirebase`). */
  firebase: boolean
}): boolean {
  if (prueba) return true
  if (!proyecto) return false
  return plataforma !== 'android' || firebase
}

/** La forma de un token de Expo. La misma regla que la API (TOKEN_DE_EXPO en avisos.ts). */
export const TOKEN_DE_EXPO = /^Expo(nent)?PushToken\[[^\]\s]{6,200}\]$/

/**
 * Los canales de Android. Cada persona puede silenciar uno desde los ajustes
 * del teléfono sin perder los otros. Los ids no cambian nunca: la API los nombra
 * (EVENTOS_DEL_EQUIPO en apps/api/src/notificaciones-app/avisos-del-equipo.ts) y
 * Android no muestra un aviso que llega con un canal que la app no creó.
 *
 * `privado`: en la pantalla bloqueada se ve que hay un aviso, pero no qué dice.
 * Soporte lo lleva porque el aviso trae lo que escribió el dueño de un negocio.
 */
export const CANALES = [
  { id: 'soporte', nombre: 'Soporte', descripcion: 'Consultas de los negocios y pedidos de hablar con una persona.', privado: true },
  { id: 'negocios', nombre: 'Negocios nuevos', descripcion: 'Cada vez que alguien crea un negocio en Órbita.', privado: false },
  { id: 'avisos', nombre: 'Otros avisos', descripcion: 'Cobros para revisar y avisos de la plataforma.', privado: false },
] as const

export type IdDeCanal = (typeof CANALES)[number]['id']

export const esCanal = (id: unknown): id is IdDeCanal => typeof id === 'string' && CANALES.some(c => c.id === id)

/** El permiso del sistema, en las palabras de la app. */
export function permisoDe(estado: { status?: string; granted?: boolean; canAskAgain?: boolean }): { permiso: Permiso; puedePreguntar: boolean } {
  if (estado.granted === true || estado.status === 'granted') return { permiso: 'concedido', puedePreguntar: false }
  if (estado.status === 'denied') return { permiso: 'denegado', puedePreguntar: estado.canAskAgain === true }
  return { permiso: 'sin-preguntar', puedePreguntar: estado.canAskAgain !== false }
}

// Solo pantallas del superadmin: es lo único que la app muestra. Lo demás que
// traiga una notificación (el panel de un negocio, otro sitio) no se abre. La
// misma regla que la entrada de la web (rutaDeAviso en lib/app/destino.ts).
const RUTA_DEL_SUPERADMIN = /^\/superadmin(\/[A-Za-z0-9\-._~/]*)?(\?[A-Za-z0-9\-._~%&=+]*)?$/

/**
 * La página que abre una notificación al tocarla: la entrada de la app con la
 * pantalla del aviso. null si no trae una pantalla del superadmin que se pueda abrir.
 */
export function urlDeLaNotificacion(datos: unknown, urlDeEntrada: string): string | null {
  if (!datos || typeof datos !== 'object') return null
  const { ir } = datos as Record<string, unknown>
  if (typeof ir !== 'string' || ir.length > 300 || !RUTA_DEL_SUPERADMIN.test(ir) || ir.includes('//') || ir.includes('..')) return null
  return `${urlDeEntrada}?ir=${encodeURIComponent(ir)}`
}

// ── La invitación a activarlas ──────────────────────────────────────────────
//
// El pedido del sistema se muestra una vez (dos en Android): si la persona dice
// que no sin entender para qué es, solo queda ir a los ajustes. Por eso antes
// la app explica qué le va a llegar y le deja decir "Ahora no" sin gastar ese
// pedido. Si dice que no, se vuelve a invitar a la semana, hasta tres veces; y
// desde «Notificaciones», al pie del menú del superadmin, se activan cuando quiera.

export interface Recuerdo {
  /** Cuántas veces dijo "Ahora no" (o no al sistema). */
  rechazos: number
  /** Cuándo fue la última, en milisegundos. */
  ultimoRechazo: number | null
}

export const SIN_RECHAZOS: Recuerdo = { rechazos: 0, ultimoRechazo: null }
export const ESPERA_ENTRE_INVITACIONES_MS = 7 * 24 * 60 * 60 * 1000
export const MAXIMO_DE_RECHAZOS = 3

export function leerRecuerdo(texto: string | null | undefined): Recuerdo {
  if (!texto) return SIN_RECHAZOS
  try {
    const r = JSON.parse(texto) as Record<string, unknown>
    const rechazos = typeof r.rechazos === 'number' && Number.isFinite(r.rechazos) && r.rechazos >= 0 ? Math.floor(r.rechazos) : 0
    const ultimoRechazo = typeof r.ultimoRechazo === 'number' && Number.isFinite(r.ultimoRechazo) ? r.ultimoRechazo : null
    return { rechazos, ultimoRechazo }
  } catch {
    return SIN_RECHAZOS
  }
}

export const conRechazo = (r: Recuerdo, ahora: number): Recuerdo => ({ rechazos: r.rechazos + 1, ultimoRechazo: ahora })

export function corresponderInvitar(estado: EstadoDelTelefono, recuerdo: Recuerdo, ahora: number): boolean {
  if (!estado.disponible || estado.permiso === 'concedido' || !estado.puedePreguntar) return false
  if (recuerdo.rechazos >= MAXIMO_DE_RECHAZOS) return false
  return recuerdo.ultimoRechazo === null || ahora - recuerdo.ultimoRechazo >= ESPERA_ENTRE_INVITACIONES_MS
}

// ── Prueba en una computadora ───────────────────────────────────────────────
//
// Sin la cuenta de Expo ni Firebase no hay notificaciones de verdad. Para
// probar todo lo demás en un emulador, la API le manda los avisos a un
// servidor de esta computadora que hace de Expo (README, § Probar las
// notificaciones), y la app de prueba los busca ahí y los muestra como si
// hubieran llegado. Esto es lo que ese servidor devuelve, revisado.

export interface AvisoDePrueba {
  titulo: string
  cuerpo: string
  datos: Record<string, unknown>
  canal: IdDeCanal
}

export function avisosDePrueba(crudo: unknown): AvisoDePrueba[] {
  const lista = crudo && typeof crudo === 'object' && Array.isArray((crudo as { avisos?: unknown }).avisos) ? (crudo as { avisos: unknown[] }).avisos : []
  return lista.flatMap(a => {
    if (!a || typeof a !== 'object') return []
    const m = a as Record<string, unknown>
    if (typeof m.title !== 'string' || typeof m.body !== 'string') return []
    const datos = m.data && typeof m.data === 'object' && !Array.isArray(m.data) ? (m.data as Record<string, unknown>) : {}
    return [{ titulo: m.title.slice(0, 200), cuerpo: m.body.slice(0, 400), datos, canal: esCanal(m.channelId) ? m.channelId : 'avisos' }]
  })
}
