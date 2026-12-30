// Todo lo que necesita la página de un destino, en un solo objeto. Lo pide el servidor (lib/storefront/forceSSR.ts) para
// que el texto ya venga en el HTML; si la API tardó de más, lo pide el navegador con la misma función.
import {
  getStorefrontProduct, getStorefrontProducts, getStorefrontTestimonials, StorefrontApiError,
  type NotaResumen, type PublicTestimonial, type StorefrontConfigResponse, type StorefrontProductDetail, type StorefrontProductItem,
} from '@/lib/storefront/api'
import { listarNotas, marcaDelSitio, type MarcaDelSitio } from './blog'
import { buscarDestino, direccionesDeDestinos } from './direcciones'
import { cargarIdioma } from './cargarIdioma'
import type { Idioma } from './idiomas'
import type { IdiomaDePagina } from './storefront/IdiomaDelSitio'
import { leerDatosDestino, leerFlotaTurismo, type VehiculoTurismo } from './tipos'
import type { DestinoDetalle } from './storefront/DestinoPagina'

const MAX_OTROS = 6

export interface DatosPaginaDestino extends MarcaDelSitio {
  direccion: string
  destino: DestinoDetalle
  flota: VehiculoTurismo[]
  testimonios: PublicTestimonial[]
  /** Las notas del blog que hablan de este destino. */
  notas: NotaResumen[]
  otros: { id: string; nombre: string; precio: number; foto: string | null; direccion: string }[]
  /** null = en español. */
  idioma: IdiomaDePagina | null
}

export type ResultadoDestino =
  | { tipo: 'ok'; datos: DatosPaginaDestino }
  /** El destino cambió de nombre: su página está en otra dirección. */
  | { tipo: 'mudado'; direccion: string }
  | { tipo: 'no' }

export function detalleDeDestino(p: Pick<StorefrontProductDetail, 'id' | 'name' | 'description' | 'price' | 'specs' | 'images'>): DestinoDetalle {
  const d = leerDatosDestino(p.specs)
  const fotos = [...(p.images ?? [])].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.position - b.position)
  return {
    id: p.id,
    nombre: p.name,
    precio: Number(p.price) || 0,
    fotos: [...new Set(fotos.map((f) => f.url))],
    descripcion: p.description?.trim() ?? '',
    datos: [
      ...(d.distancia ? [{ etiqueta: 'Distancia', valor: d.distancia }] : []),
      ...(d.tiempo ? [{ etiqueta: 'Tiempo de viaje', valor: d.tiempo }] : []),
      ...d.otros.map((o) => ({ etiqueta: o.label, valor: o.value })),
    ],
    incluye: d.incluye,
    aTenerEnCuenta: d.antes,
  }
}

/** Todos los destinos publicados. La API los da de a 100. */
export async function listarDestinos(slug: string): Promise<(StorefrontProductItem & { nombre: string })[]> {
  const { data } = await getStorefrontProducts(slug, { limit: 100 })
  return data.map((p) => ({ ...p, nombre: p.name }))
}

export async function cargarDestino(slug: string, pedida: string, config: StorefrontConfigResponse, idioma: Idioma = 'es'): Promise<ResultadoDestino> {
  const destinos = await listarDestinos(slug)
  const encontrado = buscarDestino(destinos, pedida)
  if (!encontrado) return { tipo: 'no' }
  if (encontrado.direccion !== pedida) return { tipo: 'mudado', direccion: encontrado.direccion }

  const { id, categoryId } = encontrado.destino
  let detalle: StorefrontProductDetail
  let testimonios: PublicTestimonial[]
  let notas: NotaResumen[]
  try {
    ;[detalle, testimonios, notas] = await Promise.all([
      getStorefrontProduct(slug, id),
      // Sin testimonios ni notas la página sirve igual.
      getStorefrontTestimonials(slug).then((r) => r.items.slice(0, 3)).catch(() => []),
      idioma !== 'es' ? [] : listarNotas(slug).then((n) => n.filter((x) => x.productId === id).slice(0, 3)).catch(() => []),
    ])
  } catch (e) {
    if (e instanceof StorefrontApiError && e.status === 404) return { tipo: 'no' }
    throw e
  }

  const direcciones = direccionesDeDestinos(destinos)
  const otros = destinos
    .filter((d) => d.id !== id)
    // Primero los de la misma zona.
    .sort((a, b) => Number(b.categoryId === categoryId) - Number(a.categoryId === categoryId))
    .slice(0, MAX_OTROS)
  const datos = {
    direccion: encontrado.direccion,
    destino: detalleDeDestino(detalle),
    flota: leerFlotaTurismo(config),
    otros: otros.map((o) => ({ id: o.id, nombre: o.name, precio: Number(o.price) || 0, foto: o.imageUrl ?? null, direccion: direcciones.get(o.id)! })),
  }
  return { tipo: 'ok', datos: { ...marcaDelSitio(config), ...datos, testimonios, notas, idioma: await cargarIdioma(slug, idioma, { config, ...datos }) } }
}
