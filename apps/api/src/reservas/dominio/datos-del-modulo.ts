// El campo libre `datos` de una reserva tiene dos dueños:
//
// - quien reserva o carga la reserva: cuántos huéspedes vienen, por dónde
//   llegó, lo que el módulo necesita recordar y el motor guarda sin mirar;
// - el módulo mismo, con sus propias reglas: en Gimnasio, `datos.gimnasio`
//   dice con qué se pagó un lugar (con el plan del alumno, aparte o con la
//   clase de prueba) y lo escribe solo GimnasioService, después de hacer sus
//   cuentas con el alumno tomado.
//
// Lo segundo nunca puede llegar de afuera. Si el sitio (o la ruta del motor
// en el panel) pudiera mandarlo, cualquiera marcaría su lugar como pagado con
// un plan o como clase de prueba, las veces que quisiera (auditoría de
// seguridad de Gimnasio, 29/11/2026). Tampoco sale en lo que ve el sitio: el
// plan y la suscripción de un alumno son del panel.

/**
 * Las claves de `datos` que escribe un módulo con sus reglas: ni entran desde afuera ni salen al sitio. `fidelidad` es la
 * marca de Turnos en un turno de premio o que ya dio puntos (avanzado-turnos.ts); `membresia`, la de un turno que cubre
 * la membresía de esa persona (membresias-turnos.ts).
 */
export const CLAVES_DE_MODULO: readonly string[] = ['gimnasio', 'fidelidad', 'membresia'];

const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** `datos` sin lo que escribe un módulo: lo único que se acepta de un pedido. Sin nada más, undefined. */
export function sinClavesDeModulo(datos: unknown): Record<string, unknown> | undefined {
  if (!esObjeto(datos)) return undefined;
  const limpio = Object.fromEntries(Object.entries(datos).filter(([k]) => !CLAVES_DE_MODULO.includes(k)));
  return Object.keys(limpio).length ? limpio : undefined;
}

/** Lo que ve el sitio de `datos` (el enlace personal, la respuesta al reservar): sin lo del módulo. */
export function datosParaElSitio(datos: unknown): Record<string, unknown> | null {
  return sinClavesDeModulo(datos) ?? null;
}
