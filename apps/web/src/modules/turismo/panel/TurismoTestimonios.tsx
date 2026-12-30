// Panel Admin → Testimonios de pasajeros (Turismo y rubros sin órdenes).
// Permite moderar en 1 clic (Publicar / Ocultar / Eliminar), copiar o compartir
// por WhatsApp el enlace público `/opinar` y cargar testimonios manualmente.

import { Cargando } from '@/design-system/reservas/Cargando'
import { useEffect, useState } from 'react'
import { Check, Copy, Eye, EyeOff, MessageCircle, Plus, Star, Trash2, X } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { currentSlug } from '@/lib/tenant'
import {
  panelListTestimonials,
  panelCreateTestimonial,
  panelUpdateTestimonialStatus,
  panelDeleteTestimonial,
  type ApiTestimonial,
  type ApiTestimonialStatus,
} from '@/lib/api'

const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? 'orbita.site'

export default function TurismoTestimonios() {
  const { user } = useAuth()
  const business = user?.type === 'member' ? user.business : null
  const slug = currentSlug() ?? business?.subdomain ?? ''

  const [tab, setTab] = useState<ApiTestimonialStatus>('PENDING')
  const [items, setItems] = useState<ApiTestimonial[]>([])
  const [counts, setCounts] = useState({ PENDING: 0, APPROVED: 0, HIDDEN: 0 })
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)

  // Modal de carga manual
  const [modalManual, setModalManual] = useState(false)
  const [mNombre, setMNombre] = useState('')
  const [mOrigen, setMOrigen] = useState('')
  const [mServicio, setMServicio] = useState('')
  const [mRating, setMRating] = useState(5)
  const [mTexto, setMTexto] = useState('')
  const [guardando, setGuardando] = useState(false)

  const cargar = async (estado: ApiTestimonialStatus = tab) => {
    setCargando(true)
    setError(null)
    try {
      const res = await panelListTestimonials(estado)
      setItems(res.items)
      setCounts(res.counts)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos cargar los testimonios')
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    cargar(tab)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  const urlOpinar = slug ? `https://${slug}.${ROOT_DOMAIN}/opinar` : ''
  const urlWppPedir = urlOpinar
    ? `https://wa.me/?text=${encodeURIComponent(`¡Hola! Muchas gracias por viajar con ${business?.name || 'nosotros'}. Si tenés un minuto, ¿me dejás tu testimonio en nuestra página? ${urlOpinar}`)}`
    : ''

  const copiarLink = async () => {
    if (!urlOpinar) return
    try {
      await navigator.clipboard.writeText(urlOpinar)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch { /* sin portapapeles */ }
  }

  const cambiarEstado = async (id: string, status: ApiTestimonialStatus) => {
    try {
      await panelUpdateTestimonialStatus(id, status)
      await cargar(tab)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el estado')
    }
  }

  const borrar = async (id: string) => {
    if (!window.confirm('¿Seguro que querés eliminar este testimonio?')) return
    try {
      await panelDeleteTestimonial(id)
      await cargar(tab)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el testimonio')
    }
  }

  const crearManual = async (e: React.FormEvent) => {
    e.preventDefault()
    setGuardando(true)
    setError(null)
    try {
      await panelCreateTestimonial({
        authorName: mNombre,
        authorOrigin: mOrigen || undefined,
        serviceName: mServicio || undefined,
        rating: mRating,
        text: mTexto,
        status: 'APPROVED',
      })
      setModalManual(false)
      setMNombre('')
      setMOrigen('')
      setMServicio('')
      setMRating(5)
      setMTexto('')
      setTab('APPROVED')
      await cargar('APPROVED')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el testimonio')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div style={{ maxWidth: 1020, margin: '0 auto', padding: '8px 4px 40px', color: 'var(--color-text)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14, marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Testimonios de pasajeros</h1>
          <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-muted)' }}>
            Los comentarios que dejan tus pasajeros entran como pendientes para que vos decidas cuáles hacer públicos.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalManual(true)}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 7,
            padding: '10px 16px', borderRadius: 10, border: 'none',
            background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 13.5, fontWeight: 700, cursor: 'pointer',
          }}
        >
          <Plus size={16} /> Cargar testimonio manual
        </button>
      </div>

      {/* Tarjeta de link público /opinar */}
      {urlOpinar && (
        <div
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-card)',
            borderRadius: 14, padding: '16px 20px',
            display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14,
            marginBottom: 22,
          }}
        >
          <div>
            <strong style={{ display: 'block', fontSize: 14.5 }}>Link directo para pedir testimonios</strong>
            <span style={{ fontSize: 13, color: 'var(--color-muted)' }}>
              Mandalo por WhatsApp al pasajero cuando termina el viaje: <code style={{ fontWeight: 600, color: 'var(--color-text)' }}>{urlOpinar}</code>
            </span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              data-ayuda="turismo-copiar-opinar"
              onClick={copiarLink}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '9px 14px', borderRadius: 9, border: '1px solid var(--color-border)',
                background: 'var(--color-surface-alt)', color: 'var(--color-text)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
              }}
            >
              {copiado ? <Check size={15} /> : <Copy size={15} />}
              {copiado ? 'Copiado' : 'Copiar link'}
            </button>
            <a
              href={urlWppPedir}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '9px 14px', borderRadius: 9,
                background: '#16A34A', color: '#FFFFFF', fontSize: 13, fontWeight: 700, textDecoration: 'none',
              }}
            >
              <MessageCircle size={15} /> Compartir por WhatsApp
            </a>
          </div>
        </div>
      )}

      {/* Pestañas de moderación */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
        {([
          { id: 'PENDING', label: `Pendientes (${counts.PENDING})` },
          { id: 'APPROVED', label: `Publicados (${counts.APPROVED})` },
          { id: 'HIDDEN', label: `Ocultos (${counts.HIDDEN})` },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            style={{
              padding: '9px 16px', borderRadius: 999, fontSize: 13.5, fontWeight: 700, cursor: 'pointer',
              border: `1px solid ${tab === t.id ? 'var(--color-primary)' : 'var(--color-border)'}`,
              background: tab === t.id ? 'var(--color-primary)' : 'var(--color-surface)',
              color: tab === t.id ? 'var(--color-on-primary)' : 'var(--color-text)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--color-error-bg)', border: '1px solid var(--color-error)', color: 'var(--chip-error-fg)', fontSize: 13.5, marginBottom: 16 }}>
          {error}
        </div>
      )}

      {cargando ? (
        <Cargando forma="pagina" texto="Buscando tus testimonios" />
      ) : items.length === 0 ? (
        <div
          style={{
            background: 'var(--color-surface)', border: '1px dashed var(--color-border-strong)',
            boxShadow: 'var(--shadow-card)',
            borderRadius: 14, padding: '42px 24px', textAlign: 'center',
          }}
        >
          <p style={{ margin: 0, fontWeight: 700, fontSize: 15 }}>
            {tab === 'PENDING' ? 'No tenés testimonios pendientes por revisar' : tab === 'APPROVED' ? 'Todavía no publicaste testimonios' : 'No hay testimonios ocultos'}
          </p>
          <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--color-muted)' }}>
            Compartí tu link /opinar con tus pasajeros o cargá uno manualmente.
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
          {items.map((t) => (
            <div
              key={t.id}
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                boxShadow: 'var(--shadow-card)',
                borderRadius: 14, padding: 18, display: 'flex', flexDirection: 'column', gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ display: 'inline-flex', gap: 2, color: 'var(--color-warning)' }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} size={15} fill={n <= t.rating ? 'currentColor' : 'none'} />
                  ))}
                </span>
                <span style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                  {new Date(t.createdAt).toLocaleDateString('es-AR')}
                </span>
              </div>

              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, flex: 1 }}>“{t.text}”</p>

              <div style={{ fontSize: 13 }}>
                <strong>{t.authorName}</strong>
                {t.authorOrigin && <span style={{ color: 'var(--color-muted)' }}> · {t.authorOrigin}</span>}
                {t.serviceName && (
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--chip-primary-fg)', marginTop: 2 }}>
                    Destino: {t.serviceName}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8, paddingTop: 10, borderTop: '1px solid var(--color-border)' }}>
                {t.status !== 'APPROVED' && (
                  <button
                    type="button"
                    onClick={() => cambiarEstado(t.id, 'APPROVED')}
                    style={{
                      flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                      padding: '8px 10px', borderRadius: 8, border: 'none',
                      background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                    }}
                  >
                    <Eye size={14} /> Publicar
                  </button>
                )}
                {t.status !== 'HIDDEN' && (
                  <button
                    type="button"
                    onClick={() => cambiarEstado(t.id, 'HIDDEN')}
                    style={{
                      flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                      padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border)',
                      background: 'var(--color-surface-alt)', color: 'var(--color-text)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                    }}
                  >
                    <EyeOff size={14} /> Ocultar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => borrar(t.id)}
                  aria-label="Eliminar testimonio"
                  style={{
                    padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-error)',
                    background: 'var(--color-error-bg)', color: 'var(--chip-error-fg)', cursor: 'pointer',
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal carga manual */}
      {modalManual && (
        <div
          onClick={() => setModalManual(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(0,0,0,0.72)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: 480, background: 'var(--color-surface)', color: 'var(--color-text)', border: '1px solid var(--color-border)', borderRadius: 16, padding: 24,
              boxShadow: 'var(--shadow-card-hover)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>Cargar testimonio manual</h2>
              <button type="button" onClick={() => setModalManual(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text)' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={crearManual} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>Estrellas</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setMRating(n)}
                      style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-surface-alt)', cursor: 'pointer', color: 'var(--color-warning)' }}
                    >
                      <Star size={18} fill={n <= mRating ? 'currentColor' : 'none'} />
                    </button>
                  ))}
                </div>
              </div>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600 }}>
                Nombre del pasajero *
                <input required minLength={2} maxLength={80} value={mNombre} onChange={(e) => setMNombre(e.target.value)} placeholder="Ej: Carlos M." style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }} />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600 }}>
                  Origen (opcional)
                  <input maxLength={80} value={mOrigen} onChange={(e) => setMOrigen(e.target.value)} placeholder="Ej: Buenos Aires" style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600 }}>
                  Destino (opcional)
                  <input maxLength={100} value={mServicio} onChange={(e) => setMServicio(e.target.value)} placeholder="Ej: Cataratas" style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }} />
                </label>
              </div>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600 }}>
                Comentario *
                <textarea required rows={4} minLength={5} maxLength={800} value={mTexto} onChange={(e) => setMTexto(e.target.value)} placeholder="Pegá o escribí el testimonio del pasajero..." style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14, resize: 'vertical' }} />
              </label>

              <button
                type="submit"
                disabled={guardando}
                style={{
                  marginTop: 6, padding: '11px 16px', borderRadius: 10, border: 'none',
                  background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 14, fontWeight: 700, cursor: 'pointer',
                }}
              >
                {guardando ? 'Guardando...' : 'Guardar y publicar'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
