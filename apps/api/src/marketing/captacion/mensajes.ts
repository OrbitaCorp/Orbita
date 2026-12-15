// Los mensajes de la captación de tiendas por WhatsApp (docs/marketing/CAPTACION-WHATSAPP.md). Los textos los aprobó el
// equipo (14/12): cortos, como los escribiría una persona, siempre desde "el equipo de Órbita" y sin nombres propios.
// El primero y el recordatorio son plantillas (se le escribe a alguien que no escribió en las últimas 24 h; Meta las
// aprueba antes). Lo que sigue a la respuesta son textos comunes, de a uno.
import { IDIOMA, limpiarParametro } from '../../whatsapp/plantillas';

/** El pie gris: la forma de darse de baja, sin botón. */
export const PIE = 'Respondé BAJA si no querés recibir más mensajes.';

export const INSTAGRAM = 'https://www.instagram.com/orbita.site/';

type Datos = { negocio: string; localidad: string };

interface Variante {
  id: 'A' | 'B' | 'C' | 'D';
  nombre: string;
  /** El cuerpo con {{1}}, {{2}}… como se le manda a Meta. */
  cuerpo: string;
  /** Qué va en cada variable, en orden. */
  variables: (keyof Datos)[];
  /** El texto solo tiene sentido a la mañana. */
  soloManana?: boolean;
}

// Meta no acepta una variable al principio ni al final del cuerpo.
export const VARIANTES: Variante[] = [
  {
    id: 'A',
    nombre: 'orbita_captacion_a',
    cuerpo: 'Hola! Cómo andan? Les escribimos del equipo de Órbita. Una consulta, en {{1}} tienen página para ver los productos o venden todo por WhatsApp e Insta?',
    variables: ['negocio'],
  },
  {
    id: 'B',
    nombre: 'orbita_captacion_b',
    soloManana: true,
    cuerpo: 'Buen día! Somos del equipo de Órbita. Pregunta rápida para {{1}}: les pasa que les preguntan precios todo el día por mensaje?',
    variables: ['negocio'],
  },
  // La "c" original sonaba a que armábamos la tienda a medida (14/12, Mateo): se cambió por estas dos, que dicen que cada
  // negocio se la arma solo. La plantilla vieja (orbita_captacion_c) quedó en Meta sin usar.
  {
    id: 'C',
    nombre: 'orbita_captacion_c2',
    cuerpo: 'Hola, qué tal? Somos del equipo de Órbita. Con Órbita cualquier negocio se arma su tienda online solo, subiendo las fotos y los precios. Les paso una de ejemplo para que la vean?',
    variables: [],
  },
  {
    id: 'D',
    nombre: 'orbita_captacion_d',
    cuerpo: 'Hola, qué tal? Somos del equipo de Órbita. Una pregunta: a {{1}} le serviría tener su tienda online, con las fotos y los precios, y que se arme sola en un rato?',
    variables: ['negocio'],
  },
];

/** El texto que mandamos ofrecía algo (un "no" es un no); en A y B es una pregunta de charla y un "no" sigue la conversación. */
export const esOfertaDeTienda = (texto: string) => /una de ejemplo para que la vean|le serviría tener su tienda online/.test(texto);

export const NOMBRE_RECORDATORIO = 'orbita_captacion_recordatorio';
const CUERPO_RECORDATORIO = 'Hola! Capaz se perdió el mensaje que le mandamos a {{1}}. Si no les sirve, todo bien.';

const EJEMPLO: Datos = { negocio: 'Nébula Moda', localidad: 'Puerto Iguazú' };

const completar = (cuerpo: string, valores: string[]) => cuerpo.replace(/\{\{(\d)\}\}/g, (_, n) => valores[Number(n) - 1] ?? '');

const plantilla = (name: string, text: string, ejemplo: string[]) => ({
  name,
  language: IDIOMA,
  category: 'MARKETING',
  components: [
    // Meta rechaza un ejemplo en un cuerpo sin variables.
    { type: 'BODY', text, ...(ejemplo.length ? { example: { body_text: [ejemplo] } } : {}) },
    { type: 'FOOTER', text: PIE },
  ],
});

export const plantillaDeVariante = (v: Variante) => plantilla(v.nombre, v.cuerpo, v.variables.map((k) => EJEMPLO[k]));
export const plantillaRecordatorioCaptacion = () => plantilla(NOMBRE_RECORDATORIO, CUERPO_RECORDATORIO, [EJEMPLO.negocio]);

function armarMensaje(cuerpo: string, variables: (keyof Datos)[], datos: Datos) {
  const porDefecto: Datos = { negocio: 'su comercio', localidad: 'Misiones' };
  const valores = variables.map((k) => limpiarParametro(datos[k], porDefecto[k]));
  return {
    componentes: valores.length ? [{ type: 'body', parameters: valores.map((text) => ({ type: 'text', text })) }] : [],
    texto: completar(cuerpo, valores),
  };
}

/** Los componentes del envío y el texto tal como le llega (queda guardado en la charla, para que Orbi sepa qué se le dijo). */
export const mensajeDeVariante = (v: Variante, datos: Datos) => armarMensaje(v.cuerpo, v.variables, datos);
export const mensajeRecordatorio = (datos: Datos) => armarMensaje(CUERPO_RECORDATORIO, ['negocio'], datos);
export const ejemploDe = (v: Variante) => mensajeDeVariante(v, EJEMPLO).texto;

// ── Cuando contestan ────────────────────────────────────────────────────────

const ULTIMO_BLOQUE = 'O si prefieren hacerla por su cuenta, entran a ';

/** Lo que se le manda, de a uno, a la primera respuesta. `alta`: si está prendido crear la tienda por WhatsApp. */
export function bloquesDeRespuesta(o: { demo: string; sitio: string; dias: number; alta: boolean }): string[] {
  const sitio = o.sitio.replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');
  return [
    'Genial, gracias por responder 🙌',
    'Es simple: suben las fotos con el precio y les queda un link para pasar a los clientes',
    `Miren esta de ejemplo: ${o.demo}`,
    o.alta
      ? 'Si les gusta, la armamos acá mismo. Escriban "quiero crear mi tienda" y les voy preguntando de a poco. Soy Orbi, el asistente del equipo'
      : 'Les sigue contestando Orbi, el asistente del equipo. Si prefieren hablar con una persona, avisen',
    `${ULTIMO_BLOQUE}${sitio}. En los dos casos tienen ${o.dias} días gratis`,
  ];
}

export const esElUltimoBloque = (texto: string) => texto.startsWith(ULTIMO_BLOQUE);

const normalizar = (texto: string) =>
  texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zñ ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Pide que no le escriban más. Solo frases inequívocas: un "no" suelto puede contestar otra pregunta. */
export function esBaja(texto: string): boolean {
  return /^(baja|de ?baja|dar(me)? de baja|stop|no (me )?(escriban|escribas|manden|mandes|molesten)( mas)?( mensajes)?|no quiero (recibir )?(mas )?mensajes|no (me )?interesa|no gracias)( por favor| gracias)?$/.test(normalizar(texto));
}

/** El saludo automático de WhatsApp Business: no contestó nadie todavía. */
export function esRespuestaAutomatica(texto: string): boolean {
  return /gracias por (comunicarte|comunicarse|escribir|escribirnos|contactar|contactarte|contactarnos|tu mensaje|su mensaje)|(en breve|a la brevedad) (te|le|les) (respondemos|responderemos|contestamos|atendemos|atenderemos)|horarios? de atencion|bienvenid[oa]s? a |no estamos disponibles/.test(normalizar(texto));
}

/** ¿Pregunta el precio? Eso lo contesta Orbi directo, sin la presentación. */
export const preguntaElPrecio = (texto: string) => /\b(cuanto|costo|cuesta|cuestan|sale|salen|abono|mensualidad)\b/.test(normalizar(texto));

/** "Lo voy a pensar", "más adelante": se despide sin insistir y se le deja el Instagram. */
export const loVaAPensar = (texto: string) => /(lo|la) (voy a |vamos a )?(pensar|pienso|pensamos|analizar|ver despues|vemos)|mas adelante|despues (veo|vemos|te aviso|les aviso)|por ahora no/.test(normalizar(texto));

export const esUnNo = (texto: string) => /^(no|nop|nope|no no)$/.test(normalizar(texto));

export const DESPEDIDA_PENSARLO = `Dale, sin apuro. Si quieren, nos siguen en Instagram? Nos ayuda un montón: ${INSTAGRAM}`;
export const DESPEDIDA_NO = 'Dale, sin problema. Que anden muy bien!';
export const RESPUESTA_A_LA_BAJA = 'Listo, no te escribimos más. ¡Que te vaya muy bien!';

// ── Instagram ───────────────────────────────────────────────────────────────
// Instagram no deja mandar un primer mensaje por API (solo contestar dentro de las 24 h): estos textos los copia y los
// manda una persona desde la app, con el mismo tono de arriba. Sin plantillas ni aprobación de Meta.

export type TipoInstagram = 'primero' | 'despues-de-whatsapp' | 'recordatorio';

const TEXTO_DESPUES_DE_WHATSAPP =
  'Hola! Les escribimos por WhatsApp, del equipo de Órbita. Por si les queda más cómodo por acá: es una herramienta para que {{1}} tenga su tienda online, subiendo las fotos y los precios. Les paso un ejemplo?';

/** El enlace que abre el chat con la cuenta en la app de Instagram. */
export const enlaceDeInstagram = (usuario: string) => `https://ig.me/m/${usuario.replace(/^@+/, '')}`;

/**
 * El mensaje de Instagram de cada paso. `primero`: sin WhatsApp (o no les llegó), se turnan las mismas variantes de
 * arriba (la "B" solo a la mañana). `despues-de-whatsapp`: el mismo negocio por el otro canal. `recordatorio`: el de
 * WhatsApp.
 */
export function mensajeDeInstagram(tipo: TipoInstagram, datos: Datos, o: { turno: number; manana: boolean }): string {
  if (tipo === 'recordatorio') return mensajeRecordatorio(datos).texto;
  if (tipo === 'despues-de-whatsapp') return armarMensaje(TEXTO_DESPUES_DE_WHATSAPP, ['negocio'], datos).texto;
  const usables = VARIANTES.filter((v) => o.manana || !v.soloManana);
  return mensajeDeVariante(usables[o.turno % usables.length], datos).texto;
}
