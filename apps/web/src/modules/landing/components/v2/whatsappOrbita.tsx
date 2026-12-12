// El WhatsApp de Órbita en la landing: el número, los mensajes con los que arranca cada charla y el ícono.
//
// Del otro lado contesta Orbi (apps/api/src/marketing/whatsapp-ventas). Con «crear mi tienda» en el mensaje empieza el
// alta en la charla (PEDIDOS_DE_ALTA en alta/alta-whatsapp.service.ts): si se cambia MENSAJE_CREAR, tiene que seguir
// incluyendo esa frase o la persona cae en el menú de consultas. whatsappOrbita.test.ts lo cuida.
//
// Para que estos botones sirvan, en Superadmin → Marketing → WhatsApp tienen que estar prendidos Orbi y «Crear tiendas
// por WhatsApp», y el número conectado ahí tiene que ser este (NEXT_PUBLIC_WHATSAPP_ORBITA lo cambia sin tocar código).

import { DEMO_WHATSAPP } from '@/lib/demo/whatsapp';
import { pixelEvento } from '@/lib/analytics/metaPixel';

export const WHATSAPP_ORBITA = (process.env.NEXT_PUBLIC_WHATSAPP_ORBITA || DEMO_WHATSAPP).replace(/\D/g, '');

export const MENSAJE_CREAR = 'Hola! Quiero crear mi tienda';
export const MENSAJE_CONSULTA = 'Hola! Tengo una consulta sobre Órbita';

/** Los días de prueba de quien crea la tienda por WhatsApp: los mismos de ALTA_WHATSAPP_DIAS_PRUEBA en la API. */
export const DIAS_GRATIS = 25;

const link = (mensaje: string) => `https://wa.me/${WHATSAPP_ORBITA}?text=${encodeURIComponent(mensaje)}`;
export const LINK_CREAR = link(MENSAJE_CREAR);
export const LINK_CONSULTA = link(MENSAJE_CONSULTA);

/** Cuánta gente de un anuncio abre WhatsApp: lo que pasa después, en el chat, el píxel no lo ve. Va en todos los botones. */
export const contarContacto = () => pixelEvento('Contact');

/** El verde de la marca WhatsApp: solo en lo que abre WhatsApp. */
export const VERDE = '#25D366';

export function IconoWhatsapp({ size = 18, color = 'currentColor' }: { size?: number; color?: string }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill={color} className="shrink-0" aria-hidden="true">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
            <path d="M12 0C5.373 0 0 5.373 0 12c0 2.124.558 4.118 1.528 5.845L.057 23.882l6.2-1.624A11.944 11.944 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.8 9.8 0 01-5.007-1.372l-.36-.213-3.681.965.982-3.594-.235-.369A9.818 9.818 0 012.182 12C2.182 6.57 6.57 2.182 12 2.182S21.818 6.57 21.818 12 17.43 21.818 12 21.818z" />
        </svg>
    );
}
