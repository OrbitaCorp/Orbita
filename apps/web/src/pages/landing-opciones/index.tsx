// PROPUESTA INTERNA — la portada de hoy, igual, con la sección nueva «Acercate» después del hero (modules/landing/acercate).
// Es para verla en local antes de sumarla a pages/index.tsx. En producción no existe (404).
import Head from 'next/head'
import type { GetServerSideProps } from 'next'
import { Acercate } from '@/modules/landing/acercate/Acercate'
import { Avanzado } from '@/modules/landing/components/v2/Avanzado'
import { CierreCta, Faq, Precios } from '@/modules/landing/components/v2/Cierre'
import { ComoFunciona } from '@/modules/landing/components/v2/ComoFunciona'
import { Demo } from '@/modules/landing/components/v2/Demo'
import { Modulos } from '@/modules/landing/components/v2/Modulos'
import { PaginaV2 } from '@/modules/landing/components/v2/PaginaV2'
import { PorWhatsapp, WhatsappFlotante } from '@/modules/landing/components/v2/PorWhatsapp'
import { Rubros } from '@/modules/landing/components/v2/Rubros'
import { HeroCinematic } from '@/modules/landing/components/sections/HeroCinematic'

export const getServerSideProps: GetServerSideProps = async () => (process.env.NODE_ENV === 'production' ? { notFound: true } : { props: {} })

export default function Page() {
    return (
        <PaginaV2 scrollKey="/landing-opciones" adorno>
            <Head><title>Portada con «Acercate»</title><meta name="robots" content="noindex, nofollow" /></Head>
            <HeroCinematic />
            <Acercate />
            <PorWhatsapp /><Modulos /><ComoFunciona /><Demo /><Rubros /><Avanzado /><Precios /><Faq /><CierreCta />
            <WhatsappFlotante />
        </PaginaV2>
    )
}
