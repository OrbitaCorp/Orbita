import { getStorefrontTextos, type StorefrontConfigResponse } from '@/lib/storefront/api'
import { textosUsados, type Idioma } from './idiomas'
import type { IdiomaDePagina } from './storefront/IdiomaDelSitio'

/** Los textos de la página en ese idioma. null si es español o el dueño no lo tiene prendido. Sin traducciones, se ve en español. */
export async function cargarIdioma(slug: string, idioma: Idioma, datos: { config: StorefrontConfigResponse } & Record<string, unknown>): Promise<IdiomaDePagina | null> {
  if (idioma === 'es' || !datos.config.business.idiomas?.includes(idioma)) return null
  const { textos, faltan } = await getStorefrontTextos(slug, idioma).catch(() => ({ textos: {}, faltan: 1 }))
  return { idioma, faltan, textos: textosUsados(textos, datos) }
}
