// Los mensajes de la captación de tiendas por WhatsApp (docs/marketing/CAPTACION-WHATSAPP.md). Los textos los aprobó el
// equipo (14/12): cortos, como los escribiría una persona, siempre desde "el equipo de Órbita" y sin nombres propios.
// El primero y el segundo son plantillas (se le escribe a alguien que no escribió en las últimas 24 h; Meta las
// aprueba antes). Lo que sigue a la respuesta son textos comunes, de a uno.
import { IDIOMA, limpiarParametro } from '../../whatsapp/plantillas';
import { tipoDeTienda } from './algoritmo';

/** El pie gris: la forma de darse de baja, sin botón. */
export const PIE = 'Respondé BAJA si no querés recibir más mensajes.';

export const INSTAGRAM = 'https://www.instagram.com/orbita.site/';

type Datos = { negocio: string; localidad: string; subrubro?: string | null; link?: string };
/** `preguntan` y `ve` salen del tipo de tienda del lead (algoritmo.ts). */
type Dato = 'negocio' | 'localidad' | 'preguntan' | 've' | 'link';

export interface Variante {
  id: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M' | 'N' | 'P' | 'Q' | 'R' | 'S' | 'T' | 'V' | 'W' | 'X' | 'Y' | 'Z' | 'K2' | 'L2' | 'M2' | 'S2';
  nombre: string;
  /** El cuerpo con {{1}}, {{2}}… como se le manda a Meta. */
  cuerpo: string;
  /** Qué va en cada variable, en orden. */
  variables: Dato[];
  /** El texto solo tiene sentido a la mañana. */
  soloManana?: boolean;
  /** Los botones de respuesta rápida que lleva. */
  botones?: readonly string[];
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

/**
 * Los botones de K, L, M y N (pedido de Mateo, 19/12). También son de respuesta rápida y no links: al tocarlos la tienda
 * nos escribe, queda como respondida y se le puede seguir hablando gratis 24 h. El link lo manda Orbi en el momento, y el
 * de la tienda real sale del directorio (WhatsappVentasService.mostrarEjemplo), sin atar la plantilla a un cliente.
 */
export const QUIERO_MI_TIENDA = 'Quiero mi tienda';
export const VER_DEMO = 'Ver demo';
export const VER_TIENDA_REAL = 'Ver tienda real';
export const BOTONES_MISIONES = [QUIERO_MI_TIENDA, VER_DEMO, VER_TIENDA_REAL] as const;

// Las que se mandan desde el 17/12 (pedido de Mateo): después de las primeras tandas no convenció ninguna de las cortas
// (A–D) y se reemplazaron por estas, que explican de entrada qué es Órbita (la tienda se arma sola y se maneja desde el
// panel, con cupones, descuentos, juegos y plantillas; también por WhatsApp, sin que sea lo principal), qué cuesta (los
// 25 días gratis y el precio de la campaña «Primeros 30 comercios») y dónde vernos (la web y el Instagram), y piden un
// «Quiero probar» para arrancar el alta. Si la campaña cambia de precio o de
// meses, hay que hacer plantillas nuevas: Meta aprueba el texto tal cual.
// Meta no acepta una variable al principio ni al final del cuerpo.
//
// El 18/12 se pidieron con botones (H, I, J: el mismo texto que E, F y G con otro cierre). Desde el 19/12 se mandan solo K a N.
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

// Las del 19/12 (pedido de Mateo): dicen que Órbita es de Misiones y los botones muestran la demo o una tienda real. K, L y
// M son E, F y G con esos cambios; N es corta y pide poco. "Con todo incluido" y "desde": la prueba trae el Avanzado, y el
// manejo por WhatsApp y los juegos siguen después solo con ese plan ($10.000 es el Base de la campaña).
const PRECIO = 'Son 25 días gratis con todo incluido y después desde $10.000 por mes los primeros 3 meses.';
const CIERRE_MISIONES = `Si les interesa, toquen "${QUIERO_MI_TIENDA}" y la armamos por acá. También pueden ver una demo o una tienda real con los botones, o escribirnos lo que quieran saber. Nuestro Instagram: instagram.com/orbita.site`;

const DE_MISIONES: Variante[] = [
  {
    id: 'K',
    nombre: 'orbita_captacion_k',
    cuerpo:
      'Hola, qué tal? Les escribimos del equipo de Órbita, de Misiones. Es una plataforma para que cualquier negocio arme su tienda online solo.\n\n' +
      'La tienda se arma en un rato: suben las fotos y los precios (hasta por WhatsApp) y les queda lista, con su link para pasar a los clientes. Después la manejan desde su panel en orbita.site, con cupones, descuentos, juegos para sus clientes, plantillas de diseño, pedidos y estadísticas.\n\n' +
      `Estamos buscando comercios de la provincia como {{1}} para que la prueben. ${PRECIO}\n\n` +
      CIERRE_MISIONES,
    variables: ['negocio'],
    botones: BOTONES_MISIONES,
  },
  {
    id: 'L',
    nombre: 'orbita_captacion_l',
    cuerpo:
      'Hola, qué tal? Somos del equipo de Órbita, de Misiones. Una pregunta: a {{1}} le serviría tener su propia tienda online?\n\n' +
      'Con Órbita la arman solos en un rato, subiendo las fotos y los precios (se puede hasta por WhatsApp). Desde su panel en orbita.site manejan todo: productos, pedidos, cupones, descuentos, juegos para sus clientes y el diseño de la tienda, con plantillas para elegir.\n\n' +
      `${PRECIO}\n\n` +
      CIERRE_MISIONES,
    variables: ['negocio'],
    botones: BOTONES_MISIONES,
  },
  {
    id: 'M',
    nombre: 'orbita_captacion_m',
    cuerpo:
      'Hola, qué tal? Somos del equipo de Órbita, de Misiones. Con Órbita cualquier negocio arma su tienda online solo: suben las fotos y los precios y les queda una tienda con su link para pasar a los clientes.\n\n' +
      'Todo se gestiona desde su panel en orbita.site: cupones, descuentos, juegos y promociones, plantillas y diseño de la tienda, pedidos y estadísticas. Lo más rápido, como cargar un producto, también se puede hacer por WhatsApp.\n\n' +
      `${PRECIO}\n\n` +
      CIERRE_MISIONES,
    variables: [],
    botones: BOTONES_MISIONES,
  },
  {
    id: 'N',
    nombre: 'orbita_captacion_n',
    cuerpo:
      'Hola! Somos de Órbita, de Misiones. Queremos que {{1}} vea cómo queda su tienda online: contestan unas preguntas, nos pasan por acá las fotos de 5 productos y ya tienen su link para compartir.\n\n' +
      'Son 25 días gratis. Si no les gusta, no pagan nada.\n\n' +
      `Toquen "${QUIERO_MI_TIENDA}" y arrancamos, o miren antes una demo o una tienda real.`,
    variables: ['negocio'],
    botones: BOTONES_MISIONES,
  },
];

// Las que se adaptan (pedido de Mateo, 19/12): un solo texto para todos los tipos de tienda, y lo que cambia va en variables.
const CIERRE_CORTO = `"${QUIERO_MI_TIENDA}" y arrancamos, o miren antes una demo o una tienda real.`;
const ADAPTABLE: Variante = {
  id: 'P',
  nombre: 'orbita_captacion_p',
  cuerpo:
    'Hola! Somos de Órbita, de Misiones. En {{1}} les preguntan todo el día por mensaje {{2}}?\n\n' +
    'Con una tienda online, cada cliente ve {{3}} y les hace el pedido desde un link. La arman ustedes mismos por acá, con 5 fotos.\n\n' +
    'Son 25 días gratis. Si no les gusta, no pagan nada.\n\n' +
    `Toquen ${CIERRE_CORTO}`,
  variables: ['negocio', 'preguntan', 've'],
  botones: BOTONES_MISIONES,
};
export const seAdapta = (v: Variante) => v.variables.includes('preguntan');

/** Las del primer mensaje hasta el 26/12. Ya no se mandan (van MUESTRAS); quedan para reconocer sus envíos y sus respuestas. */
export const VARIANTES: Variante[] = [...DE_MISIONES, ADAPTABLE];

/**
 * El primer mensaje, parejo entre todas (pedido de Mateo, 21/12/2026: uno y uno): la que menos salió. `salidas`: cuántas
 * veces salió cada una (por nombre). Empatadas, la primera de la lista.
 */
export function laQueMenosSalio(aprobadas: Variante[], salidas: Record<string, number>): Variante | undefined {
  return aprobadas.reduce<Variante | undefined>((menos, v) => (!menos || (salidas[v.nombre] ?? 0) < (salidas[menos.nombre] ?? 0) ? v : menos), undefined);
}

/** Una vez la que se adapta y otra vez una general, para comparar cuántas contestan a cada una (hoy, solo los segundos). */
export function elegirVariante(aprobadas: Variante[], turno: number): Variante | undefined {
  const adaptables = aprobadas.filter(seAdapta);
  const generales = aprobadas.filter((v) => !seAdapta(v));
  const grupo = generales.length === 0 || (turno % 2 === 0 && adaptables.length) ? adaptables : generales;
  return grupo[Math.floor(turno / 2) % grupo.length];
}

/**
 * La de las fiestas (pedido de Mateo, 21/12): el precio de la campaña «Primeros 30 comercios» presentado como el descuento de
 * Navidad. Ya no se manda: quien la recibió sigue su recorrido.
 */
export const NAVIDAD: Variante = {
  id: 'V',
  nombre: 'orbita_captacion_navidad',
  cuerpo:
    'Hola! Somos de Órbita, de Misiones. Se vienen las fiestas y queremos que {{1}} arranque el año vendiendo online.\n\n' +
    'Por Navidad tenemos un descuento para los primeros 30 comercios: su tienda online con 25 días gratis y después $10.000 por mes los primeros 3 meses.\n\n' +
    'La arman ustedes mismos por acá, con 5 fotos, y la manejan desde su panel con cupones, descuentos y juegos para sus clientes.\n\n' +
    `Toquen ${CIERRE_CORTO}`,
  variables: ['negocio'],
  botones: BOTONES_MISIONES,
};

/** Los botones del cierre (seguimiento.ts): «Sí, armala» arranca el alta y «Tengo una duda» le pide que la escriba. */
export const SI_ARMALA = 'Sí, armala';
export const TENGO_UNA_DUDA = 'Tengo una duda';
export const BOTONES_CIERRE = [SI_ARMALA, TENGO_UNA_DUDA] as const;
export const esBotonDelCierre = (texto: string | null | undefined, boton: (typeof BOTONES_CIERRE)[number]) => !!texto && normalizar(texto) === normalizar(boton);

const cuerpoDelCierre = (que: string) =>
  `${que} La de {{1}} puede quedar igual, mostrando {{2}}.\n\n` +
  'Con Órbita cargás los productos desde el panel o mandándonos fotos por acá, creás cupones y descuentos, cobrás con Mercado Pago, ' +
  'recibís un reporte de ventas cada semana y tenés tu catálogo online con link propio. Y cualquier duda te la contestamos por este mismo chat.\n\n' +
  'Son 25 días gratis, sin tarjeta y sin compromiso. ¿Te la armamos ahora?';

/**
 * El cierre después de «Ver demo» y de «Ver tienda real» (pedido de Mateo, 21/12/2026). Dentro de las 24 h sale como texto
 * común, sin costo (seguimiento.ts); estas plantillas son para cuando ya pasaron. No cuentan para el lote ni para el tope.
 */
export const CIERRE_DEMO: Variante = { id: 'X', nombre: 'orbita_cierre_demo', cuerpo: cuerpoDelCierre('¿Qué te pareció la tienda de ejemplo?'), variables: ['negocio', 've'], botones: BOTONES_CIERRE };
export const CIERRE_REAL: Variante = { id: 'Y', nombre: 'orbita_cierre_tienda_real', cuerpo: cuerpoDelCierre('¿Qué te pareció la tienda?'), variables: ['negocio', 've'], botones: BOTONES_CIERRE };
export const CIERRES = [CIERRE_DEMO, CIERRE_REAL];

/**
 * El segundo y último mensaje, a quien no contestó (reemplaza al recordatorio «capaz se perdió el mensaje», que no traía
 * nada nuevo). Mientras no haya ninguno, a quien no contestó no se le vuelve a escribir.
 */
export const SEGUNDOS: Variante[] = [
  {
    id: 'S',
    nombre: 'orbita_captacion_s',
    cuerpo:
      'Hola! Somos de Órbita, de Misiones. Una idea para {{1}}: un link con {{2}}, para poner en la bio de Instagram y en los estados. Así no contestan lo mismo todo el día.\n\n' +
      'Para empezar alcanza con 3 o 4 fotos. Son 25 días gratis, sin tarjeta.\n\n' +
      `Es el último mensaje que les mandamos. Si les interesa, toquen ${CIERRE_CORTO}`,
    variables: ['negocio', 've'],
    botones: BOTONES_MISIONES,
  },
];

/**
 * A quien ya tiene página web (pedido de Mateo, 22/12/2026): no le falta una tienda, así que se le cuenta lo que nos
 * diferencia. Va UNA sola vez por comercio: en lugar del segundo mensaje, o como primero si ya se sabía que tiene web (y
 * entonces no hay segundo). El asistente y los juegos, después de la prueba, son del Avanzado: por eso "con todo incluido" y "desde".
 */
export const YA_TIENEN_WEB: Variante = {
  id: 'W',
  nombre: 'orbita_captacion_ya_tienen_web',
  cuerpo:
    'Hola! Somos de Órbita, de Misiones. Vimos que {{1}} ya tiene su página web, así que les contamos qué suma Órbita:\n\n' +
    '- Un asistente por WhatsApp: le mandan la foto y carga el producto, cambia precios y les dice cuánto vendieron. También puede atender a sus clientes.\n' +
    '- Publican en Instagram desde el mismo panel, en el momento o programado.\n' +
    '- Juegos con premio para sus clientes, cupones y descuentos programados.\n\n' +
    `Ya hay comercios que se pasaron a Órbita por esto. Los productos se pueden traer con un Excel. ${PRECIO}\n\n` +
    `Si les interesa, toquen ${CIERRE_CORTO}`,
  variables: ['negocio'],
  botones: BOTONES_MISIONES,
};

// ── La muestra con sus fotos (pedido de Mateo, 23/12/2026) ──────────────────
//
// «Pasame fotos de tus productos y te armo una tienda para que veas cómo queda, sin compromiso.» De 72 comercios a los que se
// les escribió, los que contestaron pidieron la demo y ninguno creó su tienda: en vez de mostrarles una ajena, se les arma la
// suya con lo que mandan (whatsapp-ventas/muestra). Desde que Meta aprueba una de estas, el primer mensaje sale solo con ellas.
// Cuentan también qué es Órbita y cómo funciona, como las de antes (Mateo, 23/12): quien las recibe no nos conoce.

// El mensaje pide fotos: el botón tiene que decir eso (Mateo, 23/12). «Quiero verla» no dejaba claro qué hacer.
export const LES_MANDO_FOTOS = 'Les mando fotos';
export const VER_UN_EJEMPLO = 'Ver un ejemplo';
// Tres como mucho: con cuatro WhatsApp muestra dos y esconde el resto detrás de «Ver todas las opciones».
export const BOTONES_MUESTRA = [LES_MANDO_FOTOS, VER_UN_EJEMPLO, TENGO_UNA_DUDA] as const;
/** Está en todas las que ofrecen la muestra: así se sabe después qué se le ofreció (ofreceMuestra). */
const FRASE_MUESTRA = 'La muestra es gratis';

// Las del 30/12/2026: los textos de K, L y M, que son los que Mateo quería conservar, y un solo párrafo nuevo con las fotos (lo
// había pedido así el 23/12: «que combines esos mensajes con los que tenemos»). También dicen que la tienda se maneja desde WhatsApp.
const VER_COMO_QUEDA = `Quieren ver rápido cómo queda {{1}} con su tienda? Mándennos unas fotos de sus productos (con 3 alcanza) y se la mostramos armada. ${FRASE_MUESTRA} y sin compromiso.`;
const SI_LA_DEJAN = 'Si la dejan funcionando, son 25 días gratis con todo incluido y después desde $10.000 por mes los primeros 3 meses. Nuestro Instagram: instagram.com/orbita.site';

/** El primer mensaje. */
export const MUESTRAS: Variante[] = [
  {
    id: 'K2',
    nombre: 'orbita_muestra_k',
    cuerpo:
      'Hola, qué tal? Les escribimos del equipo de Órbita, de Misiones. Es una plataforma para que cualquier negocio arme su tienda online solo.\n\n' +
      'La tienda se arma en un rato: suben las fotos y los precios (hasta por WhatsApp) y les queda lista, con su link para pasar a los clientes. Después la manejan desde su panel en orbita.site, o también desde WhatsApp, con cupones, descuentos, juegos para sus clientes, plantillas de diseño, pedidos y estadísticas.\n\n' +
      `${VER_COMO_QUEDA}\n\n${SI_LA_DEJAN}`,
    variables: ['negocio'],
    botones: BOTONES_MUESTRA,
  },
  {
    id: 'L2',
    nombre: 'orbita_muestra_l',
    cuerpo:
      'Hola, qué tal? Somos del equipo de Órbita, de Misiones. Una pregunta: a {{1}} le serviría tener su propia tienda online?\n\n' +
      'Con Órbita la arman solos en un rato, subiendo las fotos y los precios (se puede hasta por WhatsApp). Desde su panel en orbita.site, o también desde WhatsApp, manejan todo: productos, pedidos, cupones, descuentos, juegos para sus clientes y el diseño de la tienda, con plantillas para elegir.\n\n' +
      `${VER_COMO_QUEDA.replace('cómo queda {{1}} con su tienda', 'cómo quedaría')}\n\n${SI_LA_DEJAN}`,
    variables: ['negocio'],
    botones: BOTONES_MUESTRA,
  },
  {
    id: 'M2',
    nombre: 'orbita_muestra_m',
    cuerpo:
      'Hola, qué tal? Somos del equipo de Órbita, de Misiones. Con Órbita cualquier negocio arma su tienda online solo: suben las fotos y los precios y les queda una tienda con su link para pasar a los clientes.\n\n' +
      'Todo se gestiona desde su panel en orbita.site, o también desde WhatsApp: cupones, descuentos, juegos y promociones, plantillas y diseño de la tienda, pedidos y estadísticas.\n\n' +
      `${VER_COMO_QUEDA}\n\n${SI_LA_DEJAN}`,
    variables: ['negocio'],
    botones: BOTONES_MUESTRA,
  },
];

/** Las primeras de la muestra (23/12). Ya no se mandan (Mateo, 30/12/2026); quedan para reconocer sus envíos. */
export const MUESTRAS_ANTERIORES: Variante[] = [
  {
    id: 'Q',
    nombre: 'orbita_muestra_a',
    cuerpo:
      'Hola! Somos de Órbita, de Misiones. Es una plataforma para que cualquier negocio tenga su tienda online: suben las fotos y los precios, y les queda un link para pasar a los clientes, que ven los productos y les hacen el pedido. Todo se maneja desde un panel, con pedidos, cupones, descuentos y estadísticas.\n\n' +
      'Quieren ver cómo quedaría la de {{1}}? Pásennos por acá 5 fotos de sus productos y se la armamos, con su nombre. ' +
      `Las pueden mandar directo o tocar "${LES_MANDO_FOTOS}".\n\n` +
      `${FRASE_MUESTRA} y sin compromiso. Si les gusta, la dejan funcionando: son 25 días gratis y después desde $10.000 por mes los primeros 3 meses.`,
    variables: ['negocio'],
    botones: BOTONES_MUESTRA,
  },
  {
    id: 'R',
    nombre: 'orbita_muestra_b',
    cuerpo:
      'Hola! Les escribimos de Órbita, de Misiones. A {{1}} le serviría tener su tienda online, para que los clientes vean los productos y les pidan desde un link?\n\n' +
      'Funciona así: tocan "' + LES_MANDO_FOTOS + '", nos pasan por acá 5 fotos de lo que venden y en unos minutos les pasamos la tienda armada, para que vean cómo queda. Si les gusta, la siguen ustedes desde su panel en orbita.site: cargan productos, reciben los pedidos y hacen cupones, descuentos y juegos para sus clientes.\n\n' +
      `${FRASE_MUESTRA}, no tienen que registrarse ni poner tarjeta. Si la dejan funcionando, son 25 días gratis con todo incluido y después desde $10.000 por mes los primeros 3 meses.`,
    variables: ['negocio'],
    botones: BOTONES_MUESTRA,
  },
];

/** El segundo y último mensaje: el de S con las fotos. También a quien había recibido una de las de antes. */
export const MUESTRA_SEGUNDO: Variante = {
  id: 'S2',
  nombre: 'orbita_muestra_s',
  cuerpo:
    'Hola! Somos de Órbita, de Misiones. Una idea para {{1}}: un link con {{2}}, para poner en la bio de Instagram y en los estados. Así no contestan lo mismo todo el día.\n\n' +
    `Quieren ver rápido cómo queda su comercio? Mándennos unas fotos de sus productos (con 3 alcanza) y se lo mostramos armado. ${FRASE_MUESTRA} y sin compromiso.\n\n` +
    'Es el último mensaje que les mandamos.',
  variables: ['negocio', 've'],
  botones: BOTONES_MUESTRA,
};
/** Ya no se manda (Mateo, 30/12/2026): hablaba de «los comercios» en general y no de quien la recibe. Queda para reconocer sus envíos. */
export const MUESTRA_SEGUNDO_ANTERIOR: Variante = {
  id: 'T',
  nombre: 'orbita_muestra_segundo',
  cuerpo:
    'Hola! Somos de Órbita, les escribimos hace unos días. Con Órbita los comercios tienen su tienda online, con un link para pasar a los clientes y un panel para manejar los productos y los pedidos.\n\n' +
    'Para ver cómo quedaría la de {{1}} alcanza con 3 fotos sacadas con el celular: nosotros armamos el resto. ' +
    `Las pueden mandar directo o tocar "${LES_MANDO_FOTOS}".\n\n` +
    `${FRASE_MUESTRA} y sin compromiso. Es el último mensaje que les mandamos.`,
  variables: ['negocio'],
  botones: BOTONES_MUESTRA,
};

export const DEJARLA_FUNCIONANDO = 'Dejarla funcionando';
// No «No, gracias»: eso es una baja (esBaja).
export const DEJAR_QUE_VENZA = 'Dejar que venza';
export const BOTONES_VENCE = [DEJARLA_FUNCIONANDO, DEJAR_QUE_VENZA] as const;

/**
 * El día antes de que venza la muestra, a quien no contestó. Es paga (casi siempre pasaron más de 24 h) y no cuenta para el
 * lote ni para el tope: le llega solo a quien mandó sus fotos.
 */
export const MUESTRA_VENCE: Variante = {
  id: 'Z',
  nombre: 'orbita_muestra_vence',
  cuerpo:
    'Hola! Mañana vence la muestra de la tienda de {{1}}: {{2}}\n\n' +
    `Si quieren que quede funcionando, toquen "${DEJARLA_FUNCIONANDO}" y la terminamos por acá. Son 25 días gratis, sin tarjeta, y después desde $10.000 por mes los primeros 3 meses.`,
  variables: ['negocio', 'link'],
  botones: BOTONES_VENCE,
};

/** ¿Lo que le mandamos le ofrecía la muestra con sus fotos? */
export const ofreceMuestra = (texto: string) => texto.includes(FRASE_MUESTRA);
export const esBotonDeMuestra = (texto: string | null | undefined, boton: (typeof BOTONES_MUESTRA | typeof BOTONES_VENCE)[number]) => !!texto && normalizar(texto) === normalizar(boton);

/** «Te mando las fotos», «ahora les paso fotos»: dijo que sí, con sus palabras. Vale si se le ofreció la muestra. */
export const vaAMandarFotos = (texto: string) =>
  /\b(mando|mandamos|paso|pasamos|envio|enviamos|mandar|pasar|enviar|mandarles|pasarles|enviarles)\b.{0,20}\bfotos?\b/.test(normalizar(texto)) && !/\bno\b/.test(normalizar(texto));

/** Pide la muestra con sus palabras ("quiero la muestra", "me armás una muestra"), aunque no le hayamos escrito nosotros. */
export const pideLaMuestra = (texto: string) =>
  /\b(quiero|queremos|quisiera|me interesa|nos interesa|armame|armenme|armanos|armennos|haceme|haganme|me arman|me armas|nos arman|nos armas|me hacen|me haces)\b.{0,25}\bmuestra\b/.test(normalizar(texto)) && !/\bno\b/.test(normalizar(texto));

/**
 * Las de las tandas del 14/12 al 18/12. Ya no se mandan, pero siguen acá: hay tiendas que las recibieron y
 * todavía pueden contestar (ver esOfertaDeTienda), y los envíos fallidos se buscan también por estos nombres.
 */
export const VARIANTES_ANTERIORES: Variante[] = [
  { id: 'H', nombre: 'orbita_captacion_h', cuerpo: conCierre(E, CIERRE_H), variables: E.variables, botones: BOTONES_CAPTACION },
  { id: 'I', nombre: 'orbita_captacion_i', cuerpo: conCierre(F, CIERRE_I), variables: F.variables, botones: BOTONES_CAPTACION },
  { id: 'J', nombre: 'orbita_captacion_j', cuerpo: conCierre(G, CIERRE_J), variables: G.variables, botones: BOTONES_CAPTACION },
  ...SIN_BOTONES,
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

/** El primer mensaje ya explicó todo y pidió un «Quiero probar» (E a J) o un «Quiero mi tienda» (K en adelante), u ofreció la muestra: a la respuesta no va la presentación. */
export const esExplicativa = (texto: string) => texto.includes(`"${QUIERO_PROBAR}"`) || texto.includes(`"${QUIERO_MI_TIENDA}"`) || ofreceMuestra(texto);

/** El título de uno de los botones, tal cual (Meta lo devuelve como texto). */
export const esBotonDeCaptacion = (texto: string, boton: (typeof BOTONES_CAPTACION | typeof BOTONES_MISIONES)[number]) => normalizar(texto) === normalizar(boton);

/** Con qué empieza lo que se contesta a «Ver tienda real»: sirve para saber después qué quedó mirando (seguimiento.ts). */
export const ES_TIENDA_REAL = 'Esta es una tienda real hecha con Órbita';
export const ES_TIENDA_DE_EJEMPLO = 'Esta es una tienda de ejemplo';
/** Después de la demo o de la tienda real. Un «sí» a esto arranca el alta. */
export const OFRECE_ARMARLA = '¿Les armo la de ustedes?';

/** Lo que se contesta a «Ver demo» y a «Ver tienda real». Sin ninguna tienda para mostrar, va el directorio. */
export const bloquesDeLaDemo = (o: { demoTienda: string; demoPanel: string; dias: number }): string[] => [
  `${ES_TIENDA_DE_EJEMPLO}, la pueden recorrer y armar un pedido como si fueran un cliente: ${o.demoTienda}`,
  `Y este es el panel desde donde se maneja: ${o.demoPanel}`,
  `Son ${o.dias} días gratis, sin tarjeta. ${OFRECE_ARMARLA}`,
];
export const bloquesDeTiendaReal = (o: { tienda: { nombre: string; url: string } | null; sitio: string; dias: number }): string[] => [
  o.tienda ? `${ES_TIENDA_REAL}, ${o.tienda.nombre}: ${o.tienda.url}` : `Estas son tiendas reales hechas con Órbita: ${o.sitio.replace(/\/+$/, '')}/tiendas`,
  `Son ${o.dias} días gratis, sin tarjeta. ${OFRECE_ARMARLA}`,
];

/** «Quiero probar», «sí», «me interesa»… a una plantilla explicativa: arranca el alta. */
export function quiereProbar(texto: string): boolean {
  const t = normalizar(texto);
  if (/\bno\b/.test(t)) return false;
  // Una frase con "quiero probar" o "me interesa" adentro, o una respuesta corta que es un sí. Un "si" suelto en una
  // frase ("si me pasan el precio…") no alcanza: eso lo contesta Orbi.
  return (
    /\b(quiero probar|quiero probarla|queremos probar|probemos|quiero mi tienda|me interesa|nos interesa)\b/.test(t) ||
    /^(si|dale|ok|de una|si dale|dale si|si quiero|quiero|probar|arranquemos|bueno|claro|si claro|perfecto)$/.test(t)
  );
}

/** "Lo voy a pensar" a una plantilla que ya tenía el Instagram: no se lo volvemos a pasar. */
export const DESPEDIDA_PENSARLO_SIN_IG = 'Dale, sin apuro. Cuando quieran, nos escriben por acá y la armamos.';

/** Pidieron probar pero el alta por chat está apagada: a la web. */
export const aLaWeb = (sitio: string, dias: number) =>
  `Genial! La arman en unos minutos desde ${sitio.replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '')}, con ${dias} días gratis. Cualquier duda, les sigue contestando Orbi, el asistente del equipo.`;

/** El recordatorio de antes («Capaz se perdió el mensaje…»). Ya no se manda; el nombre queda para anotar los que fallaron. */
export const NOMBRE_RECORDATORIO = 'orbita_captacion_recordatorio';

const EJEMPLO: Datos = { negocio: 'Nébula Moda', localidad: 'Puerto Iguazú', subrubro: 'Tienda de ropa', link: 'https://muestra-nebula-moda-x7k2p9.orbita.site' };

function valoresDe(variables: Dato[], datos: Datos): string[] {
  const { preguntan, ve } = tipoDeTienda(datos.subrubro);
  const valores: Record<Dato, string> = { negocio: limpiarParametro(datos.negocio, 'su comercio'), localidad: limpiarParametro(datos.localidad, 'Misiones'), preguntan, ve, link: datos.link ?? '' };
  return variables.map((k) => valores[k]);
}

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

export const plantillaDeVariante = (v: Variante) => plantilla(v.nombre, v.cuerpo, valoresDe(v.variables, EJEMPLO), v.botones);

function armarMensaje(cuerpo: string, variables: Dato[], datos: Datos) {
  const valores = valoresDe(variables, datos);
  return {
    componentes: valores.length ? [{ type: 'body', parameters: valores.map((text) => ({ type: 'text', text })) }] : [],
    texto: completar(cuerpo, valores),
  };
}

/** Los componentes del envío y el texto tal como le llega (queda guardado en la charla, para que Orbi sepa qué se le dijo). */
export const mensajeDeVariante = (v: Variante, datos: Datos) => armarMensaje(v.cuerpo, v.variables, datos);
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

/**
 * El saludo automático de WhatsApp Business (o su mensaje de ausencia): no contestó nadie todavía. También la invitación a
 * su grupo o canal de WhatsApp, a su catálogo o a seguirlos: es lo que el comercio le manda a cualquiera que le escribe
 * (21/12/2026: «unite a nuestro Grupo de WhatsApp…» pasó por consulta y le llegó al equipo como una propuesta).
 */
export function esRespuestaAutomatica(texto: string): boolean {
  if (/chat\.whatsapp\.com\/|whatsapp\.com\/channel\//i.test(texto)) return true;
  return /gracias por (comunicarte|comunicarse|escribir|escribirnos|contactar|contactarte|contactarnos|tu mensaje|su mensaje)|(en breve|a la brevedad|en un rato|en un ratito|lo antes posible) (te|le|les) (respondemos|responderemos|contestamos|contestaremos|atendemos|atenderemos)|horarios? de atencion|bienvenid[oa]s? a |no estamos disponibles|(unite|unete|sumate|sumete) a (nuestro|nuestra|mi) (grupo|canal|comunidad)|(respuesta|mensaje) automatic[oa]|fuera (del|de) (nuestro )?horario|(mira|mire|miren|visita|visite|conoce|conozca) nuestro catalogo|(visita|visite|conoce|conozca) nuestra (tienda|web|pagina)|(hace|haga|realiza|realice) (tu|su) (pedido|compra)/.test(normalizar(texto));
}

/**
 * El saludo automático llega en segundos; una persona no lee la plantilla y escribe tan rápido. Un texto (no un botón de
 * la plantilla) que llega antes de este plazo desde el envío se toma como automático. Si era una persona, su próximo
 * mensaje se atiende como la primera respuesta: lo peor es que ese primero quede sin contestar.
 */
export const PLAZO_RESPUESTA_AUTOMATICA_MS = 20_000;

/** ¿Es uno de los botones de las plantillas? Esos sí los toca una persona al instante. */
export const esBotonDePlantilla = (texto: string) =>
  [...BOTONES_CAPTACION, ...BOTONES_MISIONES, ...BOTONES_MUESTRA, ...BOTONES_VENCE].some((b) => normalizar(texto) === normalizar(b));

/** ¿Pregunta el precio? Eso lo contesta Orbi directo, sin la presentación. */
export const preguntaElPrecio = (texto: string) => /\b(cuanto|costo|cuesta|cuestan|sale|salen|abono|mensualidad)\b/.test(normalizar(texto));

/** "Lo voy a pensar", "más adelante": se despide sin insistir y se le deja el Instagram. */
export const loVaAPensar = (texto: string) => /(lo|la) (voy a |vamos a )?(pensar|pienso|pensamos|analizar|ver despues|vemos)|mas adelante|despues (veo|vemos|te aviso|les aviso)|por ahora no/.test(normalizar(texto));

export const esUnNo = (texto: string) => /^(no|nop|nope|no no)$/.test(normalizar(texto));

export const DESPEDIDA_PENSARLO = `Dale, sin apuro. Si quieren, nos siguen en Instagram? Nos ayuda un montón: ${INSTAGRAM}`;
export const DESPEDIDA_NO = 'Dale, sin problema. Que anden muy bien!';
export const RESPUESTA_A_LA_BAJA = 'Listo, no te escribimos más. ¡Que te vaya muy bien!';
/** No puede o no quiere (la IA contesta [CIERRE]: ver esMarcaDeCierre): se le agradece y no se le ofrece nada más. */
export const DESPEDIDA_NO_PUEDE = 'Entendido, gracias por avisarnos. ¡Que anden muy bien!';

const DESPEDIDAS = [DESPEDIDA_PENSARLO, DESPEDIDA_PENSARLO_SIN_IG, DESPEDIDA_NO, RESPUESTA_A_LA_BAJA, DESPEDIDA_NO_PUEDE];
/** ¿Lo último que le mandamos fue una despedida? Con eso la charla quedó cerrada. */
export const esNuestraDespedida = (texto: string | null | undefined) => !!texto && DESPEDIDAS.includes(texto.trim());

const PALABRAS_DE_DESPEDIDA = new Set([
  'saludos', 'saludo', 'gracias', 'muchas', 'mil', 'muchisimas', 'igualmente', 'igual', 'chau', 'chao', 'adios', 'ok', 'oka', 'okey', 'dale', 'listo',
  'perfecto', 'genial', 'buenisimo', 'barbaro', 'bueno', 'buen', 'buena', 'buenas', 'buenos', 'dia', 'dias', 'tarde', 'tardes', 'noche', 'noches',
  'semana', 'finde', 'exitos', 'exito', 'suerte', 'abrazo', 'abrazos', 'besos', 'nos', 'vemos', 'hasta', 'luego', 'para', 'ustedes', 'vos', 'usted', 'a', 'un',
  'una', 'que', 'tengas', 'tengan', 'les', 'te', 'vaya', 'bien', 'muy', 'lo', 'mismo', 'de', 'nada', 'cuidense', 'felices', 'feliz', 'fiestas', 'ano', 'nuevo', 'y',
]);
/**
 * ¿Solo devuelve el saludo de cierre ("Saludos", "gracias, igualmente", un emoji)? Después de una despedida nuestra no se
 * contesta: el 28/12/2026 un "Saludos" tras la baja se tomó como una charla nueva y le llegó la bienvenida con el menú.
 * Un "hola" sí vuelve a abrir la charla.
 */
export const esDespedida = (texto: string) => {
  if (texto.includes('?')) return false;
  return normalizar(texto).split(' ').filter(Boolean).every((p) => PALABRAS_DE_DESPEDIDA.has(p));
};
/** Se despide sin lugar a dudas ("Saludos", "chau, gracias"): en una charla en curso no es alguien que recién llega. */
export const seDespide = (texto: string) => esDespedida(texto) && /\b(saludos|chau|chao|adios|nos vemos|hasta luego)\b/.test(normalizar(texto));
