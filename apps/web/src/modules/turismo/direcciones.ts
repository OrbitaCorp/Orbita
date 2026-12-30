// La dirección de cada destino: /traslados/cataratas-del-iguazu. Sale del nombre, sin guardarla en la base.
//
// Es la que se pone en un anuncio, así que no puede morir cuando el dueño corrige el nombre: buscarDestino() reconoce la
// anterior si las palabras siguen estando, y quien la use se redirige a la nueva.

import { prefijoDeIdioma, type Idioma } from './idiomas'

export const RUTA_DESTINOS = 'traslados'
const LARGO_MAXIMO = 70

type ConNombre = { id: string; nombre: string }

export function slugDestino(nombre: string): string {
  const s = nombre
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  if (s.length <= LARGO_MAXIMO) return s
  const corte = s.slice(0, LARGO_MAXIMO + 1).lastIndexOf('-')
  return s.slice(0, corte > 0 ? corte : LARGO_MAXIMO)
}

/**
 * Id del destino → su dirección. Si dos se llaman igual, uno se queda con el nombre y los demás suman parte de su id.
 * Se decide por id y no por el orden de la lista, que cambia según quién la pida.
 */
export function direccionesDeDestinos(destinos: readonly ConNombre[]): Map<string, string> {
  const usadas = new Set<string>()
  const porId = new Map<string, string>()
  for (const d of [...destinos].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const base = slugDestino(d.nombre)
    const direccion = !base ? d.id : usadas.has(base) ? `${base}-${d.id.slice(0, 8)}` : base
    usadas.add(direccion)
    porId.set(d.id, direccion)
  }
  return porId
}

// No distinguen un destino de otro.
const SIN_PESO = new Set('a al con de del desde el en hacia hasta la las lo los para por y traslado traslados transfer viaje viajes excursion paseo tour'.split(' '))
const palabras = (direccion: string) => direccion.split('-').filter((p) => p && !SIN_PESO.has(p))
const contiene = (a: string[], b: string[]) => b.length > 0 && b.every((p) => a.includes(p))

/**
 * El destino de una dirección. Si `direccion` no es la pedida, el nombre cambió y hay que redirigir. Con más de un
 * candidato no se adivina: mandar a alguien al destino equivocado es peor que mandarlo a la portada.
 */
export function buscarDestino<T extends ConNombre>(destinos: readonly T[], pedida: string): { destino: T; direccion: string } | null {
  const direcciones = direccionesDeDestinos(destinos)
  const resultado = (d: T) => ({ destino: d, direccion: direcciones.get(d.id)! })
  const limpia = slugDestino(pedida)
  const exacto = destinos.find((d) => direcciones.get(d.id) === pedida || direcciones.get(d.id) === limpia)
  if (exacto) return resultado(exacto)
  const buscadas = palabras(limpia)
  const parecidos = destinos.filter((d) => {
    const propias = palabras(slugDestino(d.nombre))
    return contiene(propias, buscadas) || contiene(buscadas, propias)
  })
  return parecidos.length === 1 ? resultado(parecidos[0]) : null
}

/** Arma los enlaces desde una página del sitio: con el subdominio o el dominio propio van cortos. */
export function hrefsDeDestinos(slug: string, rutaActual: string, destinos: readonly ConNombre[], idioma: Idioma = 'es'): (d: { id: string }, plantilla?: string) => string {
  const direcciones = direccionesDeDestinos(destinos)
  const inicio = `${inicioDelSitio(slug, rutaActual)}${prefijoDeIdioma(idioma)}`
  return (d, plantilla) => `${inicio}/${RUTA_DESTINOS}/${direcciones.get(d.id) ?? d.id}${plantilla ? `?plantilla=${plantilla}` : ''}`
}

/** '' en el subdominio o dominio propio; `/tienda/<slug>` cuando se entró por esa ruta. */
export function inicioDelSitio(slug: string, rutaActual: string): string {
  return rutaActual.startsWith('/tienda/') ? `/tienda/${slug}` : ''
}
