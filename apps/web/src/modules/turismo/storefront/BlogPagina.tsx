// /blog: todas las notas, de la más nueva a la más vieja.
import type { NotaResumen } from '@/lib/storefront/api'
import type { MarcaDelSitio } from '../blog'
import { mensajeWhatsappGeneral, urlWhatsappMensaje, type PlantillaTurismoDef } from '../tipos'
import { ListaNotas } from './ListaNotas'
import { MarcoSitio } from './MarcoSitio'

interface Props {
  tema: PlantillaTurismoDef
  marca: Pick<MarcaDelSitio, 'nombreNegocio' | 'logoUrl' | 'numero'>
  notas: NotaResumen[]
  hrefInicio: string
  hrefNota: (n: NotaResumen) => string
}

export function BlogPagina({ tema, marca, notas, hrefInicio, hrefNota }: Props) {
  return (
    <MarcoSitio tema={tema} {...marca} urlWhatsapp={urlWhatsappMensaje(marca.numero, mensajeWhatsappGeneral(marca.nombreNegocio))} hrefVolver={hrefInicio}>
      <div className="tur-container" style={{ paddingTop: 40, paddingBottom: 72 }}>
        <h1 style={{ margin: '0 0 36px', fontFamily: tema.fontHeading, fontSize: 'clamp(30px, 4.4vw, 46px)', fontWeight: 800, lineHeight: 1.12, letterSpacing: '-0.015em' }}>Para organizar tu viaje</h1>
        <ListaNotas tema={tema} notas={notas} href={hrefNota} titulo="h2" />
      </div>
    </MarcoSitio>
  )
}
