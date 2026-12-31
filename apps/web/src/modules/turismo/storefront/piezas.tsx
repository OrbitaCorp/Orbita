// Piezas que comparten la portada de Traslados y la página de cada destino: los botones para llamar y escribir, y la
// flota. Los colores salen siempre de la plantilla elegida; el verde es solo para lo que abre WhatsApp.

import { useState, type CSSProperties } from 'react'
import { Car, Luggage, Phone, Snowflake, Users } from 'lucide-react'
import {
  fondoFuerte,
  mensajeWhatsappVehiculo,
  telefonoLegible,
  urlLlamar,
  urlWhatsappMensaje,
  type PlantillaTurismoDef,
  type VehiculoTurismo,
} from '../tipos'
import { useTraductor } from './IdiomaDelSitio'

// Google Fonts de los títulos que no están en el <link> de siempre (Playfair Display y Plus Jakarta Sans), por plantilla.
export const FUENTE_TITULOS: Partial<Record<string, string>> = {
  'turismo-aventura': 'Archivo:wght@600;700;800',
  'turismo-iguazu': 'Fraunces:wght@600;700;800',
  'turismo-fauna': 'Poppins:wght@600;700;800',
  'turismo-ruinas': 'Oswald:wght@500;600;700',
  'turismo-ruta': 'Rubik:wght@600;700;800',
}

/** Verde de WhatsApp oscurecido: con texto blanco da 5:1 (el de la marca, #25D366, no llega a 2:1). */
export const VERDE_WHATSAPP = '#15803D'

export function IconoWhatsapp({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" />
      <path d="M12 0C5.373 0 0 5.373 0 12c0 2.124.558 4.118 1.528 5.845L.057 23.882l6.2-1.624A11.944 11.944 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.8 9.8 0 01-5.007-1.372l-.36-.213-3.681.965.982-3.594-.235-.369A9.818 9.818 0 012.182 12C2.182 6.57 6.57 2.182 12 2.182S21.818 6.57 21.818 12 17.43 21.818 12 21.818z" />
    </svg>
  )
}

/** Las opciones de «Valijas» de los dos formularios. Sin elegir, el mensaje no las nombra. */
export function OpcionesDeValijas() {
  const { t } = useTraductor()
  return (
    <>
      <option value="">{t('Elegí...')}</option>
      <option value={t('Sin valijas')}>{t('Sin valijas')}</option>
      {['1', '2', '3', '4', '5', '6'].map((n) => <option key={n} value={n}>{n}</option>)}
      <option value={t('Más de 6')}>{t('Más de 6')}</option>
    </>
  )
}

/** Estilos de estas piezas. Van una vez por página, con el color de foco de la plantilla. */
export function EstiloPiezas({ tema }: { tema: PlantillaTurismoDef }) {
  return (
    <style>{`
      .trs-btn { display: inline-flex; align-items: center; justify-content: center; gap: 9px; min-height: 48px; padding: 0 20px; font-size: 16px; font-weight: 700; font-family: inherit; text-decoration: none; border: none; cursor: pointer; transition: opacity 180ms ease; }
      .trs-btn:hover { opacity: 0.9; }
      .trs-btn:focus-visible, .trs-link:focus-visible, .trs-mini:focus-visible, .trs-idioma:focus-visible { outline: 3px solid ${tema.accent}; outline-offset: 2px; }
      .trs-link { text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1px; cursor: pointer; }
      .trs-barra { display: none; }
      .trs-flota { display: grid; gap: 24px; }
      .trs-flota--2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .trs-flota--3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .trs-vehiculo { position: relative; overflow: hidden; min-width: 0; }
      .trs-vehiculo-foto { position: relative; aspect-ratio: 4 / 3; overflow: hidden; }
      .trs-vehiculo-foto > img { display: block; width: 100%; height: 100%; object-fit: cover; }
      .trs-vehiculo-texto { padding: 18px 20px 20px; }
      .trs-vehiculo--tarjetas[data-solo='true'], .trs-vehiculo--banda[data-solo='true'] { display: grid; grid-template-columns: 1.25fr 1fr; align-items: center; }
      .trs-vehiculo[data-solo='true'] > .trs-vehiculo-texto { padding: clamp(20px, 3.4vw, 40px); }
      .trs-vehiculo--banda > .trs-vehiculo-texto { padding-left: 0; padding-right: 0; }
      .trs-flota[data-forma='filas'] { gap: 0; }
      .trs-vehiculo--filas { display: grid; grid-template-columns: minmax(0, 380px) 1fr; align-items: center; gap: clamp(20px, 5vw, 64px); padding: 28px 0; }
      .trs-vehiculo--filas > .trs-vehiculo-texto, .trs-vehiculo--filas[data-solo='true'] > .trs-vehiculo-texto { padding: 0; }
      @media (min-width: 768px) { .trs-flota--2[data-forma='foto'] > :last-child:nth-child(odd) { grid-column: 1 / -1; } }
      .trs-vehiculo--foto { display: flex; align-items: flex-end; min-height: 380px; }
      .trs-vehiculo--foto[data-solo='true'] { min-height: clamp(360px, 46vw, 560px); }
      .trs-vehiculo--foto > .trs-vehiculo-foto { position: absolute; inset: 0; aspect-ratio: auto; }
      .trs-vehiculo--foto > .trs-vehiculo-foto::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(180deg, rgba(8,10,14,0.05) 25%, rgba(8,10,14,0.62) 60%, rgba(8,10,14,0.94) 100%); }
      .trs-vehiculo--foto > .trs-vehiculo-foto > .trs-mini { top: 12px; bottom: auto; z-index: 2; }
      .trs-vehiculo--foto > .trs-vehiculo-texto { position: relative; pointer-events: none; }
      .trs-vehiculo--foto > .trs-vehiculo-texto > a { pointer-events: auto; }
      .tur-titulo { margin: 0; font-size: clamp(26px, 3.2vw, 38px); font-weight: 800; line-height: 1.15; letter-spacing: -0.02em; text-wrap: balance;${tema.diseno.cabecera === 'fuerte' ? ' text-transform: uppercase; letter-spacing: 0;' : ''} }
      .trs-mini { position: absolute; right: 12px; bottom: 12px; width: 84px; height: 63px; padding: 0; border: 2px solid #FFFFFF; border-radius: 8px; overflow: hidden; cursor: pointer; background: none; }
      .trs-mini img { width: 100%; height: 100%; object-fit: cover; display: block; }
      @media (max-width: 767px) {
        .trs-barra { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 10px; position: fixed; left: 0; right: 0; bottom: 0; z-index: 50; padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); }
        .trs-con-barra { padding-bottom: calc(69px + env(safe-area-inset-bottom)); }
        .trs-solo-pc { display: none !important; }
        .trs-vehiculo[data-solo='true'], .trs-vehiculo--filas { grid-template-columns: 1fr; }
        .trs-vehiculo--filas { gap: 16px; }
        .trs-vehiculo--banda[data-solo='true'] > .trs-vehiculo-texto { padding: 18px 0 0; }
        /* De a uno, con el siguiente asomado: se entiende que se desliza sin tener que explicarlo. */
        .trs-flota--2, .trs-flota--3 { display: flex; gap: 14px; overflow-x: auto; scroll-snap-type: x mandatory; margin: 0 -20px; padding: 0 20px 6px; scroll-padding: 0 20px; -webkit-overflow-scrolling: touch; }
        .trs-flota--2 > .trs-vehiculo, .trs-flota--3 > .trs-vehiculo { flex: 0 0 84%; scroll-snap-align: start; }
      }
      @media (prefers-reduced-motion: reduce) { .trs-btn { transition: none; } }
    `}</style>
  )
}

interface ContactoProps {
  tema: PlantillaTurismoDef
  numero: string
  /** Link de WhatsApp ya armado, con el mensaje que corresponde a la página. */
  urlWhatsapp: string | null
}

/** En el celular, siempre a mano abajo: llamar o escribir. En la computadora no se dibuja. */
export function BarraContacto({ tema, numero, urlWhatsapp }: ContactoProps) {
  const { t } = useTraductor()
  const llamar = urlLlamar(numero)
  if (!llamar && !urlWhatsapp) return null
  return (
    <div className="trs-barra" style={{ background: tema.surface, borderTop: `1px solid ${tema.border}` }}>
      {llamar && (
        <a href={llamar} className="trs-btn" style={{ background: tema.primary, color: tema.onPrimary, borderRadius: 12 }}>
          <Phone size={18} aria-hidden="true" /> {t('Llamar')}
        </a>
      )}
      {urlWhatsapp && (
        <a href={urlWhatsapp} target="_blank" rel="noopener noreferrer" className="trs-btn" style={{ background: VERDE_WHATSAPP, color: '#FFFFFF', borderRadius: 12 }}>
          <IconoWhatsapp size={18} /> WhatsApp
        </a>
      )}
    </div>
  )
}

/** En la computadora casi nadie llama con un clic: se muestra el número para marcarlo. */
export function TelefonoVisible({ numero, color, size = 15 }: { numero: string; color: string; size?: number }) {
  const llamar = urlLlamar(numero)
  if (!llamar) return null
  return (
    <a href={llamar} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color, fontSize: size, fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
      <Phone size={size} aria-hidden="true" /> {telefonoLegible(numero)}
    </a>
  )
}

type FormaVehiculos = PlantillaTurismoDef['diseno']['vehiculos']

function Vehiculo({ v, tema, numero, solo, esPreview }: { v: VehiculoTurismo; tema: PlantillaTurismoDef; numero: string; solo: boolean; esPreview: boolean }) {
  const tr = useTraductor()
  const { t } = tr
  const [interior, setInterior] = useState(false)
  const forma = tema.diseno.vehiculos
  const oscuro = forma === 'foto' || forma === 'banda'
  const color = oscuro ? '#FFFFFF' : tema.text
  const apagado = oscuro ? 'rgba(255,255,255,0.86)' : tema.muted
  const principal = interior && v.foto2 ? v.foto2 : v.foto
  const otra = interior ? v.foto : v.foto2
  const url = urlWhatsappMensaje(numero, mensajeWhatsappVehiculo(v.nombre, tr))
  const datos = [
    v.pasajeros > 0 && { Icono: Users, texto: v.pasajeros === 1 ? t('1 pasajero') : t('Hasta {n} pasajeros', { n: v.pasajeros }) },
    v.valijas > 0 && { Icono: Luggage, texto: v.valijas === 1 ? t('1 valija') : t('{n} valijas', { n: v.valijas }) },
    v.aire && { Icono: Snowflake, texto: t('Aire acondicionado') },
  ].filter((d) => d !== false)

  return (
    <article className={`trs-vehiculo trs-vehiculo--${forma}`} data-solo={solo} style={ESTILO_VEHICULO[forma](tema)}>
      <div className="trs-vehiculo-foto" style={{ background: forma === 'banda' ? 'rgba(255,255,255,0.12)' : tema.surfaceSoft, borderRadius: forma === 'filas' || forma === 'banda' ? tema.radius : undefined }}>
        {principal ? (
          <img src={principal} alt={interior ? t('{nombre}, por dentro', { nombre: v.nombre }) : v.nombre} loading="lazy" />
        ) : (
          <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: forma === 'banda' ? apagado : tema.muted }}><Car size={44} aria-hidden="true" /></div>
        )}
        {v.foto && v.foto2 && (
          <button type="button" className="trs-mini" onClick={() => setInterior((x) => !x)} aria-label={t(interior ? 'Ver el vehículo por fuera' : 'Ver el vehículo por dentro')}>
            <img src={otra} alt="" loading="lazy" />
          </button>
        )}
      </div>
      <div className="trs-vehiculo-texto" style={{ color }}>
        <h3 style={{ margin: 0, fontFamily: tema.fontHeading, fontSize: solo ? 26 : 20, fontWeight: 700, lineHeight: 1.25 }}>{v.nombre}</h3>
        {datos.length > 0 && (
          <ul style={{ listStyle: 'none', margin: '12px 0 0', padding: 0, display: 'flex', flexWrap: 'wrap', gap: '8px 18px' }}>
            {datos.map(({ Icono, texto }) => (
              <li key={texto} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 15 }}>
                <Icono size={17} aria-hidden="true" style={{ color: apagado }} /> {texto}
              </li>
            ))}
          </ul>
        )}
        {v.detalle && <p style={{ margin: '12px 0 0', fontSize: 15, lineHeight: 1.55, color: apagado }}>{tr.d(v.detalle)}</p>}
        {url && (
          <a href={esPreview ? undefined : url} target="_blank" rel="noopener noreferrer" className="trs-link" style={{ display: 'inline-block', marginTop: 8, padding: '10px 0', fontSize: 15, fontWeight: 600, color }}>
            {t('Consultar por este vehículo')}
          </a>
        )}
      </div>
    </article>
  )
}

const ESTILO_VEHICULO: Record<FormaVehiculos, (tema: PlantillaTurismoDef) => CSSProperties> = {
  tarjetas: (tema) => ({ background: tema.surface, border: `1px solid ${tema.border}`, borderRadius: tema.radius }),
  filas: (tema) => ({ borderTop: `1px solid ${tema.border}` }),
  foto: (tema) => ({ borderRadius: tema.radius, background: '#0B0F17' }),
  banda: () => ({}),
}

/** La flota, en la forma de la plantilla. Sin vehículos cargados no se dibuja nada. */
export function SeccionFlota({ flota, tema, numero, esPreview = false, fondo }: { flota: VehiculoTurismo[]; tema: PlantillaTurismoDef; numero: string; esPreview?: boolean; fondo?: string }) {
  const { t } = useTraductor()
  if (flota.length === 0) return null
  const forma = tema.diseno.vehiculos
  const n = flota.length
  // De a dos cuando son dos o cuatro, o cuando la foto es la protagonista; si no, de a tres.
  const columnas = n === 1 || forma === 'filas' ? 1 : n === 2 || n === 4 || forma === 'foto' ? 2 : 3
  const banda = forma === 'banda'
  return (
    <section id="flota" style={{ padding: '64px 0', background: banda ? fondoFuerte(tema) : fondo ?? tema.bg, color: banda ? '#FFFFFF' : undefined }}>
      <div className="tur-container">
        <h2 className="tur-titulo" style={{ margin: '0 0 24px', fontFamily: tema.fontHeading, textAlign: tema.diseno.cabecera === 'centrada' ? 'center' : undefined }}>
          {t(n === 1 ? 'El vehículo en el que viajás' : 'Los vehículos en los que viajás')}
        </h2>
        <div className={`trs-flota trs-flota--${columnas}`} data-forma={forma}>
          {flota.map((v) => <Vehiculo key={v.id} v={v} tema={tema} numero={numero} solo={n === 1} esPreview={esPreview} />)}
        </div>
      </div>
    </section>
  )
}
