// Las páginas reales del blog en el sitio del negocio (/blog y /blog/<nota>).
import { useRouter } from 'next/router'
import { getStorefrontConfig, type NotaResumen } from '@/lib/storefront/api'
import { RUTA_BLOG, cargarBlog, cargarNota, type DatosPaginaBlog, type DatosPaginaNota, type MarcaDelSitio } from '../blog'
import { useMedirContactos } from '../contactos'
import { RUTA_DESTINOS, inicioDelSitio } from '../direcciones'
import { esPlantillaTurismo, temaDelNegocio } from '../tipos'
import { BlogPagina } from './BlogPagina'
import { SinDatos, useCargaDelSitio } from './cargaDelSitio'
import { NotaPagina } from './NotaPagina'

/** Los enlaces y el diseño. El que se está probando con ?plantilla= se mantiene al pasar de una página a otra. */
function useSitio(slug: string) {
  const router = useRouter()
  const inicio = inicioDelSitio(slug, router.asPath)
  const pedida = router.query.plantilla
  const enPrueba = typeof pedida === 'string' && esPlantillaTurismo(pedida) ? pedida : null
  const query = enPrueba ? `?plantilla=${enPrueba}` : ''
  return {
    enPrueba: !!enPrueba,
    ir: (ruta: string) => void router.replace(`${inicio}${ruta}` || '/'),
    hrefInicio: `${inicio || '/'}${query}`,
    hrefNota: (n: NotaResumen) => `${inicio}/${RUTA_BLOG}/${n.slug}${query}`,
    hrefDestino: (direccion: string) => `${inicio}/${RUTA_DESTINOS}/${direccion}${query}`,
    temaDe: (m: MarcaDelSitio) => temaDelNegocio(enPrueba ?? m.plantilla, enPrueba ? null : m.colorPrimario),
  }
}

export function PaginaBlog({ __slug, __blog = null }: { __slug?: string | null; __blog?: DatosPaginaBlog | null }) {
  const slug = __slug ?? ''
  const sitio = useSitio(slug)
  const { datos, ...estado } = useCargaDelSitio(__blog, slug, async () => {
    const r = await cargarBlog(slug, await getStorefrontConfig(slug))
    if (r.notas.length > 0) return r
    sitio.ir('')
    return null
  })
  useMedirContactos({ slug, lugar: datos && 'blog', google: datos?.googleAds, apagado: sitio.enPrueba })
  if (!datos) return <SinDatos {...estado} />
  const { notas, ...marca } = datos
  return <BlogPagina tema={sitio.temaDe(marca)} marca={{ nombreNegocio: marca.nombreNegocio, logoUrl: marca.logoUrl, numero: marca.numero }} notas={notas} hrefInicio={sitio.hrefInicio} hrefNota={sitio.hrefNota} />
}

export function PaginaNota({ __slug, __nota = null }: { __slug?: string | null; __nota?: DatosPaginaNota | null }) {
  const slug = __slug ?? ''
  const sitio = useSitio(slug)
  const { nota: param } = useRouter().query
  const pedida = typeof param === 'string' ? param : ''
  const { datos, ...estado } = useCargaDelSitio(__nota, slug && pedida && `${slug}/${pedida}`, async () => {
    const r = await cargarNota(slug, pedida, await getStorefrontConfig(slug))
    if (!r) sitio.ir(`/${RUTA_BLOG}`)
    return r
  })
  useMedirContactos({ slug, lugar: datos && 'blog', google: datos?.googleAds, apagado: sitio.enPrueba })
  if (!datos) return <SinDatos {...estado} />
  return (
    <NotaPagina
      tema={sitio.temaDe(datos)}
      marca={{ nombreNegocio: datos.nombreNegocio, logoUrl: datos.logoUrl, numero: datos.numero }}
      nota={datos.nota}
      destino={datos.destino}
      otras={datos.otras}
      hrefInicio={sitio.hrefInicio}
      hrefDestino={datos.destino && sitio.hrefDestino(datos.destino.direccion)}
      hrefNota={sitio.hrefNota}
    />
  )
}
