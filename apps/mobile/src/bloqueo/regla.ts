// ─── Cuándo la app queda bloqueada ──────────────────────────────────────────
//
// El equipo de Órbita entra al superadmin desde la app. En el teléfono esa
// sesión dura 60 días (apps/api, AuthService), así que no se vuelve a pedir el
// email, la contraseña y el código que llega por mail: lo que se pide, cada vez
// que se abre la app, es lo que ya desbloquea el teléfono (la huella, la cara,
// el patrón). Mientras no se pasa esa prueba, la app tapa todo.
//
// La regla tiene dos datos:
//
//   - `cuenta`: si hay una sesión del equipo en la vista web. Lo dice la web
//     (apps/web/src/lib/app/cuenta.ts) y, por las dudas, la dirección: lo que
//     está bajo /superadmin es del equipo. La app es solo del equipo, así que
//     toda sesión queda detrás del bloqueo.
//   - `presente`: la persona ya demostró ser quien es en este rato de uso, con
//     el teléfono o porque acaba de entrar con su contraseña. Se pierde al
//     cerrar la app y al dejarla en segundo plano más de un minuto.
//
// Es lógica pura, sin React ni módulos nativos, para poder probar cada caso
// (__tests__/regla.test.ts). Lo que la hace andar en el teléfono está en
// useBloqueo.ts.

export type Cuenta = 'equipo'

export interface Estado {
  /** La sesión del equipo, según lo último que se supo. null = no hay (o todavía no se sabe). */
  cuenta: Cuenta | null
  /** Ya demostró ser quien es en este rato de uso. */
  presente: boolean
}

export type Suceso =
  // La app recién abre: lo que quedó guardado de la vez anterior (guardado.ts).
  | { tipo: 'arranque'; guardada: Cuenta | null }
  // La página dijo que hay una sesión del equipo. `recien`: acaba de entrar con su contraseña, en la entrada de la app.
  | { tipo: 'cuenta'; de: Cuenta; recien: boolean }
  // La entrada de la app muestra el formulario: no hay sesión que cuidar.
  | { tipo: 'sin-sesion' }
  // Pasó la prueba del teléfono.
  | { tipo: 'desbloqueo' }
  // La app volvió del segundo plano.
  | { tipo: 'volvio'; segundosAfuera: number }

/**
 * Lo que la app puede estar en segundo plano sin volver a pedir la prueba: el
 * rato de ir a copiar algo a otra app. Con la pantalla apagada el teléfono ya
 * se bloquea solo.
 */
export const GRACIA_SEGUNDOS = 60

export const SIN_NADA: Estado = { cuenta: null, presente: false }

export function siguiente(e: Estado, s: Suceso): Estado {
  switch (s.tipo) {
    case 'arranque':
      return { cuenta: s.guardada, presente: false }
    case 'cuenta': {
      const presente = e.presente || s.recien
      return e.cuenta === s.de && e.presente === presente ? e : { cuenta: s.de, presente }
    }
    case 'sin-sesion':
      return e.cuenta === null && !e.presente ? e : SIN_NADA
    case 'desbloqueo':
      return e.presente ? e : { ...e, presente: true }
    case 'volvio':
      // Un reloj corrido para atrás da un tiempo negativo: no se le cree.
      return e.presente && !(s.segundosAfuera >= 0 && s.segundosAfuera < GRACIA_SEGUNDOS) ? { ...e, presente: false } : e
  }
}

/** ¿Hay que tapar la app hasta que pase la prueba del teléfono? */
export function trabada(e: Estado): boolean {
  return e.cuenta === 'equipo' && !e.presente
}

/**
 * ¿Conviene mostrar el pedido del teléfono solo, sin que toque el botón? Una
 * vez cada vez que la app se traba y cada vez que queda en primer plano
 * estando trabada. Nunca con un pedido en curso ni pegado al anterior: en iOS
 * el propio pedido saca a la app de primer plano un instante, y sin esto se
 * volvía a mostrar apenas la persona lo cancelaba. Tampoco mientras se cierra
 * la sesión para entrar con el email, ni encima del arranque animado: sale
 * apenas el planeta llega a su lugar (pantallas/Arranque.tsx).
 */
export function convienePreguntarSola(d: {
  trabada: boolean; puede: boolean; arrancando: boolean; enPrimerPlano: boolean; enCurso: boolean; saliendo: boolean; milisegundosDesdeElUltimo: number
}): boolean {
  return d.trabada && d.puede && !d.arrancando && d.enPrimerPlano && !d.enCurso && !d.saliendo && d.milisegundosDesdeElUltimo >= PAUSA_ENTRE_PEDIDOS_MS
}

export const PAUSA_ENTRE_PEDIDOS_MS = 1500

export interface Movimiento {
  /** Desde cuándo está en segundo plano; null si no lo está. */
  afueraDesde: number | null
  /** Volvió del segundo plano: cuánto estuvo afuera. null si no venía de ahí. */
  segundosAfuera: number | null
  /** Quedó en primer plano: es el momento de fijarse si hay que mostrar el pedido. */
  llego: boolean
}

/**
 * La app pasó a otro estado (AppState). Llegar a 'active' vale siempre, venga de
 * donde venga: un iPhone arranca este código con la app todavía 'inactive', y el
 * pedido solo se puede mostrar cuando queda 'active'. Hasta la 1.0.1 se tenía en
 * cuenta nada más que la vuelta del segundo plano, y al abrir la app Face ID no
 * salía hasta que se tocaba el botón.
 */
export function alMoverse(estado: string, afueraDesde: number | null, ahora: number): Movimiento {
  if (estado === 'background') return { afueraDesde: afueraDesde ?? ahora, segundosAfuera: null, llego: false }
  // 'inactive' (iOS: el propio pedido de Face ID, el centro de control) no es haberse ido.
  if (estado !== 'active') return { afueraDesde, segundosAfuera: null, llego: false }
  return { afueraDesde: null, segundosAfuera: afueraDesde === null ? null : (ahora - afueraDesde) / 1000, llego: true }
}

/** Qué hace la app cuando el pedido del teléfono termina sin desbloquear. */
export type Despues =
  // Se acabaron los intentos, o eligió el email: se cierra la sesión y queda el formulario.
  | 'email'
  // Lo cerró el teléfono, no la persona: se vuelve a mostrar.
  | 'repetir'
  // El teléfono dejó de tener con qué: hay que mirar de nuevo qué tiene.
  | 'mirar'
  // Lo canceló: quedan los botones.
  | 'botones'
  // Cualquier otra falla: los botones, y se avisa.
  | 'avisar'

/** Cuántas veces seguidas se vuelve a mostrar un pedido que cerró el teléfono, antes de dejarle los botones. */
export const REPETICIONES = 2

const SIN_CON_QUE = new Set(['not_enrolled', 'passcode_not_set', 'not_available'])
const SIN_INTENTOS = new Set(['authentication_failed', 'lockout'])
// -1004: iOS todavía no le deja mostrar nada a la app.
const loCerroElTelefono = (error: string) => error === 'system_cancel' || error === 'app_cancel' || error.startsWith('unknown: -1004')

/**
 * `soloBiometria`: el pedido era solo de Face ID o Touch ID, sin la clave del
 * teléfono atrás (metodo.ts). Los intentos los cuenta el iPhone, que después
 * ofrece el botón «Usar email y contraseña» (`user_fallback`).
 */
export function despuesDe(error: string, d: { soloBiometria: boolean; repeticiones: number }): Despues {
  if (SIN_CON_QUE.has(error)) return 'mirar'
  if (d.soloBiometria && (SIN_INTENTOS.has(error) || error === 'user_fallback')) return 'email'
  if (loCerroElTelefono(error)) return d.repeticiones < REPETICIONES ? 'repetir' : 'botones'
  return error === 'user_cancel' || error === 'user_fallback' ? 'botones' : 'avisar'
}

/** ¿Se quedó sin intentos, o eligió el email? Cambia lo que se le dice mientras se cierra la sesión. */
export const sinIntentos = (error: string): boolean => SIN_INTENTOS.has(error)
