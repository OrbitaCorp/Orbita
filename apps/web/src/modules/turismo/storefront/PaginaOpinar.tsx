// Página pública `/opinar` (`destino-iguazu.orbita.site/opinar`): el chofer manda este link por WhatsApp al terminar el
// viaje y el pasajero deja su testimonio en 20 segundos, sin registrarse. En inglés, `/en/opinar`; en portugués, `/pt/opinar`.

import { useState, type FormEvent } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { ArrowLeft, CheckCircle2, Send, Star } from 'lucide-react'
import { createPublicTestimonial, getStorefrontConfig } from '@/lib/storefront/api'
import { RUTA_OPINAR, cargarOpinar, type DatosPaginaOpinar } from '../cargarOpinar'
import { inicioDelSitio } from '../direcciones'
import { prefijoDeIdioma, type Idioma } from '../idiomas'
import { temaDelNegocio } from '../tipos'
import { SinDatos, useCargaDelSitio } from './cargaDelSitio'
import { IdiomaDelSitio, SelectorDeIdioma, useTraductor } from './IdiomaDelSitio'

interface Props { __slug?: string | null; __opinar?: DatosPaginaOpinar | null; idioma?: Idioma }

export default function PaginaOpinar({ __slug, __opinar = null, idioma = 'es' }: Props) {
  const router = useRouter()
  const slug = __slug ?? ''
  const raiz = inicioDelSitio(slug, router.asPath)
  const { datos, ...estado } = useCargaDelSitio(__opinar, slug && `${slug}/${idioma}`, async () => {
    const d = await cargarOpinar(slug, await getStorefrontConfig(slug), idioma)
    if (idioma === 'es' || d.idioma) return d
    // El dueño apagó ese idioma.
    void router.replace(`${raiz}/${RUTA_OPINAR}`)
    return null
  })
  if (!datos) return <SinDatos {...estado} />
  return (
    <IdiomaDelSitio slug={slug} pagina={datos.idioma} disponibles={datos.idiomas} href={(i) => `${raiz}${prefijoDeIdioma(i)}/${RUTA_OPINAR}`}>
      <Opinar slug={slug} datos={datos} hrefInicio={`${raiz}${prefijoDeIdioma(idioma)}` || '/'} />
    </IdiomaDelSitio>
  )
}

function Opinar({ slug, datos, hrefInicio }: { slug: string; datos: DatosPaginaOpinar; hrefInicio: string }) {
  const { t, d, idioma } = useTraductor()
  const { nombreNegocio: nombre, destinos } = datos
  const tema = temaDelNegocio(datos.plantilla, datos.colorPrimario)
  const [authorName, setAuthorName] = useState('')
  const [authorOrigin, setAuthorOrigin] = useState('')
  const [serviceName, setServiceName] = useState('')
  const [rating, setRating] = useState(5)
  const [text, setText] = useState('')
  const [website, setWebsite] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enviado, setEnviado] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setEnviando(true)
    try {
      await createPublicTestimonial(slug, {
        authorName,
        authorOrigin: authorOrigin || undefined,
        serviceName: serviceName || undefined,
        rating,
        text,
        website: website || undefined,
      })
      setEnviado(true)
    } catch (err) {
      // Los errores de la API vienen en español.
      setError(idioma === 'es' && err instanceof Error ? err.message : t('No pudimos enviar tu testimonio. Intentá de nuevo.'))
    } finally {
      setEnviando(false)
    }
  }

  const campo: React.CSSProperties = {
    width: '100%', minHeight: 48, padding: '11px 13px', borderRadius: 10, boxSizing: 'border-box',
    background: tema.surfaceSoft, color: tema.text, border: `1px solid ${tema.border}`, fontSize: 16, fontFamily: 'inherit',
  }
  const etiqueta: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, fontWeight: 600, color: tema.muted }
  const titulo: React.CSSProperties = { margin: 0, fontFamily: tema.fontHeading, fontSize: 26, fontWeight: 800, lineHeight: 1.15 }

  return (
    <div style={{ minHeight: '100vh', background: tema.bg, color: tema.text, fontFamily: tema.fontBody, display: 'grid', placeItems: 'center', padding: '32px 16px', boxSizing: 'border-box' }}>
      <Head>
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </Head>

      <main style={{ width: '100%', maxWidth: 500, boxSizing: 'border-box', background: tema.surface, border: `1px solid ${tema.border}`, borderRadius: 20, padding: '20px 24px 28px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
          <Link href={hrefInicio} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, fontSize: 14, fontWeight: 600, color: tema.muted, textDecoration: 'none' }}>
            <ArrowLeft size={16} aria-label={t('Volver a la página de')} /> {nombre}
          </Link>
          <SelectorDeIdioma color={tema.text} />
        </div>

        {enviado ? (
          <div role="status" style={{ textAlign: 'center', padding: '18px 4px' }}>
            <CheckCircle2 size={48} style={{ color: '#16A34A', marginBottom: 12 }} aria-hidden="true" />
            <h1 style={titulo}>{t('¡Muchas gracias!')}</h1>
            <p style={{ margin: '10px 0 24px', fontSize: 16, color: tema.muted, lineHeight: 1.6 }}>
              {t('Recibimos tu testimonio. En breve {nombre} lo va a aprobar para que aparezca publicado en la página.', { nombre })}
            </p>
            <Link href={hrefInicio} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 48, padding: '0 22px', borderRadius: 12, background: tema.primary, color: tema.onPrimary, fontWeight: 700, fontSize: 16, textDecoration: 'none' }}>
              {t('Volver a la página')}
            </Link>
          </div>
        ) : (
          <>
            <h1 style={titulo}>{t('¿Cómo fue tu viaje con {nombre}?', { nombre })}</h1>
            <p style={{ margin: '8px 0 22px', fontSize: 16, color: tema.muted, lineHeight: 1.55 }}>
              {t('Tu experiencia ayuda a otros pasajeros a elegir con confianza.')}
            </p>

            <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <input
                type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true"
                value={website} onChange={(e) => setWebsite(e.target.value)}
                style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }}
              />

              <div role="group" aria-label={t('Tu calificación')}>
                <span style={{ ...etiqueta, marginBottom: 8 }}>{t('Tu calificación')}</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n} type="button" onClick={() => setRating(n)}
                      aria-label={t('{n} de 5 estrellas', { n })} aria-pressed={n === rating}
                      style={{
                        flex: 1, minHeight: 48, borderRadius: 12, color: '#F59E0B', cursor: 'pointer', display: 'grid', placeItems: 'center',
                        background: n <= rating ? (tema.oscuro ? 'rgba(245,158,11,0.16)' : '#FEF3C7') : tema.surfaceSoft,
                        border: `1px solid ${n <= rating ? '#F59E0B' : tema.border}`,
                      }}
                    >
                      <Star size={22} fill={n <= rating ? '#F59E0B' : 'none'} />
                    </button>
                  ))}
                </div>
              </div>

              <label style={etiqueta}>{t('Tu nombre *')}
                <input required minLength={2} maxLength={80} autoComplete="name" placeholder={t('Ej: Laura Gómez')} value={authorName} onChange={(e) => setAuthorName(e.target.value)} style={campo} />
              </label>
              <label style={etiqueta}>{t('De dónde sos (opcional)')}
                <input maxLength={80} placeholder={t('Ej: Buenos Aires')} value={authorOrigin} onChange={(e) => setAuthorOrigin(e.target.value)} style={campo} />
              </label>
              <label style={etiqueta}>{t('Traslado / destino')}
                {destinos.length > 0 ? (
                  // Se guarda el nombre en español, que es el que conoce el dueño.
                  <select value={serviceName} onChange={(e) => setServiceName(e.target.value)} style={campo}>
                    <option value="">{t('Elegir (opcional)')}</option>
                    {destinos.map((x) => <option key={x} value={x}>{d(x)}</option>)}
                  </select>
                ) : (
                  <input maxLength={100} placeholder={t('Ej: Cataratas')} value={serviceName} onChange={(e) => setServiceName(e.target.value)} style={campo} />
                )}
              </label>
              <label style={etiqueta}>{t('Contanos tu experiencia *')}
                <textarea required rows={4} minLength={10} maxLength={800} placeholder={t('¿Cómo estuvo el viaje, la puntualidad y la atención?')} value={text} onChange={(e) => setText(e.target.value)} style={{ ...campo, resize: 'vertical' }} />
              </label>

              {error && <p role="alert" style={{ margin: 0, fontSize: 15, color: tema.oscuro ? '#FCA5A5' : '#B91C1C', fontWeight: 600 }}>{error}</p>}

              <button
                type="submit" disabled={enviando}
                style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, padding: '0 20px', borderRadius: 12, border: 'none',
                  background: tema.primary, color: tema.onPrimary, fontSize: 16, fontWeight: 700, cursor: enviando ? 'default' : 'pointer', opacity: enviando ? 0.65 : 1,
                }}
              >
                <Send size={17} aria-hidden="true" /> {enviando ? t('Enviando...') : t('Enviar testimonio')}
              </button>
            </form>
          </>
        )}
      </main>
    </div>
  )
}
