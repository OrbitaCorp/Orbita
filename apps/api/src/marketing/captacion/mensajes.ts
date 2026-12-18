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
  id: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';
  nombre: string;
  /** El cuerpo con {{1}}, {{2}}… como se le manda a Meta. */
  cuerpo: string;
  /** Qué va en cada variable, en orden. */
  variables: (keyof Datos)[];
  /** El texto solo tiene sentido a la mañana. */
  soloManana?: boolean;
  /** Lleva los botones de respuesta rápida (BOTONES_CAPTACION). */
  botones?: boolean;
}

/** La forma de decir que sí que piden las plantillas explicativas. */
export const QUIERO_PROBAR = 'Quiero probar';
export const CONTAME_MAS = 'Contame más';
export const NO_ME_INTERESA = 'No me interesa';
/**
 * Los botones de respuesta rápida de H, I y J (pedido de Mateo, 18/12: "escribir, qué pajita"). Meta los devuelve como un
 * mensaje de texto con el título del botón: «Quiero probar» arranca el alta, «Contame más» lo contesta Orbi con el mensaje
 * en la charla, y «No me interesa» es una baja (esBaja). Si en vez de tocar un botón escriben, contesta Orbi igual.
 */
export const BOTONES_CAPTACION = [QUIERO_PROBAR, CONTAME_MAS, NO_ME_INTERESA] as const;

// Las que se mandan desde el 17/12 (pedido de Mateo): después de las primeras tandas no convenció ninguna de las cortas
// (A–D) y se reemplazaron por estas, que explican de entrada qué es Órbita (la tienda se arma sola y se maneja desde el
// panel, con cupones, descuentos, juegos y plantillas; también por WhatsApp, sin que sea lo principal), qué cuesta (los
// 25 días gratis y el precio de la campaña «Primeros 30 comercios») y dónde vernos (la web y el Instagram), y piden un
// «Quiero probar» para arrancar el alta. Si la campaña cambia de precio o de
// meses, hay que hacer plantillas nuevas: Meta aprueba el texto tal cual.
// Meta no acepta una variable al principio ni al final del cuerpo.
//
// Desde el 18/12 van con botones (H, I, J: el mismo texto que E, F y G con otro cierre). Mientras Meta no aprueba ninguna
// con botones, siguen saliendo E, F y G (ver variantesParaEnviar).
const CIERRE_H = `Si les interesa, toquen "${QUIERO_PROBAR}" y la armamos por acá, o escríbannos lo que quieran saber. Si prefieren conocernos antes, estamos en Instagram: instagram.com/orbita.site`;
const CIERRE_I = `Si les interesa, toquen "${QUIERO_PROBAR}" y arrancamos por acá, o escríbannos cualquier duda. Nuestro Instagram, por si quieren vernos: instagram.com/orbita.site`;
const CIERRE_J = `Si les interesa, toquen "${QUIERO_PROBAR}" y la armamos por acá, o escríbannos lo que quieran saber. Y si quieren ver lo que hacemos: instagram.com/orbita.site`;

const SIN_BOTONES: Variante[] = [
  {
    id: 'E',
    nombre: 'orbita_captacion_e',
    cuerpo:
      'Hola, qué tal? Les escribimos del equipo de Órbita, una plataforma para que cualquier negocio arme su tienda online solo.\n\n' +
      'La tienda se arma en un rato: suben las fotos y los precios (hasta por WhatsApp) y les queda lista, con su link para pasar a los clientes. Después la manejan desde su panel en orbita.site, donde pueden hacer muchísimo más: cupones, descuentos, juegos para sus clientes, plantillas de diseño, pedidos y estadísticas. Y lo del día a día, también desde WhatsApp.\n\n' +
      'Estamos buscando comercios como {{1}} para que la prueben: son 25 días gratis y después $10.000 por mes los primeros 3 meses.\n\n' +
      `Si les interesa, respondan "${QUIERO_PROBAR}" y la armamos por acá. Si prefieren conocernos antes, estamos en Instagram: instagram.com/orbita.site`,
    variables: ['negocio'],
  },
  {
    id: 'F',
    nombre: 'orbita_captacion_f',
    cuerpo:
      'Hola, qué tal? Somos del equipo de Órbita. Una pregunta: a {{1}} le serviría tener su propia tienda online?\n\n' +
      'Con Órbita la arman solos en un rato, subiendo las fotos y los precios (se puede hasta por WhatsApp). Desde su panel en orbita.site manejan todo: productos, pedidos, cupones, descuentos, juegos para sus clientes y el diseño de la tienda, con plantillas para elegir.\n\n' +
      'Tienen 25 días gratis y después $10.000 por mes los primeros 3 meses.\n\n' +
      `Si les interesa, respondan "${QUIERO_PROBAR}" y arrancamos por acá. Nuestro Instagram, por si quieren vernos: instagram.com/orbita.site`,
    variables: ['negocio'],
  },
  {
    id: 'G',
    nombre: 'orbita_captacion_g',
    cuerpo:
      'Hola, qué tal? Somos del equipo de Órbita. Con Órbita cualquier negocio arma su tienda online solo: suben las fotos y los precios y les queda una tienda con su link para pasar a los clientes.\n\n' +
      'Todo se gestiona desde su panel en orbita.site: cupones, descuentos, juegos y promociones, plantillas y diseño de la tienda, pedidos y estadísticas. Lo más rápido, como cargar un producto, también se puede hacer por WhatsApp.\n\n' +
      'Son 25 días gratis y después $10.000 por mes los primeros 3 meses.\n\n' +
      `Si les interesa, respondan "${QUIERO_PROBAR}" y la armamos por acá. Y si quieren ver lo que hacemos: instagram.com/orbita.site`,
    variables: [],
  },
];

/** El cuerpo de E, F o G sin su último párrafo (el que pide escribir «Quiero probar»), con otro cierre. */
const conCierre = (v: Variante, cierre: string) => v.cuerpo.slice(0, v.cuerpo.lastIndexOf('\n\n') + 2) + cierre;
const [E, F, G] = SIN_BOTONES;

export const VARIANTES: Variante[] = [
  { id: 'H', nombre: 'orbita_captacion_h', cuerpo: conCierre(E, CIERRE_H), variables: E.variables, botones: true },
  { id: 'I', nombre: 'orbita_captacion_i', cuerpo: conCierre(F, CIERRE_I), variables: F.variables, botones: true },
  { id: 'J', nombre: 'orbita_captacion_j', cuerpo: conCierre(G, CIERRE_J), variables: G.variables, botones: true },
  ...SIN_BOTONES,
];

/** Entre las aprobadas, las de botones si hay alguna; si no, las demás (E, F y G mientras Meta revisa H, I y J). */
export function variantesParaEnviar(aprobadas: Variante[]): Variante[] {
  const conBotones = aprobadas.filter((v) => v.botones);
  return conBotones.length ? conBotones : aprobadas;
}

/**
 * Las de las primeras tandas (14/12 al 17/12). Ya no se mandan, pero siguen acá: hay tiendas que las recibieron y
 * todavía pueden contestar (ver esOfertaDeTienda), y los envíos fallidos se buscan también por estos nombres.
 */
export const VARIANTES_ANTERIORES: Variante[] = [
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
export const esOfertaDeTienda = (texto: string) =>
  /una de ejemplo para que la vean|le serviría tener su tienda online/.test(texto) || esExplicativa(texto);

/** El primer mensaje ya explicó todo y pidió un «Quiero probar» (E a J): a la respuesta no va la presentación. */
export const esExplicativa = (texto: string) => texto.includes(`"${QUIERO_PROBAR}"`);

/** El título de uno de los botones, tal cual (Meta lo devuelve como texto). */
export const esBotonDeCaptacion = (texto: string, boton: (typeof BOTONES_CAPTACION)[number]) => normalizar(texto) === normalizar(boton);

/** «Quiero probar», «sí», «me interesa»… a una plantilla explicativa: arranca el alta. */
export function quiereProbar(texto: string): boolean {
  const t = normalizar(texto);
  if (/\bno\b/.test(t)) return false;
  // Una frase con "quiero probar" o "me interesa" adentro, o una respuesta corta que es un sí. Un "si" suelto en una
  // frase ("si me pasan el precio…") no alcanza: eso lo contesta Orbi.
  return (
    /\b(quiero probar|quiero probarla|queremos probar|probemos|me interesa|nos interesa)\b/.test(t) ||
    /^(si|dale|ok|de una|si dale|dale si|si quiero|quiero|probar|arranquemos|bueno|claro|si claro|perfecto)$/.test(t)
  );
}

/** "Lo voy a pensar" a una plantilla que ya tenía el Instagram: no se lo volvemos a pasar. */
export const DESPEDIDA_PENSARLO_SIN_IG = 'Dale, sin apuro. Cuando quieran, nos escriben por acá y la armamos.';

/** Pidieron probar pero el alta por chat está apagada: a la web. */
export const aLaWeb = (sitio: string, dias: number) =>
  `Genial! La arman en unos minutos desde ${sitio.replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '')}, con ${dias} días gratis. Cualquier duda, les sigue contestando Orbi, el asistente del equipo.`;

export const NOMBRE_RECORDATORIO = 'orbita_captacion_recordatorio';
const CUERPO_RECORDATORIO = 'Hola! Capaz se perdió el mensaje que le mandamos a {{1}}. Si no les sirve, todo bien.';

const EJEMPLO: Datos = { negocio: 'Nébula Moda', localidad: 'Puerto Iguazú' };

const completar = (cuerpo: string, valores: string[]) => cuerpo.replace(/\{\{(\d)\}\}/g, (_, n) => valores[Number(n) - 1] ?? '');

const plantilla = (name: string, text: string, ejemplo: string[], botones: readonly string[] = []) => ({
  name,
  language: IDIOMA,
  category: 'MARKETING',
  components: [
    // Meta rechaza un ejemplo en un cuerpo sin variables.
    { type: 'BODY', text, ...(ejemplo.length ? { example: { body_text: [ejemplo] } } : {}) },
    { type: 'FOOTER', text: PIE },
    // Respuesta rápida: al enviar no llevan parámetros (Meta devuelve el título del botón como texto).
    ...(botones.length ? [{ type: 'BUTTONS', buttons: botones.map((t) => ({ type: 'QUICK_REPLY', text: t })) }] : []),
  ],
});

export const plantillaDeVariante = (v: Variante) => plantilla(v.nombre, v.cuerpo, v.variables.map((k) => EJEMPLO[k]), v.botones ? BOTONES_CAPTACION : []);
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
  return /gracias por (comunicarte|comunicarse|escribir|escribirnos|contactar|contactarte|contactarnos|tu mensaje|su mensaje)|(en breve|a la brevedad|en un rato|en un ratito|lo antes posible) (te|le|les) (respondemos|responderemos|contestamos|contestaremos|atendemos|atenderemos)|horarios? de atencion|bienvenid[oa]s? a |no estamos disponibles/.test(normalizar(texto));
}

/** ¿Pregunta el precio? Eso lo contesta Orbi directo, sin la presentación. */
export const preguntaElPrecio = (texto: string) => /\b(cuanto|costo|cuesta|cuestan|sale|salen|abono|mensualidad)\b/.test(normalizar(texto));

/** "Lo voy a pensar", "más adelante": se despide sin insistir y se le deja el Instagram. */
export const loVaAPensar = (texto: string) => /(lo|la) (voy a |vamos a )?(pensar|pienso|pensamos|analizar|ver despues|vemos)|mas adelante|despues (veo|vemos|te aviso|les aviso)|por ahora no/.test(normalizar(texto));

export const esUnNo = (texto: string) => /^(no|nop|nope|no no)$/.test(normalizar(texto));

export const DESPEDIDA_PENSARLO = `Dale, sin apuro. Si quieren, nos siguen en Instagram? Nos ayuda un montón: ${INSTAGRAM}`;
export const DESPEDIDA_NO = 'Dale, sin problema. Que anden muy bien!';
export const RESPUESTA_A_LA_BAJA = 'Listo, no te escribimos más. ¡Que te vaya muy bien!';
