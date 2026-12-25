// El sitio público de un negocio de alquileres: lo que ven sus clientes para
// reservar. Manda la marca del negocio: cada modo trae un tema (verde para
// canchas, rosa para salones, terracota para alojamiento) que redefine los
// tokens --color-* adentro de .als, así las piezas rv- se pintan solas.
// Claro por defecto (es el sitio de un negocio, no una app), con fotos grandes
// y una sola acción por pantalla: reservar. El visitante puede ponerlo en
// oscuro con el sol o la luna de la cabecera (modoSitio del kit): los mismos
// tokens, de noche, y el cambio se funde.
//
// Header fijo con el nombre y tres links; en celular, un botón de reservar
// fijo al pie que no tapa el contenido: el sitio entero (pie incluido) deja
// abajo el lugar que ocupa la barra.
//
// --color-muted va un punto más oscuro que el del panel: los textos
// secundarios caen sobre los fondos tintados del tema y con el gris de
// siempre no llegaban a 4.5:1 (AA).
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { ArrowRight, LayoutDashboard, MapPin, MessageCircle, Phone } from 'lucide-react'
import { OrbitaLogo } from '@/design-system/components/OrbitaLogo'
import { hhmm, DIAS_CORTOS } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import type { GrupoNoches } from '@/lib/reservas/estadia'
import { palabrasDe, type NegocioAlquiler, type TipoAlquiler } from '../datos'
import { linkLlamar, linkWhatsApp } from '../datos/textos'
import { EstiloReservas } from '@/design-system/reservas/estilo'
import { BotonTema, useModoSitio } from '@/design-system/reservas/modoSitio'
import { useSitio, type PaginaSitio } from './rutas'
import { PLANTILLA_DE_FABRICA, cargarFuentes, cssDePlantilla, esPlantilla, plantillaPorId, type PlantillaAlojamiento } from './plantillas/catalogo'
import { CSS_PLANTILLAS } from './plantillas/estilo'

// Los links salen del contexto (rutas.ts): la demo o el sitio de un negocio real.
// `ruta` queda exportada para el panel de la demo, que linkea a su sitio de ejemplo.
export { rutaDemo as ruta } from './rutas'
export type { PaginaSitio }

const TEMAS: Record<TipoAlquiler, string> = {
  cancha: '--color-primary: #15803D; --color-primary-h: #166534; --color-primary-bg: #DCFCE7; --chip-primary-fg: #166534; --color-surface: #F3F7F4; --color-surface-alt: #E8F0EA;',
  bloque: '--color-primary: #DB2777; --color-primary-h: #BE185D; --color-primary-bg: #FCE7F3; --chip-primary-fg: #9D174D; --color-surface: #FDF5F9; --color-surface-alt: #FBE4EF;',
  estadia: '--color-primary: #B45309; --color-primary-h: #92400E; --color-primary-bg: #FEF3C7; --chip-primary-fg: #92400E; --color-surface: #FBF6EF; --color-surface-alt: #F3EADB;',
}

export const CSS_SITIO = `
  /* --rv-tope: los 40 px de la tira de la demo, que en el producto real no existe. */
  .als { --rv-tope: 40px; box-sizing: border-box; min-height: 100vh; background: var(--color-bg); color: var(--color-body); font-size: 15px; line-height: 1.5;
    --color-bg: #FFFFFF; --color-border: #E6E8EC; --color-border-strong: #CBD1DA; --color-text: #0F172A; --color-body: #334155; --color-muted: #5A6A80; --color-subtle: #94A3B8;
    --color-on-primary: #FFFFFF; --color-success: #15803D; --color-success-bg: #DCFCE7; --chip-success-fg: #166534; --color-warning: #B45309; --color-warning-bg: #FEF3C7; --chip-warning-fg: #92400E;
    --color-error: #B91C1C; --color-error-bg: #FEE2E2; --chip-error-fg: #991B1B; }
  .als[data-tipo='cancha'] { ${TEMAS.cancha} }
  .als[data-tipo='bloque'] { ${TEMAS.bloque} }
  .als[data-tipo='estadia'] { ${TEMAS.estadia} }
  /* Oscuro, a elección del visitante: los neutros de noche y la marca de cada modo un punto más clara, para leerse sobre el fondo. */
  .als[data-oscuro='true'] { color-scheme: dark;
    --color-bg: #0F1217; --color-border: #2A323D; --color-border-strong: #3E4855; --color-text: #F1F5F9; --color-body: #CBD5E1; --color-muted: #9AA8BA; --color-subtle: #6B7A8C;
    --color-success: #4ADE80; --color-success-bg: #14532D; --chip-success-fg: #86EFAC; --color-warning: #FBBF24; --color-warning-bg: #78350F; --chip-warning-fg: #FCD34D;
    --color-error: #F87171; --color-error-bg: #7F1D1D; --chip-error-fg: #FCA5A5; }
  .als[data-oscuro='true'][data-tipo='cancha'] { --color-primary: #4ADE80; --color-primary-h: #22C55E; --color-primary-bg: #14532D; --chip-primary-fg: #86EFAC; --color-on-primary: #052E16; --color-surface: #131C16; --color-surface-alt: #1A2620; }
  .als[data-oscuro='true'][data-tipo='bloque'] { --color-primary: #F472B6; --color-primary-h: #EC4899; --color-primary-bg: #831843; --chip-primary-fg: #F9A8D4; --color-on-primary: #3B0A2A; --color-surface: #1D151B; --color-surface-alt: #2A1C25; }
  .als[data-oscuro='true'][data-tipo='estadia'] { --color-primary: #FBBF24; --color-primary-h: #F59E0B; --color-primary-bg: #78350F; --chip-primary-fg: #FCD34D; --color-on-primary: #1C1206; --color-surface: #1B1711; --color-surface-alt: #27211A; }
  /* Sol o luna (BotonTema del kit). */
  .als-tema { width: 40px; height: 40px; flex-shrink: 0; border-radius: 8px; border: 1px solid var(--color-border); background: transparent; color: var(--color-body); display: grid; place-items: center; cursor: pointer; }
  .als-tema:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  @media (hover: hover) { .als-tema:hover { border-color: var(--color-border-strong); color: var(--color-text); } }
  /* Solo los costados: si fuera "padding" entero, el pie (que también es .als-cont) perdía el aire de arriba y abajo en celular. */
  .als-cont { max-width: 1080px; margin: 0 auto; padding-inline: 24px; }
  .als-header { position: sticky; top: var(--rv-tope, 0px); z-index: 50; background: color-mix(in srgb, var(--color-bg) 92%, transparent); backdrop-filter: blur(8px); border-bottom: 1px solid var(--color-border); }
  .als-header-in { display: flex; align-items: center; gap: 16px; height: 64px; }
  .als-marca { display: flex; align-items: center; gap: 10px; min-height: 44px; text-decoration: none; color: var(--color-text); min-width: 0; }
  .als-marca:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 10px; }
  .als-marca-sigla { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; background: var(--color-primary); color: var(--color-on-primary); font-weight: 700; font-size: 13px; flex-shrink: 0; }
  .als-marca b { font-size: 15px; font-weight: 700; letter-spacing: -0.01em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .als-nav { display: flex; align-items: center; gap: 4px; margin-left: auto; }
  .als-nav a { display: inline-flex; align-items: center; min-height: 40px; padding: 0 12px; border-radius: 8px; font-size: 14px; font-weight: 500; color: var(--color-body); text-decoration: none; }
  .als-nav a[aria-current='page'] { color: var(--color-text); font-weight: 600; background: var(--color-surface); }
  .als-nav a:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .als-main { padding-bottom: 48px; }
  .als-sec { padding: 40px 0 0; }
  .als-sec-cab { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px 20px; flex-wrap: wrap; margin-bottom: 18px; }
  .als-sec-cab h2 { font-size: 22px; line-height: 1.2; font-weight: 700; letter-spacing: -0.02em; color: var(--color-text); margin: 0; }
  .als-sec-cab p { margin: 4px 0 0; color: var(--color-muted); font-size: 14px; }
  .als-link { display: inline-flex; align-items: center; gap: 5px; font-size: 14px; font-weight: 600; color: var(--color-primary); text-decoration: none; min-height: 40px; }
  .als-link:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 6px; }

  /* Hero: foto grande a la izquierda, texto a la derecha; en celular, apilado. */
  .als-hero { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr); gap: 32px; align-items: center; padding: 32px 0 8px; }
  .als-hero--sin-foto { grid-template-columns: minmax(0, 1fr); }
  .als-hero-foto { aspect-ratio: 4 / 3; border-radius: 16px; overflow: hidden; background: var(--color-surface-alt); }
  .als-hero-foto img { width: 100%; height: 100%; object-fit: cover; }
  .als-hero h1 { font-size: clamp(28px, 4vw, 40px); line-height: 1.08; font-weight: 700; letter-spacing: -0.03em; color: var(--color-text); margin: 10px 0 0; text-wrap: balance; }
  .als-hero p { font-size: 16px; line-height: 1.6; color: var(--color-body); margin: 14px 0 0; max-width: 48ch; }
  .als-hero-datos { display: flex; gap: 0; margin: 22px 0 0; padding: 0; list-style: none; border: 1px solid var(--color-border); border-radius: 12px; overflow: hidden; max-width: 460px; }
  .als-hero-datos li { flex: 1; padding: 12px 14px; border-left: 1px solid var(--color-border); min-width: 0; }
  .als-hero-datos li:first-child { border-left: none; }
  .als-hero-datos b { display: block; font-family: var(--rv-mono); font-size: 20px; font-weight: 600; color: var(--color-text); letter-spacing: -0.02em; }
  .als-hero-datos span { display: block; font-size: 12px; color: var(--color-muted); margin-top: 3px; }
  .als-hero-ctas { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 22px; }

  /* Tarjetas con foto */
  .als-tarjetas { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
  .als-tarjeta { display: flex; flex-direction: column; border: 1px solid var(--color-border); border-radius: 14px; overflow: hidden; background: var(--color-bg); min-width: 0; text-decoration: none; color: inherit; }
  .als-tarjeta-foto { aspect-ratio: 16 / 10; background: var(--color-surface-alt); overflow: hidden; }
  .als-tarjeta-foto img { width: 100%; height: 100%; object-fit: cover; }
  .als-tarjeta-cuerpo { padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
  .als-tarjeta h3 { font-size: 17px; font-weight: 700; color: var(--color-text); margin: 0; letter-spacing: -0.01em; }
  .als-tarjeta-sub { font-size: 13.5px; color: var(--color-muted); }
  .als-precio { font-family: var(--rv-mono); font-size: 15px; font-weight: 600; color: var(--color-text); }
  .als-precio small { font-family: inherit; font-size: 12px; font-weight: 500; color: var(--color-muted); }
  .als-precio-fila { display: flex; align-items: center; justify-content: space-between; gap: 4px 12px; flex-wrap: wrap; }
  .als-horas { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
  /* Los próximos tres horarios de una cancha, en una sola fila: con la flecha de "más" como cuarto chip, la flecha quedaba sola en un renglón. */
  .als-horas--3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .als-horas--3 .als-hora { justify-content: center; padding: 0 6px; white-space: nowrap; }
  .als-hora { display: inline-flex; align-items: center; min-height: 36px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--color-border); font-family: var(--rv-mono); font-size: 13px; color: var(--color-text); text-decoration: none; }
  .als-hora:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  @media (hover: hover) { .als-hora:hover { border-color: var(--color-primary); color: var(--color-primary); } }

  /* Paquetes */
  .als-paquetes { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; }
  .als-paquete { border: 1px solid var(--color-border); border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 10px; }
  .als-paquete[data-destacado='true'] { border-color: var(--color-primary); box-shadow: 0 0 0 1px var(--color-primary); }
  .als-paquete ul { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; font-size: 14px; color: var(--color-body); }
  .als-paquete li { display: flex; gap: 8px; align-items: flex-start; }
  .als-paquete li::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--color-primary); margin-top: 7px; flex-shrink: 0; }
  .als-extras { display: flex; flex-wrap: wrap; gap: 8px; }

  /* Galería y detalle. La grilla depende de cuántas fotos hay (data-n): con
     cuatro, tres o menos quedaban celdas vacías (una propiedad nueva trae una sola). */
  .als-galeria { display: grid; grid-template-columns: 2fr 1fr 1fr; grid-template-rows: 220px 220px; gap: 8px; border-radius: 16px; overflow: hidden; }
  .als-galeria > button { padding: 0; border: none; background: var(--color-surface-alt); cursor: pointer; overflow: hidden; }
  .als-galeria > button:first-child { grid-row: span 2; }
  .als-galeria[data-n='4'] > button:nth-child(4) { grid-column: span 2; }
  .als-galeria[data-n='3'] { grid-template-columns: 2fr 1fr; }
  .als-galeria[data-n='2'] { grid-template-columns: 1fr 1fr; grid-template-rows: 340px; }
  .als-galeria[data-n='1'] { grid-template-columns: minmax(0, 1fr); grid-template-rows: 380px; }
  .als-galeria[data-n='2'] > button:first-child, .als-galeria[data-n='1'] > button:first-child { grid-row: auto; }
  .als-galeria img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .als-galeria > button:focus-visible { outline: 3px solid var(--color-primary); outline-offset: -3px; }
  .als-detalle { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 32px; align-items: start; padding-top: 24px; }
  .als-lateral { position: sticky; top: calc(var(--rv-tope, 0px) + 80px); }
  .als-comodidades { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 16px; margin: 0; padding: 0; list-style: none; font-size: 14px; color: var(--color-body); }
  .als-comodidades li { display: flex; align-items: center; gap: 8px; }
  .als-mapa { aspect-ratio: 16 / 9; border-radius: 12px; overflow: hidden; border: 1px solid var(--color-border); background: var(--color-surface-alt); }
  .als-mapa iframe { width: 100%; height: 100%; border: 0; display: block; }

  /* El dueño, en su propio sitio: el atajo a su panel. */
  .als-panel { display: inline-flex; align-items: center; gap: 7px; min-height: 40px; padding: 0 13px; border-radius: 8px; border: 1px solid var(--color-border-strong); color: var(--color-text); font-size: 14px; font-weight: 600; text-decoration: none; white-space: nowrap; }
  .als-panel:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  @media (max-width: 768px) { .als-panel { min-height: 44px; } }
  /* En celular el nombre del negocio necesita el lugar: queda el ícono. */
  @media (max-width: 480px) { .als-panel { width: 44px; padding: 0; justify-content: center; flex-shrink: 0; } .als-panel span { display: none; } .als-header-in { gap: 8px; } }

  /* Pasos */
  .als-pasos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
  .als-paso { padding: 18px; border-radius: 14px; background: var(--color-surface); }
  .als-paso b { display: block; font-size: 15px; color: var(--color-text); margin: 10px 0 4px; }
  .als-paso p { margin: 0; font-size: 13.5px; color: var(--color-muted); line-height: 1.5; }
  .als-paso-n { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; background: var(--color-primary); color: var(--color-on-primary); font-family: var(--rv-mono); font-size: 13px; font-weight: 600; }

  /* Ubicación y pie */
  .als-ubicacion { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 24px; align-items: start; }
  .als-horarios { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; }
  .als-horarios li { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-top: 1px solid var(--color-border); font-size: 14px; }
  .als-horarios li:first-child { border-top: none; }
  .als-horarios li[data-cerrado='true'] { color: var(--color-muted); }
  /* El monto de la derecha no se parte ("$98.000 la / noche" en celular): se parte el rótulo. */
  .als-horarios li > .rv-num:last-child { flex-shrink: 0; text-align: right; }
  .als-pie { margin-top: 56px; padding-block: 24px 32px; border-top: 1px solid var(--color-border); font-size: 13px; color: var(--color-muted); display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; align-items: center; }
  .als-pie a { color: inherit; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }

  /* Botón fijo al pie en celular */
  .als-cta-movil { display: none; }

  @media (max-width: 1024px) { .als-detalle { grid-template-columns: minmax(0, 1fr) 320px; } }
  @media (max-width: 860px) {
    .als-hero { grid-template-columns: minmax(0, 1fr); gap: 20px; padding-top: 20px; }
    .als-detalle { grid-template-columns: minmax(0, 1fr); }
    .als-lateral { position: static; }
    .als-ubicacion { grid-template-columns: minmax(0, 1fr); }
    .als-galeria, .als-galeria[data-n] { grid-template-columns: 1fr 1fr; grid-template-rows: 200px 140px; }
    .als-galeria > button:first-child, .als-galeria[data-n] > button:first-child { grid-column: span 2; grid-row: auto; }
    .als-galeria > button:nth-child(n + 4) { display: none; }
    .als-galeria[data-n='2'] > button:nth-child(2) { grid-column: span 2; }
    .als-galeria[data-n='1'] { grid-template-rows: 220px; }
  }
  /* Lo que se enfoca con el teclado (las flechas en las opciones de la reserva) no queda escondido
     debajo del header fijo: 40 de la tira de la demo más el header. */
  html:has(.als) { scroll-padding-top: 112px; }
  html:has(.als[data-real='true']) { scroll-padding-top: 72px; }
  @media (max-width: 768px) {
    /* Ni detrás de la barra fija de reservar. */
    html:has(.als[data-cta='true']) { scroll-padding-bottom: calc(86px + env(safe-area-inset-bottom, 0px)); }
    .als-cont { padding-inline: 16px; }
    .als-nav a:not([data-fijo]) { display: none; }
    .als-nav a { white-space: nowrap; }
    /* Lo que se toca con el dedo, de 44 px. */
    .als-nav a, .als-link, .als-hora { min-height: 44px; }
    .als-tema { width: 44px; height: 44px; }
    /* La barra mide 10 + 48 + 10 px más el borde y el área segura del iPhone: todo el sitio deja ese lugar abajo. */
    /* --rv-pie es la variable del kit para que los avisos salgan encima de la barra. */
    .als[data-cta='true'] { --rv-pie: calc(64px + env(safe-area-inset-bottom)); padding-bottom: calc(72px + env(safe-area-inset-bottom)); }
    .als-cta-movil { display: flex; position: fixed; left: 0; right: 0; bottom: 0; z-index: 60; padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); background: color-mix(in srgb, var(--color-bg) 94%, transparent); backdrop-filter: blur(8px); border-top: 1px solid var(--color-border); gap: 10px; align-items: center; }
    .als-cta-movil > div { flex: 1; min-width: 0; font-size: 13px; color: var(--color-muted); }
    .als-cta-movil b { display: block; font-size: 14px; color: var(--color-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .als-pasos { grid-template-columns: minmax(0, 1fr); }
    .als-sec { padding-top: 32px; }
    .als-hero-ctas .rv-btn { flex: 1 1 100%; }
  }
  @media (max-width: 480px) {
    .als-hero-datos li { padding: 10px; } .als-hero-datos b { font-size: 17px; } .als-tarjetas { grid-template-columns: minmax(0, 1fr); } .als-comodidades { grid-template-columns: minmax(0, 1fr); }
    /* Con la barra de reservar al pie, el link del header sobra y le come el lugar al nombre del negocio. */
    .als[data-cta='true'] .als-nav a[data-accion] { display: none; }
    /* Sitio real: el link de la página en la que ya se está no hace falta, y con dos links el nombre del negocio no entraba. */
    .als[data-real='true'] .als-nav a[aria-current='page'] { display: none; }
  }
`

/**
 * La plantilla con la que se viste el sitio de un alojamiento: la que eligió el
 * dueño, o la que se está mirando con ?plantilla= (vista previa). null en las
 * canchas y los salones, que no tienen plantillas.
 */
export function usePlantilla(negocio: NegocioAlquiler): PlantillaAlojamiento | null {
  const { query } = useRouter()
  if (negocio.tipo !== 'estadia') return null
  return plantillaPorId(esPlantilla(query.plantilla) ? query.plantilla : negocio.apariencia?.plantilla ?? PLANTILLA_DE_FABRICA)
}

/** Si este navegador tiene abierta la sesión del panel de este negocio. Solo en un sitio real. */
function useEsDelNegocio(real: boolean): boolean {
  const [es, setEs] = useState(false)
  useEffect(() => {
    if (!real) return
    let vigente = true
    fetch('/api/auth/has-session?channel=panel')
      .then(r => r.json())
      .then((d: { exists?: boolean }) => { if (vigente) setEs(!!d.exists) })
      .catch(() => { /* sin saberlo, no se ofrece */ })
    return () => { vigente = false }
  }, [real])
  return es
}

interface Props {
  negocio: NegocioAlquiler
  pagina: PaginaSitio
  /** El botón fijo al pie en celular. Sin esto, no se muestra. */
  cta?: { texto: string; sub?: string; href?: string; onClick?: () => void; deshabilitado?: boolean }
  /** La portada: hay plantillas que ponen la cabecera encima de la foto. */
  portada?: boolean
  children: ReactNode
}

export default function Sitio({ negocio, pagina, cta, portada = false, children }: Props) {
  const tipo = negocio.tipo
  const { real, ruta, miReserva } = useSitio()
  const plantilla = usePlantilla(negocio)
  useEffect(() => { if (plantilla) cargarFuentes(plantilla) }, [plantilla])
  const oscuro = useModoSitio('alquileres', plantilla?.oscuro ?? false)
  const esDelNegocio = useEsDelNegocio(real)
  const panel = real ? '/panel' : `/alquileres-demo/panel?tipo=${tipo}`
  const encima = portada && (plantilla?.id === 'horizonte' || plantilla?.id === 'refugio')
  const sigla = negocio.nombre.split(' ').filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase()
  // En el sitio real no hay "Mis reservas" (no hay cuenta): si se reservó desde este navegador, va el enlace a esa reserva.
  const nav: { id: PaginaSitio; label: string; href: string; fijo?: boolean }[] = [
    { id: 'inicio', label: 'Inicio', href: ruta('inicio', tipo) },
    { id: 'reserva', label: palabrasDe(negocio).verbo, href: ruta('reserva', tipo), fijo: true },
    ...(real ? (miReserva ? [{ id: 'mis-reservas' as const, label: 'Mi reserva', href: miReserva, fijo: true }] : []) : [{ id: 'mis-reservas' as const, label: 'Mis reservas', href: ruta('mis-reservas', tipo), fijo: true }]),
  ]
  const ctaAncho = { flex: cta?.sub ? '0 0 auto' : 1 }
  const donde = [negocio.direccion, negocio.ciudad].filter(Boolean).join(', ')
  return (
    // --rv-tope: en el sitio real no está la tira de la demo.
    <div className="rv als" data-tipo={tipo} data-real={real || undefined} data-oscuro={oscuro || undefined} data-cta={cta ? true : undefined} data-plantilla={plantilla?.id} data-encima={encima || undefined} style={real ? ({ '--rv-tope': '0px' } as CSSProperties) : undefined}>
      <EstiloReservas />
      <style>{CSS_SITIO}</style>
      {plantilla && <style>{cssDePlantilla(plantilla) + CSS_PLANTILLAS}</style>}
      <header className="als-header">
        <div className="als-cont als-header-in">
          <Link href={ruta('inicio', tipo)} className="als-marca" aria-label={`${negocio.nombre}: inicio`}>
            {negocio.logo ? <img src={negocio.logo} alt="" style={{ width: 36, height: 36, borderRadius: 10, objectFit: 'cover' }} /> : <span className="als-marca-sigla" aria-hidden>{sigla}</span>}
            <b>{negocio.nombre}</b>
          </Link>
          <nav className="als-nav" aria-label="Secciones del sitio">
            {nav.map(n => <Link key={n.id} href={n.href} aria-current={pagina === n.id ? 'page' : undefined} data-fijo={n.fijo || undefined} data-accion={n.id === 'reserva' || undefined}>{n.label}</Link>)}
          </nav>
          {(esDelNegocio || !real) && <a href={panel} className="als-panel" aria-label="Ir al panel"><LayoutDashboard size={16} aria-hidden /> <span>Panel</span></a>}
          <BotonTema modulo="alquileres" oscuro={oscuro} className="als-tema" />
        </div>
      </header>
      <main className="als-main">{children}</main>
      <footer className="als-cont als-pie">
        {/* El teléfono se toca: llama, y al lado WhatsApp con el mensaje armado (el canal de estos negocios). */}
        {/* Un negocio real puede no haber cargado todavía el teléfono o la dirección: lo que falta no se muestra. */}
        <span>
          {negocio.telefono && <a href={linkLlamar(negocio.telefono) ?? undefined}><Phone size={13} aria-hidden style={{ verticalAlign: '-2px', marginRight: 5 }} />{negocio.telefono}</a>}
          {linkWhatsApp(negocio.telefono) && <> · <a href={linkWhatsApp(negocio.telefono, `Hola, te escribo desde la página de ${negocio.nombre}.`) ?? undefined} target="_blank" rel="noopener noreferrer"><MessageCircle size={13} aria-hidden style={{ verticalAlign: '-2px', marginRight: 5 }} />WhatsApp</a></>}
          {donde && <>{negocio.telefono ? ' · ' : ''}<MapPin size={13} aria-hidden style={{ verticalAlign: '-2px', marginRight: 4 }} />{donde}</>}
        </span>
        <span><a href={panel} style={{ marginRight: 18 }}>Entrar al panel</a>Reservas con <a href="https://orbita.site" target="_blank" rel="noreferrer"><OrbitaLogo size={14} animated={false} /> Órbita</a></span>
      </footer>
      {cta && (
        <div className="als-cta-movil">
          {cta.sub && <div><b>{cta.sub}</b></div>}
          {/* Un link deshabilitado igual navega: si no se puede seguir, va un botón apagado. */}
          {cta.href && !cta.deshabilitado
            ? <Link href={cta.href} className="rv-btn rv-btn--primario rv-btn--lg" style={ctaAncho}>{cta.texto} <ArrowRight size={16} aria-hidden /></Link>
            : <button type="button" className="rv-btn rv-btn--primario rv-btn--lg" style={ctaAncho} onClick={cta.onClick} disabled={cta.deshabilitado}>{cta.texto} <ArrowRight size={16} aria-hidden /></button>}
        </div>
      )}
    </div>
  )
}

/** Una línea del detalle de una estadía: "3 noches × $68.000" o "1 noche (temporada alta, fin de semana) × $112.700". */
export function lineaNoches(g: GrupoNoches): [string, number] {
  const porque = [g.temporada?.toLowerCase(), g.finDeSemana ? 'fin de semana' : null].filter(Boolean).join(', ')
  return [`${g.noches} ${g.noches === 1 ? 'noche' : 'noches'}${porque ? ` (${porque})` : ''} × ${pesos(g.precio)}`, g.noches * g.precio]
}

/** Horarios de atención, para el pie de cada portada. */
export function Horarios({ negocio }: { negocio: NegocioAlquiler }) {
  const a = negocio.apertura
  return (
    <ul className="als-horarios">
      {DIAS_CORTOS.map((d, i) => {
        const abre = a.dias.includes(i)
        return <li key={d} data-cerrado={!abre}><span>{d}</span><span className="rv-num">{abre ? (a.desde === 0 && a.hasta === 24 * 60 ? 'Todo el día' : `${hhmm(a.desde)} – ${hhmm(a.hasta)}`) : 'Cerrado'}</span></li>
      })}
    </ul>
  )
}

/**
 * Mapa de OpenStreetMap embebido, sin librerías: alcanza para mostrar dónde
 * queda. Fuera del orden del Tab: el foco entraba al iframe (de otro origen) y
 * no se veía en ningún lado; la dirección ya va escrita al lado.
 */
/** Google Maps en el punto que marcó el dueño o, si no lo marcó, en la dirección escrita. null si no hay ninguno. */
export const linkMapa = (latLng: [number, number] | null, direccion: string): string | null => {
  const que = latLng ? latLng.join(',') : direccion.trim()
  return que ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(que)}` : null
}

/** El mapa con el punto. Sin punto no se dibuja nada: un mapa de otro lado es peor que ninguno. */
export function Mapa({ latLng, titulo }: { latLng: [number, number] | null; titulo: string }) {
  if (!latLng) return null
  const [lat, lng] = latLng
  const d = 0.008
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d}%2C${lat - d}%2C${lng + d}%2C${lat + d}&layer=mapnik&marker=${lat}%2C${lng}`
  return <div className="als-mapa"><iframe title={`Mapa: ${titulo}`} src={src} loading="lazy" referrerPolicy="no-referrer" tabIndex={-1} /></div>
}
