import { esPedidoDeHumano } from './whatsapp-dueno-feedback';

// Lo que un dueño nos quiere contar por el WhatsApp de Órbita: que necesita ayuda, qué mejoraría o por qué se fue (pedido de
// Mateo, 31/12/2026: «no que dependa de la consulta humana»). Antes eso le pasaba la charla a una persona y Orbi se callaba.
// Ahora Orbi le pregunta, lo que contesta queda en Soporte del superadmin y llega por correo al equipo, y la charla sigue.
//
// Lo que se le preguntó viaja en el `opcionId` del mensaje de Orbi: si lo último que dijo Orbi fue una de estas preguntas, lo
// próximo que escriba el dueño es la respuesta.

export const MOTIVOS = ['ayuda', 'mejora', 'decidir', 'salida', 'persona'] as const;
export type Motivo = (typeof MOTIVOS)[number];

const ID_CUENTA = 'cuenta:';
export const idDeLaPregunta = (m: Motivo): string => `${ID_CUENTA}${m}`;
export function motivoDeLaPregunta(opcionId: string | null | undefined): Motivo | null {
  const m = opcionId?.startsWith(ID_CUENTA) ? opcionId.slice(ID_CUENTA.length) : '';
  return (MOTIVOS as readonly string[]).includes(m) ? (m as Motivo) : null;
}
/** La misma ventana en la que WhatsApp deja contestar: pasado un día, lo que escriba ya es otra cosa. */
export const VIGENCIA_DE_LA_PREGUNTA_MS = 24 * 3_600_000;

export const PREGUNTA: Record<Motivo, string> = {
  ayuda: '¡Dale! ¿En qué te puedo ayudar? Contámelo por acá con tus palabras y, si querés, mandame una captura.',
  mejora: '¡Buenísimo! ¿Qué te gustaría mejorar o sumar? Escribímelo por acá y se lo paso al equipo de Órbita.',
  decidir:
    'Gracias por contarnos 🙌 ¿Qué te falta para decidirte? Puede ser el precio, algo que no encontrás o algo que te cuesta usar. Escribímelo por acá y se lo paso al equipo de Órbita.',
  salida: 'Gracias por contarnos. ¿Qué pasó, o qué te faltó? Escribímelo por acá: lo lee el equipo de Órbita y nos ayuda a mejorar.',
  persona:
    'Dale, ya le avisé al equipo de Órbita y te contactan apenas puedan.\n\n¿Sobre qué es? Contámelo por acá y se lo paso, así ya te escriben con la respuesta.',
};

/** Lo que se le dice cuando quedó anotado. `sigueOrbi`: a continuación Orbi intenta resolverlo. */
export function quedoAnotado(m: Motivo, numero: number, sigueOrbi = false): string {
  if (sigueOrbi) return `Listo, se lo pasé al equipo de Órbita (consulta #${numero}) y te contactan si hace falta. Mientras tanto, lo miro yo 👇`;
  if (m === 'ayuda' || m === 'persona') {
    return `Listo, se lo pasé al equipo de Órbita (consulta #${numero}). Te contactan apenas puedan.\n\nMientras tanto, ¿te puedo ayudar en otra cosa?`;
  }
  return `¡Gracias! Se lo pasé al equipo de Órbita (consulta #${numero}).\n\n¿Te puedo ayudar en algo más?`;
}

export const NO_QUEDO_ANOTADO = 'Perdón, no lo pude anotar. ¿Me lo mandás de nuevo en un ratito? También podés escribirnos a contacto@orbita-corp.com.';
export const ESCRIBIMELO = 'Por ahora entiendo texto y fotos. ¿Me lo contás escrito? Así se lo paso al equipo.';
export const NO_ERA_NADA = '¡Dale! Cualquier cosa que necesites, escribime por acá.';

const limpio = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ\s]/g, ' ').replace(/\s+/g, ' ').trim();

/** «Necesito ayuda», escrito y sin decir con qué. Con más texto lo entiende Orbi, que ya sabe de qué se trata. */
export const pideAyuda = (t: string | undefined): boolean => /^(hola )?(necesito|quiero|preciso) (una )?(ayuda|mano)( por favor)?$/.test(limpio(t ?? ''));

/** Saludó o dijo que sí: todavía no contó nada. */
export const noConto = (t: string): boolean => /^(hola|holaa+|buenas|buen dia|buenas tardes|buenas noches|si|ok|oka|dale|bueno|listo)( (hola|que tal|como estas|como andas))?$/.test(limpio(t));

export const eraNada = (t: string): boolean => /^(no|nada|ninguna?|no gracias|nada gracias|no nada|gracias|deja|dejalo|ya esta|no importa)$/.test(limpio(t));

/** Pidió una persona y en el mismo mensaje contó para qué: no hace falta preguntarle. */
export const yaContoParaQue = (t: string): boolean => esPedidoDeHumano(t) && t.trim().length > 70;
