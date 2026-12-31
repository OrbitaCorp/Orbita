// Los primeros pasos de quien creó su tienda por WhatsApp, DE A UNO (pedido de Mateo, 24/12/2026). Antes el alta terminaba con
// una lista de cuatro cosas para hacer y encima la oferta de diseños: mucha gente se abrumaba y no hacía nada. Ahora Orbi la
// acompaña: 1) los primeros productos (con 3 alcanza), 2) confirmar el email con el código pegado acá, 3) el diseño, 4) cómo
// cobra. Cada paso es un solo mensaje con botones y el siguiente llega recién cuando ese está hecho.
//
// Qué está hecho sale de la base, no de lo que se le mandó: si cargó los productos desde el panel, cuenta igual. Lo único que
// se guarda (WhatsappOwnerNumber.primerosPasos) es en qué paso va, cuáles salteó y qué se le está preguntando.
//
// Acá van los textos y lo que se entiende de lo que escribe; la base, en whatsapp-dueno-pasos.service.ts.

//
// Un negocio de Turnos tiene los suyos (whatsapp-dueno-pasos-turnos.ts): acá se elige cuál va con `a.turnos`.
import {
  PASOS_DE_TURNOS, loQueYaHizoEnTurnos, mensajeDelPasoDeTurnos, pasoQueFaltaDeTurnos, todoListoEnTurnos, type AvanceDeTurnos, type PasoDeTurnos,
} from './whatsapp-dueno-pasos-turnos';
import {
  ID_PASO_ALIAS, ID_PASO_ALIAS_OK, ID_PASO_CODIGO, ID_PASO_LUEGO, ID_PASO_MP, ID_PASO_PANEL, ID_PASO_POR_ACA, ID_PASO_SALTAR, ID_PASO_SERVICIOS_OK, ID_PASO_YA_ESTA,
} from './whatsapp-dueno-pasos-ids';

export * from './whatsapp-dueno-pasos-ids';

type PasoDeTienda = 'productos' | 'email' | 'diseno' | 'cobros';
export type Paso = PasoDeTienda | PasoDeTurnos;
export const PASOS: readonly PasoDeTienda[] = ['productos', 'email', 'diseno', 'cobros'];
/** Con cuántos productos (o destinos) está hecho el primer paso. */
export const PRODUCTOS_PARA_ARRANCAR = 3;

export interface PrimerosPasos {
  paso: Paso;
  salteados: Paso[];
  /** Cuándo se le mandó el paso en el que está (ISO). */
  pedidoAt: string;
  /** Qué se le está preguntando: el paso, el código del email, el alias, o si el alias está bien. */
  espera: 'paso' | 'codigo' | 'alias' | 'alias-ok';
  alias?: string;
  titular?: string;
  /** El recordatorio sale a esta hora exacta (ISO) en vez de al día siguiente. */
  recordarAt?: string;
  /** Cuándo salió el último recordatorio (ISO): uno por cada vez que deja de contestar. */
  avisadoAt?: string;
  /** Los pasos que ya se le recordaron, uno por aviso: el mismo no se le insiste más de MAX_AVISOS_POR_PASO veces. */
  avisos?: Paso[];
  terminado?: boolean;
}

export const MAX_AVISOS_POR_PASO = 2;

export const guiaNueva = (paso: Paso, ahora = new Date()): PrimerosPasos => ({ paso, salteados: [], pedidoAt: ahora.toISOString(), espera: 'paso' });

export function leerPrimerosPasos(json: unknown): PrimerosPasos | null {
  const g = json as Partial<PrimerosPasos> | null;
  if (!g || typeof g !== 'object' || ![...PASOS, ...PASOS_DE_TURNOS].includes(g.paso as Paso) || typeof g.pedidoAt !== 'string') return null;
  return { ...(g as PrimerosPasos), salteados: Array.isArray(g.salteados) ? g.salteados : [], espera: g.espera ?? 'paso' };
}

/** Lo que ya tiene la tienda. */
export interface AvanceDeLaTienda {
  nombre: string;
  portada: string;
  subdominio: string;
  turismo: boolean;
  modo: 'FULL' | 'SHOWCASE';
  cargados: number;
  /** null: el número no está asociado a una cuenta, así que no hay email que confirmar. */
  email: string | null;
  emailConfirmado: boolean;
  conDiseno: boolean;
  /** Ya eligió algún medio de pago (con «a coordinar», que es como nace, todavía no). */
  conCobros: boolean;
  /** Es un negocio de Turnos: la guía es otra y lo de arriba no se usa. */
  turnos?: AvanceDeTurnos;
}

const hecho: Record<PasoDeTienda, (a: AvanceDeLaTienda) => boolean> = {
  productos: (a) => a.cargados >= PRODUCTOS_PARA_ARRANCAR,
  email: (a) => a.emailConfirmado || !a.email,
  diseno: (a) => a.conDiseno,
  // Sin carrito no hay nada que cobrar en la tienda.
  cobros: (a) => a.conCobros || a.turismo || a.modo === 'SHOWCASE',
};

/** El primer paso que no hizo ni salteó, o null si no le falta nada. */
export const pasoQueFalta = (a: AvanceDeLaTienda, salteados: readonly Paso[] = []): Paso | null =>
  a.turnos ? pasoQueFaltaDeTurnos(a.turnos, salteados) : PASOS.find((p) => !hecho[p](a) && !salteados.includes(p)) ?? null;

// ── Botones ──────────────────────────────────────────────────────────────────
/** El de la lista de diseños (whatsapp-dueno-disenos.ts): el paso del diseño usa lo que ya existe. */
const ID_VER_DISENOS = 'DIS_VER';

export interface Boton {
  id: string;
  titulo: string;
}
export interface MensajeDelPaso {
  texto: string;
  botones: Boton[];
}

export const etiquetaDelPaso = (id: string): string =>
  ({
    [ID_PASO_POR_ACA]: 'Cargar por acá', [ID_PASO_PANEL]: 'Desde el panel', [ID_PASO_LUEGO]: 'Más tarde', [ID_PASO_CODIGO]: 'Enviar código',
    [ID_PASO_ALIAS]: 'Transferencia', [ID_PASO_ALIAS_OK]: 'Sí, está bien', [ID_PASO_MP]: 'Mercado Pago', [`${ID_PASO_SALTAR}cobros`]: 'Dejarlo así',
    [ID_PASO_SERVICIOS_OK]: 'Están bien', [ID_PASO_YA_ESTA]: 'Ya está', [`${ID_PASO_SALTAR}pagina`]: 'Dejarla como está',
  })[id] ?? 'Saltear este paso';

// ── Los pasos ────────────────────────────────────────────────────────────────

const cosas = (a: Pick<AvanceDeLaTienda, 'turismo'>) => (a.turismo ? { una: 'destino', varias: 'destinos', sitio: 'tu página' } : { una: 'producto', varias: 'productos', sitio: 'tu tienda' });

/** El mensaje de un paso. En Turnos y en Tienda los pasos son distintos: el que no es del suyo cae en el primero que tiene. */
export function mensajeDelPaso(cual: Paso, a: AvanceDeLaTienda): MensajeDelPaso {
  if (a.turnos) return mensajeDelPasoDeTurnos(PASOS_DE_TURNOS.find((p) => p === cual) ?? 'servicios', a.turnos);
  const paso = PASOS.find((p) => p === cual) ?? 'productos';
  const c = cosas(a);
  const saltar = { id: `${ID_PASO_SALTAR}${paso}`, titulo: 'Saltear este paso' };
  switch (paso) {
    case 'productos': {
      const faltan = Math.max(1, PRODUCTOS_PARA_ARRANCAR - a.cargados);
      const arranque = a.cargados > 0
        ? `Ya tenés ${a.cargados} ${a.cargados === 1 ? c.una : c.varias}. Con ${faltan} más, ${c.sitio} queda lista para mostrar.`
        : `¿Te parece si comenzamos a cargar tus primeros ${c.varias}? Con ${PRODUCTOS_PARA_ARRANCAR}, ${c.sitio} ya queda lista para mostrar.`;
      return {
        // Mucha gente no sabe que con una foto alcanza: se explica cómo es, sin esperar a que toque el botón.
        texto: [
          arranque,
          '',
          'Por si no sabías, los podés cargar desde este mismo chat, sin entrar a ningún otro lado:',
          ...(a.turismo
            ? ['1. Me mandás una foto del lugar.', '2. Yo armo el nombre y la descripción.', '3. Vos me decís la tarifa, o si va "a consultar", y ya aparece en tu página.']
            : ['1. Le sacás una foto al producto y me la mandás.', '2. Yo te propongo el nombre y la categoría.', '3. Vos me decís el precio y ya aparece en tu tienda.']),
          '',
          '¿Querés probarlo? Mandame la primera foto.',
        ].join('\n'),
        botones: [{ id: ID_PASO_POR_ACA, titulo: 'Cargar por acá' }, { id: ID_PASO_PANEL, titulo: 'Desde el panel' }, { id: ID_PASO_LUEGO, titulo: 'Más tarde' }],
      };
    }
    case 'email':
      return {
        texto: `Ahora confirmemos tu email, así te llegan los avisos de ${c.sitio}. Te mando un código de 6 números a ${a.email} y lo pegás acá. ¿Te lo envío?`,
        botones: [{ id: ID_PASO_CODIGO, titulo: 'Enviar código' }, saltar],
      };
    case 'diseno':
      return {
        texto: `Ahora elijamos cómo se ve ${c.sitio}. Te paso 5 diseños, cada uno con un link para verla así. El que más te guste me lo decís y lo pongo yo.`,
        botones: [{ id: ID_VER_DISENOS, titulo: 'Ver diseños' }, saltar],
      };
    case 'cobros':
      return {
        texto: [
          'Falta lo último: cómo cobrás.',
          '',
          'Hoy te hacen el pedido y el pago lo arreglan por WhatsApp. Podés dejarlo así o sumar:',
          '- *Transferencia*: tu cliente ve tu alias al comprar.',
          '- *Mercado Pago*: paga en el momento, con tarjeta o dinero en cuenta.',
        ].join('\n'),
        botones: [{ id: ID_PASO_ALIAS, titulo: 'Transferencia' }, { id: ID_PASO_MP, titulo: 'Mercado Pago' }, { id: `${ID_PASO_SALTAR}cobros`, titulo: 'Dejarlo así' }],
      };
  }
}

/** Lo que ya tiene hecho, para decírselo antes de lo que falta. '' si todavía no hizo nada. */
export function loQueYaHizo(a: AvanceDeLaTienda): string {
  const c = cosas(a);
  const ya = a.turnos ? loQueYaHizoEnTurnos(a.turnos) : [
    ...(hecho.productos(a) ? [`cargaste ${a.cargados} ${c.varias}`] : []),
    ...(a.emailConfirmado ? ['confirmaste tu email'] : []),
    ...(a.conDiseno ? ['elegiste el diseño'] : []),
    ...(a.conCobros ? ['configuraste cómo cobrás'] : []),
  ];
  if (!ya.length) return '';
  return `Ya ${ya.length === 1 ? ya[0] : `${ya.slice(0, -1).join(', ')} y ${ya[ya.length - 1]}`}. ¡Muy bien!`;
}

/** El recordatorio a quien dejó de contestar: qué hizo ya y el paso que sigue. */
export function recordatorioDelPaso(paso: Paso, a: AvanceDeLaTienda, saludo: string): MensajeDelPaso {
  const m = mensajeDelPaso(paso, a);
  const ya = loQueYaHizo(a);
  return { ...m, texto: `${saludo} ¿Seguimos con *${a.nombre}*? ${ya || 'Lo hacemos por acá, un paso a la vez, y yo te ayudo.'}\n\n${m.texto}` };
}
export const saludoDe = (hhmm: string): string => (hhmm < '13:00' ? 'Buen día.' : hhmm < '20:00' ? 'Buenas tardes.' : 'Buenas noches.');

export const porAca = (turismo: boolean): string =>
  turismo
    ? 'Dale. Tocá el clip o la cámara, acá abajo, elegí una foto de un lugar al que llevás gente y mandámela. Yo te voy preguntando lo que falta. Si tenés varias, mandalas juntas, una por destino.'
    : 'Dale. Tocá el clip o la cámara, acá abajo, sacale una foto a un producto y mandámela. Yo te voy preguntando lo que falta y te lo muestro antes de publicarlo. Si tenés varios, mandá las fotos juntas, una por producto.';
/** `link`: el directo a Productos (o Destinos). */
export const desdeElPanel = (turismo: boolean, link: string): string =>
  [
    `Entrá directo acá: ${link}`,
    turismo ? `Cargá al menos ${PRODUCTOS_PARA_ARRANCAR} destinos.` : `Tocá *Nuevo producto* y cargá al menos ${PRODUCTOS_PARA_ARRANCAR}.`,
    'Si no tenés la contraseña, escribime *link del panel*.',
    '',
    'Cuando termines, escribime *seguir* y vamos con el próximo paso.',
  ].join('\n');
export const MAS_TARDE = 'Dale, sin apuro. Cuando quieras retomar, escribime *seguir*.';
/** Después de cargar un producto, si todavía no llegó. */
export const vanCargados = (a: AvanceDeLaTienda): string => `Van ${a.cargados} de ${PRODUCTOS_PARA_ARRANCAR}. Mandame la foto del que sigue.`;

export const codigoEnviado = (email: string): string =>
  `Te mandé el código a ${email}. Cuando te llegue, copialo y pegalo acá. Si no lo ves, fijate en Spam. Vale 30 minutos.`;
export const EMAIL_CONFIRMADO = 'Listo, tu email quedó confirmado.';
export const SIN_CUENTA = 'Eso lo confirmás desde el panel, en los datos de tu cuenta.';

export const PIDE_ALIAS = 'Pasame tu alias, el que usás para que te transfieran. Si querés, sumá a nombre de quién está. Por ejemplo: maria.ventas.mp, a nombre de María López.';
export const DONDE_ESTA_EL_ALIAS = 'Está en la app de tu banco o de Mercado Pago: buscá «Tu alias» o «Tu CVU». Son palabras separadas por puntos, como maria.ventas.mp. Cuando lo tengas, copialo y pegalo acá.';
export const ES_UN_CBU = 'Ese es el CBU o CVU, y en la tienda se muestra el alias. Está al lado, en la misma pantalla de tu banco o de Mercado Pago. ¿Me lo pasás?';
export const confirmaAlias = (alias: string, titular?: string): string =>
  [`Tus clientes van a ver esto para transferirte:`, `Alias: *${alias}*`, ...(titular ? [`A nombre de: *${titular}*`] : []), '', 'Miralo bien, porque ahí te llega la plata. ¿Está bien?'].join('\n');
export const COBRO_GUARDADO = 'Listo, ya podés cobrar por transferencia. Cuando te hagan un pedido, revisá que te haya llegado la plata antes de entregarlo.';
/** `link`: el directo a Configuración → Pagos. */
export const mercadoPagoEnElPanel = (link: string): string =>
  [
    'Mercado Pago se conecta una sola vez y desde el panel, porque tenés que entrar con tu cuenta:',
    `1. Entrá directo acá: ${link}`,
    '2. Prendé Mercado Pago y conectá tu cuenta',
    '',
    'Hasta que lo hagas, te siguen comprando y el pago lo arreglan por WhatsApp.',
  ].join('\n');

export const todoListo = (a: AvanceDeLaTienda): string =>
  a.turnos ? todoListoEnTurnos(a.turnos) : [
    `¡Eso es todo! *${a.nombre}* ya está lista: ${a.portada}`,
    '',
    'Compartí el link en tu Instagram y en tu estado de WhatsApp.',
    '',
    a.turismo
      ? 'Cuando quieras sumar destinos o vehículos, cambiar una tarifa, publicar un testimonio o contar quién sos en *Sobre nosotros*, escribime por acá.'
      : 'Cuando quieras cargar más productos, cambiar un precio o ver tus pedidos, escribime por acá.',
  ].join('\n');

// ── Lo que escribe ───────────────────────────────────────────────────────────

const plano = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();

/** "Seguir", "¿qué falta?", "ya los cargué". */
export const esSeguir = (t: string): boolean =>
  /^((dale|ok|bueno|listo|si) )?(seguir|seguimos|sigamos|sigo|continuar|continuemos|retomar|retomemos|(el )?(siguiente|proximo) paso|que (mas )?(falta|sigue)|como sigo|listo|ya esta|ya (los |las )?(cargue|subi)|termine)( .{0,20})?$/.test(plano(t));
/** "Más tarde", "ahora no": lo deja para después. */
export const esMasTarde = (t: string): boolean => /^(no|ahora no|mas tarde|despues|luego|en otro momento|manana)$/.test(plano(t));
/** "Están bien", "así está bien", "todo perfecto". */
export const estaBien = (t: string): boolean => /^((si|dale|listo|ok|asi|todo|todos|ya) )*(esta|estan) (todo |todos )?(bien|perfecto|perfectos|ok|joya)( asi)?$|^(dejalo|dejalos|dejala) (asi|como esta|como estan)$/.test(plano(t));
export const esLuego = (t: string): boolean => /^(no|ahora no|mas tarde|despues|luego|en otro momento|manana|saltear|saltar|no gracias|dejalo( asi)?|asi esta bien)$/.test(plano(t));

/** "Enviame el código", "confirmar mi email". No el de un cupón ni el de barras. */
export function esPedidoDeCodigo(t: string): boolean {
  const p = plano(t);
  if (/^(quiero )?(confirmar|verificar|validar) (mi |el )?(email|mail|correo|gmail)( .{0,20})?$/.test(p)) return true;
  return /^((si|dale|ok|por favor|podes|podrias|quiero que me|me) )*(envi|mand|pas|reenvi)[a-z]*( (me|el|un|otro|ese|nuevo))* codigo( nuevo)?( otra vez| de nuevo)?( de (verificacion|confirmacion|email|mail))?( (a mi|al) (email|mail|correo|gmail))?( por favor)?$/.test(p);
}
export const noLeLlego = (t: string): boolean => /\bno (me |lo )?(llego|llega|aparece|encuentro|veo|recibi)|\b(vencio|otro codigo)\b/.test(plano(t));

/** El código de 6 números, solo o en una frase corta ("es 123 456"). */
export function codigoEscrito(t: string): string | null {
  if (t.length > 60) return null;
  const digitos = t.replace(/\D/g, '');
  return digitos.length === 6 && /\d[\d\s-]{4,8}\d/.test(t) ? digitos : null;
}

/** El alias (6 a 20 letras, números, puntos o guiones) y a nombre de quién está, si lo dijo. */
export function aliasEscrito(t: string): { alias: string; titular?: string } | { cbu: true } | null {
  if (/(?:\d[\s-]?){22}/.test(t)) return { cbu: true };
  const titular = t.match(/(?:a nombre de|titular:?|est[aá] a nombre de)\s+([\p{L}][\p{L} .']{2,80})/iu)?.[1].trim().replace(/[.\s]+$/, '');
  const sinTitular = titular ? t.slice(0, t.search(/(?:est[aá] )?a nombre de|titular/i)) : t;
  const candidatos = sinTitular.split(/[\s,;:]+/).map((x) => x.replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, '')).filter((x) => /^[a-z0-9.-]{6,20}$/i.test(x) && /[a-z]/i.test(x));
  const alias = candidatos.find((x) => /[.-]/.test(x)) ?? (sinTitular.trim().split(/\s+/).length === 1 ? candidatos[0] : undefined)
    ?? sinTitular.match(/\balias\s*(?:es|:)\s*([a-z0-9.-]{6,20})\b/i)?.[1];
  return alias ? { alias, ...(titular ? { titular } : {}) } : null;
}
export const noSabeElAlias = (t: string): boolean => /\bno (lo )?(se|tengo|encuentro|recuerdo|me acuerdo)\b|\b(cual es|donde (esta|lo|veo|encuentro)|que es)\b/.test(plano(t));
