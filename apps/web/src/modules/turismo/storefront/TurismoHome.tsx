// Portada pública del rubro Turismo. Cada plantilla (tipos.ts) elige sus formas y el orden de las secciones; las
// formas están en PortadaDiseno, DestinosDiseno, NosotrosDiseno, OpinionesDiseno y piezas (vehículos).
//
// Pensada específicamente para traslados, remises turísticos, excursiones y
// agencias: cero carrito, cero stock, cero envíos. Todo gira alrededor de
// mostrar destinos con fotos reales, precio estimado opcional o consulta directa
// por WhatsApp, cotizador rápido, confianza ("Sobre nosotros") y testimonios
// públicos de pasajeros.

import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import {
  MapPin, Calendar, Users, MessageCircle, Star, Car,
  ChevronLeft, ChevronRight, X, Menu, CheckCircle2, Compass,
  Phone, Camera, Send, Clock, Luggage, ArrowLeftRight, Info,
} from 'lucide-react'
import {
  getStorefrontTestimonials,
  createPublicTestimonial,
  getStorefrontProduct,
  type StorefrontConfigResponse,
  type StorefrontCategoryItem,
  type StorefrontProductDetail,
  type NotaResumen,
  type PublicTestimonial,
} from '@/lib/storefront/api'
import type { Producto } from '@/lib/storefront/types'
import {
  PLANTILLAS_TURISMO,
  DESTINOS_EJEMPLO_MISIONES,
  fondoFuerte,
  temaDelNegocio,
  leerConfigTurismo,
  leerFlotaTurismo,
  textoPrecioTurismo,
  urlWhatsappMensaje,
  mensajeWhatsappDestino,
  mensajeWhatsappGeneral,
  mensajeWhatsappCotizador,
  mensajeWhatsappChofer,
  desdeHoy,
  horarioDelNegocio,
  telefonoLegible,
  type BloqueTurismo,
  type PlantillaTurismoId,
} from '../tipos'
import { RUTA_OPINAR } from '../cargarOpinar'
import { avisarContacto } from '../contactos'
import { prefijoDeIdioma } from '../idiomas'
import { ListaNotas } from './ListaNotas'
import { CSS_DESTINOS, DestinosDiseno } from './DestinosDiseno'
import { CSS_NOSOTROS, NosotrosDiseno } from './NosotrosDiseno'
import { CSS_OPINIONES, OpinionesDiseno } from './OpinionesDiseno'
import { CSS_PORTADA, PortadaDiseno } from './PortadaDiseno'
import { CreditoTraslados } from './CreditoTraslados'
import { EnlacesLegales } from './EnlacesLegales'
import { SelectorDeIdioma, useTraductor } from './IdiomaDelSitio'
import { BarraContacto, EstiloPiezas, FUENTE_TITULOS, IconoWhatsapp, OpcionesDeValijas, SeccionFlota, TelefonoVisible, VERDE_WHATSAPP } from './piezas'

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
  /** Link a la página de un destino. Sin esto, la tarjeta abre la ventana de detalle de siempre. */
  hrefDestino?: (d: Producto, plantilla?: string) => string
  /** Testimonios ya cargados: no se piden a la API. */
  testimoniosIniciales?: PublicTestimonial[]
  /** El blog. Sin notas publicadas no aparece en ningún lado. */
  notas?: NotaResumen[]
  /** Link a una nota, o al blog entero si no se pasa ninguna. */
  hrefBlog?: (n?: NotaResumen) => string
}

const CANTIDADES = ['1 persona', '2 personas', '3 a 4 personas', '5 a 6 personas', 'Grupo (7+ personas)'] as const

function promedio(lista?: PublicTestimonial[]): number {
  return lista?.length ? Math.round((lista.reduce((suma, t) => suma + t.rating, 0) / lista.length) * 10) / 10 : 0
}

export function TurismoHome({
  slug,
  config,
  categorias,
  destinos,
  plantillaOverride,
  esPreview = false,
  previewLinkMode = false,
  hrefDestino,
  testimoniosIniciales,
  notas = [],
  hrefBlog,
}: Props) {
  const router = useRouter()
  const tr = useTraductor()
  const [plantillaSeleccionada, setPlantillaSeleccionada] = useState<string | null>(plantillaOverride ?? null)
  useEffect(() => { setPlantillaSeleccionada(plantillaOverride ?? null) }, [plantillaOverride])
  const plantillaId = plantillaSeleccionada ?? config.appearance?.homeTemplate
  const tema = temaDelNegocio(plantillaId, plantillaOverride ? null : config.appearance?.colorPrimary)

  const cfg = useMemo(() => leerConfigTurismo(config, tr), [config, tr])
  const flota = useMemo(() => leerFlotaTurismo(config), [config])
  const nombreNegocio = config.appearance?.storeName || config.business.name
  const logoUrl = config.appearance?.logoUrl
  const wppNumero = config.contact?.whatsapp ?? ''
  const ciudad = config.payment?.pickupAddress ?? ''
  const instagram = config.contact?.instagram ?? ''
  const horario = horarioDelNegocio(config.contact?.scheduleText)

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
  const [cotHora, setCotHora] = useState('')
  const [cotValijas, setCotValijas] = useState('')
  const [cotViaje, setCotViaje] = useState<'' | 'solo' | 'vuelta'>('')
  const [cotNotas, setCotNotas] = useState('')
  const [cotPasajeros, setCotPasajeros] = useState<string>(() => tr.t('2 personas'))

  // Testimonios públicos
  const [testimonios, setTestimonios] = useState<PublicTestimonial[]>(testimoniosIniciales ?? [])
  const [avgRating, setAvgRating] = useState(() => promedio(testimoniosIniciales))
  const [totalTestimonios, setTotalTestimonios] = useState(testimoniosIniciales?.length ?? 0)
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
    if (!slug || testimoniosIniciales) return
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
  }, [slug, testimoniosIniciales])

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
  const fotosDePortada = useMemo(() => {
    const deDestinos = [...new Set(destinosEfectivos.map((d) => d.imgUrl))].filter((u): u is string => !!u && u !== heroBgImg)
    return deDestinos.length > 0 ? deDestinos.slice(0, 2) : [sobreImg]
  }, [destinosEfectivos, heroBgImg, sobreImg])
  const hayBlog = !!hrefBlog && notas.length > 0
  const mostrarSeccionChoferes = cfg.mostrarChoferes && cfg.choferes.length > 0

  const urlWppGeneral = urlWhatsappMensaje(
    wppNumero,
    mensajeWhatsappGeneral(nombreNegocio, tr),
  )

  const handleCotizar = (e: React.FormEvent) => {
    e.preventDefault()
    const msg = mensajeWhatsappCotizador({
      origen: cotOrigen,
      // Si no eligió, no se inventa uno: antes salía el primero de la lista y el dueño recibía un pedido equivocado.
      destino: cotDestino,
      fecha: cotFecha,
      hora: cotHora,
      pasajeros: cotPasajeros,
      valijas: cotValijas,
      idaYVuelta: cotViaje ? cotViaje === 'vuelta' : undefined,
      notas: cotNotas,
    }, tr)
    const url = urlWhatsappMensaje(wppNumero, msg)
    if (!url || esPreview) return
    avisarContacto('whatsapp', destinos.find((d) => d.nombre === cotDestino)?.id)
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  // Los de ejemplo (vista previa de un negocio sin destinos) no tienen página: se abren acá.
  const paginaDe = (d: Producto): string | null =>
    hrefDestino && !esPreview && !d.id.startsWith('demo-') ? hrefDestino(d, previewLinkMode ? tema.id : undefined) : null

  const abrirDestino = (d: Producto) => {
    const pagina = paginaDe(d)
    if (pagina) {
      void router.push(pagina)
      return
    }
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
      setOpError(tr.idioma === 'es' && err instanceof Error ? err.message : tr.t('No pudimos enviar tu testimonio. Intentá de nuevo.'))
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
          {tr.t('Respuesta rápida por WhatsApp')}
        </p>
        <h2 style={{ margin: '4px 0 0', fontSize: compacto ? 20 : 22, fontWeight: 700, fontFamily: tema.fontHeading, color: tema.text }}>
          {cfg.cotizadorTitulo}
        </h2>
      </div>

      <div className={compacto ? 'tur-quote-grid tur-quote-grid--2' : 'tur-quote-grid'}>
        <label className="tur-field tur-field--ancho">
          <span style={{ color: tema.muted }}><MapPin size={14} aria-hidden="true" /> {tr.t('Destino o servicio')}</span>
          {destinos.length > 0 ? (
            <select
              value={cotDestino}
              onChange={(e) => setCotDestino(e.target.value)}
              style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
            >
              <option value="">{tr.t('Elegí un destino...')}</option>
              {destinos.map((d) => (
                <option key={d.id} value={d.nombre}>{tr.d(d.nombre)}</option>
              ))}
              <option value="Traslado personalizado">{tr.t('Otro destino / A medida')}</option>
            </select>
          ) : (
            <input
              type="text"
              placeholder={tr.t('Ej: Cataratas, Aeropuerto...')}
              value={cotDestino}
              onChange={(e) => setCotDestino(e.target.value)}
              style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
            />
          )}
        </label>

        <label className="tur-field tur-field--ancho">
          <span style={{ color: tema.muted }}><Compass size={14} aria-hidden="true" /> {tr.t('Desde dónde salís')}</span>
          <input
            type="text"
            placeholder={tr.t('Hotel, aeropuerto o ciudad')}
            value={cotOrigen}
            onChange={(e) => setCotOrigen(e.target.value)}
            style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
          />
        </label>

        <label className="tur-field">
          <span style={{ color: tema.muted }}><Calendar size={14} aria-hidden="true" /> {tr.t('Fecha estimada')}</span>
          <input
            type="date"
            onFocus={desdeHoy}
            value={cotFecha}
            onChange={(e) => setCotFecha(e.target.value)}
            style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
          />
        </label>

        <label className="tur-field">
          <span style={{ color: tema.muted }}><Clock size={14} aria-hidden="true" /> {tr.t('Hora')}</span>
          <input
            type="time"
            value={cotHora}
            onChange={(e) => setCotHora(e.target.value)}
            style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
          />
        </label>

        <label className="tur-field">
          <span style={{ color: tema.muted }}><Users size={14} aria-hidden="true" /> {tr.t('Pasajeros')}</span>
          <select
            value={cotPasajeros}
            onChange={(e) => setCotPasajeros(e.target.value)}
            style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
          >
            {CANTIDADES.map((c) => <option key={c} value={tr.t(c)}>{tr.t(c)}</option>)}
          </select>
        </label>

        <label className="tur-field">
          <span style={{ color: tema.muted }}><Luggage size={14} aria-hidden="true" /> {tr.t('Valijas')}</span>
          <select
            value={cotValijas}
            onChange={(e) => setCotValijas(e.target.value)}
            style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
          >
            <OpcionesDeValijas />
          </select>
        </label>

        <label className="tur-field tur-field--ancho">
          <span style={{ color: tema.muted }}><ArrowLeftRight size={14} aria-hidden="true" /> {tr.t('Tipo de viaje')}</span>
          <select
            value={cotViaje}
            onChange={(e) => setCotViaje(e.target.value as typeof cotViaje)}
            style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
          >
            <option value="">{tr.t('Elegí...')}</option>
            <option value="solo">{tr.t('Solo ida')}</option>
            <option value="vuelta">{tr.t('Ida y vuelta')}</option>
          </select>
        </label>

        <label className="tur-field tur-field--ancho">
          <span style={{ color: tema.muted }}><Info size={14} aria-hidden="true" /> {tr.t('Algo más (opcional)')}</span>
          <input
            type="text"
            maxLength={200}
            placeholder={tr.t('Número de vuelo, silla de bebé...')}
            value={cotNotas}
            onChange={(e) => setCotNotas(e.target.value)}
            style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
          />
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
        <span>{tr.t('Consultar disponibilidad por WhatsApp')}</span>
      </button>
    </form>
  )

  const { diseno } = tema
  const centrado = diseno.cabecera === 'centrada'
  const encimado = diseno.portada === 'izquierda' || diseno.portada === 'centrada'
  // La cabecera fuerte es una franja del color del negocio; las otras, casi blancas.
  const fuerte = diseno.cabecera === 'fuerte'
  const cabTexto = fuerte ? '#FFFFFF' : tema.text
  const cabBoton = fuerte ? { background: '#FFFFFF', color: fondoFuerte(tema) } : { background: tema.primary, color: tema.onPrimary }

  // Cada sección sabe dibujarse; el orden lo pone la plantilla.
  const secciones: Record<BloqueTurismo, { hay: boolean; dibujar: (fondo: string) => ReactNode }> = {
    cotizador: {
      hay: cfg.mostrarCotizador,
      dibujar: (fondo) => (
        <section style={{ padding: '64px 0', background: fondo }}>
          <div className="tur-container">{cotizadorForm(false)}</div>
        </section>
      ),
    },
    destinos: {
      hay: true,
      dibujar: (fondo) => (
        <section id="destinos" style={{ padding: '72px 0 64px', background: fondo }}>
          <div className="tur-container">
            <div className={centrado ? 'tur-encabezado tur-encabezado--centrado' : 'tur-encabezado'}>
              <h2 className="tur-titulo" style={{ fontFamily: tema.fontHeading }}>{tr.t('A dónde te llevamos')}</h2>
              {categoriasConDestinos.length > 1 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }} role="tablist" aria-label={tr.t('Filtrar destinos por zona')}>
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
                    {tr.t('Todos ({n})', { n: destinosEfectivos.length })}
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
                      {tr.d(cat.name)}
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
                <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{tr.t('Decinos a dónde vas')}</p>
                <p style={{ margin: '6px 0 0', fontSize: 15, color: tema.muted }}>
                  {tr.t('Contanos desde dónde salís, qué día y a qué hora.')}
                </p>
                {urlWppGeneral && (
                  <a href={urlWppGeneral} target="_blank" rel="noopener noreferrer" className="trs-btn" style={{ marginTop: 18, background: VERDE_WHATSAPP, color: '#FFFFFF', borderRadius: tema.diseno.radioBoton }}>
                    <IconoWhatsapp size={19} /> {tr.t('Consultar por WhatsApp')}
                  </a>
                )}
              </div>
            ) : (
              <DestinosDiseno tema={tema} destinos={destinosFiltrados} numero={wppNumero} esPreview={esPreview} abrir={abrirDestino} paginaDe={paginaDe} />
            )}
          </div>
        </section>
      ),
    },
    vehiculos: {
      hay: flota.length > 0,
      dibujar: (fondo) => <SeccionFlota flota={flota} tema={tema} numero={wppNumero} esPreview={esPreview} fondo={fondo} />,
    },
    choferes: {
      hay: mostrarSeccionChoferes,
      dibujar: (fondo) => (
        <section id="choferes" style={{ padding: '68px 0 76px', background: fondo }}>
          <div className="tur-container">
            <div style={{ maxWidth: 680, margin: centrado ? '0 auto 36px' : '0 0 32px', textAlign: centrado ? 'center' : undefined }}>
              <h2 className="tur-titulo" style={{ fontFamily: tema.fontHeading }}>{cfg.choferesTitulo}</h2>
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
                  mensajeWhatsappChofer(ch.nombre || nombreNegocio, ch.vehiculo, tr),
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
                          alt={ch.nombre || tr.t('Chofer')}
                          loading="lazy"
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      ) : (
                        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: tema.muted }}>
                          <Car size={44} />
                        </div>
                      )}
                      {ch.idiomas && (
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
                        <span>{ch.idiomas}</span>
                      </span>
                      )}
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
                              borderRadius: tema.diseno.radioBoton,
                            }}
                          >
                            <MessageCircle size={15} aria-hidden="true" />
                            <span>{tr.t('Consultar disponibilidad')}</span>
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
      ),
    },
    nosotros: {
      hay: true,
      dibujar: (fondo) => <NosotrosDiseno tema={tema} cfg={cfg} foto={sobreImg} fondo={fondo} />,
    },
    opiniones: {
      hay: true,
      dibujar: (fondo) => (
        <section id="testimonios" style={{ padding: '72px 0', background: fondo }}>
          <div className="tur-container">
            <div className={centrado ? 'tur-encabezado tur-encabezado--centrado' : 'tur-encabezado'}>
              <div>
                <h2 className="tur-titulo" style={{ fontFamily: tema.fontHeading }}>{tr.t('Lo que dicen nuestros pasajeros')}</h2>
              {totalTestimonios > 0 && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
                  <span style={{ display: 'inline-flex', gap: 2, color: '#F59E0B' }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} size={16} fill={n <= Math.round(avgRating) ? '#F59E0B' : 'none'} />
                    ))}
                  </span>
                  <strong style={{ fontSize: 15 }}>{avgRating.toFixed(1)}</strong>
                  <span style={{ fontSize: 14, color: tema.muted }}>
                    {totalTestimonios === 1 ? tr.t('(1 testimonio)') : tr.t('({n} testimonios)', { n: totalTestimonios })}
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
                    borderRadius: tema.diseno.radioBoton,
                    padding: '11px 18px',
                    fontSize: 14,
                  }}
                >
                  <Star size={16} aria-hidden="true" />
                  <span>{tr.t('Dejá tu testimonio')}</span>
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
                <p style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{tr.t('¿Ya viajaste con {nombre}?', { nombre: nombreNegocio })}</p>
                <p style={{ margin: '6px 0 18px', fontSize: 14, color: tema.muted }}>
                  {tr.t('Sé el primero en contar cómo fue tu traslado para ayudar a otros viajeros.')}
                </p>
                <button
                  type="button"
                  onClick={() => { setModalOpinar(true); setOpEnviado(false); setOpError(null) }}
                  className="tur-btn-outline"
                  style={{ border: `1px solid ${tema.border}`, color: tema.text, borderRadius: tema.diseno.radioBoton }}
                >
                  {tr.t('Escribir un testimonio')}
                </button>
              </div>
            ) : (
              <OpinionesDiseno tema={tema} opiniones={testimonios} />
            )}
          </div>
        </section>
      ),
    },
    blog: {
      hay: hayBlog,
      dibujar: (fondo) => hrefBlog && (
        <section id="blog" style={{ padding: '72px 0', background: fondo }}>
          <div className="tur-container">
            <h2 className="tur-titulo" style={{ margin: '0 0 30px', fontFamily: tema.fontHeading }}>Para organizar tu viaje</h2>
            <ListaNotas tema={tema} notas={notas.slice(0, 3)} href={hrefBlog} />
            {notas.length > 3 && (
              <Link href={hrefBlog()} className="trs-link" style={{ display: 'inline-block', marginTop: 24, padding: '10px 0', fontSize: 16, fontWeight: 600, color: tema.text }}>Ver todas las notas</Link>
            )}
          </div>
        </section>
      ),
    },
  }
  const visibles = diseno.orden.filter((b) => secciones[b].hay)
  // Fondos alternados entre las secciones que quedaron. Las que traen el suyo (vehículos en franja, la foto de
  // «Sobre nosotros») no cuentan, y el cotizador encimado a la portada tampoco.
  const cotizadorEncimado = encimado && visibles[0] === 'cotizador'
  const conFondoPropio = (b: BloqueTurismo) => (b === 'vehiculos' && diseno.vehiculos === 'banda') || (b === 'nosotros' && diseno.nosotros === 'fondo')
  const alternan = visibles.filter((b, i) => !conFondoPropio(b) && !(i === 0 && cotizadorEncimado))
  const fondoDe = (b: BloqueTurismo) => (alternan.indexOf(b) % 2 === 1 ? tema.surfaceSoft : tema.bg)

  return (
    <div
      className={esPreview ? 'tur-root' : 'tur-root trs-con-barra'}
      style={{
        minHeight: '100vh',
        background: tema.bg,
        color: tema.text,
        fontFamily: tema.fontBody,
      }}
    >
      {!esPreview && (
        <Head>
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

      <EstiloPiezas tema={tema} />
      <style>{`
        .tur-root * { box-sizing: border-box; }
        .tur-container { max-width: 1180px; margin: 0 auto; padding: 0 20px; }
        .tur-header { position: sticky; top: 0; z-index: 40; backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }
        .tur-cab-fila { height: 70px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
        .tur-encabezado { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 20px; margin-bottom: 32px; }
        .tur-encabezado--centrado { flex-direction: column; align-items: center; text-align: center; }
        .tur-encabezado--centrado > div { justify-content: center; }
        .tur-root section[id] { scroll-margin-top: 70px; }
        .tur-root :is(a, button):focus-visible { outline: 3px solid ${tema.accent}; outline-offset: 2px; }
        /* Centrada: el nombre arriba y el menú abajo. Al bajar queda fijo solo el menú. */
        @media (min-width: 961px) {
          .tur-cab--centrada { top: -58px; }
          .tur-cab--centrada .tur-cab-fila { flex-direction: column; justify-content: center; height: 122px; gap: 14px; }
        }
        .tur-nav-links { display: flex; align-items: center; gap: 28px; }
        .tur-nav-link { font-size: 14px; font-weight: 600; text-decoration: none; transition: opacity 180ms ease; cursor: pointer; }
        .tur-nav-link:hover { opacity: 0.72; }
        .tur-idioma-cel { display: none; }
        .tur-mobile-btn { display: none; background: transparent; border: none; padding: 8px; cursor: pointer; }
        .tur-btn-primary { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 13px 22px; font-size: 15px; font-weight: 700; border: none; cursor: pointer; text-decoration: none; transition: transform 180ms ease, opacity 180ms ease, box-shadow 180ms ease; }
        .tur-btn-primary:hover { opacity: 0.92; transform: translateY(-1px); }
        .tur-btn-primary:disabled { opacity: 0.55; cursor: not-allowed; transform: none; }
        .tur-btn-outline { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 12px 20px; font-size: 14px; font-weight: 600; background: transparent; cursor: pointer; text-decoration: none; transition: background 180ms ease, transform 180ms ease; }
        .tur-btn-outline:hover { transform: translateY(-1px); }
        .tur-quote { padding: 24px; }
        .tur-quote--compact { padding: 22px; }
        .tur-quote-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
        .tur-quote-grid input, .tur-quote-grid select { min-width: 0; }
        .tur-quote-grid--2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .tur-field { display: flex; flex-direction: column; gap: 6px; }
        .tur-field span { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; }
        .tur-field input, .tur-field select, .tur-field textarea { width: 100%; padding: 11px 12px; border-radius: 10px; border: 1px solid; font-size: 14px; font-family: inherit; outline: none; transition: border-color 150ms ease; }
        .tur-field input:focus, .tur-field select:focus, .tur-field textarea:focus { border-color: ${tema.accent}; }
        .tur-choferes-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px; }
        .tur-choferes-grid--few { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 380px)); justify-content: center; gap: 24px; }
        .tur-pill { padding: 8px 16px; border-radius: 999px; font-size: 13px; font-weight: 600; border: 1px solid; cursor: pointer; transition: all 160ms ease; white-space: nowrap; }
        .tur-modal-backdrop { position: fixed; inset: 0; z-index: 90; background: rgba(9, 13, 20, 0.72); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; padding: 16px; }
        .tur-modal { width: 100%; max-width: 760px; max-height: 92vh; overflow-y: auto; border-radius: 20px; position: relative; }
        .tur-fab-wpp { position: fixed; right: 20px; bottom: 20px; z-index: 60; width: 58px; height: 58px; border-radius: 999px; background: #16A34A; color: #FFFFFF; display: flex; align-items: center; justify-content: center; box-shadow: 0 12px 30px rgba(22, 163, 74, 0.40); text-decoration: none; transition: transform 180ms ease; cursor: pointer; }
        .tur-fab-wpp:hover { transform: scale(1.07); }
        @media (max-width: 960px) {
          .tur-nav-links { display: none; }
          .tur-mobile-btn { display: inline-flex; }
          .tur-idioma-cel { display: inline-flex; margin-left: auto; }
          .tur-choferes-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .tur-quote-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 640px) {
          .tur-choferes-grid, .tur-choferes-grid--few { grid-template-columns: 1fr; }
          .tur-field--ancho { grid-column: 1 / -1; }
        }
        @media (prefers-reduced-motion: reduce) {
          .tur-btn-primary, .tur-fab-wpp { transition: none !important; transform: none !important; }
        }
        ${CSS_PORTADA}${CSS_DESTINOS}${CSS_NOSOTROS}${CSS_OPINIONES}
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
        className={`tur-header tur-cab--${diseno.cabecera}`}
        style={{
          background: fuerte ? fondoFuerte(tema) : tema.oscuro ? 'rgba(11, 15, 23, 0.88)' : 'rgba(255, 255, 255, 0.9)',
          borderBottom: fuerte ? undefined : `1px solid ${tema.border}`,
        }}
      >
        <div className="tur-container tur-cab-fila">
          <a
            href="#inicio"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 10, textDecoration: 'none', color: cabTexto }}
          >
            {logoUrl ? (
              <img src={logoUrl} alt={nombreNegocio} style={{ height: 38, width: 38, borderRadius: 10, objectFit: 'cover' }} />
            ) : (
              <span
                style={{
                  width: 36, height: 36, borderRadius: 10,
                  ...cabBoton,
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

          <nav className="tur-nav-links" aria-label={tr.t('Navegación principal')}>
            <a href="#destinos" className="tur-nav-link" style={{ color: cabTexto }}>{tr.t('Destinos')}</a>
            {flota.length > 0 && <a href="#flota" className="tur-nav-link" style={{ color: cabTexto }}>{tr.t('Vehículos')}</a>}
            {mostrarSeccionChoferes && (
              <a href="#choferes" className="tur-nav-link" style={{ color: cabTexto }}>{tr.t('Choferes')}</a>
            )}
            <a href="#sobre-nosotros" className="tur-nav-link" style={{ color: cabTexto }}>{tr.t('Nosotros')}</a>
            <a href="#testimonios" className="tur-nav-link" style={{ color: cabTexto }}>{tr.t('Testimonios')}</a>
            {hayBlog && <a href="#blog" className="tur-nav-link" style={{ color: cabTexto }}>Blog</a>}
            <TelefonoVisible numero={wppNumero} color={cabTexto} />
            <SelectorDeIdioma color={cabTexto} />
            {urlWppGeneral && (
              <a
                href={esPreview ? undefined : urlWppGeneral}
                target="_blank"
                rel="noopener noreferrer"
                className="tur-btn-primary"
                style={{
                  padding: '9px 16px',
                  fontSize: 13,
                  ...cabBoton,
                  borderRadius: diseno.radioBoton,
                }}
              >
                <MessageCircle size={15} aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            )}
          </nav>

          <span className="tur-idioma-cel"><SelectorDeIdioma color={cabTexto} /></span>
          <button
            type="button"
            className="tur-mobile-btn"
            aria-label={tr.t('Abrir menú')}
            onClick={() => setMenuAbierto((v) => !v)}
            style={{ color: cabTexto }}
          >
            {menuAbierto ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>

        {menuAbierto && (
          <div style={{ background: tema.surface, borderTop: `1px solid ${tema.border}`, padding: '14px 20px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <a href="#destinos" onClick={() => setMenuAbierto(false)} style={{ color: tema.text, fontWeight: 600, textDecoration: 'none', padding: '6px 0' }}>{tr.t('Destinos')}</a>
            {flota.length > 0 && (
              <a href="#flota" onClick={() => setMenuAbierto(false)} style={{ color: tema.text, fontWeight: 600, textDecoration: 'none', padding: '6px 0' }}>{tr.t('Vehículos')}</a>
            )}
            {mostrarSeccionChoferes && (
              <a href="#choferes" onClick={() => setMenuAbierto(false)} style={{ color: tema.text, fontWeight: 600, textDecoration: 'none', padding: '6px 0' }}>{tr.t('Choferes')}</a>
            )}
            <a href="#sobre-nosotros" onClick={() => setMenuAbierto(false)} style={{ color: tema.text, fontWeight: 600, textDecoration: 'none', padding: '6px 0' }}>{tr.t('Sobre nosotros')}</a>
            <a href="#testimonios" onClick={() => setMenuAbierto(false)} style={{ color: tema.text, fontWeight: 600, textDecoration: 'none', padding: '6px 0' }}>{tr.t('Testimonios')}</a>
            {hayBlog && (
              <a href="#blog" onClick={() => setMenuAbierto(false)} style={{ color: tema.text, fontWeight: 600, textDecoration: 'none', padding: '6px 0' }}>Blog</a>
            )}
            {urlWppGeneral && (
              <a
                href={esPreview ? undefined : urlWppGeneral}
                target="_blank"
                rel="noopener noreferrer"
                className="tur-btn-primary"
                style={{ background: tema.primary, color: tema.onPrimary, borderRadius: 10 }}
              >
                <MessageCircle size={16} /> {tr.t('Consultar por WhatsApp')}
              </a>
            )}
          </div>
        )}
      </header>

      <PortadaDiseno
        tema={tema}
        cfg={cfg}
        foto={heroBgImg}
        otrasFotos={fotosDePortada}
        ciudad={ciudad}
        urlWhatsapp={urlWppGeneral}
        esPreview={esPreview}
        formulario={cfg.mostrarCotizador ? cotizadorForm(true) : null}
      />

      {visibles.map((b, i) => (
        <Fragment key={b}>
          {i === 0 && cotizadorEncimado ? (
            <section style={{ marginTop: -38, position: 'relative', zIndex: 10 }}>
              <div className="tur-container">{cotizadorForm(false)}</div>
            </section>
          ) : secciones[b].dibujar(fondoDe(b))}
        </Fragment>
      ))}

      {/* ─── Footer limpio ─── */}
      <footer
        style={{
          background: fondoFuerte(tema),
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
              <strong style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.07em', opacity: 0.7 }}>{tr.t('Contacto')}</strong>
              {wppNumero && (
                <a href={urlWppGeneral ?? undefined} target="_blank" rel="noopener noreferrer" style={{ color: '#FFFFFF', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Phone size={15} /> {telefonoLegible(wppNumero)}
                </a>
              )}
              {ciudad && (
                <span style={{ color: 'rgba(255,255,255,0.85)', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <MapPin size={15} /> {ciudad}
                </span>
              )}
              {horario && (
                <span style={{ color: 'rgba(255,255,255,0.85)', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Clock size={15} /> {tr.d(horario)}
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
              <strong style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.07em', opacity: 0.7 }}>{tr.t('Accesos')}</strong>
              <a href="#destinos" style={{ color: 'rgba(255,255,255,0.88)', textDecoration: 'none' }}>{tr.t('Destinos y traslados')}</a>
              <a href="#sobre-nosotros" style={{ color: 'rgba(255,255,255,0.88)', textDecoration: 'none' }}>{tr.t('Sobre nosotros')}</a>
              {hayBlog && <Link href={hrefBlog()} style={{ color: 'rgba(255,255,255,0.88)', textDecoration: 'none' }}>Blog</Link>}
              {!esPreview && (
                <Link href={`/tienda/${slug}${prefijoDeIdioma(tr.idioma)}/${RUTA_OPINAR}`} style={{ color: 'rgba(255,255,255,0.88)', textDecoration: 'none' }}>
                  {tr.t('Dejá tu testimonio')}
                </Link>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingTop: 20, fontSize: 12.5, color: 'rgba(255,255,255,0.68)' }}>
            <span>© {new Date().getFullYear()} {nombreNegocio}</span>
            <CreditoTraslados color="#FFFFFF" colorSuave="rgba(255,255,255,0.85)" sinEnlaces={esPreview} />
            {!esPreview && <div style={{ width: '100%', color: 'rgba(255,255,255,0.8)' }}><EnlacesLegales inicio={`/tienda/${slug}`} /></div>}
          </div>
        </div>
      </footer>

      {!esPreview && <BarraContacto tema={tema} numero={wppNumero} urlWhatsapp={urlWppGeneral} />}

      {/* ─── Botón flotante de WhatsApp (en la computadora: en el celular está la barra de abajo) ─── */}
      {!esPreview && urlWppGeneral && (
        <a
          href={urlWppGeneral}
          target="_blank"
          rel="noopener noreferrer"
          className="tur-fab-wpp trs-solo-pc"
          aria-label={tr.t('Consultar por WhatsApp')}
          title={tr.t('Consultar por WhatsApp')}
        >
          <MessageCircle size={27} />
        </a>
      )}

      {/* ─── Modal detalle de destino con galería de fotos ─── */}
      {destinoModal && (
        <div
          className="tur-modal-backdrop"
          data-destino={destinoModal.id}
          onClick={() => setDestinoModal(null)}
          role="dialog"
          aria-modal="true"
          aria-label={tr.d(destinoModal.nombre)}
        >
          <div
            className="tur-modal"
            onClick={(e) => e.stopPropagation()}
            style={{ background: tema.surface, color: tema.text, border: `1px solid ${tema.border}` }}
          >
            <button
              type="button"
              onClick={() => setDestinoModal(null)}
              aria-label={tr.t('Cerrar')}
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
                  alt={tr.d(destinoModal.nombre)}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
                {fotosDelModal.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label={tr.t('Foto anterior')}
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
                      aria-label={tr.t('Foto siguiente')}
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
                  {tr.d(detalleModal?.categoryName || destinoModal.cat)}
                </span>
              )}
              <h3 style={{ margin: '4px 0 10px', fontFamily: tema.fontHeading, fontSize: 26, fontWeight: 800 }}>
                {tr.d(destinoModal.nombre)}
              </h3>
              {detalleModal?.description && (
                <p style={{ margin: '0 0 18px', fontSize: 15, lineHeight: 1.65, color: tema.muted, whiteSpace: 'pre-line' }}>
                  {tr.d(detalleModal.description)}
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
                    {tr.t(destinoModal.precio > 0 ? 'Precio estimado de referencia' : 'Cotización personalizada')}
                  </span>
                  <strong style={{ fontSize: 20, color: destinoModal.precio > 0 ? tema.primary : tema.accent }}>
                    {textoPrecioTurismo(destinoModal.precio, tr).etiqueta}
                  </strong>
                </div>

                {urlWhatsappMensaje(wppNumero, mensajeWhatsappDestino(destinoModal.nombre, destinoModal.precio, undefined, tr)) && (
                  <a
                    href={esPreview ? undefined : urlWhatsappMensaje(wppNumero, mensajeWhatsappDestino(destinoModal.nombre, destinoModal.precio, undefined, tr))!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tur-btn-primary"
                    style={{ background: tema.primary, color: tema.onPrimary, borderRadius: 12 }}
                  >
                    <MessageCircle size={18} />
                    <span>{tr.t('Consultar este destino por WhatsApp')}</span>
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
          aria-label={tr.t('Dejá tu testimonio')}
        >
          <div
            className="tur-modal"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 520, background: tema.surface, color: tema.text, border: `1px solid ${tema.border}`, padding: 26 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontFamily: tema.fontHeading, fontSize: 22, fontWeight: 800 }}>
                  {tr.t('Contanos cómo fue tu viaje')}
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: 13.5, color: tema.muted }}>
                  {tr.t('Tu experiencia ayuda a otros pasajeros a elegir con confianza.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpinar(false)}
                aria-label={tr.t('Cerrar')}
                style={{ background: 'transparent', border: 'none', color: tema.muted, cursor: 'pointer', padding: 6 }}
              >
                <X size={20} />
              </button>
            </div>

            {opEnviado ? (
              <div style={{ textAlign: 'center', padding: '24px 8px' }}>
                <CheckCircle2 size={44} style={{ color: '#16A34A', marginBottom: 12 }} />
                <h4 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>{tr.t('¡Muchas gracias!')}</h4>
                <p style={{ margin: '8px 0 22px', fontSize: 14.5, color: tema.muted, lineHeight: 1.6 }}>
                  {tr.t('Recibimos tu testimonio. En breve {nombre} lo va a aprobar para que aparezca publicado en la página.', { nombre: nombreNegocio })}
                </p>
                <button
                  type="button"
                  onClick={() => setModalOpinar(false)}
                  className="tur-btn-primary"
                  style={{ background: tema.primary, color: tema.onPrimary, borderRadius: 10 }}
                >
                  {tr.t('Volver a la página')}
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
                    {tr.t('Tu calificación')}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setOpRating(n)}
                        aria-label={tr.t('{n} estrellas', { n })}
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
                  <span style={{ color: tema.muted }}>{tr.t('Tu nombre *')}</span>
                  <input
                    required
                    minLength={2}
                    maxLength={80}
                    placeholder={tr.t('Ej: Laura Gómez')}
                    value={opNombre}
                    onChange={(e) => setOpNombre(e.target.value)}
                    style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
                  />
                </label>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label className="tur-field">
                    <span style={{ color: tema.muted }}>{tr.t('De dónde sos (opcional)')}</span>
                    <input
                      maxLength={80}
                      placeholder={tr.t('Ej: Buenos Aires')}
                      value={opOrigen}
                      onChange={(e) => setOpOrigen(e.target.value)}
                      style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
                    />
                  </label>
                  <label className="tur-field">
                    <span style={{ color: tema.muted }}>{tr.t('Traslado / destino')}</span>
                    {destinos.length > 0 ? (
                      <select
                        value={opServicio}
                        onChange={(e) => setOpServicio(e.target.value)}
                        style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
                      >
                        <option value="">{tr.t('Elegir (opcional)')}</option>
                        {destinos.map((d) => (
                          <option key={d.id} value={d.nombre}>{tr.d(d.nombre)}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        maxLength={100}
                        placeholder={tr.t('Ej: Cataratas')}
                        value={opServicio}
                        onChange={(e) => setOpServicio(e.target.value)}
                        style={{ background: tema.surfaceSoft, color: tema.text, borderColor: tema.border }}
                      />
                    )}
                  </label>
                </div>

                <label className="tur-field">
                  <span style={{ color: tema.muted }}>{tr.t('Contanos tu experiencia *')}</span>
                  <textarea
                    required
                    rows={4}
                    minLength={10}
                    maxLength={800}
                    placeholder={tr.t('¿Cómo estuvo el viaje, la puntualidad y la atención?')}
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
                  <span>{tr.t(opEnviando ? 'Enviando...' : 'Enviar testimonio')}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
