// A quién se le escribe primero, con qué mensaje y cuántos antes de parar a mirar (pedido de Mateo, 19/12/2026). Las ideas
// salen de Prospex (github.com/asiifdev/business-leads-ai-automation): puntaje con los datos de Google Maps, un mensaje según
// el negocio, un segundo mensaje que traiga algo nuevo y lotes chicos. Son solo las ideas: no hay código de ahí (es AGPL).

/** Desde cuándo rige: el lunes 21/12. Lo enviado antes no cuenta para el primer lote. */
export const INICIO = '2026-12-21';
export const INICIO_AT = new Date(`${INICIO}T00:00:00.000-03:00`);

/** Cuántos mensajes salen (primeros y segundos) antes de frenar para ver qué pasó. */
export const LOTE = 40;
/** Cuánto se esperan las respuestas del último mensaje del lote antes de cerrarlo. */
export const ESPERA_DEL_LOTE_MS = 48 * 3_600_000;
/** Cuántos días después del último mensaje va el segundo. */
export const DIAS_PARA_EL_SEGUNDO = 5;

/** En estas fechas no sale nada (mes-día): nadie mira una propuesta en Nochebuena. */
const SIN_ENVIOS = ['12-24', '12-25', '12-31', '01-01'];
export const esFechaSinEnvios = (fecha: string) => SIN_ENVIOS.includes(fecha.slice(5));

const sinAcentos = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ── Puntaje ─────────────────────────────────────────────────────────────────

/** "4.6★ (20)", como se guarda en el lead. Sin cantidad, cuenta como una reseña. */
export function leerResenas(texto: string | null | undefined): { calificacion: number; cantidad: number } | null {
  const m = /(\d(?:[.,]\d)?)\s*★(?:\s*\((\d+)\))?/.exec(texto ?? '');
  return m ? { calificacion: Number(m[1].replace(',', '.')), cantidad: m[2] ? Number(m[2]) : 1 } : null;
}

/** ¿Ya tiene una web suya? Instagram, Facebook, un link de WhatsApp o una página de links no cuentan. */
export const tieneWebPropia = (web: string | null | undefined) => {
  const t = sinAcentos(web ?? '');
  return !!t && !/^(sin|solo|no tiene)\b|whatsapp|wa\.me|instagram|facebook|beacons|linktr/.test(t);
};

/**
 * De 0 a 100, para ordenar (no predice si compra):
 * - hasta 40 por la cantidad de reseñas: un comercio con movimiento;
 * - hasta 25 por la calificación, que pesa más cuantas más reseñas tiene (un 5 con una sola reseña no es un 5);
 * - 25 si todavía no tiene web propia, que es a quien le sirve;
 * - 10 si tiene Instagram: ya muestra sus productos en internet.
 * Sin reseñas no suma por cantidad y queda con una calificación media: no se descarta, va después.
 */
export function puntajeDelLead(l: { resenas?: string | null; webActual?: string | null; instagram?: string | null }): number {
  const r = leerResenas(l.resenas) ?? { calificacion: 0, cantidad: 0 };
  const ponderada = (r.calificacion * r.cantidad + 4.2 * 5) / (r.cantidad + 5);
  const movimiento = Math.min(1, Math.log10(r.cantidad + 1) / 2) * 40; // 100 reseñas o más: todos los puntos
  const reputacion = Math.min(1, Math.max(0, (ponderada - 3) / 2)) * 25;
  return Math.round(movimiento + reputacion + (tieneWebPropia(l.webActual) ? 0 : 25) + (l.instagram ? 10 : 0));
}

// ── Tipo de negocio ─────────────────────────────────────────────────────────

export type TipoDeNegocio = 'ropa' | 'calzado' | 'regalos';

/** Por la categoría de Google. null: no se sabe o es otro rubro, y va el mensaje general. */
export function tipoDeNegocio(subrubro: string | null | undefined): TipoDeNegocio | null {
  const t = sinAcentos(subrubro ?? '');
  if (/zapat|calzad/.test(t)) return 'calzado';
  if (/regal|joyer|bijou|recuerdo|artesan|accesorios de moda/.test(t)) return 'regalos';
  if (/ropa|moda|boutique|indumentaria|lencer|talles/.test(t)) return 'ropa';
  return null;
}

/** Las que hablan de su tipo de negocio si hay alguna; si no, las generales. */
export function segunElTipo<V extends { tipo?: TipoDeNegocio }>(variantes: V[], subrubro: string | null | undefined): V[] {
  const tipo = tipoDeNegocio(subrubro);
  const propias = tipo ? variantes.filter((v) => v.tipo === tipo) : [];
  return propias.length ? propias : variantes.filter((v) => !v.tipo);
}
