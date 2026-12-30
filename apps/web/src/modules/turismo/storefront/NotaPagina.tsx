// Una nota del blog. Quien llega acá buscaba información: se la damos, y al terminar tiene a mano el viaje del que habla.
import Link from 'next/link'
import type { NotaPublica, NotaResumen } from '@/lib/storefront/api'
import { bloquesDeTexto, fechaDeNota, type DatosPaginaNota, type MarcaDelSitio } from '../blog'
import { formatearPesosTurismo, mensajeWhatsappDestino, mensajeWhatsappGeneral, tituloDestino, urlWhatsappMensaje, type PlantillaTurismoDef } from '../tipos'
import { ListaNotas } from './ListaNotas'
import { MarcoSitio } from './MarcoSitio'
import { IconoWhatsapp, VERDE_WHATSAPP } from './piezas'

interface Props {
  tema: PlantillaTurismoDef
  marca: Pick<MarcaDelSitio, 'nombreNegocio' | 'logoUrl' | 'numero'>
  nota: NotaPublica
  destino: DatosPaginaNota['destino']
  otras: NotaResumen[]
  hrefInicio: string
  hrefDestino: string | null
  hrefNota: (n: NotaResumen) => string
}

export function NotaPagina({ tema, marca, nota, destino, otras, hrefInicio, hrefDestino, hrefNota }: Props) {
  const urlWhatsapp = urlWhatsappMensaje(marca.numero, destino ? mensajeWhatsappDestino(destino.nombre, destino.precio) : mensajeWhatsappGeneral(marca.nombreNegocio))
  const h2 = { margin: 0, fontFamily: tema.fontHeading, fontSize: 'clamp(22px, 2.4vw, 28px)', fontWeight: 700, lineHeight: 1.25 }
  return (
    <MarcoSitio tema={tema} {...marca} urlWhatsapp={urlWhatsapp} hrefVolver={hrefInicio}>
      <style>{`
        .nota { max-width: 720px; margin: 0 auto; padding: 40px 20px 56px; }
        .nota-foto { display: block; width: 100%; aspect-ratio: 3 / 2; object-fit: cover; border-radius: ${tema.radius}px; margin-top: 28px; }
        .nota-parte { margin-top: 36px; }
        .nota-parte p, .nota-parte ul { margin: 14px 0 0; font-size: 18px; line-height: 1.7; overflow-wrap: anywhere; }
        .nota-parte p { white-space: pre-line; }
        .nota-parte ul { padding-left: 22px; display: grid; gap: 8px; }
        .nota-viaje { display: flex; flex-wrap: wrap; align-items: center; gap: 18px 22px; margin-top: 48px; padding: 20px; background: ${tema.surface}; border: 1px solid ${tema.border}; border-radius: ${tema.radius}px; }
        @media (max-width: 560px) {
          .nota { padding-top: 28px; }
          .nota-foto { width: calc(100% + 40px); max-width: none; margin-left: -20px; border-radius: 0; aspect-ratio: 4 / 3; }
          .nota-viaje .trs-btn { width: 100%; }
        }
      `}</style>
      <article className="nota">
        <h1 style={{ margin: 0, fontFamily: tema.fontHeading, fontSize: 'clamp(30px, 4.6vw, 44px)', fontWeight: 800, lineHeight: 1.14, letterSpacing: '-0.015em', textWrap: 'balance', overflowWrap: 'anywhere' }}>{nota.title}</h1>
        {nota.excerpt && <p style={{ margin: '16px 0 0', fontSize: 20, lineHeight: 1.5, color: tema.muted }}>{nota.excerpt}</p>}
        <p style={{ margin: '14px 0 0', fontSize: 15, color: tema.muted }}>
          {marca.nombreNegocio}{nota.publishedAt && <>, <time dateTime={nota.publishedAt}>{fechaDeNota(nota.publishedAt)}</time></>}
        </p>
        {nota.imageUrl && <img className="nota-foto" src={nota.imageUrl} alt="" fetchPriority="high" />}

        {nota.sections.map((s, i) => (
          <section key={i} className="nota-parte">
            {s.titulo && <h2 style={h2}>{s.titulo}</h2>}
            {bloquesDeTexto(s.texto).map((b, j) =>
              b.tipo === 'lista' ? <ul key={j}>{b.items.map((x, k) => <li key={k}>{x}</li>)}</ul> : <p key={j}>{b.texto}</p>)}
          </section>
        ))}

        {(destino || urlWhatsapp) && (
          <aside className="nota-viaje">
            {destino?.foto && <img src={destino.foto} alt="" loading="lazy" style={{ width: 104, height: 78, objectFit: 'cover', borderRadius: Math.min(tema.radius, 10), flexShrink: 0 }} />}
            <div style={{ flex: '1 1 200px' }}>
              <h2 style={{ ...h2, fontSize: 20 }}>{destino ? tituloDestino(destino.nombre) : '¿Necesitás que te llevemos?'}</h2>
              {destino && hrefDestino ? (
                <p style={{ margin: '4px 0 0', fontSize: 16, color: tema.muted }}>
                  {destino.precio > 0 && `Desde ${formatearPesosTurismo(destino.precio)}. `}
                  <Link href={hrefDestino} className="trs-link" style={{ display: 'inline-block', padding: '8px 0', color: tema.text, fontWeight: 600 }}>Ver el viaje</Link>
                </p>
              ) : <p style={{ margin: '4px 0 0', fontSize: 16, color: tema.muted }}>Contanos a dónde vas y te pasamos el precio.</p>}
            </div>
            {urlWhatsapp && (
              <a href={urlWhatsapp} target="_blank" rel="noopener noreferrer" className="trs-btn" style={{ background: VERDE_WHATSAPP, color: '#FFFFFF', borderRadius: 12 }}>
                <IconoWhatsapp size={18} /> Consultar
              </a>
            )}
          </aside>
        )}
      </article>

      {otras.length > 0 && (
        <section style={{ borderTop: `1px solid ${tema.border}` }}>
          <div className="tur-container" style={{ paddingTop: 48, paddingBottom: 64 }}>
            <h2 style={{ ...h2, marginBottom: 24 }}>Otras notas</h2>
            <ListaNotas tema={tema} notas={otras} href={hrefNota} />
          </div>
        </section>
      )}
    </MarcoSitio>
  )
}
