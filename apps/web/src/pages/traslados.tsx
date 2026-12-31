// orbita.site/traslados: la página de Traslados. En el sitio de un negocio esa dirección es otra cosa (sus destinos).
//
// Existe siempre, pero mientras el alta de Traslados esté cerrada (Superadmin → Wizard) no se ofrece a Google ni aparece en
// el mapa del sitio, y el botón lleva a consultar por WhatsApp en vez de al alta.
import type { GetStaticProps } from 'next';
import Head from 'next/head';
import { PaginaV2 } from '@/modules/landing/components/v2/PaginaV2';
import { Traslados } from '@/modules/landing/components/v2/Traslados';
import { Seo } from '@/modules/landing/components/Seo';
import { pedirModulosAlta } from '@/modules/onboarding/alta/modulosAlta';
import { pedirSitioPublico } from '@/lib/sitio/api';
import type { SitioPublico } from '@/lib/sitio/tipos';

interface Props { sitio: SitioPublico | null; abierto: boolean }

export default function TrasladosPage({ sitio, abierto }: Props) {
    return (
        <PaginaV2 scrollKey="/traslados" planeta={false} sitio={sitio}>
            <Seo
                title="Página web para traslados, remises y taxis — Órbita"
                description="Armá la página de tus traslados: una por destino, con fotos, precio y botones de Llamar y WhatsApp. Lista para tus anuncios de Google."
                path="/traslados"
            />
            {!abierto && <Head><meta key="robots" name="robots" content="noindex, follow" /></Head>}
            <Traslados abierto={abierto} />
        </PaginaV2>
    );
}

export const getStaticProps: GetStaticProps<Props> = async () => {
    const [sitio, modulos] = await Promise.all([pedirSitioPublico(3000), pedirModulosAlta(3000)]);
    return { props: { sitio, abierto: modulos.traslados }, revalidate: 60 };
};
