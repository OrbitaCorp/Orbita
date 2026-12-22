// orbita.site/terminos — los Términos y Condiciones de Uso como página propia
// (antes solo existían en el modal del footer). El texto vive en LEGAL_CONTENT.
import { LEGAL_CONTENT } from '@/modules/landing/components/ui/LegalModal';
import { PaginaLegal } from '@/modules/landing/components/v2/PaginaLegal';
import { propsDelSitio } from '@/lib/sitio/api';
import type { SitioPublico } from '@/lib/sitio/tipos';

export default function TerminosPage({ sitio }: { sitio: SitioPublico | null }) {
    return (
        <PaginaLegal
            sitio={sitio}
            documento={LEGAL_CONTENT.terminos}
            path="/terminos"
            descripcion="Términos y Condiciones de Uso de la plataforma Órbita: qué es el servicio, obligaciones del comercio, suscripción, baja de la cuenta y jurisdicción."
        />
    );
}

// La temática del sitio (Superadmin → Sitio web) llega armada desde el servidor,
// como en la portada: el primer dibujo ya sale con los colores y el anuncio del día.
export const getStaticProps = propsDelSitio;
