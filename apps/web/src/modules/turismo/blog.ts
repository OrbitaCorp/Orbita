// El blog de un sitio de Traslados: /blog y /blog/<nota>. El texto es siempre plano (nunca HTML): acá se decide qué es un
// párrafo y qué es una lista, y lo dibuja React.
import {
  getStorefrontBlog, getStorefrontNota, StorefrontApiError,
  type NotaPublica, type NotaResumen, type ParteDeNota, type StorefrontConfigResponse,
} from '@/lib/storefront/api'
import type { ConversionGoogle } from '@/lib/analytics/googleAds'
import { listarDestinos } from './cargarDestino'
import { direccionesDeDestinos } from './direcciones'
import type { OtroIdioma } from './idiomas'

export const RUTA_BLOG = 'blog'
const MAX_OTRAS = 3

/** Lo que toda página del sitio necesita para dibujarse con la marca del negocio. */
export interface MarcaDelSitio { nombreNegocio: string; logoUrl: string | null; numero: string; plantilla: string | null; colorPrimario: string | null; googleAds: ConversionGoogle | null; idiomas: OtroIdioma[] }

export const marcaDelSitio = (config: StorefrontConfigResponse): MarcaDelSitio => ({
  nombreNegocio: config.appearance?.storeName || config.business.name,
  logoUrl: config.appearance?.logoUrl ?? null,
  numero: config.contact?.whatsapp ?? '',
  plantilla: config.appearance?.homeTemplate ?? null,
  colorPrimario: config.appearance?.colorPrimary ?? null,
  googleAds: config.business.googleAds ?? null,
  idiomas: config.business.idiomas ?? [],
})

export interface DatosPaginaBlog extends MarcaDelSitio { notas: NotaResumen[] }
export interface DatosPaginaNota extends MarcaDelSitio {
  nota: NotaPublica
  destino: { nombre: string; precio: number; foto: string | null; direccion: string } | null
  otras: NotaResumen[]
}

const esNoEncontrada = (e: unknown) => e instanceof StorefrontApiError && e.status === 404

/** Las notas publicadas, de la más nueva a la más vieja. Una API que todavía no tiene blog contesta 404: no hay notas. */
export async function listarNotas(slug: string): Promise<NotaResumen[]> {
  try {
    return (await getStorefrontBlog(slug)).items
  } catch (e) {
    if (esNoEncontrada(e)) return []
    throw e
  }
}

export async function cargarBlog(slug: string, config: StorefrontConfigResponse): Promise<DatosPaginaBlog> {
  return { ...marcaDelSitio(config), notas: await listarNotas(slug) }
}

/** null si la nota no existe o no está publicada. */
export async function cargarNota(slug: string, pedida: string, config: StorefrontConfigResponse): Promise<DatosPaginaNota | null> {
  let nota: NotaPublica
  try {
    nota = await getStorefrontNota(slug, pedida)
  } catch (e) {
    if (esNoEncontrada(e)) return null
    throw e
  }
  // Sin esto la nota se lee igual.
  const [notas, destinos] = await Promise.all([listarNotas(slug).catch(() => []), nota.productId ? listarDestinos(slug).catch(() => []) : []])
  const d = destinos.find((x) => x.id === nota.productId)
  return {
    ...marcaDelSitio(config),
    nota,
    destino: d ? { nombre: d.nombre, precio: Number(d.price) || 0, foto: d.imageUrl ?? null, direccion: direccionesDeDestinos(destinos).get(d.id)! } : null,
    otras: notas.filter((n) => n.slug !== nota.slug).slice(0, MAX_OTRAS),
  }
}

export type Bloque = { tipo: 'parrafo'; texto: string } | { tipo: 'lista'; items: string[] }

/** Una línea en blanco separa párrafos; los renglones que empiezan con «- » son una lista. */
export function bloquesDeTexto(texto: string): Bloque[] {
  const bloques: Bloque[] = []
  let seguir = false
  for (const renglon of texto.split(/\r?\n/)) {
    const r = renglon.trim()
    if (!r) { seguir = false; continue }
    const item = r.match(/^[-•*]\s+(.+)$/)?.[1]
    const ultimo = seguir ? bloques[bloques.length - 1] : undefined
    if (item) {
      if (ultimo?.tipo === 'lista') ultimo.items.push(item)
      else bloques.push({ tipo: 'lista', items: [item] })
    } else if (ultimo?.tipo === 'parrafo') ultimo.texto += `\n${r}`
    else bloques.push({ tipo: 'parrafo', texto: r })
    seguir = true
  }
  return bloques
}

/** Lo que Orbi dejó marcado porque no lo sabe: «[COMPLETAR: horario del parque]» → «horario del parque». */
export function datosFaltantes(nota: { title: string; excerpt: string; sections: ParteDeNota[] }): string[] {
  const todo = [nota.title, nota.excerpt, ...nota.sections.flatMap((s) => [s.titulo, s.texto])].join('\n')
  return [...new Set([...todo.matchAll(/\[\s*completar\s*:?\s*([^\]\n]*)\]?/gi)].map((m) => m[1].trim() || 'un dato'))]
}

const FECHA = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' })
export const fechaDeNota = (iso: string) => FECHA.format(new Date(iso))
