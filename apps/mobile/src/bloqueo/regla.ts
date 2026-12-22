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
//   - `cuenta`: de quién es la sesión que hay en la vista web. Lo dice la web
//     (apps/web/src/lib/app/cuenta.tsx) y, por las dudas, la dirección: lo que
//     está bajo /superadmin es del equipo. Solo el equipo queda detrás del
//     bloqueo; el panel de un negocio se abre como siempre.
//   - `presente`: la persona ya demostró ser quien es en este rato de uso, con
//     el teléfono o porque acaba de entrar con su contraseña. Se pierde al
//     cerrar la app y al dejarla en segundo plano más de un minuto.
//
// Es lógica pura, sin React ni módulos nativos, para poder probar cada caso
// (__tests__/regla.test.ts). Lo que la hace andar en el teléfono está en
// useBloqueo.ts.

export type Cuenta = 'equipo' | 'negocio'

export interface Estado {
  /** De quién es la sesión, según lo último que se supo. null = no hay (o todavía no se sabe). */
  cuenta: Cuenta | null
  /** Ya demostró ser quien es en este rato de uso. */
  presente: boolean
}

export type Suceso =
  // La app recién abre: lo que quedó guardado de la vez anterior (guardado.ts).
  | { tipo: 'arranque'; guardada: Cuenta | null }
  // La página dijo de quién es la sesión. `recien`: acaba de entrar con su contraseña, en la entrada de la app.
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
 * vez cada vez que la app se traba y cada vez que vuelve del segundo plano
 * estando trabada. Nunca con un pedido en curso ni pegado al anterior: en iOS
 * el propio pedido saca a la app de primer plano un instante, y sin esto se
 * volvía a mostrar apenas la persona lo cancelaba.
 */
export function convienePreguntarSola(d: { trabada: boolean; puede: boolean; enCurso: boolean; milisegundosDesdeElUltimo: number }): boolean {
  return d.trabada && d.puede && !d.enCurso && d.milisegundosDesdeElUltimo >= PAUSA_ENTRE_PEDIDOS_MS
}

export const PAUSA_ENTRE_PEDIDOS_MS = 1500
