// Cómo se reconoce en el chat que el dueño quiere pagar su plan, o que no. Aparte de la charla para poder probarlo solo.
//
// Lo usan el alta por WhatsApp y el asistente del dueño, donde se habla todo el día de pagos que NO son el del plan
// ("¿qué pedidos están pendientes de pago?"): por eso se pide una frase clara y se descarta lo que habla de ventas.

import { normalizar } from './rubros';

/** Los botones del aviso del día que vence la prueba (plantilla de WhatsApp: llegan como el texto del botón). */
export const BOTON_PAGAR = 'Quiero pagar';
export const BOTON_NO_PAGAR = 'No quiero pagar';

const limpio = (t: string) => normalizar(t).replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim();

/** Hablan de las ventas de la tienda, no del plan de Órbita. */
const DE_SUS_VENTAS = /\b(client\w*|pedido\w*|compra\w*|venta\w*|proveedor\w*|envio\w*|medios? de pago|formas? de pago|pendientes?)\b/;
const PLAN = /\b(plan|suscripcion|mensualidad|abono|orbita)\b/;
const PEDIDOS = [
  /\b(quiero|quisiera|querria|necesito|puedo|podria|voy a|deseo)\s+(pagar|abonar)(lo|la|les)?\b/,
  /\b(como|donde)\s+(hago|hacemos|puedo hacer)\s+para\s+(pagar|abonar)(lo|la|les)?\b/,
  // "como pago" y no "cómo pagó María": solo si termina ahí o sigue hablando del plan.
  /\b(como|donde)\s+(pago|abono)(\s+(el|la|esto|ahora|con|por|en|les)\b|$)/,
  /\b(link|enlace)\s+(de|para|del)\s+(el\s+)?(pago|pagar|abonar)\b/,
  /\b(activar|activo|activame|renovar|renuevo|pagar|abonar|contratar)\s+(el|mi|la|un)?\s*(plan|suscripcion|mensualidad|abono|orbita)\b/,
  /\bcuanto\s+(les\s+)?debo\b/,
  /\b(vencio|termino|terminaron|acabo|se acabaron)\b.{0,25}\b(prueba|dias gratis)\b/,
];
const NO_QUIERE = /^(no|por ahora no|no gracias)\s+(quiero|quisiera|voy a|deseo|me interesa|pienso)\s+(pagar|abonar|activar|seguir|renovar)/;

/** ¿Tocó uno de los botones del aviso? (o escribió exactamente eso) */
export const esBotonDePago = (t: string): boolean => [BOTON_PAGAR, BOTON_NO_PAGAR].some((b) => limpio(b) === limpio(t));

/** "No quiero pagar": la otra opción del aviso. Se mira antes que esPedidoDePago, que la contiene. */
export const esNoQuierePagar = (t: string): boolean => NO_QUIERE.test(limpio(t));

export function esPedidoDePago(t: string): boolean {
  const x = limpio(t);
  if (esNoQuierePagar(t) || /\bno\s+(quiero|voy a|pienso|deseo)\s+(pagar|abonar|activar)\b/.test(x)) return false;
  if (DE_SUS_VENTAS.test(x) && !PLAN.test(x)) return false;
  return PEDIDOS.some((p) => p.test(x));
}
