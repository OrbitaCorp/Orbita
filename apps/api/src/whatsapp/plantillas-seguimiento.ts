import type { Etapa } from '../platform/seguimiento/etapas';
import { linkDelPanel } from '../common/utils/links-de-la-tienda';
import { rutaDelPanel } from '../orbi/navegacion/ruta';
import { BOTON_PAGAR_AHORA, IDIOMA, limpiarParametro } from './plantillas';

// Superadmin → Seguimiento, por WhatsApp (pedido de Mateo, 30/12/2026; antes eran correos). Salen del número de la EMPRESA al
// celular del dueño, uno por uno y a mano. Un mensaje por etapa, con el texto fijo que aprueba Meta y botones que hacen algo:
// pagar, contestar con cómo se hace, o pasarle la charla a una persona del equipo.
//
// El texto habla de «lo que ofrecés» y del nombre del negocio, nunca de «tu tienda» ni «productos»: el mismo mensaje le llega a
// una tienda, a una barbería o a quien alquila un salón.
//
// Meta no deja editar una plantilla aprobada sin volver a revisarla: para cambiar un texto, va con otro nombre.

/**
 * Lo que hace cada botón cuando el dueño lo toca:
 *   - persona, contame, motivo: la charla pasa a una persona (Orbi se calla ahí y se avisa al equipo);
 *   - cargar, panel, publicar, ideas, reactivar, bien, sigue: Orbi contesta con un texto fijo.
 */
export const ACCIONES_SEGUIMIENTO = ['persona', 'contame', 'motivo', 'cargar', 'panel', 'publicar', 'ideas', 'reactivar', 'bien', 'sigue'] as const;
export type AccionSeguimiento = (typeof ACCIONES_SEGUIMIENTO)[number];
const PARA_UNA_PERSONA: readonly AccionSeguimiento[] = ['persona', 'contame', 'motivo'];
export const esParaUnaPersona = (a: AccionSeguimiento): boolean => PARA_UNA_PERSONA.includes(a);

/** Qué pasa al tocarlo, para leerlo en el panel antes de mandar. */
export const QUE_HACE: Record<AccionSeguimiento | 'pagar', string> = {
  pagar: 'Abre su link de pago, sin iniciar sesión',
  persona: 'Se los pasa a ustedes: les llega el aviso y Orbi no contesta más ahí',
  contame: 'Le pide que cuente y les pasa la charla a ustedes',
  motivo: 'Le agradece y les pasa la charla a ustedes',
  cargar: 'Orbi le dice cómo cargar un producto por el chat',
  panel: 'Orbi le pasa el link para cargarlo desde el panel',
  publicar: 'Orbi le explica cómo publicar',
  ideas: 'Orbi le manda tres ideas para que lleguen clientes',
  reactivar: 'Orbi le explica cómo volver a abrir',
  bien: 'Orbi le agradece',
  sigue: 'Orbi le agradece y le dice cómo pagar cuando quiera',
};

interface MensajeDeEtapa {
  plantilla: string;
  /** UTILITY: es sobre su cuenta. Lo demás va declarado MARKETING, que es como Meta lo clasifica igual. */
  category: 'UTILITY' | 'MARKETING';
  /** {{1}} nombre de pila, {{2}} negocio y, si lleva, {{3}} (la dirección o la fecha). */
  cuerpo: string;
  tercero?: 'direccion' | 'vence';
  pagar?: boolean;
  botones: [texto: string, accion: AccionSeguimiento][];
}

export const MENSAJES_SEGUIMIENTO: Record<Etapa, MensajeDeEtapa> = {
  bienvenida: {
    plantilla: 'orbita_seguimiento_bienvenida',
    category: 'MARKETING',
    cuerpo:
      '¡Hola {{1}}! 👋 Somos el equipo de Órbita y queríamos darte la bienvenida. Vimos que creaste {{2}} y nos encantó.\n\n' +
      'El primer paso es cargar lo que ofrecés, y no hace falta que lo resuelvas por tu cuenta. Si ya tenés fotos, una lista o un catálogo, te decimos la forma más rápida de subirlo.\n\n' +
      '¿Arrancamos?',
    botones: [['Quiero empezar', 'cargar'], ['Necesito ayuda', 'persona']],
  },
  sin_productos: {
    plantilla: 'orbita_seguimiento_sin_cargar',
    category: 'MARKETING',
    cuerpo:
      'Hola {{1}}, ¿cómo estás? Te escribimos de Órbita 😊\n\n' +
      'Vimos que ya creaste {{2}} y que todavía falta cargar lo que ofrecés. Es normal: es la parte que más cuesta al principio, y por eso te queremos dar una mano.\n\n' +
      'Si tenés fotos o una lista, con eso alcanza para empezar. Lo vemos con vos, a tu ritmo.',
    botones: [['Quiero empezar', 'cargar'], ['Necesito ayuda', 'persona']],
  },
  sin_publicar: {
    plantilla: 'orbita_seguimiento_sin_publicar',
    category: 'MARKETING',
    cuerpo:
      '¡Hola {{1}}! Te escribimos de Órbita porque a {{2}} le falta un solo paso 🎉\n\n' +
      'Ya hiciste lo más difícil, que es cargar lo que ofrecés. Falta publicar la página para que tus clientes puedan entrar desde el celular.\n\n' +
      'Si algo te hace dudar (los precios, las fotos, cómo cobrar), contanos y lo vemos juntos.',
    botones: [['¿Cómo la publico?', 'publicar'], ['Tengo una duda', 'persona']],
  },
  sin_ventas: {
    plantilla: 'orbita_seguimiento_primeros_clientes',
    category: 'MARKETING',
    cuerpo:
      '¡Hola {{1}}! Te escribimos de Órbita para saber cómo venís con {{2}}. Tu página ya está online en {{3}} y se ve desde cualquier celular 📱\n\n' +
      'Los primeros clientes suelen llegar cuando el link empieza a circular. Tenemos algunas ideas simples para eso. Y si querés, miramos tu página y te decimos qué le mejoraríamos.',
    tercero: 'direccion',
    botones: [['Quiero las ideas', 'ideas'], ['Miren mi página', 'persona']],
  },
  probando: {
    plantilla: 'orbita_seguimiento_que_te_parece',
    category: 'MARKETING',
    cuerpo:
      '¡Hola {{1}}! ¿Qué tal? Te escribimos de Órbita 😊 Vimos que ya estás usando {{2}} y queríamos saber cómo te está yendo.\n\n' +
      '¿Qué te está pareciendo? ¿Hay algo que te gustaría mejorar o arreglar? Contanos con confianza: así vemos en qué te podemos ayudar.\n\n' +
      'Y si ya pensaste si vas a seguir con Órbita, también nos sirve mucho saberlo.',
    botones: [['Va bien, voy a seguir', 'sigue'], ['Quiero mejorar algo', 'contame'], ['Todavía no sé', 'contame']],
  },
  vendiendo: {
    plantilla: 'orbita_seguimiento_en_marcha',
    category: 'MARKETING',
    cuerpo:
      '¡Hola {{1}}! Qué lindo ver a {{2}} en movimiento 🙌 Te felicitamos de parte de todo el equipo de Órbita.\n\n' +
      'Queríamos saber cómo te sentís usándolo. ¿Hay algo que te complique el día a día, o algo que te gustaría tener y todavía no está? Lo que nos cuentes nos ayuda a mejorarlo.',
    botones: [['Va todo bien', 'bien'], ['Tengo una idea', 'contame'], ['Necesito ayuda', 'persona']],
  },
  se_enfrio: {
    plantilla: 'orbita_seguimiento_todo_bien',
    category: 'MARKETING',
    cuerpo:
      'Hola {{1}}, ¿cómo estás? Te escribimos de Órbita. Hace unos días que no te vemos por el panel de {{2}} y queríamos saber si está todo bien.\n\n' +
      'Si te trabaste con algo o te faltó tiempo, contanos: muchas veces se resuelve rápido y lo hacemos con vos 💪',
    botones: [['Todo bien, gracias', 'bien'], ['Necesito ayuda', 'persona'], ['Ya no lo uso', 'contame']],
  },
  por_vencer: {
    plantilla: 'orbita_seguimiento_por_vencer',
    category: 'UTILITY',
    cuerpo:
      'Hola {{1}}, te escribimos de Órbita. El plan de {{2}} vence el {{3}} y te avisamos con tiempo para que no se te corte.\n\n' +
      'Desde este botón elegís tu plan y lo pagás con Mercado Pago, sin iniciar sesión. Si todavía es temprano para pagarlo, ahí mismo te dice desde qué día se puede.\n\n' +
      'Y si tenés alguna duda con los planes, la vemos juntos.',
    tercero: 'vence',
    pagar: true,
    botones: [['Tengo una duda', 'persona']],
  },
  pago_pendiente: {
    plantilla: 'orbita_seguimiento_pago_pendiente',
    category: 'UTILITY',
    cuerpo:
      'Hola {{1}}, te escribimos de Órbita por {{2}}. Nos figura un pago del plan pendiente. Suele pasar: la tarjeta, la fecha, un mes complicado.\n\n' +
      'Desde este botón lo ponés al día con Mercado Pago, sin iniciar sesión. Tus datos están guardados como los dejaste.\n\n' +
      'Si necesitás una mano o querés que lo veamos, contanos.',
    pagar: true,
    botones: [['Necesito ayuda', 'persona']],
  },
  pausada: {
    plantilla: 'orbita_seguimiento_pausada',
    category: 'MARKETING',
    cuerpo:
      'Hola {{1}}, te escribimos de Órbita. Vimos que pusiste en pausa {{2}} y queríamos saber si está todo bien.\n\n' +
      'Si fue por vacaciones o por algo puntual, no hay apuro: queda todo guardado y volvés a abrir cuando quieras. Y si algo no te convenció, nos ayudaría mucho que nos cuentes.',
    botones: [['Quiero volver a abrir', 'reactivar'], ['Les cuento qué pasó', 'contame']],
  },
  baja: {
    plantilla: 'orbita_seguimiento_baja',
    category: 'MARKETING',
    cuerpo:
      'Hola {{1}}, te escribimos de Órbita. Vimos que diste de baja {{2}} y lamentamos que te vayas. No queremos insistirte, solo entender qué nos faltó.\n\n' +
      '¿Nos contás con un toque? Y si cambiás de idea, durante los 60 días desde la baja podés volver y encontrar todo como lo dejaste.',
    botones: [['Por el precio', 'motivo'], ['Me faltaba algo', 'contame'], ['Quiero volver', 'persona']],
  },
};

export const NOMBRES_SEGUIMIENTO: readonly string[] = Object.values(MENSAJES_SEGUIMIENTO).map((m) => m.plantilla);

const EJEMPLOS = { direccion: 'https://nebula-moda.orbita.site', vence: '12 de enero' };

/** Lo que se le pide aprobar a Meta. `web`: el sitio de Órbita, para el link de pago. */
export function plantillaSeguimiento(etapa: Etapa, web: string) {
  const m = MENSAJES_SEGUIMIENTO[etapa];
  return {
    name: m.plantilla,
    language: IDIOMA,
    category: m.category,
    components: [
      { type: 'BODY', text: m.cuerpo, example: { body_text: [['Ana', 'Nébula Moda', ...(m.tercero ? [EJEMPLOS[m.tercero]] : [])]] } },
      {
        type: 'BUTTONS',
        buttons: [
          ...(m.pagar ? [{ type: 'URL', text: BOTON_PAGAR_AHORA, url: `${web}/activar/{{1}}`, example: [`${web}/activar/Ab3x9KqLmNoPqRsTuVwXyZ.0123456789AbCdEf`] }] : []),
          ...m.botones.map(([text]) => ({ type: 'QUICK_REPLY', text })),
        ],
      },
    ],
  };
}

export interface DatosDelSeguimiento {
  businessId: string;
  nombre: string;
  negocio: string;
  direccion: string;
  vence: string;
  /** El de SubscriptionsService.linkDeActivacion. Solo hace falta en las que llevan «Pagar ahora». */
  link?: string;
  /** Usa el panel de una tienda (también Traslados; no Turnos, Alquileres ni Gimnasio). */
  esTienda: boolean;
  /** Tiene el Avanzado (o está en prueba): Orbi le carga los productos por el chat. */
  conOrbi: boolean;
}

/**
 * Lo que contesta Orbi habla del panel de una tienda («Publicar tienda», «Reactivar tienda»): en los otros módulos esos botones
 * los atiende una persona. Y a una tienda sin el Avanzado Orbi no le carga productos por el chat: le pasa el link del panel.
 */
function accionPara(a: AccionSeguimiento, d: Pick<DatosDelSeguimiento, 'esTienda' | 'conOrbi'>): AccionSeguimiento {
  if (!d.esTienda) return a === 'cargar' || a === 'publicar' || a === 'reactivar' ? 'persona' : a;
  return a === 'cargar' && !d.conOrbi ? 'panel' : a;
}

/** El mensaje para un dueño: lo que se manda a Meta, el texto como lo va a leer y qué hace cada botón. */
export function mensajeSeguimiento(etapa: Etapa, d: DatosDelSeguimiento) {
  const m = MENSAJES_SEGUIMIENTO[etapa];
  const valores = [d.nombre, d.negocio, ...(m.tercero ? [d[m.tercero]] : [])].map((x) => limpiarParametro(x));
  const botones = m.botones.map(([texto, accion]) => ({ texto, accion: accionPara(accion, d) }));
  const primero = m.pagar ? 1 : 0;
  return {
    plantilla: m.plantilla,
    texto: m.cuerpo.replace(/\{\{(\d)\}\}/g, (_, n: string) => valores[Number(n) - 1]),
    botones: [...(m.pagar ? [{ texto: BOTON_PAGAR_AHORA, hace: QUE_HACE.pagar }] : []), ...botones.map((b) => ({ texto: b.texto, hace: QUE_HACE[b.accion] }))],
    componentes: [
      { type: 'body', parameters: valores.map((text) => ({ type: 'text', text })) },
      ...(m.pagar ? [{ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: (d.link ?? '').split('/activar/')[1] ?? '' }] }] : []),
      ...botones.map((b, i) => ({ type: 'button', sub_type: 'quick_reply', index: String(primero + i), parameters: [{ type: 'payload', payload: idDelSeguimiento(b.accion, d.businessId) }] })),
    ],
  };
}

// ── Cuando el dueño toca un botón ────────────────────────────────────────────

/** Cada envío queda en platform_admin_logs con esta acción; ahí mismo se anota qué botón tocó (`details.respuesta`). */
export const ACCION_LOG_SEGUIMIENTO = 'enviar_seguimiento';

const ID_SEGUIMIENTO = 'seguimiento:';
export const idDelSeguimiento = (accion: AccionSeguimiento, businessId: string): string => `${ID_SEGUIMIENTO}${accion}:${businessId}`;

/** Lee el botón de un seguimiento: qué pidió y de qué negocio era el mensaje. */
export function leerBotonDelSeguimiento(payload: string | undefined): { accion: AccionSeguimiento; businessId: string } | null {
  if (!payload?.startsWith(ID_SEGUIMIENTO)) return null;
  const [accion, businessId] = payload.slice(ID_SEGUIMIENTO.length).split(':');
  return businessId && (ACCIONES_SEGUIMIENTO as readonly string[]).includes(accion) ? { accion: accion as AccionSeguimiento, businessId } : null;
}

/** Lo que se le contesta. Es un mensaje común (tocó el botón: se abren las 24 horas), así que puede cambiar sin pasar por Meta. */
export function respuestaDelSeguimiento(accion: AccionSeguimiento, subdominio: string, esTraslados = false): string {
  const panel = (seccion: string, vista?: string) => linkDelPanel(subdominio, rutaDelPanel(seccion, vista));
  switch (accion) {
    case 'persona':
      return '¡Dale! Ya le avisamos al equipo y te va a responder una persona por este mismo chat 🙌\n\nSi querés, andá contándonos qué necesitás.';
    case 'contame':
      return '¡Gracias por tomarte el tiempo! Contanos por acá, con tus palabras. Lo lee una persona del equipo y te responde.';
    case 'motivo':
      return 'Gracias por contarnos, de verdad nos sirve. Si querés sumar algo más, escribilo por acá: lo lee una persona del equipo.';
    case 'cargar':
      if (esTraslados) return '¡Buenísimo! Mandame por acá las fotos de tu primer destino y contame a dónde es y cuánto sale. Armo el texto y te lo muestro antes de publicarlo.\n\nSi hacés varios, mandame las fotos juntas y armo cada uno.';
      return '¡Buenísimo! Mandame por acá la foto de tu primer producto. Te propongo el nombre, la categoría y la descripción, y vos me decís el precio y cuántos tenés. Antes de publicarlo te lo muestro.\n\nSi son muchos, también podés mandarme el Excel.';
    case 'panel':
      return `¡Buenísimo! Entrá a ${esTraslados ? 'tus destinos' : 'tus productos'} desde acá y cargá el primero:\n${panel('catalogo')}\n\nSi te trabás en algo, escribinos *hablar con una persona* y te ayudamos.`;
    case 'publicar':
      return `Es un solo toque: entrá al Inicio de tu panel y tocá *Publicar tienda*, arriba a la derecha.\n${panel('inicio')}\n\nDespués podés seguir cambiando lo que quieras. Si algo no te sale, escribinos *hablar con una persona* y lo vemos juntos.`;
    case 'ideas':
      return 'Tres cosas simples para empezar:\n\n• Poné el link en la biografía de Instagram y en tu estado de WhatsApp.\n• Mostrá algo de lo que ofrecés por día en tus historias, con el link.\n• Mandáselo a tus clientes de siempre y pediles que lo recomienden.\n\nSi querés que miremos tu página, escribinos *hablar con una persona*.';
    case 'reactivar':
      return `¡Qué bueno! Entrá a Configuración → Zona peligrosa en tu panel y tocá *Reactivar*:\n${panel('configuracion', 'peligro')}\n\nSi no te aparece, escribinos *hablar con una persona* y lo resolvemos.`;
    case 'bien':
      return '¡Qué alegría! Gracias por contarnos 💙\n\nCualquier cosa que necesites, escribinos por acá.';
    case 'sigue':
      return '¡Qué alegría leerte! Gracias por contarnos 💙\n\nCuando quieras dejar tu plan pago, escribinos *quiero pagar* y te pasamos el link. No hace falta iniciar sesión.\n\nY cualquier cosa que necesites, estamos por acá.';
  }
}
