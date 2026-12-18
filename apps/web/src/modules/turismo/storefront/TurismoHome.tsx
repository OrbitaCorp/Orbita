// Portada pública del rubro Turismo (10 plantillas visuales: Selva, Ejecutivo,
// Postal, Ruta & Boutique, VIP Privado, Aventura & Río, Cordillera, Costa
// Tropical, City Tour y Ruta & Combi).
//
// Pensada específicamente para traslados, remises turísticos, excursiones y
// agencias: cero carrito, cero stock, cero envíos. Todo gira alrededor de
// mostrar destinos con fotos reales, precio estimado opcional o consulta directa
// por WhatsApp, cotizador rápido, confianza ("Sobre nosotros") y testimonios
// públicos de pasajeros.

import { useEffect, useMemo, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import {
  MapPin, Calendar, Users, MessageCircle, Star, Clock, ShieldCheck, Car,
  ChevronLeft, ChevronRight, X, Menu, ArrowRight, CheckCircle2, Compass,
  Phone, Camera, Send, Sparkles,
} from 'lucide-react'
import {
  getStorefrontTestimonials,
  createPublicTestimonial,
  getStorefrontProduct,
  type StorefrontConfigResponse,
  type StorefrontCategoryItem,
  type StorefrontProductDetail,
  type PublicTestimonial,
} from '@/lib/storefront/api'
import type { Producto } from '@/lib/storefront/types'
import {
  PLANTILLAS_TURISMO,
  DESTINOS_EJEMPLO_MISIONES,
  obtenerPlantillaTurismo,
  leerConfigTurismo,
  textoPrecioTurismo,
  urlWhatsappMensaje,
  mensajeWhatsappDestino,
  mensajeWhatsappCotizador,
  mensajeWhatsappChofer,
  type PlantillaTurismoDef,
  type PlantillaTurismoId,
} from '../tipos'

interface Props {
  slug: string
  config: StorefrontConfigResponse
  categorias: StorefrontCategoryItem[]
  destinos: Producto[]
  /** Permite previsualizar cualquiera de las plantillas desde el panel admin o vía ?plantilla=. */
  plantillaOverride?: string | null
  /** Oculta el botón flotante o desactiva navegación externa en preview embebido. */
  esPreview?: boolean
  /** Muestra una barra superior para alternar entre las plantillas desde un link compartido por WhatsApp. */
  previewLinkMode?: boolean
}

const ICONOS_DIF = [Clock, Compass, Car, ShieldCheck]

// Google Fonts de los títulos que no están en el <link> de siempre (Playfair Display y Plus Jakarta Sans), por plantilla.
const FUENTE_TITULOS: Partial<Record<string, string>> = {
  'turismo-aventura': 'Archivo:wght@600;700;800',
  'turismo-cordillera': 'Fraunces:wght@600;700;800',
  'turismo-tropical': 'Poppins:wght@600;700;800',
  'turismo-ciudad': 'Oswald:wght@500;600;700',
  'turismo-ruta': 'Rubik:wght@600;700;800',
}

export function TurismoHome({
  slug,
  config,
  categorias,
  destinos,
  plantillaOverride,
  esPreview = false,
  previewLinkMode = false,
}: Props) {
  const [plantillaSeleccionada, setPlantillaSeleccionada] = useState<string | null>(plantillaOverride ?? null)
  useEffect(() => { setPlantillaSeleccionada(plantillaOverride ?? null) }, [plantillaOverride])
  const plantillaId = plantillaSeleccionada ?? config.appearance?.homeTemplate
  const baseTema = obtenerPlantillaTurismo(plantillaId)
  // Si el dueño configuró su propio color primario en Mi Página, respetamos el
  // acento de marca solo cuando no choca con la legibilidad del tema oscuro.
  const tema: PlantillaTurismoDef = useMemo(() => {
    const customPrimary = config.appearance?.colorPrimary?.trim()
    if (!customPrimary || plantillaOverride) return baseTema
    if (baseTema.oscuro) return baseTema
    return { ...baseTema, primary: customPrimary }
  }, [baseTema, config.appearance?.colorPrimary, plantillaOverride])

  const cfg = useMemo(() => leerConfigTurismo(config), [config])
  const nombreNegocio = config.appearance?.storeName || config.business.name
  const logoUrl = config.appearance?.logoUrl
  const wppNumero = config.contact?.whatsapp ?? ''
  const ciudad = config.payment?.pickupAddress ?? ''
  const instagram = config.contact?.instagram ?? ''

  // Estado UI
  const [catActiva, setCatActiva] = useState<string>('todas')
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [destinoModal, setDestinoModal] = useState<Producto | null>(null)
  const [detalleModal, setDetalleModal] = useState<StorefrontProductDetail | null>(null)
  const [fotoModalIdx, setFotoModalIdx] = useState(0)

  // Cotizador rápido → WhatsApp
  const [cotOrigen, setCotOrigen] = useState('')
  const [cotDestino, setCotDestino] = useState('')
  const [cotFecha, setCotFecha] = useState('')
  const [cotPasajeros, setCotPasajeros] = useState('2 personas')

  // Testimonios públicos
  const [testimonios, setTestimonios] = useState<PublicTestimonial[]>([])
  const [avgRating, setAvgRating] = useState(0)
  const [totalTestimonios, setTotalTestimonios] = useState(0)
  const [modalOpinar, setModalOpinar] = useState(false)
  const [opNombre, setOpNombre] = useState('')
  const [opOrigen, setOpOrigen] = useState('')
  const [opServicio, setOpServicio] = useState('')
  const [opRating, setOpRating] = useState(5)
  const [opTexto, setOpTexto] = useState('')
  const [opWebsite, setOpWebsite] = useState('')
  const [opEnviando, setOpEnviando] = useState(false)
  const [opError, setOpError] = useState<string | null>(null)
  const [opEnviado, setOpEnviado] = useState(false)

  useEffect(() => {
    if (!slug) return
    let cancelado = false
    getStorefrontTestimonials(slug)
      .then((res) => {
        if (cancelado) return
        setTestimonios(res.items)
        setAvgRating(res.avgRating)
        setTotalTestimonios(res.total)
      })
      .catch(() => { /* sin testimonios todavía */ })
    return () => { cancelado = true }
  }, [slug])

  // En modo vista previa (?plantilla=... o preview del panel), si todavía no
  // cargó destinos propios mostramos 3 destinos de ejemplo de Misiones para que
  // vea exactamente cómo luce la plantilla terminada.
  const destinosEfectivos = useMemo(() => {
    if (destinos.length > 0) return destinos
    if (previewLinkMode || esPreview) return DESTINOS_EJEMPLO_MISIONES
    return destinos
  }, [destinos, previewLinkMode, esPreview])

  // Categorías con destinos activos
  const categoriasConDestinos = useMemo(() => {
    const presentes = new Set(destinosEfectivos.map((d) => d.cat).filter(Boolean))
    return categorias.filter((c) => presentes.has(c.slug) || presentes.has(c.name))
  }, [categorias, destinosEfectivos])

  const destinosFiltrados = useMemo(() => {
    if (catActiva === 'todas') return destinosEfectivos
    const catObj = categorias.find((c) => c.slug === catActiva)
    return destinosEfectivos.filter(
      (d) => d.cat === catActiva || (catObj && d.cat === catObj.name),
    )
  }, [destinosEfectivos, catActiva, categorias])

  // Foto de portada: la que subió la dueña → si no, la foto de Misiones de esta plantilla
  const heroBgImg = useMemo(() => {
    if (cfg.heroImagen) return cfg.heroImagen
    return tema.heroDefaultImg
  }, [cfg.heroImagen, tema.heroDefaultImg])

  const sobreImg = cfg.sobreImagen || tema.sobreDefaultImg
  const mostrarSeccionChoferes = cfg.mostrarChoferes && cfg.choferes.length > 0

  const urlWppGeneral = urlWhatsappMensaje(
    wppNumero,
    `¡Hola ${nombreNegocio}! Quiero consultar por un traslado / servicio.`,
  )

  const handleCotizar = (e: React.FormEvent) => {
    e.preventDefault()
    const dest = cotDestino.trim() || destinos[0]?.nombre || 'Traslado a medida'
    const msg = mensajeWhatsappCotizador({
      origen: cotOrigen,
      destino: dest,
      fecha: cotFecha,
      pasajeros: cotPasajeros,
    })
    const url = urlWhatsappMensaje(wppNumero, msg)
    if (url && !esPreview) window.open(url, '_blank', 'noopener,noreferrer')
  }

  const abrirDestino = (d: Producto) => {
    setDestinoModal(d)
    setDetalleModal(null)
    setFotoModalIdx(0)
    if (slug && !esPreview && !d.id.startsWith('demo-')) {
      getStorefrontProduct(slug, d.id)
        .then((det) => setDetalleModal(det))
        .catch(() => {})
    }
  }

  const fotosDelModal: string[] = useMemo(() => {
    if (!destinoModal) return []
    const deDetalle = detalleModal?.images?.map((i) => i.url) ?? []
    const deCard = [destinoModal.imgUrl, destinoModal.imgUrl2].filter((u): u is string => Boolean(u))
    return [...new Set([...deDetalle, ...deCard])]
  }, [destinoModal, detalleModal])

  const handleEnviarOpinion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (esPreview) return
    setOpError(null)
    setOpEnviando(true)
    try {
      await createPublicTestimonial(slug, {
        authorName: opNombre,
        authorOrigin: opOrigen || undefined,
        serviceName: opServicio || undefined,
        rating: opRating,
        text: opTexto,
        website: opWebsite || undefined,
      })
      setOpEnviado(true)
      setOpNombre('')
      setOpOrigen('')
      setOpServicio('')
      setOpTexto('')
      setOpRating(5)
    } catch (err) {
      setOpError(err instanceof Error ? err.message : 'No pudimos enviar tu testimonio. Intentá de nuevo.')
    } finally {
      setOpEnviando(false)
    }
  }

  const cotizadorForm = (compacto = false) => (
    <form
      onSubmit={handleCotizar}
      className={compacto ? 'tur-quote tur-quote--compact' : 'tur-quote'}
      style={{
        background: tema.surface,
        border: `1px solid ${tema.border}`,
        borderRadius: tema.radius,
        boxShadow: tema.oscuro
          ? '0 20px 50px rgba(0,0,0,0.45)'
          : '0 20px 50px rgba(15, 23, 42, 0.10)',
      }}
    >
      <div style={{ marginBottom: compacto ? 14 : 18 }}>
        <p style={{ margin: 0, fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: tema.accent }}>
          Respuesta rápida por WhatsApp
        </p>
        <h2 style={{ margin: '4px 0 0', fontSize: compacto ? 20 : 22, fontWeight: 700, fontFamily: tema.fontHeading, color: tema.text }}>
          {cfg.cotizadorTitulo}
        </h2>
      </div>

      <div className={compacto ? 'tur-quote-grid tur-quote-grid--2' : 'tur-quote-grid'}>
        <label className="tur-field">
          <span style={{ color: tema.muted }}><MapPin size={14} aria-hidden="true" /> Destino o servicio</span>
          {destinos.length > 0 ? (
            <select
              value={cotDestino}
              onChange={(e) => setCotDestino(e.target.value)}
              style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
            >
              <option value="">Elegí un destino...</option>
              {destinos.map((d) => (
                <option key={d.id} value={d.nombre}>{d.nombre}</option>
              ))}
              <option value="Traslado personalizado">Otro destino / A medida</option>
            </select>
          ) : (
            <input
              type="text"
              placeholder="Ej: Cataratas, Aeropuerto..."
              value={cotDestino}
              onChange={(e) => setCotDestino(e.target.value)}
              style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
            />
          )}
        </label>

        <label className="tur-field">
          <span style={{ color: tema.muted }}><Compass size={14} aria-hidden="true" /> Desde dónde salís</span>
          <input
            type="text"
            placeholder="Hotel, aeropuerto o ciudad"
            value={cotOrigen}
            onChange={(e) => setCotOrigen(e.target.value)}
            style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
          />
        </label>

        <label className="tur-field">
          <span style={{ color: tema.muted }}><Calendar size={14} aria-hidden="true" /> Fecha estimada</span>
          <input
            type="date"
            value={cotFecha}
            onChange={(e) => setCotFecha(e.target.value)}
            style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
          />
        </label>

        <label className="tur-field">
          <span style={{ color: tema.muted }}><Users size={14} aria-hidden="true" /> Pasajeros</span>
          <select
            value={cotPasajeros}
            onChange={(e) => setCotPasajeros(e.target.value)}
            style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
          >
            <option value="1 persona">1 persona</option>
            <option value="2 personas">2 personas</option>
            <option value="3 a 4 personas">3 a 4 personas</option>
            <option value="5 a 6 personas">5 a 6 personas</option>
            <option value="Grupo (7+ personas)">Grupo (7+ personas)</option>
          </select>
        </label>
      </div>

      <button
        type="submit"
        disabled={!wppNumero && !esPreview}
        className="tur-btn-primary"
        style={{
          marginTop: 16,
          width: '100%',
          background: tema.primary,
          color: tema.onPrimary,
          borderRadius: Math.max(10, tema.radius - 6),
        }}
      >
        <MessageCircle size={18} aria-hidden="true" />
        <span>Consultar disponibilidad por WhatsApp</span>
      </button>
    </form>
  )

  return (
    <div
      className="tur-root"
      style={{
        minHeight: '100vh',
        background: tema.bg,
        color: tema.text,
        fontFamily: tema.fontBody,
      }}
    >
      {!esPreview && (
        <Head>
          <title>{nombreNegocio} — Traslados y Turismo</title>
          <meta name="description" content={cfg.heroSubtitulo} />
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
          <link
            href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,500&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
            rel="stylesheet"
          />
        </Head>
      )}
      {/* La tipografía de los títulos de las plantillas de la segunda tanda: solo la de la plantilla que se está viendo
          (cargar las cinco juntas pesa de más). Va también en la vista previa del panel, que no pasa por el <Head> de arriba. */}
      {FUENTE_TITULOS[tema.id] && (
        <Head>
          <link key="tur-fuente-titulos" href={`https://fonts.googleapis.com/css2?family=${FUENTE_TITULOS[tema.id]}&display=swap`} rel="stylesheet" />
        </Head>
      )}

      <style>{`
        .tur-root * { box-sizing: border-box; }
        .tur-container { max-width: 1180px; margin: 0 auto; padding: 0 20px; }
        .tur-header { position: sticky; top: 0; z-index: 40; backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }
        .tur-nav-links { display: flex; align-items: center; gap: 28px; }
        .tur-nav-link { font-size: 14px; font-weight: 600; text-decoration: none; transition: opacity 180ms ease; cursor: pointer; }
        .tur-nav-link:hover { opacity: 0.72; }
        .tur-mobile-btn { display: none; background: transparent; border: none; padding: 8px; cursor: pointer; }
        .tur-btn-primary { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 13px 22px; font-size: 15px; font-weight: 700; border: none; cursor: pointer; text-decoration: none; transition: transform 180ms ease, opacity 180ms ease, box-shadow 180ms ease; }
        .tur-btn-primary:hover { opacity: 0.92; transform: translateY(-1px); }
        .tur-btn-primary:disabled { opacity: 0.55; cursor: not-allowed; transform: none; }
        .tur-btn-outline { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 12px 20px; font-size: 14px; font-weight: 600; background: transparent; cursor: pointer; text-decoration: none; transition: background 180ms ease, transform 180ms ease; }
        .tur-btn-outline:hover { transform: translateY(-1px); }
        .tur-quote { padding: 24px; }
        .tur-quote--compact { padding: 22px; }
        .tur-quote-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
        .tur-quote-grid--2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .tur-field { display: flex; flex-direction: column; gap: 6px; }
        .tur-field span { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; }
        .tur-field input, .tur-field select, .tur-field textarea { width: 100%; padding: 11px 12px; border-radius: 10px; border: 1px solid; font-size: 14px; font-family: inherit; outline: none; transition: border-color 150ms ease; }
        .tur-field input:focus, .tur-field select:focus, .tur-field textarea:focus { border-color: ${tema.accent}; }
        .tur-hero-split { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 36px; align-items: center; }
        .tur-grid-destinos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px; }
        .tur-grid-destinos--editorial { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px; }
        .tur-card { overflow: hidden; display: flex; flex-direction: column; transition: transform 220ms ease, box-shadow 220ms ease; cursor: pointer; }
        .tur-card:hover { transform: translateY(-4px); }
        .tur-card-img-wrap { position: relative; aspect-ratio: 16 / 11; overflow: hidden; }
        .tur-card-img { width: 100%; height: 100%; object-fit: cover; transition: transform 420ms ease; display: block; }
        .tur-card:hover .tur-card-img { transform: scale(1.04); }
        .tur-about-grid { display: grid; grid-template-columns: 1fr 1.1fr; gap: 44px; align-items: center; }
        .tur-choferes-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px; }
        .tur-choferes-grid--few { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 380px)); justify-content: center; gap: 24px; }
        .tur-dif-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-top: 24px; }
        .tur-test-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; }
        .tur-pill { padding: 8px 16px; border-radius: 999px; font-size: 13px; font-weight: 600; border: 1px solid; cursor: pointer; transition: all 160ms ease; white-space: nowrap; }
        .tur-modal-backdrop { position: fixed; inset: 0; z-index: 90; background: rgba(9, 13, 20, 0.72); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; padding: 16px; }
        .tur-modal { width: 100%; max-width: 760px; max-height: 92vh; overflow-y: auto; border-radius: 20px; position: relative; }
        .tur-fab-wpp { position: fixed; right: 20px; bottom: 20px; z-index: 60; width: 58px; height: 58px; border-radius: 999px; background: #16A34A; color: #FFFFFF; display: flex; align-items: center; justify-content: center; box-shadow: 0 12px 30px rgba(22, 163, 74, 0.40); text-decoration: none; transition: transform 180ms ease; cursor: pointer; }
        .tur-fab-wpp:hover { transform: scale(1.07); }
        @media (max-width: 960px) {
          .tur-hero-split { grid-template-columns: 1fr; }
          .tur-grid-destinos, .tur-grid-destinos--editorial, .tur-choferes-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .tur-quote-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .tur-about-grid { grid-template-columns: 1fr; gap: 28px; }
          .tur-test-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 640px) {
          .tur-nav-links { display: none; }
          .tur-mobile-btn { display: inline-flex; }
          .tur-grid-destinos, .tur-grid-destinos--editorial, .tur-choferes-grid, .tur-choferes-grid--few, .tur-test-grid, .tur-dif-grid, .tur-quote-grid, .tur-quote-grid--2 { grid-template-columns: 1fr; }
        }
        @media (prefers-reduced-motion: reduce) {
          .tur-card, .tur-card-img, .tur-btn-primary, .tur-fab-wpp { transition: none !important; transform: none !important; }
        }
      `}</style>

      {/* ─── Barra flotante de vista previa (?plantilla=...) para probar los diseños ─── */}
      {previewLinkMode && (
        <div
          style={{
            background: '#0F172A',
            color: '#FFFFFF',
            padding: '10px 16px',
            fontSize: 12.5,
          }}
        >
          {/* Con 10 diseños, en celular los botones van en una tira que se desliza (antes ocupaban cuatro renglones). */}
          <p style={{ margin: '0 0 8px', textAlign: 'center', lineHeight: 1.45 }}>
            <strong style={{ fontWeight: 600 }}>Vista previa: así se vería tu página con este diseño.</strong>{' '}
            <span style={{ opacity: 0.8 }}>No cambió nada. Para aplicarlo, contestale a Orbi por WhatsApp. Probá otros:</span>
          </p>
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', justifyContent: 'safe center', paddingBottom: 2, WebkitOverflowScrolling: 'touch' }}>
          {PLANTILLAS_TURISMO.map((p) => {
            const active = tema.id === p.id
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlantillaSeleccionada(p.id as PlantillaTurismoId)}
                style={{
                  padding: '5px 11px',
                  borderRadius: 999,
                  border: active ? '1px solid #38BDF8' : '1px solid rgba(255,255,255,0.22)',
                  background: active ? '#0284C7' : 'rgba(255,255,255,0.08)',
                  color: '#FFFFFF',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
              >
                {p.nombre}
              </button>
            )
          })}
          </div>
        </div>
      )}

      {/* ─── Header limpio de Turismo ─── */}
      <header
        className="tur-header"
        style={{
          background: tema.oscuro ? 'rgba(11, 15, 23, 0.88)' : 'rgba(255, 255, 255, 0.88)',
          borderBottom: `1px solid ${tema.border}`,
        }}
      >
        <div className="tur-container" style={{ height: 70, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <a
            href="#inicio"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 10, textDecoration: 'none', color: tema.text }}
          >
            {logoUrl ? (
              <img src={logoUrl} alt={nombreNegocio} style={{ height: 38, width: 38, borderRadius: 10, objectFit: 'cover' }} />
            ) : (
              <span
                style={{
                  width: 36, height: 36, borderRadius: 10,
                  background: tema.primary, color: tema.onPrimary,
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 15,
                }}
              >
                {nombreNegocio.slice(0, 2).toUpperCase()}
              </span>
            )}
            <span style={{ fontWeight: 800, fontSize: 17, fontFamily: tema.fontHeading, letterSpacing: '-0.01em' }}>
              {nombreNegocio}
            </span>
          </a>

          <nav className="tur-nav-links" aria-label="Navegación principal">
            <a href="#destinos" className="tur-nav-link" style={{ color: tema.text }}>Destinos</a>
            {mostrarSeccionChoferes && (
              <a href="#choferes" className="tur-nav-link" style={{ color: tema.text }}>Choferes</a>
            )}
            <a href="#sobre-nosotros" className="tur-nav-link" style={{ color: tema.text }}>Nosotros</a>
            <a href="#testimonios" className="tur-nav-link" style={{ color: tema.text }}>Testimonios</a>
            {urlWppGeneral && (
              <a
                href={esPreview ? undefined : urlWppGeneral}
                target="_blank"
                rel="noopener noreferrer"
                className="tur-btn-primary"
                style={{
                  padding: '9px 16px',
                  fontSize: 13,
                  background: tema.primary,
                  color: tema.onPrimary,
                  borderRadius: 999,
                }}
              >
                <MessageCircle size={15} aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            )}
          </nav>

          <button
            type="button"
            className="tur-mobile-btn"
            aria-label="Abrir menú"
            onClick={() => setMenuAbierto((v) => !v)}
            style={{ color: tema.text }}
          >
            {menuAbierto ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>

        {menuAbierto && (
          <div style={{ background: tema.surface, borderTop: `1px solid ${tema.border}`, padding: '14px 20px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <a href="#destinos" onClick={() => setMenuAbierto(false)} style={{ color: tema.text, fontWeight: 600, textDecoration: 'none', padding: '6px 0' }}>Destinos</a>
            {mostrarSeccionChoferes && (
              <a href="#choferes" onClick={() => setMenuAbierto(false)} style={{ color: tema.text, fontWeight: 600, textDecoration: 'none', padding: '6px 0' }}>Choferes</a>
            )}
            <a href="#sobre-nosotros" onClick={() => setMenuAbierto(false)} style={{ color: tema.text, fontWeight: 600, textDecoration: 'none', padding: '6px 0' }}>Sobre nosotros</a>
            <a href="#testimonios" onClick={() => setMenuAbierto(false)} style={{ color: tema.text, fontWeight: 600, textDecoration: 'none', padding: '6px 0' }}>Testimonios</a>
            {urlWppGeneral && (
              <a
                href={esPreview ? undefined : urlWppGeneral}
                target="_blank"
                rel="noopener noreferrer"
                className="tur-btn-primary"
                style={{ background: tema.primary, color: tema.onPrimary, borderRadius: 10 }}
              >
                <MessageCircle size={16} /> Consultar por WhatsApp
              </a>
            )}
          </div>
        )}
      </header>

      {/* ─── Hero adaptado a cada una de las plantillas ─── */}
      <section
        id="inicio"
        style={{
          position: 'relative',
          overflow: 'hidden',
          background: heroBgImg
            ? `${tema.heroOverlay}, url(${heroBgImg}) center / cover no-repeat`
            : tema.heroOverlay,
          color: '#FFFFFF',
          padding:
            tema.heroLayout === 'fullbleed'
              ? '110px 0 120px'
              : tema.heroLayout === 'split'
                ? '64px 0 72px'
                : '84px 0 96px',
        }}
      >
        <div className="tur-container">
          {tema.heroLayout === 'split' ? (
            /* Plantilla Ejecutivo: texto a la izquierda + cotizador inmediato a la derecha */
            <div className="tur-hero-split">
              <div>
                <span
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                    padding: '6px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700,
                    background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.25)',
                    marginBottom: 18,
                  }}
                >
                  <Sparkles size={13} aria-hidden="true" />
                  {cfg.heroEtiqueta}
                </span>
                <h1
                  style={{
                    margin: 0,
                    fontFamily: tema.fontHeading,
                    fontSize: 'clamp(32px, 4.4vw, 52px)',
                    lineHeight: 1.08,
                    fontWeight: 800,
                    letterSpacing: '-0.02em',
                  }}
                >
                  {cfg.heroTitulo}
                </h1>
                <p style={{ margin: '18px 0 28px', fontSize: 17, lineHeight: 1.6, color: 'rgba(255,255,255,0.88)', maxWidth: 540 }}>
                  {cfg.heroSubtitulo}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                  <a
                    href="#destinos"
                    className="tur-btn-outline"
                    style={{ border: '1px solid rgba(255,255,255,0.45)', color: '#FFFFFF', borderRadius: 12 }}
                  >
                    Ver destinos <ArrowRight size={16} />
                  </a>
                  {ciudad && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, color: 'rgba(255,255,255,0.85)', padding: '0 6px' }}>
                      <MapPin size={15} /> {ciudad}
                    </span>
                  )}
                </div>
              </div>
              {cfg.mostrarCotizador && <div>{cotizadorForm(true)}</div>}
            </div>
          ) : (
            /* Selva Editorial, Postal Inmersiva, Ruta & Boutique y VIP Privado */
            <div style={{ maxWidth: tema.heroLayout === 'fullbleed' ? 760 : 680, margin: tema.heroLayout === 'fullbleed' ? '0 auto' : 0, textAlign: tema.heroLayout === 'fullbleed' ? 'center' : 'left' }}>
              <span
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '6px 14px', borderRadius: 999, fontSize: 12, fontWeight: 700,
                  letterSpacing: '0.05em', textTransform: 'uppercase',
                  background: tema.oscuro ? 'rgba(245, 158, 11, 0.16)' : 'rgba(255,255,255,0.16)',
                  border: tema.oscuro ? '1px solid rgba(245, 158, 11, 0.45)' : '1px solid rgba(255,255,255,0.28)',
                  color: tema.oscuro ? '#FCD34D' : '#FFFFFF',
                  marginBottom: 18,
                }}
              >
                <Compass size={13} aria-hidden="true" />
                {cfg.heroEtiqueta}
              </span>
              <h1
                style={{
                  margin: 0,
                  fontFamily: tema.fontHeading,
                  fontSize: 'clamp(34px, 5vw, 58px)',
                  lineHeight: 1.08,
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                }}
              >
                {cfg.heroTitulo}
              </h1>
              <p
                style={{
                  margin: '18px 0 30px',
                  fontSize: 18,
                  lineHeight: 1.6,
                  color: 'rgba(255,255,255,0.9)',
                  maxWidth: 600,
                  marginLeft: tema.heroLayout === 'fullbleed' ? 'auto' : 0,
                  marginRight: tema.heroLayout === 'fullbleed' ? 'auto' : 0,
                }}
              >
                {cfg.heroSubtitulo}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: tema.heroLayout === 'fullbleed' ? 'center' : 'flex-start' }}>
                {urlWppGeneral && (
                  <a
                    href={esPreview ? undefined : urlWppGeneral}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tur-btn-primary"
                    style={{
                      background: tema.oscuro ? tema.accent : '#FFFFFF',
                      color: tema.oscuro ? '#0B0F17' : tema.primary,
                      borderRadius: tema.heroLayout === 'boutique' ? 999 : 12,
                    }}
                  >
                    <MessageCircle size={18} aria-hidden="true" />
                    <span>{cfg.heroCta}</span>
                  </a>
                )}
                <a
                  href="#destinos"
                  className="tur-btn-outline"
                  style={{
                    border: '1px solid rgba(255,255,255,0.42)',
                    color: '#FFFFFF',
                    borderRadius: tema.heroLayout === 'boutique' ? 999 : 12,
                  }}
                >
                  Explorar destinos <ArrowRight size={16} aria-hidden="true" />
                </a>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ─── Cotizador flotante bajo el Hero (para las 4 plantillas no-split) ─── */}
      {cfg.mostrarCotizador && tema.heroLayout !== 'split' && (
        <section style={{ marginTop: -38, position: 'relative', zIndex: 10 }}>
          <div className="tur-container">{cotizadorForm(false)}</div>
        </section>
      )}

      {/* ─── Destinos y Servicios ─── */}
      <section id="destinos" style={{ padding: '72px 0 64px' }}>
        <div className="tur-container">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 20, marginBottom: 32 }}>
            <div>
              <p style={{ margin: 0, fontSize: 12, fontWeight: 700, letterSpacing: '0.09em', textTransform: 'uppercase', color: tema.accent }}>
                Destinos y traslados
              </p>
              <h2 style={{ margin: '6px 0 0', fontFamily: tema.fontHeading, fontSize: 'clamp(26px, 3.2vw, 38px)', fontWeight: 800, letterSpacing: '-0.02em' }}>
                A dónde te llevamos
              </h2>
            </div>

            {categoriasConDestinos.length > 1 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }} role="tablist" aria-label="Filtrar destinos por zona">
                <button
                  type="button"
                  role="tab"
                  aria-selected={catActiva === 'todas'}
                  onClick={() => setCatActiva('todas')}
                  className="tur-pill"
                  style={{
                    background: catActiva === 'todas' ? tema.primary : tema.surface,
                    color: catActiva === 'todas' ? tema.onPrimary : tema.text,
                    borderColor: catActiva === 'todas' ? tema.primary : tema.border,
                  }}
                >
                  Todos ({destinos.length})
                </button>
                {categoriasConDestinos.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={catActiva === cat.slug}
                    onClick={() => setCatActiva(cat.slug)}
                    className="tur-pill"
                    style={{
                      background: catActiva === cat.slug ? tema.primary : tema.surface,
                      color: catActiva === cat.slug ? tema.onPrimary : tema.text,
                      borderColor: catActiva === cat.slug ? tema.primary : tema.border,
                    }}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {destinosFiltrados.length === 0 ? (
            <div
              style={{
                background: tema.surface,
                border: `1px dashed ${tema.border}`,
                borderRadius: tema.radius,
                padding: '48px 24px',
                textAlign: 'center',
              }}
            >
              <Compass size={32} style={{ color: tema.muted, marginBottom: 10 }} />
              <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Todavía no hay destinos publicados</p>
              <p style={{ margin: '6px 0 0', fontSize: 14, color: tema.muted }}>
                Cargá tus traslados y excursiones desde el panel para mostrarlos acá con sus fotos.
              </p>
            </div>
          ) : (
            <div className={tema.cardLayout === 'editorial' ? 'tur-grid-destinos--editorial' : 'tur-grid-destinos'}>
              {destinosFiltrados.map((d) => {
                const precioInfo = textoPrecioTurismo(d.precio)
                const wppDestino = urlWhatsappMensaje(wppNumero, mensajeWhatsappDestino(d.nombre, d.precio))
                const fotoPrincipal = d.imgUrl ?? null
                const cantFotos = (d.imgUrl ? 1 : 0) + (d.imgUrl2 ? 1 : 0)

                if (tema.cardLayout === 'postal') {
                  /* Plantilla Postal Inmersiva: foto protagonista con texto superpuesto elegante */
                  return (
                    <article
                      key={d.id}
                      className="tur-card"
                      onClick={() => abrirDestino(d)}
                      style={{
                        position: 'relative',
                        borderRadius: tema.radius,
                        minHeight: 360,
                        background: fotoPrincipal
                          ? `url(${fotoPrincipal}) center / cover no-repeat`
                          : `linear-gradient(135deg, ${tema.primary}, ${tema.accent})`,
                        boxShadow: '0 14px 36px rgba(15,23,42,0.12)',
                      }}
                    >
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          background: 'linear-gradient(180deg, rgba(12,12,14,0.08) 0%, rgba(12,12,14,0.45) 55%, rgba(12,12,14,0.90) 100%)',
                        }}
                      />
                      <div style={{ position: 'relative', zIndex: 1, marginTop: 'auto', padding: 22, color: '#FFFFFF' }}>
                        {d.cat && (
                          <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: 'rgba(255,255,255,0.18)', backdropFilter: 'blur(6px)', marginBottom: 10 }}>
                            {d.cat}
                          </span>
                        )}
                        <h3 style={{ margin: '0 0 12px', fontFamily: tema.fontHeading, fontSize: 22, fontWeight: 700, lineHeight: 1.2 }}>
                          {d.nombre}
                        </h3>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.20)' }}>
                          <span style={{ fontSize: 14, fontWeight: 700, color: precioInfo.tienePrecio ? '#FDE68A' : '#FFFFFF' }}>
                            {precioInfo.etiqueta}
                          </span>
                          {wppDestino && (
                            <a
                              href={esPreview ? undefined : wppDestino}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                display: 'inline-flex', alignItems: 'center', gap: 6,
                                padding: '8px 14px', borderRadius: 999,
                                background: '#FFFFFF', color: '#18181B',
                                fontSize: 12.5, fontWeight: 700, textDecoration: 'none',
                              }}
                            >
                              <MessageCircle size={14} /> Consultar
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  )
                }

                /* Tarjeta estándar curada (Selva, Ejecutivo, Ruta & Boutique, VIP Oscuro) */
                return (
                  <article
                    key={d.id}
                    className="tur-card"
                    onClick={() => abrirDestino(d)}
                    style={{
                      background: tema.surface,
                      border: `1px solid ${tema.border}`,
                      borderRadius: tema.radius,
                      boxShadow: tema.oscuro
                        ? '0 10px 30px rgba(0,0,0,0.30)'
                        : '0 6px 24px rgba(15, 23, 42, 0.05)',
                    }}
                  >
                    <div className="tur-card-img-wrap" style={{ background: tema.surfaceSoft }}>
                      {fotoPrincipal ? (
                        <img src={fotoPrincipal} alt={d.nombre} loading="lazy" className="tur-card-img" />
                      ) : (
                        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: tema.muted }}>
                          <MapPin size={32} />
                        </div>
                      )}
                      {d.cat && (
                        <span
                          style={{
                            position: 'absolute', top: 12, left: 12,
                            padding: '5px 11px', borderRadius: 999,
                            fontSize: 11.5, fontWeight: 700,
                            background: tema.oscuro ? 'rgba(11, 15, 23, 0.82)' : 'rgba(255, 255, 255, 0.92)',
                            color: tema.text,
                            backdropFilter: 'blur(6px)',
                          }}
                        >
                          {d.cat}
                        </span>
                      )}
                      {cantFotos > 1 && (
                        <span
                          style={{
                            position: 'absolute', bottom: 10, right: 10,
                            padding: '3px 9px', borderRadius: 999,
                            fontSize: 11, fontWeight: 600,
                            background: 'rgba(0,0,0,0.62)', color: '#FFFFFF',
                          }}
                        >
                          +{cantFotos} fotos
                        </span>
                      )}
                    </div>

                    <div style={{ padding: 20, display: 'flex', flexDirection: 'column', flex: 1 }}>
                      <h3 style={{ margin: 0, fontFamily: tema.fontHeading, fontSize: 19, fontWeight: 700, lineHeight: 1.25 }}>
                        {d.nombre}
                      </h3>
                      <p style={{ margin: '6px 0 0', fontSize: 13.5, color: tema.muted }}>
                        Tocá para ver fotos y detalles del recorrido
                      </p>

                      <div
                        style={{
                          marginTop: 'auto',
                          paddingTop: 16,
                          marginBottom: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          borderTop: `1px solid ${tema.border}`,
                          marginBlockStart: 16,
                        }}
                      >
                        <div>
                          <span style={{ display: 'block', fontSize: 11, color: tema.muted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            {precioInfo.tienePrecio ? 'Precio estimado' : 'Tarifa'}
                          </span>
                          <span style={{ fontSize: 15, fontWeight: 800, color: precioInfo.tienePrecio ? tema.primary : tema.accent }}>
                            {precioInfo.etiqueta}
                          </span>
                        </div>

                        {wppDestino && (
                          <a
                            href={esPreview ? undefined : wppDestino}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="tur-btn-primary"
                            style={{
                              padding: '9px 14px',
                              fontSize: 13,
                              background: tema.primary,
                              color: tema.onPrimary,
                              borderRadius: tema.cardLayout === 'boutique' ? 999 : 10,
                            }}
                          >
                            <MessageCircle size={15} aria-hidden="true" />
                            <span>Consultar</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {/* ─── Equipo de choferes (sección opcional) ─── */}
      {mostrarSeccionChoferes && (
        <section id="choferes" style={{ padding: '68px 0 76px', background: tema.bg }}>
          <div className="tur-container">
            <div style={{ maxWidth: 680, margin: '0 auto 36px', textAlign: 'center' }}>
              <p style={{ margin: 0, fontSize: 12, fontWeight: 700, letterSpacing: '0.09em', textTransform: 'uppercase', color: tema.accent }}>
                Equipo y vehículos
              </p>
              <h2 style={{ margin: '6px 0 0', fontFamily: tema.fontHeading, fontSize: 'clamp(26px, 3.2vw, 38px)', fontWeight: 800, lineHeight: 1.15 }}>
                {cfg.choferesTitulo}
              </h2>
              {cfg.choferesSubtitulo && (
                <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.6, color: tema.muted }}>
                  {cfg.choferesSubtitulo}
                </p>
              )}
            </div>

            <div className={cfg.choferes.length < 3 ? 'tur-choferes-grid--few' : 'tur-choferes-grid'}>
              {cfg.choferes.map((ch) => {
                const wppChofer = urlWhatsappMensaje(
                  ch.whatsapp || wppNumero,
                  mensajeWhatsappChofer(ch.nombre || nombreNegocio, ch.vehiculo),
                )
                return (
                  <article
                    key={ch.id}
                    style={{
                      background: tema.surface,
                      border: `1px solid ${tema.border}`,
                      borderRadius: tema.radius,
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                      boxShadow: tema.oscuro
                        ? '0 14px 36px rgba(0,0,0,0.34)'
                        : '0 8px 28px rgba(15, 23, 42, 0.06)',
                    }}
                  >
                    <div style={{ position: 'relative', aspectRatio: '4 / 3', overflow: 'hidden', background: tema.surfaceSoft }}>
                      {ch.foto ? (
                        <img
                          src={ch.foto}
                          alt={ch.nombre || 'Chofer'}
                          loading="lazy"
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      ) : (
                        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: tema.muted }}>
                          <Car size={44} />
                        </div>
                      )}
                      <span
                        style={{
                          position: 'absolute', top: 12, left: 12,
                          padding: '5px 11px', borderRadius: 999,
                          fontSize: 11.5, fontWeight: 700,
                          background: tema.oscuro ? 'rgba(11, 15, 23, 0.84)' : 'rgba(255, 255, 255, 0.94)',
                          color: tema.text,
                          display: 'inline-flex', alignItems: 'center', gap: 5,
                          backdropFilter: 'blur(6px)',
                        }}
                      >
                        <ShieldCheck size={13} style={{ color: tema.accent }} aria-hidden="true" />
                        <span>{ch.idiomas || 'Chofer habilitado'}</span>
                      </span>
                    </div>

                    <div style={{ padding: 20, display: 'flex', flexDirection: 'column', flex: 1 }}>
                      <h3 style={{ margin: 0, fontFamily: tema.fontHeading, fontSize: 20, fontWeight: 700, lineHeight: 1.25 }}>
                        {ch.nombre}
                      </h3>

                      {ch.vehiculo && (
                        <div
                          style={{
                            marginTop: 10,
                            padding: '7px 11px',
                            borderRadius: 10,
                            background: tema.surfaceSoft,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 7,
                            fontSize: 13,
                            fontWeight: 600,
                            color: tema.text,
                          }}
                        >
                          <Car size={15} style={{ color: tema.primary, flexShrink: 0 }} aria-hidden="true" />
                          <span>{ch.vehiculo}</span>
                        </div>
                      )}

                      {ch.descripcion && (
                        <p style={{ margin: '12px 0 0', fontSize: 13.5, lineHeight: 1.58, color: tema.muted }}>
                          {ch.descripcion}
                        </p>
                      )}

                      {wppChofer && (
                        <div style={{ marginTop: 'auto', paddingTop: 16 }}>
                          <a
                            href={esPreview ? undefined : wppChofer}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tur-btn-primary"
                            style={{
                              width: '100%',
                              padding: '10px 16px',
                              fontSize: 13.5,
                              background: tema.primary,
                              color: tema.onPrimary,
                              borderRadius: tema.cardLayout === 'boutique' ? 999 : 10,
                            }}
                          >
                            <MessageCircle size={15} aria-hidden="true" />
                            <span>Consultar disponibilidad</span>
                          </a>
                        </div>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        </section>
      )}

      {/* ─── Sobre nosotros y diferenciales ─── */}
      <section
        id="sobre-nosotros"
        style={{
          padding: '72px 0',
          background: tema.surfaceSoft,
          borderTop: `1px solid ${tema.border}`,
          borderBottom: `1px solid ${tema.border}`,
        }}
      >
        <div className="tur-container">
          <div className="tur-about-grid">
            <div style={{ position: 'relative' }}>
              {sobreImg ? (
                <img
                  src={sobreImg}
                  alt={cfg.sobreTitulo}
                  loading="lazy"
                  style={{
                    width: '100%',
                    aspectRatio: '4 / 3',
                    objectFit: 'cover',
                    borderRadius: tema.radius,
                    display: 'block',
                    boxShadow: tema.oscuro ? '0 20px 45px rgba(0,0,0,0.45)' : '0 18px 40px rgba(15,23,42,0.10)',
                  }}
                />
              ) : (
                <div
                  style={{
                    width: '100%', aspectRatio: '4 / 3', borderRadius: tema.radius,
                    background: tema.heroOverlay,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF',
                  }}
                >
                  <Car size={54} />
                </div>
              )}
              <div
                style={{
                  position: 'absolute', bottom: 16, left: 16,
                  padding: '9px 16px', borderRadius: 999,
                  background: tema.primary, color: tema.onPrimary,
                  fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 7,
                  boxShadow: '0 8px 20px rgba(0,0,0,0.22)',
                }}
              >
                <ShieldCheck size={16} aria-hidden="true" />
                <span>{cfg.experienciaBadge}</span>
              </div>
            </div>

            <div>
              <p style={{ margin: 0, fontSize: 12, fontWeight: 700, letterSpacing: '0.09em', textTransform: 'uppercase', color: tema.accent }}>
                {cfg.sobreSubtitulo}
              </p>
              <h2 style={{ margin: '6px 0 14px', fontFamily: tema.fontHeading, fontSize: 'clamp(26px, 3vw, 36px)', fontWeight: 800, lineHeight: 1.15 }}>
                {cfg.sobreTitulo}
              </h2>
              <p style={{ margin: 0, fontSize: 16, lineHeight: 1.7, color: tema.muted }}>
                {cfg.sobreTexto}
              </p>

              <div className="tur-dif-grid">
                {cfg.diferenciales.map((d, idx) => {
                  const Icono = ICONOS_DIF[idx % ICONOS_DIF.length]
                  return (
                    <div
                      key={idx}
                      style={{
                        background: tema.surface,
                        border: `1px solid ${tema.border}`,
                        borderRadius: Math.max(12, tema.radius - 4),
                        padding: 16,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 6 }}>
                        <span
                          style={{
                            width: 30, height: 30, borderRadius: 8,
                            background: tema.oscuro ? 'rgba(245,158,11,0.14)' : tema.surfaceSoft,
                            color: tema.oscuro ? tema.accent : tema.primary,
                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                          }}
                        >
                          <Icono size={16} aria-hidden="true" />
                        </span>
                        <strong style={{ fontSize: 14.5 }}>{d.titulo}</strong>
                      </div>
                      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: tema.muted }}>{d.texto}</p>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Testimonios Públicos de Pasajeros ─── */}
      <section id="testimonios" style={{ padding: '72px 0' }}>
        <div className="tur-container">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 20, marginBottom: 32 }}>
            <div>
              <p style={{ margin: 0, fontSize: 12, fontWeight: 700, letterSpacing: '0.09em', textTransform: 'uppercase', color: tema.accent }}>
                Opiniones reales
              </p>
              <h2 style={{ margin: '6px 0 0', fontFamily: tema.fontHeading, fontSize: 'clamp(26px, 3.2vw, 38px)', fontWeight: 800 }}>
                Lo que dicen nuestros pasajeros
              </h2>
              {totalTestimonios > 0 && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
                  <span style={{ display: 'inline-flex', gap: 2, color: '#F59E0B' }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} size={16} fill={n <= Math.round(avgRating) ? '#F59E0B' : 'none'} />
                    ))}
                  </span>
                  <strong style={{ fontSize: 15 }}>{avgRating.toFixed(1)}</strong>
                  <span style={{ fontSize: 14, color: tema.muted }}>
                    ({totalTestimonios} {totalTestimonios === 1 ? 'testimonio' : 'testimonios'})
                  </span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button
                type="button"
                onClick={() => { setModalOpinar(true); setOpEnviado(false); setOpError(null) }}
                className="tur-btn-primary"
                style={{
                  background: tema.primary,
                  color: tema.onPrimary,
                  borderRadius: tema.cardLayout === 'boutique' ? 999 : 12,
                  padding: '11px 18px',
                  fontSize: 14,
                }}
              >
                <Star size={16} aria-hidden="true" />
                <span>Dejá tu testimonio</span>
              </button>
            </div>
          </div>

          {testimonios.length === 0 ? (
            <div
              style={{
                background: tema.surface,
                border: `1px solid ${tema.border}`,
                borderRadius: tema.radius,
                padding: '38px 24px',
                textAlign: 'center',
              }}
            >
              <p style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>¿Ya viajaste con {nombreNegocio}?</p>
              <p style={{ margin: '6px 0 18px', fontSize: 14, color: tema.muted }}>
                Sé el primero en contar cómo fue tu traslado para ayudar a otros viajeros.
              </p>
              <button
                type="button"
                onClick={() => { setModalOpinar(true); setOpEnviado(false); setOpError(null) }}
                className="tur-btn-outline"
                style={{ border: `1px solid ${tema.border}`, color: tema.text, borderRadius: 10 }}
              >
                Escribir un testimonio
              </button>
            </div>
          ) : (
            <div className="tur-test-grid">
              {testimonios.map((t) => (
                <article
                  key={t.id}
                  style={{
                    background: tema.surface,
                    border: `1px solid ${tema.border}`,
                    borderRadius: tema.radius,
                    padding: 22,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ display: 'inline-flex', gap: 2, color: '#F59E0B' }} aria-label={`${t.rating} de 5 estrellas`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} size={15} fill={n <= t.rating ? '#F59E0B' : 'none'} />
                      ))}
                    </span>
                    {t.serviceName && (
                      <span
                        style={{
                          fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 999,
                          background: tema.surfaceSoft, color: tema.muted,
                        }}
                      >
                        {t.serviceName}
                      </span>
                    )}
                  </div>

                  <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.65, color: tema.text, flex: 1 }}>
                    “{t.text}”
                  </p>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 10, borderTop: `1px solid ${tema.border}` }}>
                    <span
                      style={{
                        width: 34, height: 34, borderRadius: 999,
                        background: tema.surfaceSoft, color: tema.primary,
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 800, fontSize: 13,
                      }}
                    >
                      {t.authorName.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <strong style={{ display: 'block', fontSize: 14 }}>{t.authorName}</strong>
                      {t.authorOrigin && (
                        <span style={{ fontSize: 12, color: tema.muted }}>{t.authorOrigin}</span>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ─── Footer limpio ─── */}
      <footer
        style={{
          background: tema.oscuro ? '#070A10' : tema.primary,
          color: '#FFFFFF',
          padding: '48px 0 36px',
        }}
      >
        <div className="tur-container">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 28, paddingBottom: 28, borderBottom: '1px solid rgba(255,255,255,0.16)' }}>
            <div style={{ maxWidth: 380 }}>
              <strong style={{ fontFamily: tema.fontHeading, fontSize: 22, display: 'block', marginBottom: 8 }}>
                {nombreNegocio}
              </strong>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: 'rgba(255,255,255,0.82)' }}>
                {cfg.heroSubtitulo}
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14 }}>
              <strong style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.07em', opacity: 0.7 }}>Contacto</strong>
              {wppNumero && (
                <a href={urlWppGeneral ?? undefined} target="_blank" rel="noopener noreferrer" style={{ color: '#FFFFFF', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Phone size={15} /> {wppNumero}
                </a>
              )}
              {ciudad && (
                <span style={{ color: 'rgba(255,255,255,0.85)', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <MapPin size={15} /> {ciudad}
                </span>
              )}
              {instagram && (
                <a
                  href={instagram.startsWith('http') ? instagram : `https://instagram.com/${instagram.replace(/^@/, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#FFFFFF', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8 }}
                >
                  <Camera size={15} /> {instagram}
                </a>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14 }}>
              <strong style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.07em', opacity: 0.7 }}>Accesos</strong>
              <a href="#destinos" style={{ color: 'rgba(255,255,255,0.88)', textDecoration: 'none' }}>Destinos y traslados</a>
              <a href="#sobre-nosotros" style={{ color: 'rgba(255,255,255,0.88)', textDecoration: 'none' }}>Sobre nosotros</a>
              {!esPreview && (
                <Link href={`/tienda/${slug}/opinar`} style={{ color: 'rgba(255,255,255,0.88)', textDecoration: 'none' }}>
                  Dejar un testimonio
                </Link>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingTop: 20, fontSize: 12.5, color: 'rgba(255,255,255,0.68)' }}>
            <span>© {new Date().getFullYear()} {nombreNegocio}</span>
            <span>Creado con Órbita</span>
          </div>
        </div>
      </footer>

      {/* ─── Botón flotante de WhatsApp ─── */}
      {!esPreview && urlWppGeneral && (
        <a
          href={urlWppGeneral}
          target="_blank"
          rel="noopener noreferrer"
          className="tur-fab-wpp"
          aria-label="Consultar por WhatsApp"
          title="Consultar por WhatsApp"
        >
          <MessageCircle size={27} />
        </a>
      )}

      {/* ─── Modal detalle de destino con galería de fotos ─── */}
      {destinoModal && (
        <div
          className="tur-modal-backdrop"
          onClick={() => setDestinoModal(null)}
          role="dialog"
          aria-modal="true"
          aria-label={destinoModal.nombre}
        >
          <div
            className="tur-modal"
            onClick={(e) => e.stopPropagation()}
            style={{ background: tema.surface, color: tema.text, border: `1px solid ${tema.border}` }}
          >
            <button
              type="button"
              onClick={() => setDestinoModal(null)}
              aria-label="Cerrar"
              style={{
                position: 'absolute', top: 14, right: 14, zIndex: 5,
                width: 38, height: 38, borderRadius: 999,
                background: 'rgba(0,0,0,0.62)', color: '#FFFFFF', border: 'none',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
              }}
            >
              <X size={19} />
            </button>

            {fotosDelModal.length > 0 && (
              <div style={{ position: 'relative', aspectRatio: '16 / 10', background: tema.surfaceSoft }}>
                <img
                  src={fotosDelModal[fotoModalIdx] ?? fotosDelModal[0]}
                  alt={destinoModal.nombre}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
                {fotosDelModal.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Foto anterior"
                      onClick={() => setFotoModalIdx((i) => (i - 1 + fotosDelModal.length) % fotosDelModal.length)}
                      style={{
                        position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
                        width: 38, height: 38, borderRadius: 999, background: 'rgba(0,0,0,0.58)', color: '#FFFFFF', border: 'none',
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                      }}
                    >
                      <ChevronLeft size={20} />
                    </button>
                    <button
                      type="button"
                      aria-label="Foto siguiente"
                      onClick={() => setFotoModalIdx((i) => (i + 1) % fotosDelModal.length)}
                      style={{
                        position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                        width: 38, height: 38, borderRadius: 999, background: 'rgba(0,0,0,0.58)', color: '#FFFFFF', border: 'none',
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                      }}
                    >
                      <ChevronRight size={20} />
                    </button>
                  </>
                )}
              </div>
            )}

            {fotosDelModal.length > 1 && (
              <div style={{ display: 'flex', gap: 8, padding: '12px 24px 0', overflowX: 'auto' }}>
                {fotosDelModal.map((url, idx) => (
                  <button
                    key={url + idx}
                    type="button"
                    onClick={() => setFotoModalIdx(idx)}
                    style={{
                      padding: 0, border: idx === fotoModalIdx ? `2px solid ${tema.primary}` : `1px solid ${tema.border}`,
                      borderRadius: 8, overflow: 'hidden', width: 64, height: 48, flexShrink: 0, cursor: 'pointer',
                    }}
                  >
                    <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  </button>
                ))}
              </div>
            )}

            <div style={{ padding: 24 }}>
              {(detalleModal?.categoryName || destinoModal.cat) && (
                <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: tema.accent }}>
                  {detalleModal?.categoryName || destinoModal.cat}
                </span>
              )}
              <h3 style={{ margin: '4px 0 10px', fontFamily: tema.fontHeading, fontSize: 26, fontWeight: 800 }}>
                {destinoModal.nombre}
              </h3>
              {detalleModal?.description && (
                <p style={{ margin: '0 0 18px', fontSize: 15, lineHeight: 1.65, color: tema.muted, whiteSpace: 'pre-line' }}>
                  {detalleModal.description}
                </p>
              )}

              <div
                style={{
                  display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16,
                  paddingTop: 18, borderTop: `1px solid ${tema.border}`,
                }}
              >
                <div>
                  <span style={{ display: 'block', fontSize: 12, color: tema.muted, fontWeight: 600 }}>
                    {destinoModal.precio > 0 ? 'Precio estimado de referencia' : 'Cotización personalizada'}
                  </span>
                  <strong style={{ fontSize: 20, color: destinoModal.precio > 0 ? tema.primary : tema.accent }}>
                    {textoPrecioTurismo(destinoModal.precio).etiqueta}
                  </strong>
                </div>

                {urlWhatsappMensaje(wppNumero, mensajeWhatsappDestino(destinoModal.nombre, destinoModal.precio)) && (
                  <a
                    href={esPreview ? undefined : urlWhatsappMensaje(wppNumero, mensajeWhatsappDestino(destinoModal.nombre, destinoModal.precio))!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tur-btn-primary"
                    style={{ background: tema.primary, color: tema.onPrimary, borderRadius: 12 }}
                  >
                    <MessageCircle size={18} />
                    <span>Consultar este destino por WhatsApp</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Modal para dejar testimonio público ─── */}
      {modalOpinar && (
        <div
          className="tur-modal-backdrop"
          onClick={() => setModalOpinar(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Dejá tu testimonio"
        >
          <div
            className="tur-modal"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 520, background: tema.surface, color: tema.text, border: `1px solid ${tema.border}`, padding: 26 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontFamily: tema.fontHeading, fontSize: 22, fontWeight: 800 }}>
                  Contanos cómo fue tu viaje
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: 13.5, color: tema.muted }}>
                  Tu experiencia ayuda a otros pasajeros a elegir con confianza.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpinar(false)}
                aria-label="Cerrar"
                style={{ background: 'transparent', border: 'none', color: tema.muted, cursor: 'pointer', padding: 6 }}
              >
                <X size={20} />
              </button>
            </div>

            {opEnviado ? (
              <div style={{ textAlign: 'center', padding: '24px 8px' }}>
                <CheckCircle2 size={44} style={{ color: '#16A34A', marginBottom: 12 }} />
                <h4 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>¡Muchas gracias!</h4>
                <p style={{ margin: '8px 0 22px', fontSize: 14.5, color: tema.muted, lineHeight: 1.6 }}>
                  Recibimos tu testimonio. En breve {nombreNegocio} lo va a aprobar para que aparezca publicado en la página.
                </p>
                <button
                  type="button"
                  onClick={() => setModalOpinar(false)}
                  className="tur-btn-primary"
                  style={{ background: tema.primary, color: tema.onPrimary, borderRadius: 10 }}
                >
                  Volver a la página
                </button>
              </div>
            ) : (
              <form onSubmit={handleEnviarOpinion} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Honeypot invisible */}
                <input
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={opWebsite}
                  onChange={(e) => setOpWebsite(e.target.value)}
                  style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }}
                />

                <div>
                  <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: tema.muted, marginBottom: 6 }}>
                    Tu calificación
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setOpRating(n)}
                        aria-label={`${n} estrellas`}
                        style={{
                          background: tema.surfaceSoft, border: `1px solid ${tema.border}`,
                          borderRadius: 10, padding: '8px 10px', cursor: 'pointer', color: '#F59E0B',
                        }}
                      >
                        <Star size={20} fill={n <= opRating ? '#F59E0B' : 'none'} />
                      </button>
                    ))}
                  </div>
                </div>

                <label className="tur-field">
                  <span style={{ color: tema.muted }}>Tu nombre *</span>
                  <input
                    required
                    minLength={2}
                    maxLength={80}
                    placeholder="Ej: Laura Gómez"
                    value={opNombre}
                    onChange={(e) => setOpNombre(e.target.value)}
                    style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
                  />
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label className="tur-field">
                    <span style={{ color: tema.muted }}>De dónde sos (opcional)</span>
                    <input
                      maxLength={80}
                      placeholder="Ej: Buenos Aires"
                      value={opOrigen}
                      onChange={(e) => setOpOrigen(e.target.value)}
                      style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
                    />
                  </label>
                  <label className="tur-field">
                    <span style={{ color: tema.muted }}>Traslado / destino</span>
                    {destinos.length > 0 ? (
                      <select
                        value={opServicio}
                        onChange={(e) => setOpServicio(e.target.value)}
                        style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
                      >
                        <option value="">Elegir (opcional)</option>
                        {destinos.map((d) => (
                          <option key={d.id} value={d.nombre}>{d.nombre}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        maxLength={100}
                        placeholder="Ej: Cataratas"
                        value={opServicio}
                        onChange={(e) => setOpServicio(e.target.value)}
                        style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
                      />
                    )}
                  </label>
                </div>

                <label className="tur-field">
                  <span style={{ color: tema.muted }}>Contanos tu experiencia *</span>
                  <textarea
                    required
                    rows={4}
                    minLength={10}
                    maxLength={800}
                    placeholder="¿Cómo estuvo el viaje, la puntualidad y la atención?"
                    value={opTexto}
                    onChange={(e) => setOpTexto(e.target.value)}
                    style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border, resize: 'vertical' }}
                  />
                </label>

                {opError && (
                  <p style={{ margin: 0, fontSize: 13, color: '#DC2626', fontWeight: 600 }}>{opError}</p>
                )}

                <button
                  type="submit"
                  disabled={opEnviando}
                  className="tur-btn-primary"
                  style={{ background: tema.primary, color: tema.onPrimary, borderRadius: 10 }}
                >
                  <Send size={16} aria-hidden="true" />
                  <span>{opEnviando ? 'Enviando...' : 'Enviar testimonio'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
