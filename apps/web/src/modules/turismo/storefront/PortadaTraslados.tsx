// La portada real de un negocio de Traslados, con los datos que ya trajo el servidor.
import { useRouter } from 'next/router'
// Con nombre de hook: sin el `use`, el compilador de React la saltea en el segundo dibujo y la página queda en blanco.
import { conOverrides, usarOverridesPreview as useOverridesPreview } from '@/lib/storefront/previewBridge'
import type { DatosPortada } from '../cargarPortada'
import { RUTA_BLOG } from '../blog'
import { useMedirContactos } from '../contactos'
import { hrefsDeDestinos, inicioDelSitio } from '../direcciones'
import { prefijoDeIdioma } from '../idiomas'
import { esPlantillaTurismo } from '../tipos'
import { IdiomaDelSitio } from './IdiomaDelSitio'
import { TurismoHome } from './TurismoHome'

export function PortadaTraslados({ slug, datos }: { slug: string; datos: DatosPortada }) {
  const router = useRouter()
  // La vista previa del panel manda lo que todavía no se guardó.
  const config = conOverrides(datos.config, useOverridesPreview())
  // ?plantilla=…: el link que Orbi le manda al dueño para ver su página con otro diseño.
  const enPrueba = typeof router.query.plantilla === 'string' && esPlantillaTurismo(router.query.plantilla) ? router.query.plantilla : null
  useMedirContactos({ slug, lugar: 'inicio', google: config.business.googleAds, apagado: !!enPrueba })
  const inicio = inicioDelSitio(slug, router.asPath)
  const query = enPrueba ? `?plantilla=${enPrueba}` : ''
  return (
    <IdiomaDelSitio slug={slug} pagina={datos.idioma} disponibles={config.business.idiomas ?? []} href={(i) => `${`${inicio}${prefijoDeIdioma(i)}` || '/'}${query}`}>
    <TurismoHome
      slug={slug}
      config={config}
      categorias={datos.categorias}
      destinos={datos.destinos}
      testimoniosIniciales={datos.testimonios ?? undefined}
      plantillaOverride={enPrueba}
      previewLinkMode={!!enPrueba}
      notas={datos.notas}
      hrefBlog={(n) => `${inicio}/${RUTA_BLOG}${n ? `/${n.slug}` : ''}${query}`}
      hrefDestino={hrefsDeDestinos(slug, router.asPath, datos.destinos, datos.idioma?.idioma)}
    />
    </IdiomaDelSitio>
  )
}
