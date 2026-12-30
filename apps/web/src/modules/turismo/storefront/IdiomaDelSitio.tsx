// En qué idioma se está viendo el sitio de Traslados, y los enlaces para cambiarlo.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { completarStorefrontTextos } from '@/lib/storefront/api'
import {
  EN_ESPANOL, NOMBRE_IDIOMA, crearTraductor, type Idioma, type OtroIdioma, type TextosDelDueno, type Traductor,
} from '../idiomas'

/** Lo que arma el servidor para una página en otro idioma. */
export interface IdiomaDePagina { idioma: OtroIdioma; textos: TextosDelDueno; faltan: number }

interface Sitio { tr: Traductor; opciones: { idioma: Idioma; href: string }[] }
const Contexto = createContext<Sitio>({ tr: EN_ESPANOL, opciones: [] })

export const useTraductor = (): Traductor => useContext(Contexto).tr

interface Props {
  slug: string
  pagina: IdiomaDePagina | null
  /** Los que prendió el dueño, además del español. */
  disponibles: readonly OtroIdioma[]
  /** Esta misma página en otro idioma. */
  href: (idioma: Idioma) => string
  children: ReactNode
}

export function IdiomaDelSitio({ slug, pagina, disponibles, href, children }: Props) {
  const idioma = pagina?.idioma ?? 'es'
  const faltan = pagina?.faltan ?? 0
  const [completos, setCompletos] = useState<{ idioma: Idioma; textos: TextosDelDueno } | null>(null)

  // Al pasar de un idioma a otro sin recargar, el <html> sigue siendo el de antes.
  useEffect(() => { document.documentElement.lang = idioma }, [idioma])

  // Si el dueño cambió algo y todavía no se tradujo, se traduce ahora; mientras tanto se ve en español.
  useEffect(() => {
    if (idioma === 'es' || faltan === 0 || !slug) return
    let cancelado = false
    completarStorefrontTextos(slug, idioma).then((r) => { if (!cancelado) setCompletos({ idioma, textos: r.textos }) }).catch(() => {})
    return () => { cancelado = true }
  }, [slug, idioma, faltan])

  const textos = completos?.idioma === idioma ? completos.textos : pagina?.textos
  const tr = useMemo(() => crearTraductor(idioma, textos), [idioma, textos])
  const opciones = disponibles.length > 0 ? (['es', ...disponibles] as Idioma[]).map((i) => ({ idioma: i, href: href(i) })) : []
  return <Contexto.Provider value={{ tr, opciones }}>{children}</Contexto.Provider>
}

/** ES · EN · PT. Sin otros idiomas prendidos no se dibuja. Van como enlaces comunes: recargan, y los siguen los buscadores. */
export function SelectorDeIdioma({ color }: { color: string }) {
  const { tr, opciones } = useContext(Contexto)
  if (opciones.length < 2) return null
  return (
    <nav aria-label={tr.t('Idioma')} style={{ display: 'inline-flex', flexShrink: 0 }}>
      {opciones.map((o) => (
        <a
          key={o.idioma} href={o.href} hrefLang={o.idioma} lang={o.idioma} aria-label={NOMBRE_IDIOMA[o.idioma]} aria-current={o.idioma === tr.idioma ? 'true' : undefined}
          className="trs-idioma"
          style={{ display: 'grid', placeItems: 'center', minWidth: 36, minHeight: 44, color, fontSize: 14, fontWeight: o.idioma === tr.idioma ? 800 : 500, textDecoration: o.idioma === tr.idioma ? 'underline' : 'none', textUnderlineOffset: 5 }}
        >
          {o.idioma.toUpperCase()}
        </a>
      ))}
    </nav>
  )
}
