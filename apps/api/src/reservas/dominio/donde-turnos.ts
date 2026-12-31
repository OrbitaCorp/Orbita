// Dónde es un turno, para los correos y "Mi turno": la dirección del local, o que van a la casa de quien reservó.
// Lógica pura, probada en donde-turnos.spec.ts.

/** Cómo empieza la nota de un turno a domicilio: la escribe el sitio (apps/web, turnos/storefront/reserva/PasoDatos.tsx). */
export const NOTA_A_DOMICILIO = 'A domicilio: ';

/** Atiende solo a domicilio: ahí todo turno necesita la dirección de quien reserva. */
export const soloADomicilio = (n: { operatesPhysical?: boolean | null; operatesOnline?: boolean | null } | null | undefined): boolean => !!n?.operatesOnline && !n.operatesPhysical;

/** La nota de un turno a domicilio sacado por WhatsApp sin la dirección: se la pide el chat y la lee el negocio. */
export const DOMICILIO_POR_WHATSAPP = `${NOTA_A_DOMICILIO}la dirección se la pedimos por WhatsApp`;

export type Donde = { tipo: 'local'; direccion: string } | { tipo: 'domicilio' };

/**
 * null: no se sabe (atiende en un local y no cargó la dirección, o atiende online). La dirección de un negocio que no
 * atiende en un local no se dice nunca: puede ser la casa de quien atiende (mismo criterio que StorefrontService).
 */
export function dondeEs(n: { operatesPhysical?: boolean; direccion?: string | null }, notas?: string | null): Donde | null {
  if (notas?.startsWith(NOTA_A_DOMICILIO)) return { tipo: 'domicilio' };
  const direccion = n.direccion?.trim();
  return n.operatesPhysical && direccion ? { tipo: 'local', direccion } : null;
}

/** El mismo link que usa el sitio (linkMapa). */
export const linkMapa = (direccion: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`;

const enUTC = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');

/** El turno ya cargado en Google Calendar: se abre y se guarda. No lleva el enlace personal, que es la llave del turno. */
export function linkGoogleCalendar(e: { titulo: string; inicio: Date; fin: Date; lugar?: string; detalle?: string }): string {
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.titulo, dates: `${enUTC(e.inicio)}/${enUTC(e.fin)}` });
  if (e.lugar) q.set('location', e.lugar);
  if (e.detalle) q.set('details', e.detalle);
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
