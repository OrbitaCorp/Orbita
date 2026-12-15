// Panel Admin → Inicio exclusivo para el rubro Turismo.
// Cero métricas de e-commerce (sin facturación de carrito, sin stock bajo, sin
// pedidos pendientes). Foco total en compartir la página, cargar destinos con
// fotos, moderar testimonios y elegir plantilla.

import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import {
  Compass, ExternalLink, Copy, Check, Star, Palette, Plus, MessageSquareHeart, Sparkles,
} from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { adminPath, currentSlug } from '@/lib/tenant'
import {
  panelListProducts,
  panelListTestimonials,
  panelGetAppearance,
} from '@/lib/api'
import { obtenerPlantillaTurismo } from '../tipos'

const ROOT_DOMAIN = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? 'orbita.site'

export default function TurismoDashboard() {
  const router = useRouter()
  const { user } = useAuth()
  const business = user?.type === 'member' ? user.business : null
  const slug = currentSlug() ?? business?.subdomain ?? ''

  const [destinosPublicados, setDestinosPublicados] = useState(0)
  const [destinosTotal, setDestinosTotal] = useState(0)
  const [pendientes, setPendientes] = useState(0)
  const [aprobados, setAprobados] = useState(0)
  const [plantillaNombre, setPlantillaNombre] = useState('Selva Editorial')
  const [cargando, setCargando] = useState(true)
  const [copiadoSitio, setCopiadoSitio] = useState(false)
  const [copiadoOpinar, setCopiadoOpinar] = useState(false)

  useEffect(() => {
    let cancelado = false
    Promise.all([
      panelListProducts({ limit: 100 }).catch(() => ({ data: [], total: 0 })),
      panelListTestimonials().catch(() => ({ items: [], counts: { PENDING: 0, APPROVED: 0, HIDDEN: 0 } })),
      panelGetAppearance().catch(() => null),
    ])
      .then(([prods, tests, app]) => {
        if (cancelado) return
        setDestinosTotal(prods.total ?? prods.data.length)
        setDestinosPublicados(prods.data.filter((p) => p.status === 'PUBLISHED').length)
        setPendientes(tests.counts.PENDING)
        setAprobados(tests.counts.APPROVED)
        setPlantillaNombre(obtenerPlantillaTurismo(app?.homeTemplate).nombre)
      })
      .finally(() => { if (!cancelado) setCargando(false) })
    return () => { cancelado = true }
  }, [])

  const urlSitio = slug ? `https://${slug}.${ROOT_DOMAIN}` : ''
  const urlOpinar = slug ? `https://${slug}.${ROOT_DOMAIN}/opinar` : ''

  const copiar = async (texto: string, cual: 'sitio' | 'opinar') => {
    if (!texto) return
    try {
      await navigator.clipboard.writeText(texto)
      if (cual === 'sitio') { setCopiadoSitio(true); setTimeout(() => setCopiadoSitio(false), 2000) }
      else { setCopiadoOpinar(true); setTimeout(() => setCopiadoOpinar(false), 2000) }
    } catch { /* sin portapapeles */ }
  }

  const ir = (seccion: string, vista?: string) => {
    router.push({ pathname: adminPath(slug || business?.id || '', 'ventas', seccion), query: vista ? { vista } : undefined })
  }

  return (
    <div style={{ maxWidth: 1080, margin: '0 auto', padding: '8px 4px 36px', color: 'var(--color-text, #111827)' }}>
      {/* Encabezado y accesos del sitio */}
      <div
        style={{
          background: 'var(--color-surface, #ffffff)',
          border: '1px solid var(--color-border, #e5e7eb)',
          borderRadius: 16,
          padding: '24px 26px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 18,
          marginBottom: 22,
        }}
      >
        <div>
          <span
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '4px 10px', borderRadius: 999, fontSize: 12, fontWeight: 700,
              background: '#ECFDF5', color: '#047857', marginBottom: 8,
            }}
          >
            <Compass size={13} /> Panel de Turismo
          </span>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: 'var(--color-text, #111827)' }}>
            ¡Hola, {business?.name || 'tu página de Turismo'}!
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--color-muted, #6b7280)' }}>
            Administrá tus destinos con fotos, elegí tu plantilla y publicá testimonios de tus pasajeros.
          </p>
        </div>

        {urlSitio && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button
              type="button"
              onClick={() => copiar(urlSitio, 'sitio')}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7,
                padding: '10px 15px', borderRadius: 10,
                background: 'var(--color-surface-alt, #f3f4f6)',
                border: '1px solid var(--color-border, #e5e7eb)',
                color: 'var(--color-text, #111827)', fontSize: 13.5, fontWeight: 600, cursor: 'pointer',
              }}
            >
              {copiadoSitio ? <Check size={15} /> : <Copy size={15} />}
              {copiadoSitio ? 'Link copiado' : 'Copiar link'}
            </button>
            <a
              href={`/tienda/${slug}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7,
                padding: '10px 16px', borderRadius: 10,
                background: '#14532D', color: '#FFFFFF',
                fontSize: 13.5, fontWeight: 700, textDecoration: 'none',
              }}
            >
              <ExternalLink size={15} /> Ver mi página
            </a>
          </div>
        )}
      </div>

      {/* KPIs relevantes para Turismo */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14, marginBottom: 24 }}>
        <div style={{ background: 'var(--color-surface, #fff)', border: '1px solid var(--color-border, #e5e7eb)', borderRadius: 14, padding: 18 }}>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-muted, #6b7280)' }}>Destinos publicados</span>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>{cargando ? '—' : destinosPublicados}</div>
          <span style={{ fontSize: 12, color: 'var(--color-muted, #6b7280)' }}>{destinosTotal} en total</span>
        </div>

        <div
          onClick={() => ir('testimonios')}
          style={{
            background: pendientes > 0 ? '#FFFBEB' : 'var(--color-surface, #fff)',
            border: `1px solid ${pendientes > 0 ? '#F59E0B' : 'var(--color-border, #e5e7eb)'}`,
            borderRadius: 14, padding: 18, cursor: 'pointer',
          }}
        >
          <span style={{ fontSize: 12.5, fontWeight: 600, color: pendientes > 0 ? '#B45309' : 'var(--color-muted, #6b7280)' }}>
            Testimonios por aprobar
          </span>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6, color: pendientes > 0 ? '#92400E' : 'inherit' }}>
            {cargando ? '—' : pendientes}
          </div>
          <span style={{ fontSize: 12, color: pendientes > 0 ? '#B45309' : 'var(--color-muted, #6b7280)' }}>
            {pendientes > 0 ? 'Tocá para revisarlos y publicar' : 'Todo al día'}
          </span>
        </div>

        <div style={{ background: 'var(--color-surface, #fff)', border: '1px solid var(--color-border, #e5e7eb)', borderRadius: 14, padding: 18 }}>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-muted, #6b7280)' }}>Testimonios públicos</span>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 6 }}>{cargando ? '—' : aprobados}</div>
          <span style={{ fontSize: 12, color: 'var(--color-muted, #6b7280)' }}>Visibles en tu página</span>
        </div>

        <div
          onClick={() => ir('configuracion', 'apariencia')}
          style={{
            background: 'var(--color-surface, #fff)',
            border: '1px solid var(--color-border, #e5e7eb)',
            borderRadius: 14, padding: 18, cursor: 'pointer',
          }}
        >
          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-muted, #6b7280)' }}>Plantilla activa</span>
          <div style={{ fontSize: 18, fontWeight: 800, marginTop: 10 }}>{plantillaNombre}</div>
          <span style={{ fontSize: 12, color: '#0284C7', fontWeight: 600 }}>Cambiar entre 5 diseños →</span>
        </div>
      </div>

      {/* Accesos rápidos */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        <button
          type="button"
          onClick={() => ir('catalogo')}
          style={{
            textAlign: 'left', background: 'var(--color-surface, #fff)', color: 'var(--color-text, #111827)',
            border: '1px solid var(--color-border, #e5e7eb)', borderRadius: 14, padding: 20, cursor: 'pointer',
          }}
        >
          <span style={{ width: 38, height: 38, borderRadius: 10, background: '#ECFDF5', color: '#14532D', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
            <Plus size={20} />
          </span>
          <strong style={{ display: 'block', fontSize: 16, marginBottom: 4 }}>Cargar destinos y traslados</strong>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--color-muted, #6b7280)', lineHeight: 1.5 }}>
            Subí fotos de Cataratas, aeropuertos o excursiones, con precio estimado o consulta directa por WhatsApp.
          </p>
        </button>

        <button
          type="button"
          onClick={() => ir('configuracion', 'apariencia')}
          style={{
            textAlign: 'left', background: 'var(--color-surface, #fff)', color: 'var(--color-text, #111827)',
            border: '1px solid var(--color-border, #e5e7eb)', borderRadius: 14, padding: 20, cursor: 'pointer',
          }}
        >
          <span style={{ width: 38, height: 38, borderRadius: 10, background: '#EFF6FF', color: '#1D4ED8', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
            <Palette size={20} />
          </span>
          <strong style={{ display: 'block', fontSize: 16, marginBottom: 4 }}>Personalizar Mi Página (5 plantillas)</strong>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--color-muted, #6b7280)', lineHeight: 1.5 }}>
            Elegí tu diseño favorito, subí foto de portada y editá tu presentación “Sobre nosotros”.
          </p>
        </button>

        <div
          style={{
            background: 'var(--color-surface, #fff)',
            border: '1px solid var(--color-border, #e5e7eb)', borderRadius: 14, padding: 20,
          }}
        >
          <span style={{ width: 38, height: 38, borderRadius: 10, background: '#FEF3C7', color: '#B45309', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
            <MessageSquareHeart size={20} />
          </span>
          <strong style={{ display: 'block', fontSize: 16, marginBottom: 4 }}>Pedir testimonio a un pasajero</strong>
          <p style={{ margin: '0 0 12px', fontSize: 13.5, color: 'var(--color-muted, #6b7280)', lineHeight: 1.5 }}>
            Mandales este link por WhatsApp al terminar el viaje para que opinen sin registrarse.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={() => copiar(urlOpinar, 'opinar')}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '8px 12px', borderRadius: 8, border: '1px solid var(--color-border, #e5e7eb)',
                background: 'var(--color-surface-alt, #f3f4f6)', color: 'var(--color-text, #111827)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
              }}
            >
              {copiadoOpinar ? <Check size={14} /> : <Copy size={14} />}
              {copiadoOpinar ? 'Copiado' : 'Copiar link /opinar'}
            </button>
            <button
              type="button"
              onClick={() => ir('testimonios')}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '8px 12px', borderRadius: 8, border: 'none',
                background: '#14532D', color: '#FFFFFF', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
              }}
            >
              <Star size={14} /> Ver testimonios
            </button>
          </div>
        </div>
      </div>

      {/* Sugerencia de contacto */}
      <div
        style={{
          marginTop: 22, padding: '14px 18px', borderRadius: 12,
          background: '#F0F9FF', border: '1px solid #BAE6FD', color: '#0C4A6E',
          display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 13.5,
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={16} />
          <strong>Tip:</strong> Asegurate de tener tu número de WhatsApp cargado en <em>Configuración → Mi negocio y WhatsApp</em> para que todos los botones de consulta abran tu chat directo.
        </span>
        <button
          type="button"
          onClick={() => ir('configuracion')}
          style={{
            background: '#0284C7', color: '#FFFFFF', border: 'none', borderRadius: 8,
            padding: '7px 13px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
          }}
        >
          Revisar WhatsApp
        </button>
      </div>
    </div>
  )
}
