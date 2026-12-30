// Lo que rodea a toda página interior del sitio de Traslados (un destino, el blog, una nota): la cabecera que vuelve, el
// teléfono, el pie y, en el celular, la barra para llamar o escribir.
import type { ReactNode } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import type { PlantillaTurismoDef } from '../tipos'
import { CreditoTraslados } from './CreditoTraslados'
import { EnlacesLegales } from './EnlacesLegales'
import { SelectorDeIdioma, useTraductor } from './IdiomaDelSitio'
import { BarraContacto, EstiloPiezas, FUENTE_TITULOS, TelefonoVisible } from './piezas'

interface Props {
  tema: PlantillaTurismoDef
  nombreNegocio: string
  logoUrl?: string | null
  numero: string
  urlWhatsapp: string | null
  hrefVolver: string
  children: ReactNode
}

export function MarcoSitio({ tema, nombreNegocio, logoUrl, numero, urlWhatsapp, hrefVolver, children }: Props) {
  const { t, idioma } = useTraductor()
  // Las páginas legales están solo en español, en la raíz del sitio.
  const inicio = hrefVolver.split('?')[0].replace(/\/$/, '')
  const raiz = idioma === 'es' ? inicio : inicio.replace(new RegExp(`/${idioma}$`), '')
  return (
    <div className="tur-root trs-con-barra" style={{ minHeight: '100vh', background: tema.bg, color: tema.text, fontFamily: tema.fontBody }}>
      <Head>
        <link key="tur-fuente-titulos" href={`https://fonts.googleapis.com/css2?family=${FUENTE_TITULOS[tema.id] ?? 'Playfair+Display:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;600;700;800'}&display=swap`} rel="stylesheet" />
      </Head>
      <EstiloPiezas tema={tema} />
      <style>{`
        .tur-root, .tur-root * { box-sizing: border-box; }
        .tur-container { max-width: 1180px; margin: 0 auto; padding: 0 20px; }
      `}</style>

      <header style={{ background: tema.surface, borderBottom: `1px solid ${tema.border}` }}>
        <div className="tur-container" style={{ minHeight: 60, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <Link href={hrefVolver} style={{ display: 'inline-flex', alignItems: 'center', gap: 10, minHeight: 44, color: tema.text, textDecoration: 'none', fontFamily: tema.fontHeading, fontWeight: 700, fontSize: 17 }}>
            <ArrowLeft size={19} aria-label={t('Volver a la página de')} />
            {logoUrl && <img src={logoUrl} alt="" style={{ width: 34, height: 34, borderRadius: 8, objectFit: 'cover' }} />}
            {nombreNegocio}
          </Link>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 18 }}>
            <SelectorDeIdioma color={tema.text} />
            <span className="trs-solo-pc"><TelefonoVisible numero={numero} color={tema.text} size={17} /></span>
          </span>
        </div>
      </header>

      <main>{children}</main>

      <footer style={{ borderTop: `1px solid ${tema.border}` }}>
        <div className="tur-container" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, paddingTop: 22, paddingBottom: 22, fontSize: 14, color: tema.muted }}>
          <span>{nombreNegocio}</span>
          <CreditoTraslados color={tema.text} colorSuave={tema.muted} />
          <div style={{ width: '100%' }}><EnlacesLegales inicio={raiz} /></div>
        </div>
      </footer>

      <BarraContacto tema={tema} numero={numero} urlWhatsapp={urlWhatsapp} />
    </div>
  )
}
