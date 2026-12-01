// Lo puro de los pasos de una reserva en el sitio (Reserva.tsx).

/**
 * El primer paso anterior a `actual` que dejó de estar listo, o null si están todos.
 * Pasa cuando el servidor rechaza la reserva y, al volver a pedir los horarios, el elegido
 * ya no se ofrece (pasó la hora, el negocio bloqueó el día): en vez de un "Confirmar" que no
 * hace nada, la persona vuelve a elegir.
 */
export function primerPasoQueFalta<P extends string>(pasos: readonly P[], listo: Record<P, boolean>, actual: number): number | null {
  const i = pasos.findIndex((p, k) => k < actual && !listo[p])
  return i >= 0 ? i : null
}
