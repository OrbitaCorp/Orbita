// Cuándo le avisamos al teléfono del equipo por una charla de las cuentas de
// Órbita (WhatsApp o Instagram), y qué dice el aviso. Lo usan
// WhatsappVentasService e InstagramVentasService. Menos leerCharla, es lógica pura
// (test/unit/aviso-al-telefono.unit-spec.ts).
//
// Son tres casos:
//   - Orbi pasa la charla (avisoAlPasarla): pidieron una persona, no supo qué
//     contestar, quieren algo que no se crea por chat.
//   - Escriben en una charla que ya tiene el equipo (avisoDeQueVolvio).
//   - Escriben al WhatsApp y atiende Orbi (avisoDeQueEscribio). No es una por
//     mensaje: sale cuando alguien empieza una charla o vuelve después de un rato,
//     y cuando Orbi no le contesta, que es cuando la tiene que ver una persona.
//
// En ninguno sale nada mientras alguien del equipo la está atendiendo, y varios
// mensajes seguidos son un solo aviso.

import type { PrismaService } from '../../prisma/prisma.service';
import { fechaArgentina } from '../../common/utils/hora-argentina';
import { citar, nombreParaElAviso, type AvisoAlEquipo } from '../../notificaciones-app/avisos-del-equipo';
import { MARCA_NOTA_DE_VOZ } from '../../orbi/atencion/prompt';
import {
  MOTIVO_ESCRIBIO_EL_EQUIPO, MOTIVO_OTRO_RUBRO, MOTIVO_PAUSA_MANUAL, MOTIVO_PIDIO_PERSONA, MOTIVO_PROPUESTA, MOTIVO_SIN_RESPUESTA, MOTIVO_TURISMO_CON_TIENDA,
} from '../motivos-de-charla';
import { cerroLaCharla } from './seguimiento';

const MINUTO = 60_000;
/** Escribir después de este rato es empezar otra vez. */
export const RATO_MS = 6 * 60 * MINUTO;
/** Si alguien del equipo le escribió hace menos que esto, la está atendiendo. */
export const ATENDIENDO_MS = 15 * MINUTO;
/** Lo mínimo entre dos avisos que suenan por la misma charla. */
export const ENTRE_AVISOS_MS = 60 * MINUTO;
/** Lo que alguien sigue escribiendo recién pasada la charla es parte del mismo aviso. */
export const RECIEN_PASADA_MS = 10 * MINUTO;
/** Los mensajes que hay que leer de la charla para decidir. */
const MENSAJES_PARA_DECIDIR = 30;
const SE_JUNTAN = 'mensajes nuevos';

export type CanalDeLaCharla = 'WhatsApp' | 'Instagram';

export interface MensajeDeLaCharla {
  id: string;
  sender: string;
  viaOrbi: boolean;
  text: string;
  createdAt: Date;
}

export interface Charla {
  id: string;
  canal: CanalDeLaCharla;
  nombre: string | null;
  botEstado: string;
  botMotivo: string | null;
  botCambiadoAt: Date | null;
  /** Los últimos, en cualquier orden. */
  mensajes: readonly MensajeDeLaCharla[];
}

/** La charla como está ahora: después de que Orbi tuvo su oportunidad de contestar. null si no existe. */
export async function leerCharla(
  prisma: PrismaService,
  canal: CanalDeLaCharla,
  m: { businessId: string; conversationId: string },
): Promise<Charla | null> {
  const c = await prisma.conversation.findFirst({
    where: { id: m.conversationId, businessId: m.businessId },
    select: {
      botEstado: true,
      botMotivo: true,
      botCambiadoAt: true,
      customer: { select: { firstName: true } },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: MENSAJES_PARA_DECIDIR,
        select: { id: true, sender: true, viaOrbi: true, text: true, createdAt: true },
      },
    },
  });
  if (!c) return null;
  const { customer, messages, ...estado } = c;
  return { id: m.conversationId, canal, nombre: customer.firstName, mensajes: messages, ...estado };
}

/** Si la charla la tiene el equipo: Orbi no contesta ahí. */
export const enNuestrasManos = (charla: Pick<Charla, 'botEstado'>) => ['DERIVADO', 'PAUSADO', 'OFF'].includes(charla.botEstado);

/** De qué charla es el aviso (en el iPhone reemplaza al anterior de la misma) y dónde se abre. */
export function deLaCharla(canal: CanalDeLaCharla, conversationId: string): Pick<AvisoAlEquipo, 'asunto' | 'en'> {
  return {
    asunto: `${canal === 'WhatsApp' ? 'wa' : 'ig'}:${conversationId}`,
    en: { canal: canal.toLowerCase(), charla: conversationId },
  };
}

/** Orbi le pasó la charla al equipo. `texto`: lo último que escribió la persona. */
export function avisoAlPasarla(charla: Pick<Charla, 'id' | 'canal' | 'nombre'>, motivo: string, texto?: string | null): AvisoAlEquipo {
  const { canal } = charla;
  const nombre = nombreParaElAviso(charla.nombre, '');
  const quien = nombre || 'Alguien';
  /** `porQue`: lo que hay que saber antes de leer lo que escribió. */
  const con = (evento: AvisoAlEquipo['evento'], titulo: string, porQue = ''): AvisoAlEquipo => ({
    evento,
    titulo,
    cuerpo: [porQue, texto?.trim() ? loQueMando(canal, texto) : ''].filter(Boolean).join(' ') || `Hay que responderle por ${canal}.`,
    ...deLaCharla(canal, charla.id),
    esperaMs: RECIEN_PASADA_MS,
    agrupa: SE_JUNTAN,
  });

  if (motivo === MOTIVO_PIDIO_PERSONA) return con('consulta_humana', nombre ? `${nombre} pide hablar con una persona` : 'Piden hablar con una persona');
  if (motivo === MOTIVO_SIN_RESPUESTA) return con('orbi_no_supo', nombre ? `Orbi no pudo responderle a ${nombre}` : 'Orbi no pudo responder una consulta');
  // Lo decide Orbi por cómo está escrito: puede no serlo.
  if (motivo === MOTIVO_PROPUESTA) return con('consulta_humana', nombre ? `Posible propuesta de ${nombre}` : 'Posible propuesta');
  if (motivo === MOTIVO_TURISMO_CON_TIENDA) {
    return con('consulta_humana', `${quien} quiere una página de turismo`, 'Ya tiene un negocio con ese número: hay que crearla a mano.');
  }
  if (motivo.startsWith(MOTIVO_OTRO_RUBRO)) {
    const rubro = /\(([^)]+)\)$/.exec(motivo)?.[1];
    return con('consulta_humana', `${quien} quiere ${rubro ? `un negocio de ${rubro}` : 'otro rubro'}`, 'Orbi todavía no crea ese rubro.');
  }
  // Se trabó o falló creando su negocio (alta-whatsapp.service.ts).
  return con('consulta_humana', nombre ? `Hay que responderle a ${nombre}` : 'Hay una conversación por responder', sinDetalles(motivo));
}

/** El motivo como se lee en el teléfono: el error y el paso en que quedó están en el correo. */
const sinDetalles = (motivo: string) =>
  motivo
    .replace(/^(Falló [^:]+):[\s\S]*$/, '$1.')
    .replace(/^Se trabó creando (.+?) \(paso: [^)]*\)/, 'No pudo terminar de crear $1')
    .replace(' por WhatsApp', '');

/** Escribieron en una charla que ya tiene el equipo. null si no hace falta avisar. */
export function avisoDeQueVolvio(mensajeId: string, charla: Charla): AvisoAlEquipo | null {
  const mensaje = charla.mensajes.find((x) => x.id === mensajeId);
  if (!mensaje || laEstanAtendiendo(mensaje, charla) || esUnSticker(mensaje.text) || soloAgradece(mensaje.text)) return null;
  const llego = mensaje.createdAt.getTime();

  const laPasoOrbi = !!charla.botMotivo && charla.botMotivo !== MOTIVO_ESCRIBIO_EL_EQUIPO && charla.botMotivo !== MOTIVO_PAUSA_MANUAL;
  if (laPasoOrbi && charla.botCambiadoAt) {
    const desdeQueLaPaso = llego - charla.botCambiadoAt.getTime();
    // La pasó con este mismo mensaje: ese aviso ya salió.
    if (desdeQueLaPaso <= 0) return null;
    // Sigue contando lo suyo: el mismo aviso, con lo último que dijo.
    if (desdeQueLaPaso < RECIEN_PASADA_MS) return { ...avisoAlPasarla(charla, charla.botMotivo!), cuerpo: loQueMando(charla.canal, mensaje.text) };
  }

  // Lo que escriba después de una respuesta nuestra es nuevo, aunque el aviso anterior sea de hace poco.
  const nuestro = Math.max(0, ...delEquipo(charla).map((x) => x.createdAt.getTime()).filter((t) => t < llego));
  const nombre = nombreParaElAviso(charla.nombre, '');
  return {
    evento: 'volvio_a_escribir',
    titulo: nombre ? `${nombre} volvió a escribir` : 'Volvieron a escribir',
    cuerpo: loQueMando(charla.canal, mensaje.text),
    ...deLaCharla(charla.canal, charla.id),
    esperaMs: Math.min(ENTRE_AVISOS_MS, llego - nuestro),
    agrupa: SE_JUNTAN,
  };
}

/**
 * Escribieron al WhatsApp de Órbita y la charla la atiende Orbi. null si no hace falta avisar. `atendido`: Orbi lo tomó
 * aunque todavía no haya escrito (junta las fotos antes de contestar).
 */
export function avisoDeQueEscribio(mensajeId: string, charla: Charla, atendido = false): AvisoAlEquipo | null {
  const mensaje = charla.mensajes.find((x) => x.id === mensajeId);
  if (!mensaje || laEstanAtendiendo(mensaje, charla)) return null;
  const llego = mensaje.createdAt.getTime();

  const contesto = atendido || charla.mensajes.some((x) => x.sender !== 'CUSTOMER' && x.viaOrbi && x.createdAt.getTime() >= llego);
  const reciente = charla.mensajes.some((x) => {
    const antes = llego - x.createdAt.getTime();
    return x.sender === 'CUSTOMER' && antes > 0 && antes < RATO_MS;
  });
  // En plena charla solo importa lo que Orbi dejó sin contestar.
  if (reciente && (contesto || esUnSticker(mensaje.text) || cerroLaCharla(mensaje.text))) return null;

  const nombre = nombreParaElAviso(charla.nombre, '');
  return {
    evento: 'whatsapp_mensaje',
    titulo: nombre ? `Mensaje nuevo de ${nombre}` : `Mensaje nuevo por ${charla.canal}`,
    cuerpo: `${loQueMando(charla.canal, mensaje.text).replace(/\.?$/, '.')} ${contesto ? 'Responde Orbi.' : 'Orbi no respondió.'}`,
    ...deLaCharla(charla.canal, charla.id),
    esperaMs: ENTRE_AVISOS_MS,
  };
}

/** Orbi llegó al tope de respuestas con IA de la cuenta. Sale una vez por día. */
export function avisoSinCupo(canal: CanalDeLaCharla, tope: number, ahora = new Date()): AvisoAlEquipo {
  return {
    evento: 'orbi_apagado',
    titulo: `Orbi llegó a su límite en ${canal}`,
    cuerpo: `Usó las ${tope} respuestas disponibles en 24 horas. Por ahora responde solo con el menú.`,
    asunto: `orbi-cupo:${canal.toLowerCase()}`,
    unaVez: `orbi-cupo:${canal.toLowerCase()}:${fechaArgentina(ahora)}`,
  };
}

const delEquipo = (charla: Charla) => charla.mensajes.filter((x) => x.sender !== 'CUSTOMER' && !x.viaOrbi);

const laEstanAtendiendo = (mensaje: MensajeDeLaCharla, charla: Charla) =>
  delEquipo(charla).some((x) => x.createdAt.getTime() >= mensaje.createdAt.getTime() - ATENDIENDO_MS);

const esUnSticker = (texto: string) => texto.trim() === '[Sticker]';
/** «Gracias!». Un «no» suelto sí importa en una charla nuestra: puede contestar lo que le preguntamos. */
const soloAgradece = (texto: string) => /gracias/i.test(texto) && cerroLaCharla(texto);

// Las etiquetas con que whatsapp.service.ts (ETIQUETA_TIPO) e instagram.service.ts (ETIQUETA_ADJUNTO) guardan lo que no es texto.
const ADJUNTOS: Readonly<Record<string, string>> = {
  Imagen: 'una foto',
  Video: 'un video',
  Audio: 'un audio',
  Documento: 'un archivo',
  Archivo: 'un archivo',
  Sticker: 'un sticker',
  Ubicación: 'una ubicación',
  Contacto: 'un contacto',
  'Publicación compartida': 'una publicación',
  Reel: 'un reel',
  'Mención en una historia': 'una mención en su historia',
};

/** Por dónde y qué escribió, entre comillas; un adjunto, en palabras, con su pie o su nombre si lo trae. */
function loQueMando(canal: CanalDeLaCharla, texto: string): string {
  const limpio = texto.trim();
  const adjunto = /^\[([^\]]{3,40})\]\s*([\s\S]*)$/.exec(limpio);
  if (adjunto) return `Envió ${ADJUNTOS[adjunto[1]] ?? 'un mensaje'} por ${canal}${adjunto[2] ? `: ${citar(adjunto[2])}` : ''}.`;
  return `Por ${canal}: ${citar(limpio.startsWith(MARCA_NOTA_DE_VOZ) ? limpio.slice(MARCA_NOTA_DE_VOZ.length).trim() : limpio)}`;
}
