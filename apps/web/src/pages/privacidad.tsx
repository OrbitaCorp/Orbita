// orbita.site/privacidad — la Política de Privacidad como página propia (antes
// solo existía en el modal del footer). El texto vive en LEGAL_CONTENT.
import { LEGAL_CONTENT } from '@/modules/landing/components/ui/LegalModal';
import { PaginaLegal } from '@/modules/landing/components/v2/PaginaLegal';
import { propsDelSitio } from '@/lib/sitio/api';
import type { SitioPublico } from '@/lib/sitio/tipos';

export default function PrivacidadPage({ sitio }: { sitio: SitioPublico | null }) {
    return (
        <PaginaLegal
            sitio={sitio}
            documento={LEGAL_CONTENT.privacidad}
            path="/privacidad"
            descripcion="Política de Privacidad de Órbita: qué datos recolectamos, para qué los usamos, cómo tratamos los mensajes de WhatsApp Business y cómo ejercer tus derechos."
        />
    );
}

// La temática del sitio (Superadmin → Sitio web) llega armada desde el servidor,
// como en la portada: el primer dibujo ya sale con los colores y el anuncio del día.
export const getStaticProps = propsDelSitio;
