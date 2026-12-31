// Lo que necesita la página para dejar un testimonio (/opinar, /en/opinar y /pt/opinar).
import type { StorefrontConfigResponse } from '@/lib/storefront/api'
import { marcaDelSitio, type MarcaDelSitio } from './blog'
import { listarDestinos } from './cargarDestino'
import { cargarIdioma } from './cargarIdioma'
import { textosUsados, type Idioma } from './idiomas'
import type { IdiomaDePagina } from './storefront/IdiomaDelSitio'

export const RUTA_OPINAR = 'opinar'

export interface DatosPaginaOpinar extends MarcaDelSitio {
  destinos: string[]
  /** null = en español. */
  idioma: IdiomaDePagina | null
}

export async function cargarOpinar(slug: string, config: StorefrontConfigResponse, idioma: Idioma = 'es'): Promise<DatosPaginaOpinar> {
  // Sin la lista, el pasajero escribe el destino a mano.
  const destinos = await listarDestinos(slug).then((d) => d.map((x) => x.nombre)).catch(() => [])
  const textos = await cargarIdioma(slug, idioma, { config, destinos })
  return { ...marcaDelSitio(config), destinos, idioma: textos && { ...textos, textos: textosUsados(textos.textos, destinos) } }
}
