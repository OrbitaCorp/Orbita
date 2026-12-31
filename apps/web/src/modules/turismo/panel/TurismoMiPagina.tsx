// Panel Admin → Mi Página exclusivo para el rubro Turismo.
// Permite elegir entre las 10 plantillas visuales de Turismo (con vista previa
// en vivo), subir fotos de portada y de "Sobre nosotros", editar el cotizador
// rápido a WhatsApp y los 4 diferenciales del servicio.

import { Cargando } from '@/design-system/reservas/Cargando'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import { Check, Eye, Plus, Save, Trash2, Upload, Users, X } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { currentSlug, tenantUrl } from '@/lib/tenant'
import {
  panelGetAppearance,
  panelUpdateAppearance,
  panelSetTurismoTemplate,
  panelUploadStorefrontImage,
  type ApiAppearanceConfig,
} from '@/lib/api'
import {
  getStorefrontConfig,
  getStorefrontCategories,
  getStorefrontProducts,
  toProducto,
  type StorefrontConfigResponse,
  type StorefrontCategoryItem,
} from '@/lib/storefront/api'
import type { Producto } from '@/lib/storefront/types'
import {
  MAX_CHOFERES_TURISMO,
  PLANTILLAS_TURISMO,
  leerConfigTurismo,
  serializarConfigTurismo,
  type ChoferTurismo,
  type ConfigTurismo,
  type PlantillaTurismoId,
} from '../tipos'
import { TurismoHome } from '../storefront/TurismoHome'
import { CSS_MINIATURA, MiniaturaDiseno } from '../MiniaturaDiseno'
import { PaginaEnIdiomas, traducirLoNuevo } from './PaginaEnIdiomas'
import { avisarApariencia as avisarALaGuia } from '@/modules/ventas/panel/ayuda/avisosApariencia'

export default function TurismoMiPagina() {
  const { user } = useAuth()
  const business = user?.type === 'member' ? user.business : null
  const slug = currentSlug() ?? business?.subdomain ?? ''

  const [appearance, setAppearance] = useState<ApiAppearanceConfig | null>(null)
  const [plantillaActiva, setPlantillaActiva] = useState<PlantillaTurismoId>('turismo-selva')
  const [cfg, setCfg] = useState<ConfigTurismo>(() => leerConfigTurismo(null))
  const [cargando, setCargando] = useState(true)
  const [aplicando, setAplicando] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [subiendoHero, setSubiendoHero] = useState(false)
  const [subiendoSobre, setSubiendoSobre] = useState(false)
  const [subiendoChoferIdx, setSubiendoChoferIdx] = useState<number | null>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Vista previa en vivo de cualquiera de las 10 plantillas
  const [previewId, setPreviewId] = useState<PlantillaTurismoId | null>(null)
  const [previewData, setPreviewData] = useState<{
    config: StorefrontConfigResponse
    categorias: StorefrontCategoryItem[]
    destinos: Producto[]
  } | null>(null)

  useEffect(() => {
    let cancelado = false
    Promise.all([
      panelGetAppearance(),
      slug ? getStorefrontConfig(slug).catch(() => null) : Promise.resolve(null),
      slug ? getStorefrontCategories(slug).catch(() => []) : Promise.resolve([]),
      slug ? getStorefrontProducts(slug, { limit: 30 }).catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
    ])
      .then(([app, sfCfg, cats, prods]) => {
        if (cancelado) return
        setAppearance(app)
        const tpl = PLANTILLAS_TURISMO.find((p) => p.id === app.homeTemplate)?.id ?? 'turismo-selva'
        setPlantillaActiva(tpl)
        if (sfCfg) {
          setCfg(leerConfigTurismo(sfCfg))
          setPreviewData({
            config: sfCfg,
            categorias: cats,
            destinos: prods.data.map((p) => toProducto(p)),
          })
        } else {
          setCfg(
            leerConfigTurismo({
              business: {
                id: business?.id ?? '',
                name: business?.name ?? '',
                subdomain: slug,
                mode: 'SHOWCASE',
                industry: 'turismo',
                isActive: true,
                isPaused: false,
              },
              appearance: {
                storeName: app.storeName,
                tagline: app.tagline,
                logoUrl: app.logoUrl,
                faviconUrl: app.faviconUrl,
                colorPrimary: app.colorPrimary,
                colorSecondary: app.colorSecondary,
                colorAccent: app.colorAccent,
                colorBackground: app.colorBackground,
                colorMode: app.colorMode,
                fontFamily: app.fontFamily,
                fontFamilyBody: app.fontFamilyBody,
                fontScale: app.fontScale,
                headerLayout: app.headerLayout,
                gridLayout: app.gridLayout,
                categoryLayout: app.categoryLayout,
                categoryIds: app.categoryIds ?? [],
                cardRadius: null,
                homeTemplate: app.homeTemplate,
                homeTemplateData: app.homeTemplateData ?? null,
                heroSlides: app.heroSlides ?? [],
                headerLinks: app.headerLinks ?? [],
                showReviews: true,
                showNewBadge: false,
                showWhatsapp: true,
                showLowStock: false,
                showOfferBadge: false,
                showSearch: false,
                showCategoriesSection: true,
                showFooter: true,
                showSocialFooter: true,
                showAnnouncementBar: false,
                announcementScroll: false,
                showStatsBar: false,
                showParallaxBanner: false,
                showBrands: false,
                showVideo: false,
                showFeaturedSection: false,
                showNewArrivalsSection: false,
                showRecommendedSection: false,
                showBestSellersSection: false,
                shippingText: null,
                whatsappText: null,
                statsBar: [],
                parallaxImageUrl: null,
                parallaxTitle: null,
                parallaxSubtitle: null,
                parallaxCtaText: null,
                parallaxCtaLink: null,
                brandsTitle: null,
                brands: [],
                videoTitle: null,
                videoSubtitle: null,
                videoUrl: null,
                videoPosterUrl: null,
                videoLayout: null,
                videos: [],
                whatsappLayout: null,
              },
              contact: null,
              social: null,
              payment: null,
              shipping: null,
              branch: null,
            } as StorefrontConfigResponse),
          )
        }
      })
      .catch((err) => {
        if (!cancelado) setError(err instanceof Error ? err.message : 'No pudimos cargar la configuración')
      })
      .finally(() => { if (!cancelado) setCargando(false) })
    return () => { cancelado = true }
  }, [slug, business?.id, business?.name])

  const router = useRouter()
  const [conCambios, setConCambios] = useState(false)
  const avisarApariencia = (aviso: 'con-cambios' | 'guardada') => {
    setConCambios(aviso === 'con-cambios')
    avisarALaGuia(aviso)
  }
  useEffect(() => () => avisarALaGuia('sin-cambios'), [])

  // Cerrar la pestaña o tocar otra sección con algo sin guardar también avisa.
  useEffect(() => {
    if (!conCambios) return
    const alCerrar = (e: BeforeUnloadEvent) => e.preventDefault()
    const alCambiarDePantalla = (destino: string) => {
      if (destino === router.asPath || window.confirm('¿Salir sin guardar? Se pierden los cambios de tu página.')) return
      router.events.emit('routeChangeError')
      // Es la forma de frenar un cambio de pantalla en el router de páginas de Next: no hay otra.
      throw 'Cambio de pantalla cancelado: hay cambios sin guardar'
    }
    window.addEventListener('beforeunload', alCerrar)
    router.events.on('routeChangeStart', alCambiarDePantalla)
    return () => {
      window.removeEventListener('beforeunload', alCerrar)
      router.events.off('routeChangeStart', alCambiarDePantalla)
    }
  }, [conCambios, router])

  const actualizarCfg = (next: ConfigTurismo) => {
    setCfg(next)
    avisarApariencia('con-cambios')
  }

  const elegirPlantilla = async (id: PlantillaTurismoId) => {
    setAplicando(id)
    setError(null)
    setMensaje(null)
    try {
      const updated = await panelSetTurismoTemplate(id)
      setAppearance(updated)
      setPlantillaActiva(id)
      setMensaje(`Plantilla "${PLANTILLAS_TURISMO.find((p) => p.id === id)?.nombre}" aplicada.`)
      // Elegir el diseño se guarda solo; los textos que estaba escribiendo, no.
      avisarALaGuia('guardada')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la plantilla')
    } finally {
      setAplicando(null)
    }
  }

  const subirImagen = async (file: File, campo: 'heroImagen' | 'sobreImagen') => {
    if (campo === 'heroImagen') setSubiendoHero(true)
    else setSubiendoSobre(true)
    setError(null)
    try {
      const { url } = await panelUploadStorefrontImage(file, file.name)
      setCfg((prev) => ({ ...prev, [campo]: url }))
      avisarApariencia('con-cambios')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir la imagen')
    } finally {
      if (campo === 'heroImagen') setSubiendoHero(false)
      else setSubiendoSobre(false)
    }
  }

  const subirFotoChofer = async (file: File, idx: number) => {
    setSubiendoChoferIdx(idx)
    setError(null)
    try {
      const { url } = await panelUploadStorefrontImage(file, file.name)
      setCfg((prev) => {
        const next = [...prev.choferes]
        if (next[idx]) next[idx] = { ...next[idx], foto: url }
        return { ...prev, choferes: next }
      })
      avisarApariencia('con-cambios')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir la imagen')
    } finally {
      setSubiendoChoferIdx(null)
    }
  }

  const agregarChofer = () => {
    if (cfg.choferes.length >= MAX_CHOFERES_TURISMO) return
    const nuevo: ChoferTurismo = {
      id: `chofer-${Date.now()}`,
      nombre: '',
      vehiculo: '',
      descripcion: '',
      foto: '',
      whatsapp: '',
      idiomas: '',
    }
    actualizarCfg({ ...cfg, mostrarChoferes: true, choferes: [...cfg.choferes, nuevo] })
  }

  const guardarContenido = async (e: React.FormEvent) => {
    e.preventDefault()
    setGuardando(true)
    setError(null)
    setMensaje(null)
    try {
      // Sobre lo último guardado: los vehículos se cargan en otra pantalla y no hay que pisarlos.
      const guardado = (await panelGetAppearance()).homeTemplateData ?? {}
      const secciones = serializarConfigTurismo(guardado.secciones, cfg)
      const updated = await panelUpdateAppearance({
        homeTemplateData: {
          ...guardado,
          secciones,
        },
      })
      setAppearance(updated)
      traducirLoNuevo()
      if (previewData) {
        setPreviewData({
          ...previewData,
          config: {
            ...previewData.config,
            appearance: previewData.config.appearance
              ? {
                  ...previewData.config.appearance,
                  homeTemplate: plantillaActiva,
                  homeTemplateData: { ...(previewData.config.appearance.homeTemplateData ?? {}), secciones },
                }
              : null,
          },
        })
      }
      setMensaje('Cambios guardados y publicados en tu página.')
      avisarApariencia('guardada')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar los cambios')
    } finally {
      setGuardando(false)
    }
  }

  if (cargando) {
    return <Cargando forma="pagina" texto="Buscando tu diseño" />
  }

  return (
    <div style={{ maxWidth: 1080, margin: '0 auto', padding: '8px 4px 48px', color: 'var(--color-text)' }}>
      <div style={{ marginBottom: 22 }}>
        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>Mi Página</h1>
        <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--color-muted)' }}>
          Elegí una de las 10 plantillas y personalizá tu portada, historia y cotizador.
        </p>
      </div>

      {error && (
        <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--color-error-bg)', border: '1px solid var(--color-error)', color: 'var(--chip-error-fg)', fontSize: 13.5, marginBottom: 16 }}>
          {error}
        </div>
      )}
      {mensaje && (
        <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--color-success-bg)', border: '1px solid var(--color-success)', color: 'var(--chip-success-fg)', fontSize: 13.5, marginBottom: 16 }}>
          {mensaje}
        </div>
      )}

      {/* ─── Selector de las 10 plantillas ─── */}
      <section data-ayuda="turismo-plantillas" style={{ marginBottom: 28 }}>
        <style>{CSS_MINIATURA}</style>
        <h2 style={{ margin: '0 0 12px', fontSize: 17, fontWeight: 800 }}>1. Elegí tu plantilla (10 diseños incluidos)</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
          {PLANTILLAS_TURISMO.map((p) => {
            const activa = plantillaActiva === p.id
            return (
              <div
                key={p.id}
                style={{
                  background: 'var(--color-surface)',
                  border: `2px solid ${activa ? 'var(--color-primary)' : 'var(--color-border)'}`,
                  boxShadow: 'var(--shadow-card)',
                  borderRadius: 14, overflow: 'hidden', display: 'flex', flexDirection: 'column',
                }}
              >
                <div style={{ position: 'relative', aspectRatio: '16 / 10', borderBottom: '1px solid var(--color-border)' }}>
                  <MiniaturaDiseno p={p} />
                </div>

                <div style={{ padding: 14, display: 'flex', flexDirection: 'column', flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <strong style={{ fontSize: 15 }}>{p.nombre}</strong>
                    {activa && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: 'var(--color-success-bg)', color: 'var(--chip-success-fg)' }}>
                        <Check size={12} /> Activa
                      </span>
                    )}
                  </div>
                  <p style={{ margin: '5px 0 6px', fontSize: 12.5, color: 'var(--color-muted)', lineHeight: 1.45 }}>
                    {p.subtitulo}
                  </p>
                  <p style={{ margin: '0 0 12px', fontSize: 11.5, color: 'var(--color-primary)', fontWeight: 600 }}>
                    Ideal: {p.idealPara}
                  </p>

                  <div style={{ marginTop: 'auto', display: 'flex', gap: 8 }}>
                    {previewData && (
                      <button
                        type="button"
                        onClick={() => setPreviewId(p.id)}
                        style={{
                          flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5,
                          padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border)',
                          background: 'var(--color-surface-alt)', color: 'var(--color-text)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                        }}
                      >
                        <Eye size={14} /> Vista previa
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={activa || aplicando === p.id}
                      onClick={() => elegirPlantilla(p.id)}
                      style={{
                        flex: 1, padding: '8px 10px', borderRadius: 8, border: 'none',
                        background: activa ? 'var(--color-surface-alt)' : 'var(--color-primary)',
                        color: activa ? 'var(--color-muted)' : 'var(--color-on-primary)',
                        fontSize: 12.5, fontWeight: 700, cursor: activa ? 'default' : 'pointer',
                      }}
                    >
                      {activa ? 'En uso' : aplicando === p.id ? 'Aplicando...' : 'Usar esta'}
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <PaginaEnIdiomas pagina={slug ? tenantUrl(slug, '') : ''} />

      {/* ─── Editor de contenido de la página ─── */}
      <form onSubmit={guardarContenido} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Portada */}
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', boxShadow: 'var(--shadow-card)', borderRadius: 14, padding: 20 }}>
          <h2 style={{ margin: '0 0 14px', fontSize: 17, fontWeight: 800 }}>2. Portada principal (Hero)</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600 }}>
              Etiqueta superior
              <input value={cfg.heroEtiqueta} onChange={(e) => actualizarCfg({ ...cfg, heroEtiqueta: e.target.value })} maxLength={80} style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600 }}>
              Texto del botón principal
              <input value={cfg.heroCta} onChange={(e) => actualizarCfg({ ...cfg, heroCta: e.target.value })} maxLength={60} style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }} />
            </label>
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600, marginTop: 12 }}>
            Título grande de bienvenida
            <input value={cfg.heroTitulo} onChange={(e) => actualizarCfg({ ...cfg, heroTitulo: e.target.value })} maxLength={120} style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600, marginTop: 12 }}>
            Subtítulo descriptivo
            <textarea rows={2} value={cfg.heroSubtitulo} onChange={(e) => actualizarCfg({ ...cfg, heroSubtitulo: e.target.value })} maxLength={260} style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }} />
          </label>

          <div style={{ marginTop: 14, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
            {cfg.heroImagen && (
              <img src={cfg.heroImagen} alt="Portada" style={{ width: 130, height: 76, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--color-border)' }} />
            )}
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 14px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-surface-alt)', color: 'var(--color-text)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              <Upload size={15} />
              <span>{subiendoHero ? 'Subiendo foto...' : cfg.heroImagen ? 'Cambiar foto de portada' : 'Subir foto de portada'}</span>
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) subirImagen(f, 'heroImagen'); e.target.value = '' }}
              />
            </label>
          </div>
        </div>

        {/* Cotizador WhatsApp */}
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', boxShadow: 'var(--shadow-card)', borderRadius: 14, padding: 20 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: 17, fontWeight: 800 }}>3. Cotizador rápido por WhatsApp</h2>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600, cursor: 'pointer', marginBottom: 12 }}>
            <input
              type="checkbox"
              checked={cfg.mostrarCotizador}
              onChange={(e) => actualizarCfg({ ...cfg, mostrarCotizador: e.target.checked })}
            />
            Mostrar el formulario para pedir precio por WhatsApp
          </label>
          {cfg.mostrarCotizador && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600 }}>
              Título del cotizador
              <input value={cfg.cotizadorTitulo} onChange={(e) => actualizarCfg({ ...cfg, cotizadorTitulo: e.target.value })} maxLength={100} style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }} />
            </label>
          )}
        </div>

        {/* Sobre nosotros y diferenciales */}
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', boxShadow: 'var(--shadow-card)', borderRadius: 14, padding: 20 }}>
          <h2 style={{ margin: '0 0 14px', fontSize: 17, fontWeight: 800 }}>4. Sobre nosotros y diferenciales</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600 }}>
              Título de presentación
              <input value={cfg.sobreTitulo} onChange={(e) => actualizarCfg({ ...cfg, sobreTitulo: e.target.value })} maxLength={120} style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600 }}>
              Insignia de confianza
              <input value={cfg.experienciaBadge} onChange={(e) => actualizarCfg({ ...cfg, experienciaBadge: e.target.value })} maxLength={60} placeholder="Ej: +5 años en Puerto Iguazú" style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }} />
            </label>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600, marginTop: 12 }}>
            Tu historia / presentación (quién maneja, el vehículo, cómo trabajan)
            <textarea rows={3} value={cfg.sobreTexto} onChange={(e) => actualizarCfg({ ...cfg, sobreTexto: e.target.value })} maxLength={800} style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }} />
          </label>

          <div style={{ marginTop: 14, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
            {cfg.sobreImagen && (
              <img src={cfg.sobreImagen} alt="Sobre nosotros" style={{ width: 110, height: 76, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--color-border)' }} />
            )}
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 14px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-surface-alt)', color: 'var(--color-text)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              <Upload size={15} />
              <span>{subiendoSobre ? 'Subiendo foto...' : cfg.sobreImagen ? 'Cambiar foto del chofer / vehículo' : 'Subir foto del chofer o vehículo'}</span>
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) subirImagen(f, 'sobreImagen'); e.target.value = '' }}
              />
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginTop: 18 }}>
            {cfg.diferenciales.map((d, idx) => (
              <div key={idx} style={{ background: 'var(--color-surface-alt)', border: '1px solid var(--color-border)', borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input
                  value={d.titulo}
                  onChange={(e) => {
                    const next = [...cfg.diferenciales]
                    next[idx] = { ...next[idx], titulo: e.target.value }
                    actualizarCfg({ ...cfg, diferenciales: next })
                  }}
                  placeholder={`Diferencial ${idx + 1}`}
                  style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 13.5, fontWeight: 700 }}
                />
                <textarea
                  rows={2}
                  value={d.texto}
                  onChange={(e) => {
                    const next = [...cfg.diferenciales]
                    next[idx] = { ...next[idx], texto: e.target.value }
                    actualizarCfg({ ...cfg, diferenciales: next })
                  }}
                  style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 12.5, resize: 'none' }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Equipo de choferes (opcional) */}
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', boxShadow: 'var(--shadow-card)', borderRadius: 14, padding: 20 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Users size={18} /> 5. Equipo de choferes (opcional)
              </h2>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--color-muted)' }}>
                Activala solo si querés mostrar a tus choferes y vehículos en una sección aparte de tu página.
              </p>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 700, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={cfg.mostrarChoferes}
                onChange={(e) => actualizarCfg({ ...cfg, mostrarChoferes: e.target.checked })}
              />
              Mostrar sección en mi página
            </label>
          </div>

          {cfg.mostrarChoferes && (
            <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600 }}>
                  Título de la sección
                  <input
                    value={cfg.choferesTitulo}
                    onChange={(e) => actualizarCfg({ ...cfg, choferesTitulo: e.target.value })}
                    maxLength={100}
                    style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 13, fontWeight: 600 }}>
                  Subtítulo
                  <input
                    value={cfg.choferesSubtitulo}
                    onChange={(e) => actualizarCfg({ ...cfg, choferesSubtitulo: e.target.value })}
                    maxLength={200}
                    style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 14 }}
                  />
                </label>
              </div>

              {cfg.choferes.length === 0 ? (
                <div style={{ padding: 18, borderRadius: 12, border: '1px dashed var(--color-border-strong)', background: 'var(--color-surface-alt)', textAlign: 'center' }}>
                  <p style={{ margin: '0 0 10px', fontSize: 13.5, color: 'var(--color-muted)' }}>
                    Todavía no agregaste choferes. Sumá al menos uno para que la sección aparezca en tu página.
                  </p>
                  <button
                    type="button"
                    onClick={agregarChofer}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                      padding: '8px 14px', borderRadius: 9, border: '1px solid var(--color-border-strong)',
                      background: 'var(--color-surface)', color: 'var(--color-text)', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                    }}
                  >
                    <Plus size={15} /> Agregar primer chofer
                  </button>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 14 }}>
                  {cfg.choferes.map((ch, idx) => (
                    <div
                      key={ch.id}
                      style={{
                        background: 'var(--color-surface-alt)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 12,
                        padding: 14,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <strong style={{ fontSize: 13.5 }}>Chofer #{idx + 1}</strong>
                        <button
                          type="button"
                          onClick={() => actualizarCfg({ ...cfg, choferes: cfg.choferes.filter((_, j) => j !== idx) })}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: 4,
                            padding: '4px 8px', borderRadius: 7, border: '1px solid var(--color-border)',
                            background: 'var(--color-surface)', color: 'var(--color-muted)', fontSize: 12, cursor: 'pointer',
                          }}
                        >
                          <Trash2 size={13} /> Quitar
                        </button>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        {ch.foto && (
                          <img src={ch.foto} alt={ch.nombre || `Chofer ${idx + 1}`} style={{ width: 76, height: 58, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--color-border)' }} />
                        )}
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 8, border: '1px solid var(--color-border-strong)', background: 'var(--color-surface)', color: 'var(--color-text)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                          <Upload size={14} />
                          <span>{subiendoChoferIdx === idx ? 'Subiendo...' : ch.foto ? 'Cambiar foto' : 'Subir foto del chofer / auto'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: 'none' }}
                            onChange={(e) => { const f = e.target.files?.[0]; if (f) subirFotoChofer(f, idx); e.target.value = '' }}
                          />
                        </label>
                      </div>

                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, fontWeight: 600 }}>
                        Nombre o unidad
                        <input
                          value={ch.nombre}
                          placeholder="Ej: Chófer 01 — Damaris"
                          maxLength={80}
                          onChange={(e) => {
                            const next = [...cfg.choferes]
                            next[idx] = { ...next[idx], nombre: e.target.value }
                            actualizarCfg({ ...cfg, choferes: next })
                          }}
                          style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 13.5 }}
                        />
                      </label>

                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, fontWeight: 600 }}>
                        Vehículo
                        <input
                          value={ch.vehiculo}
                          placeholder="Ej: Chevrolet Spin blanco · A/C · 4 pasajeros"
                          maxLength={100}
                          onChange={(e) => {
                            const next = [...cfg.choferes]
                            next[idx] = { ...next[idx], vehiculo: e.target.value }
                            actualizarCfg({ ...cfg, choferes: next })
                          }}
                          style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 13.5 }}
                        />
                      </label>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600 }}>
                          Idiomas / Insignia (opc.)
                          <input
                            value={ch.idiomas}
                            placeholder="Ej: Esp / Port"
                            maxLength={50}
                            onChange={(e) => {
                              const next = [...cfg.choferes]
                              next[idx] = { ...next[idx], idiomas: e.target.value }
                              actualizarCfg({ ...cfg, choferes: next })
                            }}
                            style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 13 }}
                          />
                        </label>
                        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600 }}>
                          WhatsApp directo (opc.)
                          <input
                            value={ch.whatsapp}
                            placeholder="Si usa el general, dejá vacío"
                            maxLength={30}
                            onChange={(e) => {
                              const next = [...cfg.choferes]
                              next[idx] = { ...next[idx], whatsapp: e.target.value }
                              actualizarCfg({ ...cfg, choferes: next })
                            }}
                            style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 13 }}
                          />
                        </label>
                      </div>

                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, fontWeight: 600 }}>
                        Presentación breve
                        <textarea
                          rows={2}
                          value={ch.descripcion}
                          placeholder="Ej: Maneja hace 10 años y hace viajes al aeropuerto y a la frontera"
                          maxLength={280}
                          onChange={(e) => {
                            const next = [...cfg.choferes]
                            next[idx] = { ...next[idx], descripcion: e.target.value }
                            actualizarCfg({ ...cfg, choferes: next })
                          }}
                          style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 13, resize: 'vertical' }}
                        />
                      </label>
                    </div>
                  ))}
                </div>
              )}

              {cfg.choferes.length > 0 && cfg.choferes.length < MAX_CHOFERES_TURISMO && (
                <div>
                  <button
                    type="button"
                    onClick={agregarChofer}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                      padding: '8px 14px', borderRadius: 9, border: '1px solid var(--color-border-strong)',
                      background: 'var(--color-surface-alt)', color: 'var(--color-text)', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                    }}
                  >
                    <Plus size={15} /> Agregar otro chofer
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            disabled={guardando}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              padding: '12px 24px', borderRadius: 10, border: 'none',
              background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 14.5, fontWeight: 700, cursor: 'pointer',
            }}
          >
            <Save size={17} />
            <span>{guardando ? 'Guardando...' : 'Guardar cambios'}</span>
          </button>
        </div>
      </form>

      {/* Modal Vista Previa en Vivo */}
      {previewId && previewData && (
        <div
          onClick={() => setPreviewId(null)}
          style={{
            position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(15,23,42,0.75)',
            display: 'flex', flexDirection: 'column', padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 1240, width: '100%', margin: '0 auto', height: '94vh',
              background: 'var(--color-surface)', color: 'var(--color-text)', border: '1px solid var(--color-border)', borderRadius: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column',
            }}
          >
            <div style={{ padding: '12px 18px', borderBottom: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <strong>Vista previa:</strong>
                {PLANTILLAS_TURISMO.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreviewId(p.id)}
                    style={{
                      padding: '5px 11px', borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: 'pointer',
                      border: `1px solid ${previewId === p.id ? 'var(--color-primary)' : 'var(--color-border)'}`,
                      background: previewId === p.id ? 'var(--color-primary)' : 'var(--color-surface-alt)',
                      color: previewId === p.id ? 'var(--color-on-primary)' : 'var(--color-text)',
                    }}
                  >
                    {p.nombre}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  onClick={async () => { await elegirPlantilla(previewId); setPreviewId(null) }}
                  style={{
                    padding: '7px 14px', borderRadius: 8, border: 'none',
                    background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 12.5, fontWeight: 700, cursor: 'pointer',
                  }}
                >
                  Aplicar esta plantilla
                </button>
                <button type="button" onClick={() => setPreviewId(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: 'var(--color-text)' }}>
                  <X size={20} />
                </button>
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto' }}>
              <TurismoHome
                slug={slug}
                config={{
                  ...previewData.config,
                  appearance: previewData.config.appearance
                    ? {
                        ...previewData.config.appearance,
                        homeTemplate: previewId,
                        homeTemplateData: {
                          ...(previewData.config.appearance.homeTemplateData ?? {}),
                          secciones: serializarConfigTurismo(appearance?.homeTemplateData?.secciones, cfg),
                        },
                      }
                    : null,
                }}
                categorias={previewData.categorias}
                destinos={previewData.destinos}
                plantillaOverride={previewId}
                esPreview
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
