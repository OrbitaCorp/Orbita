// Qué trae cada plan para un negocio de Traslados. Los planes y los precios son los de Tienda (planesDatos.ts); cambian
// las palabras, porque acá no hay carrito, stock ni cupones. Lo usan el alta (pages/onboarding/plan.tsx), Configuración →
// Suscripción y la página /traslados: si se suma o se saca algo, se cambia solo acá.
import { GOOGLE_ADS_ABIERTO } from './googleAds'

export interface DetallePlan { titulo: string; texto: string }

export const BASE_TRASLADOS: DetallePlan[] = [
  { titulo: 'Una página por destino', texto: 'Con fotos, precio, duración y qué incluye. Lista para llevar ahí a la gente desde Google Ads.' },
  { titulo: 'Botones de Llamar y de WhatsApp', texto: 'Siempre a mano en el celular, y en tu panel ves cuántos te contactaron.' },
  { titulo: 'Flota, testimonios y blog', texto: 'Mostrás en qué viajan, lo que dicen tus pasajeros y tus notas para viajeros.' },
  { titulo: 'Diez diseños de página', texto: 'Los cambiás cuando quieras, sin perder lo que cargaste.' },
  { titulo: 'Tu dirección web incluida', texto: 'Tu subdominio .orbita.site, o tu propio dominio si ya tenés uno.' },
  { titulo: 'Orbi, tu asistente con IA', texto: 'En tu panel, para ayudarte a escribir tus textos y tus notas.' },
  { titulo: 'Soporte por WhatsApp', texto: 'Te respondemos directo, sin tickets ni esperas largas.' },
]

export const AVANZADO_TRASLADOS: DetallePlan[] = [
  { titulo: 'Tu página por WhatsApp', texto: 'Le escribís a Orbi desde el celular: carga destinos y vehículos con una foto, cambia tu diseño y publica testimonios.' },
  { titulo: 'Orbi contesta a tus pasajeros', texto: 'Conectás tu WhatsApp y Orbi responde mientras manejás, en español, inglés o portugués. El viaje lo confirmás vos.' },
  { titulo: 'Tu página en inglés y portugués', texto: 'La traducimos sola, con los botones y los mensajes en el idioma del pasajero.' },
  ...(GOOGLE_ADS_ABIERTO ? [{ titulo: 'Anuncios de Google desde tu panel', texto: 'Elegís el destino y cuánto gastar por día. Orbi escribe el anuncio, y se lo pagás directo a Google.' }] : []),
]

/** En una frase, para donde no entra la lista. */
export const SUMA_AVANZADO_TRASLADOS = `Orbi contesta a tus pasajeros, tu página en inglés y portugués${GOOGLE_ADS_ABIERTO ? ', anuncios de Google desde el panel' : ''} y manejar todo por WhatsApp`
