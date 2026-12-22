// Qué programación manda en un momento dado. Puro y sin base, para poder
// probarlo con fechas fijas.
//
// Una programación está vigente si está activa y desde <= ahora < hasta (el
// final NO entra: "hasta el 25 inclusive" llega acá como las 00:00 del 26). Si
// se pisan dos, gana la que empezó más tarde (la más específica: un Black
// Friday de tres días adentro de un noviembre entero de ofertas), y a igual
// comienzo, la que se creó última.

export interface Ventana {
  id: string;
  desde: Date;
  hasta: Date;
  activa: boolean;
  createdAt: Date;
}

export const DURACION_MAXIMA_MS = 366 * 24 * 60 * 60 * 1000;

export function estaVigente(p: Ventana, ahora: Date): boolean {
  return p.activa && p.desde.getTime() <= ahora.getTime() && ahora.getTime() < p.hasta.getTime();
}

export function programacionVigente<T extends Ventana>(programaciones: T[], ahora: Date): T | null {
  const vigentes = programaciones.filter((p) => estaVigente(p, ahora));
  if (vigentes.length === 0) return null;
  return vigentes.reduce((gana, p) => {
    if (p.desde.getTime() !== gana.desde.getTime()) return p.desde.getTime() > gana.desde.getTime() ? p : gana;
    return p.createdAt.getTime() > gana.createdAt.getTime() ? p : gana;
  });
}

/**
 * Cuándo cambia lo que se ve: el final de la que está vigente o el comienzo de
 * la próxima, lo que pase primero. null = nada programado de acá en adelante.
 * La respuesta pública se guarda en memoria unos segundos; con esto nunca se
 * guarda más allá de un cambio.
 */
export function proximoCambio(programaciones: Ventana[], ahora: Date): Date | null {
  const t = ahora.getTime();
  const bordes = programaciones
    .filter((p) => p.activa)
    .flatMap((p) => [p.desde.getTime(), p.hasta.getTime()])
    .filter((b) => b > t);
  return bordes.length ? new Date(Math.min(...bordes)) : null;
}

/** Por qué no se puede guardar esa ventana, o null si está bien. */
export function errorDeVentana(desde: Date, hasta: Date, ahora: Date): string | null {
  if (Number.isNaN(desde.getTime()) || Number.isNaN(hasta.getTime())) return 'Las fechas no son válidas';
  if (hasta.getTime() <= desde.getTime()) return 'La fecha de fin tiene que ser posterior a la de inicio';
  if (hasta.getTime() - desde.getTime() > DURACION_MAXIMA_MS) return 'Una programación no puede durar más de un año';
  if (hasta.getTime() <= ahora.getTime()) return 'Esa fecha ya pasó: la programación no llegaría a verse';
  return null;
}
