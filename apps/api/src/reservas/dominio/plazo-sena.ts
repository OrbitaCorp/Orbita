import type { Reserva } from '@prisma/client';

// El plazo para pagar la seña de una reserva de Alquileres hecha desde el
// sitio (decisión de Alan, 23/12/2026): a las 48 horas sin ningún pago la
// reserva se cancela sola y el lugar vuelve a quedar libre, con un aviso por
// email 24 horas antes. Se guarda en `retenidaHasta` al nacer PENDIENTE: una
// reserva sin ese dato (las de antes, las que carga el negocio) no vence.
export const HORAS_PARA_LA_SENA = 48;
/** Cuántas horas antes de que venza se le avisa a quien reservó. */
export const HORAS_DE_AVISO = 24;

const HORA_MS = 3_600_000;

/**
 * Hasta cuándo se guarda el lugar sin la seña, o null si no vence: otro módulo,
 * lo que cargó el negocio en su panel, una reserva sin seña (falta que confirme
 * el negocio, no que pague el cliente) o una que empieza antes de que se cumpla
 * el plazo (esa la resuelve el negocio).
 */
export function plazoDeLaSena(r: Pick<Reserva, 'modulo' | 'origen' | 'estado' | 'inicio'> & { sena: number }, ahora: Date): Date | null {
  if (r.modulo !== 'ALQUILERES' || r.origen !== 'TIENDA' || r.estado !== 'PENDIENTE' || r.sena <= 0) return null;
  const hasta = new Date(ahora.getTime() + HORAS_PARA_LA_SENA * HORA_MS);
  return hasta < r.inicio ? hasta : null;
}

/** Las que tienen plazo y todavía no pagaron nada. Con un pago, aunque sea parcial, decide el negocio. */
export const SIN_LA_SENA = { modulo: 'ALQUILERES', estado: 'PENDIENTE', pagado: 0 } as const;
