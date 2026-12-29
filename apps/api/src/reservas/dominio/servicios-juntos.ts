// Turnos: dos o tres servicios seguidos en un mismo turno ("Corte y barba" pedidos por separado). Es UNA reserva: dura
// la suma y sale la suma. En la foto del servicio quedan las partes, así se sabe qué se hace y se la puede mover entera.
// El primero es el principal: el que cuenta para la membresía y la tarjeta de fidelidad.

export interface ParteDeServicio { id: string; nombre: string; duracionMinutos: number; precio: number }

/** Cuántos se pueden sumar al primero. */
export const MAX_SERVICIOS_DE_MAS = 2;

/** "Corte + Barba". */
export const nombreJunto = (partes: Pick<ParteDeServicio, 'nombre'>[]): string => partes.map((p) => p.nombre).join(' + ');

/** Las partes de un turno con más de un servicio; null si es uno solo (o es un turno de antes). */
export function partesDe(servicio: unknown): ParteDeServicio[] | null {
  const partes = servicio && typeof servicio === 'object' ? (servicio as { partes?: unknown }).partes : null;
  if (!Array.isArray(partes) || partes.length < 2) return null;
  const ok = partes.filter((p): p is ParteDeServicio => !!p && typeof p === 'object' && typeof (p as ParteDeServicio).id === 'string');
  return ok.length === partes.length ? ok : null;
}

/** Los servicios que se sumaron al principal, para volver a pedir el mismo turno en otro horario. */
export const deMasDe = (servicio: unknown): string[] | undefined => partesDe(servicio)?.slice(1).map((p) => p.id);
