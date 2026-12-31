import { diaYHoraArgentina, fechaArgentina } from '../../common/utils/hora-argentina';
import { CIERRE_DEMO, CIERRE_REAL, ES_TIENDA_DE_EJEMPLO, ES_TIENDA_REAL, loVaAPensar, esBaja, esUnNo } from '../captacion/mensajes';
import { tipoDeTienda } from '../captacion/algoritmo';
import { OFRECE_DEMO, derivacionDe, esMarcaDeCierre } from '../instagram-ventas/contenido';
import { normalizar, otroRubroDeMarca } from './alta/rubros';

// Retomar la charla con quien dejó de contestar (pedido de Mateo, 19/12/2026): preguntó algo, Orbi le respondió y no
// escribió más. Va UN solo mensaje por charla, para siempre, y habla de lo que quedó pendiente: el alta a medio hacer, la
// tienda de ejemplo, los precios o lo que haya preguntado. Las piezas sin base; el cron es WhatsappVentasService.retomarCharlas.

const HORA_MS = 3_600_000;
/** Cuánto silencio hace falta, contado desde el último mensaje de cualquiera de los dos. */
export const SILENCIO_MS = 4 * HORA_MS;
/**
 * Tocó «Ver demo» o «Ver tienda real» y no escribió más: el cierre va antes, mientras todavía está mirando (pedido de
 * Mateo, 21/12/2026: ya consultan la demo y faltaba quien cierre la venta).
 */
export const SILENCIO_EJEMPLO_MS = HORA_MS;
/** Desde el último mensaje de la persona: WhatsApp deja escribir sin plantilla (y sin costo) hasta las 24 h. */
export const LIMITE_MS = 23 * HORA_MS;
/** Pasadas las 24 h, el cierre de la demo todavía sale con su plantilla (paga), hasta 3 días después de que escribió. */
export const LIMITE_CIERRE_MS = 72 * HORA_MS;
const DESDE = '09:00';
const HASTA = '21:00';

/** De día. Con 4 h de silencio y 23 h de límite, toda charla tiene un rato de día en el que entra. */
export function esHoraDeRetomar(ahora: Date): boolean {
  const { hhmm } = diaYHoraArgentina(ahora);
  return hhmm >= DESDE && hhmm < HASTA;
}

/** ¿Pasó el silencio y todavía se puede escribir? `ultimo`: el último mensaje de la charla, de quien sea. */
export function tocaRetomar(ultimoDeLaPersona: Date, ultimo: Date, ahora: Date, silencio = SILENCIO_MS, limite = LIMITE_MS): boolean {
  return ahora.getTime() - ultimo.getTime() >= silencio && ahora.getTime() - ultimoDeLaPersona.getTime() <= limite;
}

/**
 * Los primeros pasos del dueño (whatsapp-dueno-pasos.ts) siguen al día siguiente, a la mañana (pedido de Mateo, 24/12/2026).
 * Quien escribió antes de las 10:30 ya no entra en las 24 h de WhatsApp a esa hora: a ese se le escribe el mismo día, a la tarde.
 */
export function tocaSeguirLosPasos(ultimoDeLaPersona: Date, ahora: Date): boolean {
  if (!esHoraDeRetomar(ahora) || ahora.getTime() - ultimoDeLaPersona.getTime() > LIMITE_MS) return false;
  if (fechaArgentina(ahora) !== fechaArgentina(ultimoDeLaPersona)) return true;
  return diaYHoraArgentina(ultimoDeLaPersona).hhmm < '10:30' && diaYHoraArgentina(ahora).hhmm >= '18:00';
}

/** ¿Lo último que dijo cierra la charla (gracias, no, chau, lo voy a pensar)? A esa persona no se le insiste. */
export function cerroLaCharla(texto: string): boolean {
  if (esBaja(texto) || esUnNo(texto) || loVaAPensar(texto)) return true;
  const t = normalizar(texto).replace(/[^a-z0-9? ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.includes('?')) return false;
  if (/^(cancelar|cancela|no quiero|dejalo|basta|chau|adios|nos vemos|hasta luego)( |$)/.test(t)) return true;
  if (/(^| )(no (me |nos )?interesa|ya (tengo|tenemos) (tienda|pagina|web))( |$)/.test(t)) return true;
  return /(^| )gracias( |$)/.test(t) && t.split(' ').length <= 6;
}

export type Pendiente = 'empezar' | 'demo' | 'real' | 'precios' | 'ejemplo' | 'consulta';

/** Qué quedó pendiente, por lo que Orbi contestó a su último mensaje. */
export function pendienteDe(respuestas: string[], demoTienda: string): Pendiente {
  const todo = respuestas.join('\n');
  if (todo.includes(ES_TIENDA_REAL) || todo.includes('tiendas reales hechas con Órbita')) return 'real';
  if (todo.includes(demoTienda) || todo.includes(ES_TIENDA_DE_EJEMPLO) || todo.includes(ES_TIENDA_REAL)) return 'demo';
  if (/\$\s?\d/.test(todo)) return 'precios';
  // Pidió información y quedó sin contestar si quería ver la tienda de ejemplo.
  if (todo.trim().endsWith(OFRECE_DEMO)) return 'ejemplo';
  return 'consulta';
}

/** El mensaje fijo. `consulta` es el respaldo: ese lo escribe la IA, que sabe qué preguntó. */
export function textoParaRetomar(p: Pendiente, o: { turismo: boolean; dias: number }): string {
  const tuya = o.turismo ? 'tu página' : 'tu tienda';
  switch (p) {
    case 'empezar':
      return `Hola, quedó pendiente crear ${tuya}. Son unas preguntas por acá y tenés ${o.dias} días gratis, sin tarjeta. ¿La armamos?`;
    case 'real':
    case 'demo':
      return o.turismo
        ? textoParaRetomar('consulta', o)
        : `Hola, ¿pudiste ver la tienda de ejemplo? Si te gustó, armamos la tuya por acá: tenés ${o.dias} días gratis, sin tarjeta.`;
    // Termina con la misma pregunta de siempre: un "sí" suelto abre la demo (WhatsappVentasService.aceptoLaDemo).
    case 'ejemplo':
      return o.turismo ? textoParaRetomar('consulta', o) : `Hola, cuando quieras seguimos: podés probar ${o.dias} días gratis, sin tarjeta. ${OFRECE_DEMO}`;
    case 'precios':
      return `Hola, ¿te quedó alguna duda con los precios? Podés probar ${o.dias} días gratis, sin tarjeta, y después decidís.`;
    case 'consulta':
      return `Hola, ¿te quedó alguna duda? Si querés, seguimos por acá y armamos ${tuya}.`;
  }
}

/** A quien ya tiene su tienda: en vez de recordarle la demo, lo que suma Órbita (pedido de Mateo, 22/12/2026). */
export const textoConTiendaPropia = (dias: number) =>
  'Hola, por si te sirve para lo que ya tenés: con Órbita un asistente carga productos y puede atender a tus clientes por WhatsApp, ' +
  `publicás en Instagram desde el panel y sumás juegos con premio, cupones y descuentos programados. Son ${dias} días gratis con todo incluido. ¿Qué te gustaría mejorar de tu tienda?`;

/** El botón «Tengo una duda» del cierre: no es una opción del menú, se contesta aparte (WhatsappVentasService.atender). */
export const DUDA = 'ORB_DUDA';
export const PIDE_LA_DUDA = 'Dale, escribí tu duda por acá y te la contestamos.';

/**
 * El cierre después de «Ver demo» o «Ver tienda real» (pedido de Mateo, 21/12/2026): qué le pareció, cómo quedaría la suya
 * y lo que trae Órbita, con «Sí, armala» y «Tengo una duda». Todo lo que nombra lo tiene la prueba gratis (la carga por
 * fotos por WhatsApp, después, es del Avanzado). `negocio` y `subrubro`: los de la captación, si los hay.
 */
export function cierreDelEjemplo(p: 'demo' | 'real', o: { negocio: string | null; subrubro: string | null; dias: number }): string {
  // El mismo texto que la plantilla (CIERRE_DEMO y CIERRE_REAL), para que no se separen.
  return (p === 'demo' ? CIERRE_DEMO : CIERRE_REAL).cuerpo
    .replace('La de {{1}}', o.negocio ? `La de ${o.negocio}` : 'La tuya')
    .replace('{{2}}', tipoDeTienda(o.subrubro).ve)
    .replace('25 días', `${o.dias} días`);
}

/** Con qué contesta la IA cuando no hay nada para retomar. */
const NADA = /^\W*nada\W*$/i;

/** Lo que se le pide a la IA para retomar una consulta. Va al final de la charla, como una indicación. */
export const PEDIDO_A_LA_IA =
  '[Indicación de Órbita, no la escribió la persona] La persona no contestó más desde tu último mensaje, hace unas horas. ' +
  'Escribile UN solo mensaje corto, de una o dos oraciones, para retomar lo puntual que preguntó o quedó pendiente, como lo haría una persona por chat. ' +
  'Nombrá eso que le interesaba. Si vos le habías hecho una pregunta, volvé a hacérsela con otras palabras. ' +
  'No repitas lo que ya le explicaste, no inventes nada, no pongas precios ni links, y no le reclames que no contestó. ' +
  'Si se despidió, dijo que no o no quedó nada pendiente, respondé solamente: NADA';

/**
 * El equipo venía hablando y activa a Orbi en la charla (pedido de Mateo, 23/12/2026): qué hace la IA cuando lo pendiente no es
 * un «Sí, armala» ni un mensaje sin contestar.
 */
export const PEDIDO_AL_ACTIVAR =
  '[Indicación de Órbita, no la escribió la persona] Hasta recién atendía esta charla una persona del equipo y desde ahora seguís vos. Mirá qué quedó pendiente. ' +
  'Si la persona quedó en crear su tienda o su página ahora, respondé solamente: ARMAR. ' +
  'Si espera una respuesta que podés darle, escribile UN solo mensaje corto, de una o dos oraciones, para seguir con eso, sin repetir lo ya dicho, sin inventar nada y sin precios ni links. ' +
  'Si ya le contestaron todo, se despidió, dijo que no, o espera algo que solo puede hacer el equipo (una llamada, un archivo, un arreglo especial), respondé solamente: NADA';

/** La IA dice que la persona quedó en armar su tienda (PEDIDO_AL_ACTIVAR). */
export const diceArmar = (respuesta: string | null): boolean => /^\W*armar\W*$/i.test(respuesta ?? '');

/** Lo que escribió la IA: el mensaje, `nada` si no hay que escribirle, o `fijo` si no sirve y va el de respaldo. */
export function leerDeLaIa(respuesta: string | null): { texto: string } | 'nada' | 'fijo' {
  const t = (respuesta ?? '').trim();
  if (NADA.test(t) || esMarcaDeCierre(t)) return 'nada';
  if (!t || t.length > 350 || /https?:|www\.|\$\s?\d|\[/.test(t) || derivacionDe(t) || otroRubroDeMarca(t)) return 'fijo';
  return { texto: t.replace(/\s*\n+\s*/g, ' ') };
}
