// PROPUESTA INTERNA — las tres opciones de portada con todos los módulos, una al lado de la otra. En producción, 404.
import Head from 'next/head'
import Link from 'next/link'
import type { GetServerSideProps } from 'next'
import { PaginaV2 } from '@/modules/landing/components/v2/PaginaV2'
import { MENU_OPCIONES } from '@/modules/landing/opciones/menu'

export const getServerSideProps: GetServerSideProps = async () => (process.env.NODE_ENV === 'production' ? { notFound: true } : { props: {} })

const OPCIONES = [
    { href: '/landing-opciones/dia', nombre: 'Un día', idea: 'De las 7 de la mañana a la noche: el sol cruza la pantalla y a cada hora hay un negocio trabajando.' },
    { href: '/landing-opciones/cuadra', nombre: 'La cuadra', idea: 'Seis locales con la persiana baja. Al scrollear se levanta y la vidriera es el negocio andando.' },
    { href: '/landing-opciones/tu-negocio', nombre: '¿Qué tenés?', idea: 'La página pregunta qué negocio tenés y después habla solo del tuyo.' },
]

export default function Page() {
    return (
        <PaginaV2 scrollKey="/landing-opciones" menu={{ ...MENU_OPCIONES, links: [] }}>
            <Head><title>Opciones de portada</title><meta name="robots" content="noindex, nofollow" /></Head>
            <section className="relative z-10 mx-auto max-w-5xl px-6 pb-32 pt-36">
                <h1 className="text-[clamp(40px,7vw,84px)] font-black leading-none tracking-[-0.04em] text-white">Tres portadas para elegir</h1>
                <ul className="m-0 mt-12 grid list-none gap-3 p-0">
                    {OPCIONES.map(o => (
                        <li key={o.href}>
                            <a href={o.href} className="grid cursor-pointer gap-2 rounded-2xl p-7 no-underline transition-colors hover:brightness-125 sm:grid-cols-[1fr_2fr] sm:items-center" style={{ background: '#17224f', color: '#fff' }}>
                                <b className="text-[30px] tracking-[-0.03em]">{o.nombre}</b><span className="text-[17px] leading-snug">{o.idea}</span>
                            </a>
                        </li>
                    ))}
                    <li><Link href="/" className="inline-flex min-h-[48px] items-center text-[16px] underline underline-offset-4" style={{ color: 'var(--oc-text)' }}>Ver la portada de hoy</Link></li>
                </ul>
            </section>
        </PaginaV2>
    )
}
