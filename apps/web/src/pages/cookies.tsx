// orbita.site/cookies — la Política de Cookies como página propia (el aviso de cookies
// y el pie enlazan acá). El texto vive en LEGAL_CONTENT.
import { LEGAL_CONTENT } from '@/modules/landing/components/ui/LegalModal';
import { PaginaLegal } from '@/modules/landing/components/v2/PaginaLegal';
import { propsDelSitio } from '@/lib/sitio/api';
import type { SitioPublico } from '@/lib/sitio/tipos';

export default function CookiesPage({ sitio }: { sitio: SitioPublico | null }) {
    return (
        <PaginaLegal
            sitio={sitio}
            documento={LEGAL_CONTENT.cookies}
            path="/cookies"
            descripcion="Política de Cookies de Órbita: qué guardamos en tu navegador, para qué, y cómo cambiar tu elección."
        />
    );
}

// La temática del sitio (Superadmin → Sitio web) llega armada desde el servidor,
// como en la portada: el primer dibujo ya sale con los colores y el anuncio del día.
export const getStaticProps = propsDelSitio;
