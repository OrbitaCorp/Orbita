// La cuenta del cliente en el sitio de un negocio real de Turnos. Es la misma
// cuenta de Tienda (ingreso, registro y Google de su sitio): acá solo se sabe si
// hay una sesión de ESTE negocio y se guardan turnos en ella.
//
// Un turno queda en la cuenta de una sola forma: con la sesión y su enlace
// personal (POST mi/:token/guardar). Reservar no lo hace solo, porque las rutas
// de reservar funcionan igual sin cuenta: con un acceso vencido seguirían como
// anónimas sin avisar. Esta exige la sesión, y por eso un acceso vencido se
// renueva y se reintenta (authedFetch).
import { useAuth } from '@/hooks/useAuth'
import { sitio } from '@/lib/reservasApi/cliente'

export interface CuentaCliente {
  id: string
  /** El nombre de pila, para saludar. */
  nombre: string
  /** Nombre y apellido, para completar la reserva. */
  nombreCompleto: string
  email: string | null
}

/** La sesión de un cliente de este negocio: `undefined` mientras se averigua, `null` si no hay. */
export function useCuenta(slug: string): CuentaCliente | null | undefined {
  const { status, user } = useAuth()
  if (status === 'loading') return undefined
  // La sesión del dueño, o la de un cliente de otro negocio, no es una cuenta de acá.
  if (user?.type !== 'customer' || user.business.subdomain !== slug) return null
  const { id, firstName, lastName, email } = user.customer
  return { id, nombre: firstName, nombreCompleto: [firstName, lastName].filter(Boolean).join(' ').trim(), email }
}

/**
 * La reserva con sesión arranca con el nombre y el email de la cuenta. Solo completa lo vacío:
 * lo que la persona ya escribió no se pisa (puede reservar para otra persona).
 */
export function completarConCuenta<T extends { nombre: string; email: string }>(datos: T, cuenta: { nombre: string; email: string | null } | null | undefined): T {
  if (!cuenta) return datos
  const nombre = datos.nombre.trim() ? datos.nombre : cuenta.nombre
  const email = datos.email.trim() ? datos.email : (cuenta.email ?? '')
  return nombre === datos.nombre && email === datos.email ? datos : { ...datos, nombre, email }
}

/** Ingresar (o crear la cuenta) y volver a `volverA`, que nunca lleva el token de un turno. */
export const rutaIngresar = (slug: string, volverA: string, pagina: 'login' | 'registro' = 'login') =>
  `/tienda/${encodeURIComponent(slug)}/${pagina}?returnTo=${encodeURIComponent(volverA)}`

// ─── El turno que se quiso guardar antes de ingresar ─────────────────────────
// El token es un secreto: no viaja en la URL del ingreso (queda en el historial,
// en los registros y en el paso por Google). Espera en esta pestaña, se lee una
// sola vez y vence, para que no lo guarde quien ingrese más tarde en el mismo equipo.

const VENCE_MS = 15 * 60_000
const clave = (slug: string) => `orbita-turno-por-guardar:${slug}`

export function recordarPorGuardar(slug: string, token: string, ahora = Date.now()) {
  try { sessionStorage.setItem(clave(slug), JSON.stringify({ token, vence: ahora + VENCE_MS })) } catch { /* sin almacenamiento: se guarda después desde el enlace del turno */ }
}

/** El turno que quedó esperando, o null. Lo borra siempre, también si venció. */
export function tomarPorGuardar(slug: string, ahora = Date.now()): string | null {
  try {
    const crudo = sessionStorage.getItem(clave(slug))
    sessionStorage.removeItem(clave(slug))
    const d = crudo ? (JSON.parse(crudo) as { token?: unknown; vence?: unknown }) : null
    return typeof d?.token === 'string' && typeof d.vence === 'number' && ahora < d.vence ? d.token : null
  } catch {
    return null
  }
}

// ─── Los turnos sacados desde este equipo ────────────────────────────────────
// Sin cuenta y sin email, el enlace del turno solo se veía al terminar de reservar. Queda anotado acá, en el navegador
// de quien reservó, para volver a encontrarlo: en la portada y en Mis turnos. Se va solo cuando el turno pasa, y se
// puede sacar a mano si el equipo es de otra persona.

export interface TurnoDelEquipo { token: string; fecha: string; inicio: number; servicio: string }
const claveEquipo = (slug: string) => `orbita-mis-turnos:${slug}`
const MAX_DEL_EQUIPO = 10

/** Los que todavía no pasaron, el más próximo primero. `hoy`: AAAA-MM-DD de Argentina. */
export function turnosDelEquipo(slug: string, hoy: string): TurnoDelEquipo[] {
  try {
    const lista = JSON.parse(localStorage.getItem(claveEquipo(slug)) ?? '[]') as unknown
    if (!Array.isArray(lista)) return []
    return (lista as Partial<TurnoDelEquipo>[])
      .filter((x): x is TurnoDelEquipo => typeof x?.token === 'string' && typeof x.fecha === 'string' && typeof x.inicio === 'number' && typeof x.servicio === 'string' && x.fecha >= hoy)
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.inicio - b.inicio)
  } catch {
    return []
  }
}

const guardarDelEquipo = (slug: string, lista: TurnoDelEquipo[]) => {
  try {
    if (lista.length) localStorage.setItem(claveEquipo(slug), JSON.stringify(lista.slice(0, MAX_DEL_EQUIPO)))
    else localStorage.removeItem(claveEquipo(slug))
  } catch { /* sin almacenamiento: queda el enlace */ }
}

export const olvidarTurno = (slug: string, token: string, hoy: string) => guardarDelEquipo(slug, turnosDelEquipo(slug, hoy).filter(x => x.token !== token))

/** Anota un turno, o le actualiza el día y la hora si ya estaba. */
export const anotarTurno = (slug: string, turno: TurnoDelEquipo, hoy: string) =>
  guardarDelEquipo(slug, [turno, ...turnosDelEquipo(slug, hoy).filter(x => x.token !== turno.token)])

/** Guarda el turno recién reservado. Nunca falla: la reserva ya está hecha y se puede guardar después desde su enlace. */
export const guardarSiSePuede = (slug: string, token: string): Promise<boolean> =>
  sitio(slug).guardar(token).then(() => true, () => false)
