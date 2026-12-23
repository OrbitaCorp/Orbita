// A quién se le escribe primero, con qué mensaje y cuántos antes de parar a mirar (pedido de Mateo, 19/12/2026). Las ideas
// salen de Prospex (github.com/asiifdev/business-leads-ai-automation): puntaje con los datos de Google Maps, un mensaje según
// el negocio, un segundo mensaje que traiga algo nuevo y lotes chicos. Son solo las ideas: no hay código de ahí (es AGPL).

/** Desde cuándo sale: el lunes 21/12 (pedido de Mateo, 21/12; el 20/12 se había pasado al 7/1). Lo enviado antes no cuenta para el primer lote. */
export const INICIO = '2026-12-21';
export const INICIO_AT = new Date(`${INICIO}T00:00:00.000-03:00`);

/**
 * Cuántos mensajes (primeros y segundos) se pueden mandar en cada período: el plan de gastos (Desktop/Orbita/
 * plan-captacion-whatsapp-2027.pdf, a $89,56 por mensaje). Diciembre se descuenta de enero (pedido de Mateo, 21/12). Al
 * llegar al tope, o en una fecha sin período, se frena sola y avisa: febrero ($43.000, 480) va solo si en enero se crearon
 * al menos 4 tiendas, y si no, $25.000 o menos. Se carga acá cuando se decida.
 */
export const PRESUPUESTO: { desde: string; hasta: string; mensajes: number; nombre: string }[] = [
  { desde: '2026-12-21', hasta: '2027-01-31', mensajes: 280, nombre: 'diciembre y enero ($25.000)' },
];
/** El período de esa fecha (AAAA-MM-DD de Argentina), o null si no hay ninguno cargado. */
export const presupuestoDe = (fecha: string) => PRESUPUESTO.find((p) => fecha >= p.desde && fecha <= p.hasta) ?? null;

/** Cuántos mensajes salen (primeros y segundos) antes de esperar las respuestas. Después sigue sola. */
export const LOTE = 40;
/** Cuánto se esperan las respuestas del último mensaje del lote antes de seguir con el próximo. */
export const ESPERA_DEL_LOTE_MS = 24 * 3_600_000;
/** Cuántos días después del último mensaje va el segundo. */
export const DIAS_PARA_EL_SEGUNDO = 5;
/**
 * ¿El próximo es un segundo mensaje? De cada 7, 4 son tiendas nuevas y 3 son segundos, intercalados. Con una lista larga de
 * nuevas, si los segundos esperaran a que se terminen, llegarían meses después.
 */
export const tocaSegundo = (lote: { primeros: number; segundos: number }) => lote.segundos * 4 < (lote.primeros - 1) * 3;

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

// ── Tipo de tienda ──────────────────────────────────────────────────────────

/** Lo que cambia de un tipo de tienda a otro. Sumar uno es agregar una fila: la plantilla es la misma y Meta no la revisa de nuevo. */
export interface TipoDeTienda {
  nombre: string;
  /** Completa «les preguntan todo el día por mensaje …». */
  preguntan: string;
  /** Completa «cada cliente ve …» y «un link con …». */
  ve: string;
  /** La tienda de ejemplo que más se le parece. */
  demo: 'demo-moda' | 'demo-regalos';
}

const GENERAL: TipoDeTienda = { nombre: 'Otras tiendas', preguntan: 'qué tienen y a cuánto', ve: 'todos los productos con foto y precio', demo: 'demo-moda' };

// Se prueba en orden con la categoría de Google: lo más específico va primero.
const TIPOS: (TipoDeTienda & { es: RegExp })[] = [
  { nombre: 'Calzado', es: /zapat|calzad/, preguntan: 'qué números quedan', ve: 'los modelos con los números que quedan', demo: 'demo-moda' },
  { nombre: 'Mascotas', es: /mascota|animales|veterinari/, preguntan: 'marcas y precios', ve: 'los productos con su marca y precio', demo: 'demo-regalos' },
  { nombre: 'Bazar', es: /bazar|cuberter|menaje|decoraci/, preguntan: 'medidas y precios', ve: 'cada producto con sus medidas y precio', demo: 'demo-regalos' },
  { nombre: 'Cosmética', es: /cosmetic|cuidado de la piel|perfum|maquillaje/, preguntan: 'qué marcas tienen', ve: 'los productos por marca, con foto y precio', demo: 'demo-regalos' },
  { nombre: 'Regalos, joyería y accesorios', es: /regal|joyer|bijou|recuerdo|artesan|accesorios de moda/, preguntan: 'precios y modelos', ve: 'todos los productos con foto y precio', demo: 'demo-regalos' },
  { nombre: 'Talles grandes', es: /(talles|tallas) grandes/, preguntan: 'hasta qué talle tienen', ve: 'las prendas con todos los talles que hay', demo: 'demo-moda' },
  // Si además vende de mujer o de hombre, va como ropa.
  { nombre: 'Ropa infantil', es: /^(?!.*(mujer|hombre)).*(infantil|bebe|ropa de ninos|ropa para ninos)/, preguntan: 'talles por edad y precios', ve: 'la ropa con el talle de cada edad y el precio', demo: 'demo-moda' },
  { nombre: 'Ropa', es: /ropa|moda|boutique|indumentaria|lencer/, preguntan: 'talles y precios', ve: 'las prendas con sus talles y precios', demo: 'demo-moda' },
];

/** Por la categoría de Google Maps. Si no se reconoce, el general, que sirve para cualquier tienda. */
export function tipoDeTienda(subrubro: string | null | undefined): TipoDeTienda {
  const t = sinAcentos(subrubro ?? '');
  return TIPOS.find((x) => x.es.test(t)) ?? GENERAL;
}
