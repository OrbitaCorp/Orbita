// La página de un destino («Traslado a Cataratas»): a donde llega quien toca un anuncio que buscaba justo ese viaje.
// Todo apunta a dos acciones, llamar o escribir; el resto son los datos que alguien pregunta antes de decidirse.

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { Check, Star } from 'lucide-react'
import type { NotaResumen, PublicTestimonial } from '@/lib/storefront/api'
import {
  formatearPesosTurismo,
  mensajeWhatsappCotizador,
  mensajeWhatsappDestino,
  tituloDestino,
  desdeHoy,
  urlWhatsappMensaje,
  type PlantillaTurismoDef,
  type VehiculoTurismo,
} from '../tipos'
import { avisarContacto } from '../contactos'
import { useTraductor } from './IdiomaDelSitio'
import { ListaNotas } from './ListaNotas'
import { MarcoSitio } from './MarcoSitio'
import { IconoWhatsapp, OpcionesDeValijas, SeccionFlota, VERDE_WHATSAPP } from './piezas'

export interface DestinoDetalle {
  id: string
  nombre: string
  precio: number
  fotos: string[]
  descripcion: string
  /** Lo que se pregunta siempre: distancia, cuánto se tarda, desde dónde se sale. */
  datos: { etiqueta: string; valor: string }[]
  incluye: string[]
  aTenerEnCuenta: string[]
}

export interface OtroDestino { id: string; nombre: string; precio: number; foto: string | null; href: string }

interface Props {
  tema: PlantillaTurismoDef
  nombreNegocio: string
  logoUrl?: string | null
  numero: string
  destino: DestinoDetalle
  flota: VehiculoTurismo[]
  testimonios: PublicTestimonial[]
  otros: OtroDestino[]
  /** Las notas del blog que hablan de este destino. */
  notas?: (NotaResumen & { href: string })[]
  hrefInicio: string
}

export function DestinoPagina({ tema, nombreNegocio, logoUrl, numero, destino, flota, testimonios, otros, notas = [], hrefInicio }: Props) {
  const tr = useTraductor()
  const { t, d: delDueno } = tr
  const titulo = tituloDestino(destino.nombre, tr)
  const precio = (n: number) => (n > 0 ? t('Desde {precio}', { precio: formatearPesosTurismo(n, tr) }) : t('Consultá el precio'))
  const urlWhatsapp = urlWhatsappMensaje(numero, mensajeWhatsappDestino(destino.nombre, destino.precio, undefined, tr))
  const [foto, setFoto] = useState(0)
  const h2 = { margin: 0, fontFamily: tema.fontHeading, fontSize: 'clamp(22px, 2.4vw, 28px)', fontWeight: 700, lineHeight: 1.2 }

  return (
    <MarcoSitio tema={tema} nombreNegocio={nombreNegocio} logoUrl={logoUrl} numero={numero} urlWhatsapp={urlWhatsapp} hrefVolver={hrefInicio}>
      <style>{`
        .dst-grid { display: grid; grid-template-columns: minmax(0, 1fr) 380px; gap: 48px; align-items: start; padding: 24px 0 64px; }
        .dst-foto { width: 100%; aspect-ratio: 3 / 2; object-fit: cover; display: block; border-radius: ${tema.radius}px; }
        .dst-minis { display: flex; gap: 10px; margin-top: 10px; overflow-x: auto; padding: 3px; }
        .dst-minis button { flex: 0 0 88px; height: 62px; padding: 0; border-radius: 8px; overflow: hidden; cursor: pointer; background: none; border: 2px solid transparent; }
        .dst-minis button[aria-pressed='true'] { border-color: ${tema.text}; }
        .dst-minis img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .dst-lado { position: sticky; top: 24px; }
        .dst-campo { display: block; font-size: 14px; font-weight: 600; }
        .dst-campo input, .dst-campo select { display: block; width: 100%; min-height: 48px; margin-top: 6px; padding: 0 12px; border: 1px solid ${tema.oscuro ? '#4B5A72' : '#8A9099'}; border-radius: 10px; background: ${tema.surface}; color: ${tema.text}; font: 400 16px/1.2 inherit; font-family: inherit; color-scheme: ${tema.oscuro ? 'dark' : 'light'}; }
        .dst-campo input:focus-visible, .dst-campo select:focus-visible, .dst-opcion input:focus-visible + span, .dst-minis button:focus-visible, .dst-otro:focus-visible { outline: 3px solid ${tema.accent}; outline-offset: 1px; }
        .dst-dos { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .dst-opcion { position: relative; cursor: pointer; }
        .dst-opcion input { position: absolute; opacity: 0; inset: 0; cursor: pointer; }
        .dst-opcion span { display: grid; place-items: center; min-height: 48px; border: 1px solid ${tema.oscuro ? '#4B5A72' : '#8A9099'}; border-radius: 10px; font-size: 15px; font-weight: 600; }
        .dst-opcion input:checked + span { background: ${tema.primary}; border-color: ${tema.primary}; color: ${tema.onPrimary}; }
        .dst-listas { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; margin-top: 36px; }
        .dst-testimonios { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 32px; margin-top: 24px; }
        .dst-otros { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; margin-top: 24px; }
        .dst-otro { display: flex; align-items: center; gap: 14px; color: inherit; text-decoration: none; border-radius: 10px; }
        .dst-otro:hover strong { text-decoration: underline; text-underline-offset: 3px; }
        @media (max-width: 900px) {
          .dst-grid { grid-template-columns: minmax(0, 1fr); gap: 36px; padding: 0 0 48px; }
          .dst-foto { width: calc(100% + 40px); max-width: none; margin: 0 -20px; border-radius: 0; aspect-ratio: 4 / 3; }
          .dst-lado { position: static; }
          .dst-otros { grid-template-columns: 1fr; gap: 16px; }
        }
        @media (max-width: 560px) { .dst-listas { grid-template-columns: 1fr; gap: 28px; } }
      `}</style>

      <div className="tur-container">
        <div className="dst-grid">
          <div style={{ minWidth: 0 }}>
            {destino.fotos.length > 0 && <img className="dst-foto" src={destino.fotos[foto]} alt={delDueno(destino.nombre)} fetchPriority="high" />}
            {destino.fotos.length > 1 && (
              <div className="dst-minis">
                {destino.fotos.map((f, i) => (
                  <button key={f} type="button" aria-pressed={i === foto} aria-label={t('Foto {n} de {total}', { n: i + 1, total: destino.fotos.length })} onClick={() => setFoto(i)}>
                    <img src={f} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            )}

            <h1 style={{ margin: '22px 0 0', fontFamily: tema.fontHeading, fontSize: 'clamp(29px, 4.4vw, 46px)', fontWeight: 800, lineHeight: 1.12, letterSpacing: '-0.015em', textWrap: 'balance' }}>{titulo}</h1>
            <p style={{ margin: '12px 0 0', fontSize: 20, fontWeight: 700 }}>
              {precio(destino.precio)}
            </p>
            {destino.descripcion && <p style={{ margin: '14px 0 0', maxWidth: '62ch', fontSize: 17, lineHeight: 1.65, color: tema.muted, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{delDueno(destino.descripcion)}</p>}

            {destino.datos.length > 0 && (
              <dl style={{ display: 'flex', flexWrap: 'wrap', gap: '18px 40px', margin: '28px 0 0' }}>
                {destino.datos.map((d) => (
                  <div key={d.etiqueta}>
                    <dt style={{ fontSize: 14, color: tema.muted }}>{delDueno(d.etiqueta)}</dt>
                    <dd style={{ margin: '2px 0 0', fontSize: 18, fontWeight: 700 }}>{delDueno(d.valor)}</dd>
                  </div>
                ))}
              </dl>
            )}

            {(destino.incluye.length > 0 || destino.aTenerEnCuenta.length > 0) && (
              <div className="dst-listas">
                {destino.incluye.length > 0 && (
                  <div>
                    <h2 style={{ ...h2, fontSize: 20 }}>{t('Qué incluye')}</h2>
                    <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0, display: 'grid', gap: 10 }}>
                      {destino.incluye.map((x) => (
                        <li key={x} style={{ display: 'flex', gap: 10, fontSize: 16, lineHeight: 1.45 }}><Check size={19} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2, color: tema.muted }} />{delDueno(x)}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {destino.aTenerEnCuenta.length > 0 && (
                  <div>
                    <h2 style={{ ...h2, fontSize: 20 }}>{t('Antes de viajar')}</h2>
                    <ul style={{ listStyle: 'disc', margin: '12px 0 0', paddingLeft: 20, display: 'grid', gap: 10 }}>
                      {destino.aTenerEnCuenta.map((x) => <li key={x} style={{ fontSize: 16, lineHeight: 1.45 }}>{delDueno(x)}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sin WhatsApp cargado no hay a quién mandarle el pedido. */}
          {urlWhatsapp && (
            <aside className="dst-lado">
              <Pedido tema={tema} numero={numero} destino={destino} h2={h2} />
            </aside>
          )}
        </div>
      </div>

      <SeccionFlota flota={flota} tema={tema} numero={numero} fondo={tema.surfaceSoft} />

      {testimonios.length > 0 && (
        <section className="tur-container" style={{ paddingTop: 64 }}>
          <h2 style={h2}>{t('Lo que cuentan los pasajeros')}</h2>
          <div className="dst-testimonios">
            {testimonios.slice(0, 3).map((op) => (
              <figure key={op.id} style={{ margin: 0 }}>
                <span role="img" aria-label={t('{n} de 5 estrellas', { n: op.rating })} style={{ display: 'inline-flex', gap: 2, color: '#D97706' }}>
                  {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={16} fill={n <= op.rating ? 'currentColor' : 'none'} aria-hidden="true" />)}
                </span>
                <blockquote style={{ margin: '10px 0 0', fontSize: 16, lineHeight: 1.6 }}>{op.text}</blockquote>
                <figcaption style={{ marginTop: 10, fontSize: 15, color: tema.muted }}>{[op.authorName, op.authorOrigin].filter(Boolean).join(', ')}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {notas.length > 0 && (
        <section className="tur-container" style={{ paddingTop: 64 }}>
          <h2 style={{ ...h2, marginBottom: 24 }}>Para organizar este viaje</h2>
          <ListaNotas tema={tema} notas={notas} href={(n) => n.href} />
        </section>
      )}

      {otros.length > 0 && (
        <section className="tur-container" style={{ padding: '64px 20px' }}>
          <h2 style={h2}>{t('Otros traslados')}</h2>
          <div className="dst-otros">
            {otros.map((o) => (
              <Link key={o.id} href={o.href} className="dst-otro">
                {o.foto && <img src={o.foto} alt="" loading="lazy" style={{ width: 104, height: 78, objectFit: 'cover', borderRadius: Math.min(tema.radius, 10), flexShrink: 0 }} />}
                <span>
                  <strong style={{ display: 'block', fontSize: 17, lineHeight: 1.3 }}>{delDueno(o.nombre)}</strong>
                  <span style={{ display: 'block', marginTop: 4, fontSize: 15, color: tema.muted }}>{precio(o.precio)}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </MarcoSitio>
  )
}

/** Los datos del viaje, que llegan escritos por WhatsApp. Nada es obligatorio: lo que falte se pregunta en la charla. */
function Pedido({ tema, numero, destino, h2 }: { tema: PlantillaTurismoDef; numero: string; destino: DestinoDetalle; h2: React.CSSProperties }) {
  const tr = useTraductor()
  const { t } = tr
  const [origen, setOrigen] = useState('')
  const [fecha, setFecha] = useState('')
  const [hora, setHora] = useState('')
  const [pasajeros, setPasajeros] = useState('2')
  const [valijas, setValijas] = useState('')
  const [notas, setNotas] = useState('')
  const [idaYVuelta, setIdaYVuelta] = useState(true)

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const url = urlWhatsappMensaje(numero, mensajeWhatsappCotizador({ destino: destino.nombre, origen, fecha, hora, pasajeros, valijas, idaYVuelta, notas }, tr))
    if (!url) return
    avisarContacto('whatsapp', destino.id)
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <form onSubmit={enviar} style={{ background: tema.surface, border: `1px solid ${tema.border}`, borderRadius: tema.radius, padding: 22, display: 'grid', gap: 16 }}>
      <div>
        <h2 style={{ ...h2, fontSize: 22 }}>{t('Pedí este traslado')}</h2>
        <p style={{ margin: '6px 0 0', fontSize: 15, lineHeight: 1.5, color: tema.muted }}>{t('Completá lo que sepas y te respondemos por WhatsApp.')}</p>
      </div>
      <label className="dst-campo">{t('¿Dónde te buscamos?')}
        <input type="text" value={origen} onChange={(e) => setOrigen(e.target.value)} placeholder={t('Hotel, aeropuerto o dirección')} maxLength={120} />
      </label>
      <div className="dst-dos">
        <label className="dst-campo">{t('Día')}<input type="date" onFocus={desdeHoy} value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
        <label className="dst-campo">{t('Hora')}<input type="time" value={hora} onChange={(e) => setHora(e.target.value)} /></label>
      </div>
      <div className="dst-dos">
        <label className="dst-campo">{t('Pasajeros')}
          <select value={pasajeros} onChange={(e) => setPasajeros(e.target.value)}>
            {['1', '2', '3', '4', '5', '6', '7', '8'].map((n) => <option key={n} value={n}>{n}</option>)}
            <option value={t('Más de 8')}>{t('Más de 8')}</option>
          </select>
        </label>
        <label className="dst-campo">{t('Valijas')}
          <select value={valijas} onChange={(e) => setValijas(e.target.value)}><OpcionesDeValijas /></select>
        </label>
      </div>
      <div className="dst-dos" role="radiogroup" aria-label={t('Tipo de viaje')}>
        <label className="dst-opcion"><input type="radio" name="viaje" checked={idaYVuelta} onChange={() => setIdaYVuelta(true)} /><span>{t('Ida y vuelta')}</span></label>
        <label className="dst-opcion"><input type="radio" name="viaje" checked={!idaYVuelta} onChange={() => setIdaYVuelta(false)} /><span>{t('Solo ida')}</span></label>
      </div>
      <label className="dst-campo">{t('Algo más (opcional)')}
        <input type="text" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder={t('Número de vuelo, silla de bebé...')} maxLength={200} />
      </label>
      <button type="submit" className="trs-btn" style={{ background: VERDE_WHATSAPP, color: '#FFFFFF', borderRadius: 12, width: '100%' }}>
        <IconoWhatsapp size={19} /> {t('Enviar por WhatsApp')}
      </button>
    </form>
  )
}
