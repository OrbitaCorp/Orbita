// Página "Planes" del rediseño (orbita.site/planes).
//
// Compara Base vs Base + Avanzado y muestra qué sale cada período. Se llega
// desde el "Ver más detalle" de las dos tarjetas de precio del home. Antes
// esta comparación era un modal adentro de la sección de precios (ver el
// comentario al principio de Planes.tsx).
//
// Mismo shell que home-v2 y /nosotros (PaginaV2: escena espacial, navbar,
// footer, paleta y guardado/restauración de scroll), con su propia clave de
// scroll para no pisar la posición guardada de las otras.
//
// Va sin planeta, por la misma razón que /nosotros: el arco celeste del
// horizonte cruza por arriba de las tarjetas y les come el contraste. Quedan
// solo las estrellas, que sobre negro no molestan.

import { PaginaV2 } from '@/modules/landing/components/v2/PaginaV2';
import { Planes } from '@/modules/landing/components/v2/Planes';
import { Seo } from '@/modules/landing/components/Seo';
import { propsDelSitio } from '@/lib/sitio/api';
import type { SitioPublico } from '@/lib/sitio/tipos';

export default function PlanesPage({ sitio }: { sitio: SitioPublico | null }) {
    return (
        <PaginaV2 scrollKey="/planes" planeta={false} sitio={sitio}>
            <Seo
                title="Planes y precios — Órbita"
                description="Comparalos en detalle: Base y Base + Avanzado. Elegí el plan de Órbita que se ajusta a tu negocio y arrancá a vender hoy."
                path="/planes"
            />
            <Planes />
        </PaginaV2>
    );
}

// La temática del sitio (Superadmin → Sitio web) llega armada desde el servidor,
// como en la portada: el primer dibujo ya sale con los colores y el anuncio del día.
export const getStaticProps = propsDelSitio;
