// Los mensajes de la captación de tiendas por WhatsApp (docs/marketing/CAPTACION-WHATSAPP.md). Son plantillas porque se le
// escribe a alguien que no escribió en las últimas 24 h; Meta las aprueba antes. MARKETING: es una invitación.
import { OFRECE_DEMO } from '../instagram-ventas/contenido';
import { IDIOMA, limpiarParametro } from '../../whatsapp/plantillas';

export const NOMBRE_PRIMERO = 'orbita_captacion_tienda';
export const NOMBRE_RECORDATORIO = 'orbita_captacion_recordatorio';

/** El pie gris: la forma de darse de baja, sin botón. */
export const PIE = 'Respondé BAJA si no querés recibir más mensajes.';

// Termina en OFRECE_DEMO a propósito: así, a un "sí" Orbi le manda la tienda de ejemplo (WhatsappVentasService.aceptoLaDemo).
const cuerpoPrimero = (negocio: string, dias: number | string) =>
  `Hola, soy Orbi, de Órbita. Armamos tiendas online para comercios de Misiones. ${negocio} puede tener la suya desde este chat, con ${dias} días gratis. ${OFRECE_DEMO}`;

const cuerpoRecordatorio = (negocio: string) =>
  `Hola, soy Orbi otra vez. Si te interesa, te muestro cómo quedaría la tienda online de ${negocio}, sin compromiso. ${OFRECE_DEMO}`;

const plantilla = (name: string, text: string) => ({
  name,
  language: IDIOMA,
  category: 'MARKETING',
  components: [
    { type: 'BODY', text, example: { body_text: [['Nébula Moda']] } },
    { type: 'FOOTER', text: PIE },
  ],
});

export const plantillaPrimero = (dias: number) => plantilla(NOMBRE_PRIMERO, cuerpoPrimero('{{1}}', dias));
export const plantillaRecordatorioCaptacion = () => plantilla(NOMBRE_RECORDATORIO, cuerpoRecordatorio('{{1}}'));

/** Los componentes del envío y el texto tal como le llega (queda guardado en la charla, para que Orbi sepa qué se le dijo). */
export function mensajeCaptacion(tipo: 'primero' | 'recordatorio', negocio: string, dias: number) {
  const valor = limpiarParametro(negocio, 'Tu comercio');
  return {
    componentes: [{ type: 'body', parameters: [{ type: 'text', text: valor }] }],
    texto: tipo === 'primero' ? cuerpoPrimero(valor, dias) : cuerpoRecordatorio(valor),
  };
}

/** Pide que no le escriban más. Solo frases inequívocas: un "no" suelto puede contestar otra pregunta. */
export function esBaja(texto: string): boolean {
  const t = texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zñ ]/g, ' ').replace(/\s+/g, ' ').trim();
  return /^(baja|de ?baja|dar(me)? de baja|stop|no (me )?(escriban|escribas|manden|mandes|molesten)( mas)?( mensajes)?|no quiero (recibir )?(mas )?mensajes|no (me )?interesa|no gracias)( por favor| gracias)?$/.test(t);
}

export const RESPUESTA_A_LA_BAJA = 'Listo, no te escribimos más. ¡Que te vaya muy bien!';
