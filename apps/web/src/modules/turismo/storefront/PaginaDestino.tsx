// La página real de un destino en el sitio del negocio (/traslados/<nombre>). Los datos llegan del servidor; si la API
// tardó de más, se piden desde acá.
import { useRouter } from 'next/router'
import { getStorefrontConfig } from '@/lib/storefront/api'
import { cargarDestino, type DatosPaginaDestino } from '../cargarDestino'
import { RUTA_BLOG } from '../blog'
import { useMedirContactos } from '../contactos'
import { RUTA_DESTINOS, inicioDelSitio } from '../direcciones'
import { prefijoDeIdioma, type Idioma } from '../idiomas'
import { esPlantillaTurismo, temaDelNegocio } from '../tipos'
import { SinDatos, useCargaDelSitio } from './cargaDelSitio'
import { DestinoPagina } from './DestinoPagina'
import { IdiomaDelSitio } from './IdiomaDelSitio'

interface Props { __slug?: string | null; __destino?: DatosPaginaDestino | null; idioma?: Idioma }

export default function PaginaDestino({ __slug, __destino = null, idioma = 'es' }: Props) {
  const router = useRouter()
  const slug = __slug ?? ''
  const pedida = typeof router.query.destino === 'string' ? router.query.destino : ''
  const raiz = inicioDelSitio(slug, router.asPath)
  const inicio = `${raiz}${prefijoDeIdioma(idioma)}`
  const { datos, ...estado } = useCargaDelSitio(__destino, slug && pedida && `${slug}/${idioma}/${pedida}`, async () => {
    const r = await cargarDestino(slug, pedida, await getStorefrontConfig(slug), idioma)
    if (r.tipo === 'ok') return r.datos
    void router.replace(r.tipo === 'mudado' ? `${inicio}/${RUTA_DESTINOS}/${r.direccion}` : inicio || '/')
    return null
  })
  // El diseño que se está probando con ?plantilla= se mantiene al pasar de un destino a otro.
  const enPrueba = typeof router.query.plantilla === 'string' && esPlantillaTurismo(router.query.plantilla) ? router.query.plantilla : null
  useMedirContactos({ slug, lugar: datos && datos.destino.id, google: datos?.googleAds, apagado: !!enPrueba })
  if (!datos) return <SinDatos {...estado} />

  const query = enPrueba ? `?plantilla=${enPrueba}` : ''
  return (
    <IdiomaDelSitio slug={slug} pagina={datos.idioma} disponibles={datos.idiomas} href={(i) => `${raiz}${prefijoDeIdioma(i)}/${RUTA_DESTINOS}/${datos.direccion}${query}`}>
    <DestinoPagina
      key={datos.destino.id}
      tema={temaDelNegocio(enPrueba ?? datos.plantilla, enPrueba ? null : datos.colorPrimario)}
      nombreNegocio={datos.nombreNegocio}
      logoUrl={datos.logoUrl}
      numero={datos.numero}
      destino={datos.destino}
      flota={datos.flota}
      testimonios={datos.testimonios}
      notas={datos.notas.map((n) => ({ ...n, href: `${raiz}/${RUTA_BLOG}/${n.slug}${query}` }))}
      otros={datos.otros.map((o) => ({ ...o, href: `${inicio}/${RUTA_DESTINOS}/${o.direccion}${query}` }))}
      hrefInicio={`${inicio || '/'}${query}`}
    />
    </IdiomaDelSitio>
  )
}
