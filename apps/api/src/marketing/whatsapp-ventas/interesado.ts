// 17. Un interesado: preguntó el precio, quiere la muestra o quiere crear su tienda
// (notificaciones-app/avisos-del-equipo.ts). Se llama cuando Orbi ya atendió el mensaje.
//
// Sale de lo que el bot de ventas ya sabe, sin preguntarle nada a la IA: el botón que tocó, lo que escribió, y si con ese
// mensaje Orbi le empezó a armar la tienda o la muestra (un «dale» solo no dice qué quiere).
//
// Va en lugar de «Escribió Ana por WhatsApp» (aviso-al-telefono.ts), así no suenan dos por el mismo mensaje, y una sola
// vez por persona y motivo. Con la charla en manos del equipo no sale: de eso ya se avisa aparte.

import type { PrismaService } from '../../prisma/prisma.service';
import { datosDelEvento, nombreParaElAviso, type AvisoAlEquipo } from '../../notificaciones-app/avisos-del-equipo';
import type { NotificacionesEquipoService } from '../../notificaciones-app/notificaciones-equipo.service';
import type { MensajeEntrante } from '../../orbi/atencion/estado';
import { variantesWaId } from '../../whatsapp/whatsapp.service';
import {
  DEJARLA_FUNCIONANDO, LES_MANDO_FOTOS, QUIERO_MI_TIENDA, QUIERO_PROBAR, SI_ARMALA, esBotonDeCaptacion, esBotonDeMuestra, esBotonDelCierre, pideLaMuestra, quiereProbar, vaAMandarFotos,
} from '../captacion/mensajes';
import { OPCION, normalizar } from '../instagram-ventas/contenido';
import { esPedidoDeAlta, esPedidoDeAltaDeTurnos } from './alta/alta-whatsapp.service';
import { ATENDIENDO_MS, deLaCharla, enNuestrasManos, leerCharla, type CanalDeLaCharla } from './aviso-al-telefono';
import { BOTON_MUESTRA } from './muestra/muestra';

export type Motivo = 'crear' | 'muestra' | 'precio';

/** Lo que se sabe del mensaje sin leer nada. */
interface Dicho {
  texto: string;
  opcionId?: string;
  conFotos?: boolean;
}

// Preguntar cuánto sale Órbita. El bot tiene otra más amplia (preguntaElPrecio, en captacion/mensajes.ts), que alcanza para
// elegir una respuesta pero no para decirle al equipo que preguntaron el precio: «sale» o «costo» solos pueden ser de otra cosa.
const PIDE_EL_PRECIO: readonly RegExp[] = [
  /\bcuanto (me |nos |te )?(sale|salen|saldria|cuesta|cuestan|costaria|vale|valen|cobran|cobras|pagaria|se paga|hay que pagar|tengo que pagar|tendria que pagar)\b/,
  /\bcuanto (es|seria)( por mes| mensual| el plan| la suscripcion|$)/,
  /\b(que|cual|cuales) (es |son )?(el |los |su |sus )?(precio|costo|valor|tarifa)s?\b/,
  /\b(precio|costo|valor|tarifa)s? (por mes|mensual|(del?|de la|de los|de una) (plan|planes|servicio|suscripcion|pagina|tienda|orbita)\b)/,
  /\b(pasame|pasas|pasan|mandame|mandas|mandan|saber|info|informacion|consulta|consultar)( de| por| sobre)?( el| los)? (precio|costo|valor|tarifa)s?\b/,
  /^(precio|costo|tarifa)s?\b/,
  /\btienen? (algun )?costo\b/,
];
// «¿Cuánto sale el envío?», «¿qué precio le pongo?»: es de su negocio, no de lo que cobramos.
const ES_DE_SU_NEGOCIO = /\b(envios?|flete|dolar)\b|\b(precio|valor)s? (le |les |puedo |podria )?(pongo|poner|cargo|cargar)\b/;

const pideElPrecio = (t: string) => PIDE_EL_PRECIO.some((p) => p.test(t)) && !ES_DE_SU_NEGOCIO.test(t);

/** Qué quiere. `quizas`: un «dale» o unas fotos, que se entienden por lo que Orbi haya hecho con eso. Gana lo más avanzado. */
export function queQuiere({ texto, opcionId, conFotos }: Dicho): Motivo | 'quizas' | null {
  const t = normalizar(texto).replace(/[¿?¡!.,;:]/g, ' ').replace(/\s+/g, ' ').trim();
  if (
    opcionId === OPCION.EMPEZAR || opcionId === BOTON_MUESTRA.DEJARLA || esBotonDeMuestra(texto, DEJARLA_FUNCIONANDO) ||
    esBotonDeCaptacion(texto, QUIERO_PROBAR) || esBotonDeCaptacion(texto, QUIERO_MI_TIENDA) || esBotonDelCierre(texto, SI_ARMALA)
  ) return 'crear';
  if (opcionId === BOTON_MUESTRA.QUIERO || esBotonDeMuestra(texto, LES_MANDO_FOTOS) || pideLaMuestra(texto)) return 'muestra';
  const precio = opcionId === OPCION.PRECIOS || pideElPrecio(t);
  // «¿Cuánto sale crear una tienda?» es una pregunta por el precio; «quiero crear mi tienda, ¿cuánto sale?», no solo eso.
  const pideCrear = (esPedidoDeAlta(texto) || esPedidoDeAltaDeTurnos(texto)) && !/\bno\b/.test(t);
  if (pideCrear && (!precio || /\b(quiero|queremos|quisiera|quisieramos|necesito|me gustaria)\b/.test(t))) return 'crear';
  if (precio) return 'precio';
  return conFotos || quiereProbar(texto) || vaAMandarFotos(texto) ? 'quizas' : null;
}

function loQueDice(motivo: Motivo, texto: string, alta: { vertical?: unknown; pista?: unknown } | null): string {
  if (motivo === 'muestra') return 'Pidió la muestra con sus fotos';
  if (motivo === 'crear') {
    if (alta?.vertical === 'turismo') return 'Quiere crear su página de turismo';
    return alta?.pista === 'turnos' ? 'Quiere crear su página de turnos' : 'Quiere crear su tienda';
  }
  const plan = /\bplan(es)? (avanzado|base)\b|\bavanzado\b/.exec(normalizar(texto))?.[0];
  return `Consultó el precio${plan ? ` del plan ${plan.includes('avanzado') ? 'Avanzado' : 'Base'}` : ''}`;
}

type ElMensaje = Pick<MensajeEntrante, 'businessId' | 'conversationId' | 'messageId' | 'texto' | 'opcionId' | 'audio' | 'fotos'> & { waId?: string };

/** Una muestra que ya estaba y se vuelve a pedir es la misma fila, con las fotos contadas desde hace un rato. */
const RECIEN_MS = 60 * 60_000;

/**
 * Le avisa al equipo, si ese mensaje muestra interés. Devuelve si va en lugar del aviso de siempre. Nunca tira ni demora
 * más que un aviso cualquiera (NotificacionesEquipoService.avisar), y si el mensaje no da ninguna pista no lee nada.
 */
export async function avisarInteresado(
  prisma: PrismaService,
  equipo: Pick<NotificacionesEquipoService, 'avisar'>,
  canal: CanalDeLaCharla,
  m: ElMensaje,
  atendido = false,
): Promise<boolean> {
  const dicho: Dicho = { texto: m.texto ?? '', opcionId: m.opcionId, conFotos: !!m.fotos?.length };
  if (!m.audio && queQuiere(dicho) === null) return false;
  let enLugarDelOtro = false;
  await equipo.avisar(async (): Promise<AvisoAlEquipo | null> => {
    const { businessId, conversationId, waId } = m;
    const prefijo = `interesado:${conversationId}:`;
    const [charla, alta, muestra, lead, enviados, sinEste] = await Promise.all([
      leerCharla(prisma, canal, m),
      waId ? prisma.altaWhatsapp.findFirst({ where: { businessId, waId }, orderBy: { createdAt: 'desc' }, select: { datos: true, createdAt: true } }) : null,
      waId ? prisma.muestraWhatsapp.findUnique({ where: { businessId_waId: { businessId, waId } }, select: { negocio: true, desde: true, updatedAt: true } }) : null,
      waId ? prisma.marketingLead.findFirst({ where: { waId: { in: variantesWaId(waId) } }, orderBy: { updatedAt: 'desc' }, select: { negocio: true } }) : null,
      prisma.avisoEquipoEnviado.findMany({ where: { asunto: { startsWith: prefijo } }, select: { asunto: true } }),
      // Quien apagó «Ventas y captación» y dejó «Escribieron al WhatsApp» tiene que recibir el de siempre.
      prisma.platformAdmin.count({ where: { isActive: true, role: { in: [...datosDelEvento('interesado').roles] }, avisosApagados: { some: { tipo: 'ventas' }, none: { tipo: 'whatsapp' } } } }),
    ]);
    const mensaje = charla?.mensajes.find((x) => x.id === m.messageId);
    if (!charla || !mensaje || enNuestrasManos(charla)) return null;
    const llego = mensaje.createdAt.getTime();
    const delNegocio = charla.mensajes.filter((x) => x.sender !== 'CUSTOMER');
    if (delNegocio.some((x) => !x.viaOrbi && x.createdAt.getTime() >= llego - ATENDIENDO_MS)) return null;

    // Una nota de voz llega sin texto: lo que Orbi escuchó queda en la charla.
    const texto = m.audio ? mensaje.text : dicho.texto;
    const quiere = queQuiere({ ...dicho, texto });
    const leArmanLaTienda = !!alta && alta.createdAt.getTime() >= llego;
    const leArmanLaMuestra = !!muestra && muestra.updatedAt.getTime() >= llego && muestra.desde.getTime() >= llego - RECIEN_MS;
    const motivo = quiere !== 'quizas' ? quiere : leArmanLaTienda ? 'crear' : leArmanLaMuestra ? 'muestra' : null;
    if (!motivo || enviados.some((x) => x.asunto === prefijo + motivo)) return null;

    const datos = (alta?.datos ?? null) as { nombre?: unknown; vertical?: unknown; pista?: unknown } | null;
    const suNombre = typeof datos?.nombre === 'string' ? datos.nombre : null;
    const quien = nombreParaElAviso(suNombre || muestra?.negocio || lead?.negocio || charla.nombre, '');
    const contesto = atendido || delNegocio.some((x) => x.viaOrbi && x.createdAt.getTime() >= llego);
    enLugarDelOtro = sinEste === 0;
    return {
      evento: 'interesado',
      titulo: quien ? `Nuevo interesado: ${quien}` : `Nuevo interesado por ${canal}`,
      cuerpo: `${loQueDice(motivo, texto, datos)}.${contesto ? '' : ' Orbi no respondió.'}`,
      // No es el mismo asunto que el aviso de siempre: que el próximo mensaje suyo no se lleve este de la pantalla.
      asunto: `interesado:${conversationId}`,
      en: deLaCharla(canal, conversationId).en,
      unaVez: prefijo + motivo,
    };
  });
  return enLugarDelOtro;
}
