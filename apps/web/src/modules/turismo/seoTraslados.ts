// Lo que Google lee de un sitio de Traslados. No es una tienda: es un negocio local que ofrece un servicio en una zona, y
// así se presenta (LocalBusiness + TaxiService) en lugar del OnlineStore con buscador de productos de las tiendas.
//
// Regla: solo datos que el dueño cargó. Sin estrellas: Google no las muestra cuando las publica el propio negocio.
import {
  acotar, armarTitulo, imagenParaCompartir, jsonLdMigas, perfilesSociales, seoNoIndexable, textoPlano, tokensDeVerificacion,
  LARGO_DESCRIPCION, MONEDA, type ContextoSeo, type SeoPagina,
} from '@/lib/storefront/seo'
import type { NotaPublica, NotaResumen, StorefrontConfigResponse } from '@/lib/storefront/api'
import { RUTA_BLOG, bloquesDeTexto } from './blog'
import { RUTA_DESTINOS } from './direcciones'
import { EN_ESPANOL, LOCALE_IDIOMA, prefijoDeIdioma, type Traductor } from './idiomas'
import { leerConfigTurismo, tituloDestino, urlLlamar } from './tipos'
import type { DestinoDetalle } from './storefront/DestinoPagina'

const ES_CALLE = /\d|^(av|avda|avenida|calle|ruta|barrio|pasaje|diagonal)\b/i

/** «Puerto Iguazú, Misiones» → «Puerto Iguazú». El campo es libre: si escribieron la calle, se saltea. */
export function ciudadDe(zona?: string | null): string | null {
  const ciudad = (zona ?? '').split(',').map((p) => p.trim()).find((p) => p && !ES_CALLE.test(p))
  return ciudad && ciudad.length <= 40 ? ciudad : null
}

const datosDe = (cfg: StorefrontConfigResponse) => ({
  ciudad: ciudadDe(cfg.payment?.pickupAddress),
  telefono: urlLlamar(cfg.contact?.whatsapp)?.replace('tel:', '') ?? null,
})

function negocio(ctx: ContextoSeo, cfg: StorefrontConfigResponse) {
  const { ciudad, telefono } = datosDe(cfg)
  const redes = perfilesSociales(ctx)
  return {
    '@type': 'LocalBusiness',
    '@id': `${ctx.origen}/#negocio`,
    name: ctx.nombre,
    url: `${ctx.origen}/`,
    ...(telefono ? { telephone: telefono } : {}),
    ...(ctx.logo ? { logo: ctx.logo, image: ctx.logo } : {}),
    ...(ciudad ? { address: { '@type': 'PostalAddress', addressLocality: ciudad }, areaServed: ciudad } : {}),
    ...(redes.length > 0 ? { sameAs: redes } : {}),
  }
}

const compartida = (ctx: ContextoSeo) => ({
  siteName: ctx.nombre,
  tipo: 'website' as const,
  precio: null,
  robots: ctx.indexable ? 'index, follow' as const : 'noindex, follow' as const,
})

/** La dirección de una página del sitio en su idioma y, si el dueño prendió otros, sus versiones. `ruta` empieza con «/»; la portada es ''. */
function enSuIdioma(ctx: ContextoSeo, cfg: StorefrontConfigResponse, ruta: string, tr: Traductor) {
  const url = (idioma: Traductor['idioma']) => `${ctx.origen}${prefijoDeIdioma(idioma)}${ruta}` + (idioma === 'es' && !ruta ? '/' : '')
  const otros = cfg.business.idiomas ?? []
  return {
    canonical: url(tr.idioma),
    locale: LOCALE_IDIOMA[tr.idioma],
    ...(otros.length > 0 ? { alternativas: (['es', ...otros] as const).map((idioma) => ({ idioma, url: url(idioma) })) } : {}),
  }
}

export function seoPortadaTraslados(ctx: ContextoSeo, cfg: StorefrontConfigResponse, destinos: { nombre: string; imgUrl?: string | null }[], tr: Traductor = EN_ESPANOL): SeoPagina {
  const { ciudad } = datosDe(cfg)
  const servicio = ciudad ? tr.t('Traslados en {ciudad}', { ciudad }) : tr.t('Traslados')
  const nombres = destinos.slice(0, 3).map((d) => textoPlano(tr.d(d.nombre)))
  const descripcion = textoPlano(tr.d(ctx.tagline ?? ''))
    || `${servicio}${nombres.length > 0 ? `: ${nombres.join(', ')}` : ''}. ${tr.t('Pedí el precio por teléfono o WhatsApp.')}`
  // La foto de portada que subió el dueño; las de fábrica no, que son las mismas en todos los negocios.
  const foto = leerConfigTurismo(cfg).heroImagen || destinos.find((d) => d.imgUrl)?.imgUrl || ctx.logo
  return {
    ...compartida(ctx),
    title: armarTitulo(servicio, ctx.nombre),
    description: acotar(descripcion, LARGO_DESCRIPCION),
    ...enSuIdioma(ctx, cfg, '', tr),
    image: imagenParaCompartir(ctx.origen, foto),
    imageAlt: ctx.nombre,
    googleVerificacion: tokensDeVerificacion(ctx.googleVerificacion),
    jsonLd: ctx.indexable
      ? [
          { '@context': 'https://schema.org', ...negocio(ctx, cfg) },
          {
            '@context': 'https://schema.org',
            '@type': 'TaxiService',
            name: servicio,
            url: `${ctx.origen}/`,
            provider: { '@id': `${ctx.origen}/#negocio` },
            ...(ciudad ? { areaServed: ciudad } : {}),
          },
          { '@context': 'https://schema.org', '@type': 'WebSite', name: ctx.nombre, url: `${ctx.origen}/` },
        ]
      : [],
  }
}

export function seoDestino(ctx: ContextoSeo, cfg: StorefrontConfigResponse, destino: DestinoDetalle, direccion: string, tr: Traductor = EN_ESPANOL): SeoPagina {
  const titulo = tituloDestino(destino.nombre, tr)
  const idioma = enSuIdioma(ctx, cfg, `/${RUTA_DESTINOS}/${direccion}`, tr)
  const { canonical } = idioma
  const { ciudad } = datosDe(cfg)
  // Sin descripción propia, una con lo que el dueño sí cargó.
  const larga = textoPlano(tr.d(destino.descripcion))
    || [tr.t('{titulo} con {nombre}', { titulo, nombre: ctx.nombre }), ...destino.datos.map((d) => `${tr.d(d.etiqueta)}: ${tr.d(d.valor)}`)].map((x) => `${textoPlano(x).replace(/[.]+$/, '')}.`).join(' ')
  const fotos = destino.fotos.filter((f) => /^https?:/.test(f)).slice(0, 6)
  return {
    ...compartida(ctx),
    title: armarTitulo(titulo, ctx.nombre),
    description: acotar(larga, LARGO_DESCRIPCION),
    ...idioma,
    image: imagenParaCompartir(ctx.origen, destino.fotos[0] ?? ctx.logo),
    imageAlt: titulo,
    jsonLd: ctx.indexable
      ? [
          {
            '@context': 'https://schema.org',
            // Un paseo o una excursión no es un taxi.
            '@type': /^(traslado|transfer|remis|taxi|viaje)\b/i.test(tituloDestino(destino.nombre)) ? 'TaxiService' : 'Service',
            name: titulo,
            description: acotar(larga, 5000),
            url: canonical,
            ...(fotos.length > 0 ? { image: fotos } : {}),
            provider: negocio(ctx, cfg),
            ...(ciudad ? { areaServed: ciudad } : {}),
            // El precio que se muestra es «desde»: se declara como mínimo, no como precio final.
            ...(destino.precio > 0
              ? { offers: { '@type': 'Offer', url: canonical, priceSpecification: { '@type': 'PriceSpecification', minPrice: destino.precio, priceCurrency: MONEDA } } }
              : {}),
          },
          jsonLdMigas([{ nombre: tr.t('Inicio'), url: `${ctx.origen}${prefijoDeIdioma(tr.idioma) || '/'}` }, { nombre: titulo, url: canonical }]),
        ]
      : [],
  }
}

export function seoBlog(ctx: ContextoSeo, cfg: StorefrontConfigResponse, notas: NotaResumen[]): SeoPagina {
  const { ciudad } = datosDe(cfg)
  const canonical = `${ctx.origen}/${RUTA_BLOG}`
  return {
    ...compartida(ctx),
    title: armarTitulo(ciudad ? `Para organizar tu viaje a ${ciudad}` : 'Para organizar tu viaje', ctx.nombre),
    description: acotar(`Notas de ${ctx.nombre}: ${notas.slice(0, 3).map((n) => textoPlano(n.title)).join(', ')}.`, LARGO_DESCRIPCION),
    canonical,
    image: imagenParaCompartir(ctx.origen, notas.find((n) => n.imageUrl)?.imageUrl ?? ctx.logo),
    imageAlt: ctx.nombre,
    jsonLd: ctx.indexable ? [jsonLdMigas([{ nombre: 'Inicio', url: `${ctx.origen}/` }, { nombre: 'Blog', url: canonical }])] : [],
  }
}

export function seoNota(ctx: ContextoSeo, cfg: StorefrontConfigResponse, nota: NotaPublica): SeoPagina {
  const titulo = textoPlano(nota.title)
  const canonical = `${ctx.origen}/${RUTA_BLOG}/${nota.slug}`
  // Sin resumen, el primer párrafo.
  const primero = nota.sections.flatMap((s) => bloquesDeTexto(s.texto)).find((b) => b.tipo === 'parrafo')
  const descripcion = textoPlano(nota.excerpt) || textoPlano(primero?.texto)
  const autor = negocio(ctx, cfg)
  return {
    ...compartida(ctx),
    tipo: 'article',
    title: armarTitulo(titulo, ctx.nombre),
    description: acotar(descripcion, LARGO_DESCRIPCION),
    canonical,
    image: imagenParaCompartir(ctx.origen, nota.imageUrl ?? ctx.logo),
    imageAlt: titulo,
    jsonLd: ctx.indexable
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: acotar(titulo, 110),
            ...(descripcion ? { description: acotar(descripcion, 5000) } : {}),
            url: canonical,
            mainEntityOfPage: canonical,
            ...(nota.imageUrl ? { image: [nota.imageUrl] } : {}),
            ...(nota.publishedAt ? { datePublished: nota.publishedAt } : {}),
            dateModified: nota.updatedAt,
            inLanguage: 'es-AR',
            author: autor,
            publisher: { '@id': autor['@id'] },
          },
          jsonLdMigas([{ nombre: 'Inicio', url: `${ctx.origen}/` }, { nombre: 'Blog', url: `${ctx.origen}/${RUTA_BLOG}` }, { nombre: titulo, url: canonical }]),
        ]
      : [],
  }
}

/** El título alcanza al navegar dentro del sitio: ese HTML no lo lee un buscador. */
export const soloTitulo = (seo: SeoPagina, nombre: string): SeoPagina => ({ ...seoNoIndexable(nombre, undefined, 'noindex, follow'), title: seo.title })
