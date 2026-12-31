// PROPUESTA INTERNA — «Un día», una de las tres opciones para la portada con todos los módulos (modules/landing/opciones).
// No reemplaza a pages/index.tsx: es para elegir en local. En producción no existe (404).
import Head from 'next/head'
import type { GetServerSideProps } from 'next'
import { PaginaV2 } from '@/modules/landing/components/v2/PaginaV2'
import { MENU_OPCIONES } from '@/modules/landing/opciones/menu'
import { Dia } from '@/modules/landing/opciones/Dia'

export const getServerSideProps: GetServerSideProps = async () => (process.env.NODE_ENV === 'production' ? { notFound: true } : { props: {} })

export default function Page() {
    return (
        <PaginaV2 scrollKey="/landing-opciones/dia" menu={MENU_OPCIONES} adorno>
            <Head><title>Un día · opción de portada</title><meta name="robots" content="noindex, nofollow" /></Head>
            <Dia />
        </PaginaV2>
    )
}
