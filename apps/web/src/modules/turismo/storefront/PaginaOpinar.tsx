// Página pública `/opinar` (`destino-iguazu.orbita.site/opinar`):
// pensada para que el chofer o agencia mande este link por WhatsApp al pasajero
// apenas termina el viaje y deje su testimonio en 20 segundos sin registrarse.

import { useEffect, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { ArrowLeft, CheckCircle2, Send, Star } from 'lucide-react'
import {
  getStorefrontConfig,
  getStorefrontProducts,
  createPublicTestimonial,
  type StorefrontConfigResponse,
} from '@/lib/storefront/api'
import { obtenerPlantillaTurismo } from '../tipos'

export default function PaginaOpinar() {
  const router = useRouter()
  const slug = typeof router.query.slug === 'string' ? router.query.slug : ''

  const [config, setConfig] = useState<StorefrontConfigResponse | null>(null)
  const [destinos, setDestinos] = useState<string[]>([])
  const [cargando, setCargando] = useState(true)

  const [authorName, setAuthorName] = useState('')
  const [authorOrigin, setAuthorOrigin] = useState('')
  const [serviceName, setServiceName] = useState('')
  const [rating, setRating] = useState(5)
  const [text, setText] = useState('')
  const [website, setWebsite] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enviado, setEnviado] = useState(false)

  useEffect(() => {
    if (!slug) return
    let cancelado = false
    Promise.all([
      getStorefrontConfig(slug),
      getStorefrontProducts(slug, { limit: 50 }).catch(() => ({ data: [] })),
    ])
      .then(([cfg, prods]) => {
        if (cancelado) return
        setConfig(cfg)
        setDestinos(prods.data.map((p) => p.name))
      })
      .catch(() => {})
      .finally(() => { if (!cancelado) setCargando(false) })
    return () => { cancelado = true }
  }, [slug])

  const tema = obtenerPlantillaTurismo(config?.appearance?.homeTemplate)
  const nombreNegocio = config?.appearance?.storeName || config?.business?.name || 'Tu viaje'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!slug) return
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
      setError(err instanceof Error ? err.message : 'No pudimos guardar tu testimonio. Intentá nuevamente.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: tema.bg,
        color: tema.text,
        fontFamily: tema.fontBody,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 16px',
      }}
    >
      <Head>
        <title>Dejá tu testimonio — {nombreNegocio}</title>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </Head>

      <div
        style={{
          width: '100%',
          maxWidth: 500,
          background: tema.surface,
          border: `1px solid ${tema.border}`,
          borderRadius: 20,
          padding: '28px 24px',
          boxShadow: tema.oscuro ? '0 24px 60px rgba(0,0,0,0.45)' : '0 20px 50px rgba(15,23,42,0.08)',
        }}
      >
        <Link
          href={`/tienda/${slug}`}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            fontSize: 13, fontWeight: 600, color: tema.muted, textDecoration: 'none', marginBottom: 18,
          }}
        >
          <ArrowLeft size={15} /> Volver a {nombreNegocio}
        </Link>

        {cargando ? (
          <p style={{ color: tema.muted, fontSize: 14 }}>Cargando...</p>
        ) : enviado ? (
          <div style={{ textAlign: 'center', padding: '18px 4px' }}>
            <CheckCircle2 size={48} style={{ color: '#16A34A', marginBottom: 12 }} />
            <h1 style={{ margin: 0, fontFamily: tema.fontHeading, fontSize: 26, fontWeight: 800 }}>
              ¡Gracias por tu testimonio!
            </h1>
            <p style={{ margin: '10px 0 24px', fontSize: 15, color: tema.muted, lineHeight: 1.6 }}>
              Tu opinión quedó registrada. {nombreNegocio} la va a revisar para publicarla en su página.
            </p>
            <Link
              href={`/tienda/${slug}`}
              style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                padding: '12px 22px', borderRadius: 12,
                background: tema.primary, color: tema.onPrimary,
                fontWeight: 700, fontSize: 14.5, textDecoration: 'none',
              }}
            >
              Ver página de {nombreNegocio}
            </Link>
          </div>
        ) : (
          <>
            <h1 style={{ margin: 0, fontFamily: tema.fontHeading, fontSize: 26, fontWeight: 800, lineHeight: 1.15 }}>
              ¿Cómo fue tu experiencia con {nombreNegocio}?
            </h1>
            <p style={{ margin: '8px 0 22px', fontSize: 14.5, color: tema.muted, lineHeight: 1.55 }}>
              Te toma menos de un minuto y ayuda a otros viajeros a elegir con tranquilidad.
            </p>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }}
              />

              <div>
                <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: tema.muted, marginBottom: 8 }}>
                  Calificación
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      aria-label={`${n} estrellas`}
                      style={{
                        flex: 1, padding: '10px 0', borderRadius: 12,
                        background: n <= rating ? (tema.oscuro ? 'rgba(245,158,11,0.16)' : '#FEF3C7') : tema.surfaceSoft,
                        border: `1px solid ${n <= rating ? '#F59E0B' : tema.border}`,
                        color: '#F59E0B', cursor: 'pointer', display: 'inline-flex', justifyContent: 'center',
                      }}
                    >
                      <Star size={22} fill={n <= rating ? '#F59E0B' : 'none'} />
                    </button>
                  ))}
                </div>
              </div>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: tema.muted }}>Tu nombre *</span>
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  placeholder="Ej: Martín Rodríguez"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  style={{
                    width: '100%', padding: '11px 13px', borderRadius: 10,
                    background: tema.surfaceSoft, color: tema.text, border: `1px solid ${tema.border}`,
                    fontSize: 14.5, fontFamily: 'inherit',
                  }}
                />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: tema.muted }}>Ciudad / País</span>
                  <input
                    maxLength={80}
                    placeholder="Ej: Córdoba"
                    value={authorOrigin}
                    onChange={(e) => setAuthorOrigin(e.target.value)}
                    style={{
                      width: '100%', padding: '11px 13px', borderRadius: 10,
                      background: tema.surfaceSoft, color: tema.text, border: `1px solid ${tema.border}`,
                      fontSize: 14, fontFamily: 'inherit',
                    }}
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: tema.muted }}>Destino / Traslado</span>
                  {destinos.length > 0 ? (
                    <select
                      value={serviceName}
                      onChange={(e) => setServiceName(e.target.value)}
                      style={{
                        width: '100%', padding: '11px 10px', borderRadius: 10,
                        background: tema.surfaceSoft, color: tema.text, border: `1px solid ${tema.border}`,
                        fontSize: 14, fontFamily: 'inherit',
                      }}
                    >
                      <option value="">Opcional</option>
                      {destinos.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      maxLength={100}
                      placeholder="Ej: Cataratas"
                      value={serviceName}
                      onChange={(e) => setServiceName(e.target.value)}
                      style={{
                        width: '100%', padding: '11px 13px', borderRadius: 10,
                        background: tema.surfaceSoft, color: tema.text, border: `1px solid ${tema.border}`,
                        fontSize: 14, fontFamily: 'inherit',
                      }}
                    />
                  )}
                </label>
              </div>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: tema.muted }}>Tu comentario *</span>
                <textarea
                  required
                  rows={4}
                  minLength={10}
                  maxLength={800}
                  placeholder="Contanos qué te pareció el traslado, la puntualidad, el vehículo..."
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  style={{
                    width: '100%', padding: '11px 13px', borderRadius: 10,
                    background: tema.surfaceSoft, color: tema.text, border: `1px solid ${tema.border}`,
                    fontSize: 14.5, fontFamily: 'inherit', resize: 'vertical',
                  }}
                />
              </label>

              {error && <p style={{ margin: 0, fontSize: 13.5, color: '#DC2626', fontWeight: 600 }}>{error}</p>}

              <button
                type="submit"
                disabled={enviando}
                style={{
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  padding: '13px 20px', borderRadius: 12, border: 'none',
                  background: tema.primary, color: tema.onPrimary,
                  fontSize: 15, fontWeight: 700, cursor: enviando ? 'not-allowed' : 'pointer',
                  opacity: enviando ? 0.65 : 1,
                }}
              >
                <Send size={16} />
                <span>{enviando ? 'Enviando...' : 'Enviar mi testimonio'}</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
