// Lo que necesita la portada de Traslados. Lo pide el servidor (lib/storefront/forceSSR.ts): así el texto, los destinos y
// sus enlaces ya vienen en el HTML, que es lo que lee Google. Antes se armaba todo en el navegador.
import {
  getStorefrontCategories, getStorefrontTestimonials, toProducto,
  type NotaResumen, type PublicTestimonial, type StorefrontCategoryItem, type StorefrontConfigResponse,
} from '@/lib/storefront/api'
import type { Producto } from '@/lib/storefront/types'
import { listarNotas } from './blog'
import { listarDestinos } from './cargarDestino'
import { cargarIdioma } from './cargarIdioma'
import type { Idioma } from './idiomas'
import type { IdiomaDePagina } from './storefront/IdiomaDelSitio'

export interface DatosPortada {
  config: StorefrontConfigResponse
  categorias: StorefrontCategoryItem[]
  destinos: Producto[]
  /** null = no llegaron: los pide el navegador. */
  testimonios: PublicTestimonial[] | null
  notas: NotaResumen[]
  /** null = en español. */
  idioma: IdiomaDePagina | null
}

export async function cargarPortada(slug: string, config: StorefrontConfigResponse, idioma: Idioma = 'es'): Promise<DatosPortada> {
  const [productos, categorias, testimonios, notas] = await Promise.all([
    listarDestinos(slug),
    getStorefrontCategories(slug),
    getStorefrontTestimonials(slug).then((r) => r.items).catch(() => null),
    // El blog está solo en español.
    idioma === 'es' ? listarNotas(slug).catch(() => []) : [],
  ])
  const destinos = productos.map((p) => toProducto(p))
  return { config, categorias, destinos, testimonios, notas, idioma: await cargarIdioma(slug, idioma, { config, categorias, destinos }) }
}
