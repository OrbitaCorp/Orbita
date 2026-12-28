// 14, 15 y 16. Alguien espera una respuesta nuestra (../avisos-del-equipo.ts). Lógica pura: lo que se lee de la base está en
// vigilancia.service.ts. El aviso dice quién y cuánto hace, nunca lo que escribió.

import { nombreParaElAviso } from '../avisos-del-equipo';
import { deLaCharla, enNuestrasManos, RATO_MS, type Charla, type MensajeDeLaCharla } from '../../marketing/whatsapp-ventas/aviso-al-telefono';
import { MOTIVO_ESCRIBIO_EL_EQUIPO, MOTIVO_PAUSA_MANUAL } from '../../marketing/motivos-de-charla';
import { normalizar } from '../../marketing/whatsapp-ventas/alta/rubros';
import { cerroLaCharla } from '../../marketing/whatsapp-ventas/seguimiento';
import { cuantos, DIA, duracion, HORA, MINUTO, type AvisoConClave } from './textos';

/** A cuánto de empezar a esperar se avisa. Si la API estuvo caída y pasaron los dos, sale solo el más alto. */
const ESCALONES = [
  { ms: 2 * HORA, clave: 'espera-120', nadie: 'Todavía nadie' },
  { ms: 30 * MINUTO, clave: 'espera-30', nadie: 'Nadie' },
] as const;
/** WhatsApp deja contestar con un mensaje común hasta 24 horas después del último de la persona. */
const VENTANA = 24 * HORA;
const POR_VENCER = 2 * HORA;
/** Con menos que esto ya no se llega. */
const SIN_TIEMPO = 10 * MINUTO;
export const PLAZO_DE_SOPORTE = 4 * HORA;

export interface Espera {
  /** El primer mensaje sin contestar: desde cuándo espera. */
  desde: MensajeDeLaCharla;
  /** Desde cuál se cuentan los avisos: volver a escribir después de un rato largo es una espera nueva. */
  inicio: MensajeDeLaCharla;
  /** Lo último que mandó la persona, sea lo que sea: de ahí salen las 24 horas. */
  ultimo: MensajeDeLaCharla;
  /** Alguien del equipo ya le había escrito. */
  yaLaTenia: boolean;
}

const esDeLaPersona = (m: MensajeDeLaCharla) => m.sender === 'CUSTOMER';

const ACUSES = new Set([
  'ok', 'oka', 'okey', 'okis', 'dale', 'listo', 'lista', 'perfecto', 'genial', 'buenisimo', 'barbaro', 'joya', 'excelente', 'entendido', 'entiendo',
  'impecable', 'espectacular', 'bueno', 'bien', 'muy', 'super', 'de', 'una', 'acuerdo', 'claro', 'vale', 'si', 'igualmente', 'jaja', 'jajaja',
]);

/** «Dale, perfecto» o un pulgar para arriba: no dice nada que haya que contestar. */
function esUnAcuse(texto: string): boolean {
  if (/[?¿]/.test(texto)) return false;
  const palabras = normalizar(texto).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(Boolean);
  return palabras.length <= 5 && palabras.every((p) => ACUSES.has(p));
}

/** Un «no» o un «dale» importan si contestan algo que le preguntamos; un sticker o un «gracias» de despedida, nunca. */
function pideRespuesta(texto: string, lePreguntamos: boolean): boolean {
  if (texto.trim() === '[Sticker]' || (/gracias/i.test(texto) && cerroLaCharla(texto))) return false;
  return lePreguntamos || !(cerroLaCharla(texto) || esUnAcuse(texto));
}

/** Desde cuándo espera la persona de esa charla. null si no espera nada: ya le contestaron, o lo último no pedía respuesta. */
export function esperaDe(charla: Charla): Espera | null {
  const mensajes = [...charla.mensajes].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const nuestro = mensajes.findLast((m) => !esDeLaPersona(m) && !m.viaOrbi);
  const { botMotivo, botCambiadoAt } = charla;
  const laTomoElEquipo = !botMotivo || botMotivo === MOTIVO_ESCRIBIO_EL_EQUIPO || botMotivo === MOTIVO_PAUSA_MANUAL;

  // Cuando la pasa Orbi, el mensaje que lo hizo pasarla espera siempre: lo que Orbi dice después («le paso tu mensaje al
  // equipo») no es una respuesta. Lo que contestó antes de que la charla fuera nuestra, sí.
  const nuestraDesde = enNuestrasManos(charla) ? botCambiadoAt : null;
  const pedido = nuestraDesde && !laTomoElEquipo ? mensajes.findLast((m) => esDeLaPersona(m) && m.createdAt <= nuestraDesde) : undefined;
  const hasta = pedido?.createdAt ?? nuestraDesde;
  const deOrbi = mensajes.findLast((m) => !esDeLaPersona(m) && m.viaOrbi && (!hasta || m.createdAt < hasta));

  const contestado = Math.max(nuestro?.createdAt.getTime() ?? 0, deOrbi?.createdAt.getTime() ?? 0);
  const lePreguntamos = !!nuestro && nuestro.text.includes('?');
  const sinContestar = mensajes.filter((m) => esDeLaPersona(m) && m.createdAt.getTime() > contestado && (m === pedido || pideRespuesta(m.text, lePreguntamos)));
  if (sinContestar.length === 0) return null;

  const inicio = sinContestar.findLast((m, i) => i === 0 || m.createdAt.getTime() - sinContestar[i - 1].createdAt.getTime() >= RATO_MS)!;
  return { desde: sinContestar[0], inicio, ultimo: mensajes.findLast(esDeLaPersona)!, yaLaTenia: !!nuestro || botMotivo === MOTIVO_ESCRIBIO_EL_EQUIPO };
}

/**
 * El aviso que le toca ahora a una charla que tiene el equipo, o null. `desde`: cuándo se empezó a controlar. Lo que ya
 * venía esperando de antes no avisa: si no, la primera corrida mandaría todo lo viejo junto.
 */
export function avisoDeCharla(charla: Charla, ahora: Date, desde: Date): AvisoConClave | null {
  const espera = esperaDe(charla);
  if (!espera) return null;
  const restan = espera.ultimo.createdAt.getTime() + VENTANA - ahora.getTime();
  if (charla.canal === 'WhatsApp' && restan <= POR_VENCER) return avisoPorVencer(charla, espera, restan, ahora, desde);

  const espero = ahora.getTime() - espera.inicio.createdAt.getTime();
  const escalon = ESCALONES.find((e) => espero >= e.ms);
  if (!escalon || espero >= VENTANA || espera.inicio.createdAt.getTime() + escalon.ms < desde.getTime()) return null;
  return {
    evento: 'espera_respuesta',
    titulo: `${nombreParaElAviso(charla.nombre, 'Alguien')} espera respuesta hace ${duracion(ahora.getTime() - espera.desde.createdAt.getTime())}`,
    cuerpo: espera.yaLaTenia ? `${escalon.nadie} le respondió por ${charla.canal}.` : `${escalon.nadie} tomó la conversación de ${charla.canal}.`,
    ...deLaCharla(charla.canal, charla.id),
    unaVez: `${escalon.clave}:${charla.id}:${espera.inicio.id}`,
  };
}

function avisoPorVencer(charla: Charla, { ultimo }: Espera, restan: number, ahora: Date, desde: Date): AvisoConClave | null {
  if (restan < SIN_TIEMPO || ahora.getTime() + restan - POR_VENCER < desde.getTime()) return null;
  // Se mira cada 5 minutos: cuando dice «2 horas» son, en realidad, 1:57.
  const horas = Math.floor((restan + 10 * MINUTO) / HORA);
  return {
    evento: 'whatsapp_por_vencer',
    titulo: `${horas === 1 ? 'Queda' : 'Quedan'} ${horas ? cuantos(horas, 'hora', 'horas') : duracion(restan)} para responderle a ${nombreParaElAviso(charla.nombre)}`,
    cuerpo: 'Pasado ese plazo, WhatsApp solo permite escribirle con una plantilla.',
    ...deLaCharla(charla.canal, charla.id),
    unaVez: `por-vencer:${charla.id}:${ultimo.id}`,
  };
}

export interface ConsultaAbierta {
  number: number;
  /** El negocio, o quien escribió desde la web. */
  quien: string | null;
  mensajes: readonly { id: string; author: string; createdAt: Date }[];
}

/** 15. El aviso de una consulta abierta que lleva 4 horas sin respuesta, o null. `desde`: como en avisoDeCharla. */
export function avisoDeConsulta(consulta: ConsultaAbierta, ahora: Date, desde: Date): AvisoConClave | null {
  const mensajes = [...consulta.mensajes].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const nuestro = mensajes.findLastIndex((m) => m.author === 'ADMIN');
  // El primero desde nuestra última respuesta.
  const primero = mensajes[nuestro + 1];
  if (!primero) return null;
  const espero = ahora.getTime() - primero.createdAt.getTime();
  // Pasado un día más ya no es un aviso a tiempo: la cuenta el resumen de las 9.
  if (espero < PLAZO_DE_SOPORTE || espero >= PLAZO_DE_SOPORTE + DIA || primero.createdAt.getTime() + PLAZO_DE_SOPORTE < desde.getTime()) return null;
  return {
    evento: 'soporte_sin_responder',
    titulo: `Consulta #${consulta.number} sin responder`,
    cuerpo: `${nombreParaElAviso(consulta.quien, 'Quien escribió')} espera respuesta hace ${duracion(espero)}.`,
    asunto: `soporte:${consulta.number}`,
    en: { consulta: consulta.number },
    unaVez: `soporte-espera:${consulta.number}:${primero.id}`,
  };
}
