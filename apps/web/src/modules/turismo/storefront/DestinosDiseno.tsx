// Los destinos de la portada, en las diez formas que usan las plantillas. Todas muestran lo mismo (foto, zona, nombre,
// precio y el botón de WhatsApp); cambia cómo. Cada una aguanta desde un solo destino hasta los que cargue el dueño.
import type { CSSProperties, ReactNode } from 'react'
import Link from 'next/link'
import { MapPin } from 'lucide-react'
import type { Producto } from '@/lib/storefront/types'
import { mensajeWhatsappDestino, textoPrecioTurismo, urlWhatsappMensaje, type PlantillaTurismoDef } from '../tipos'
import { useTraductor } from './IdiomaDelSitio'
import { IconoWhatsapp } from './piezas'

interface Props {
  tema: PlantillaTurismoDef
  destinos: Producto[]
  numero: string
  esPreview: boolean
  abrir: (d: Producto) => void
  /** Su página propia. Sin ella (vista previa), el nombre abre la ventana de detalle. */
  paginaDe: (d: Producto) => string | null
}

// Con más, la página se hace eterna: los que siguen van en tarjetas chicas.
const ALTERNADOS = 4

/**
 * Cuánto ocupa cada foto del mosaico (columnas y filas, sobre 4 columnas) para que nunca quede un hueco: una grande con
 * cuatro chicas al lado y, abajo, renglones completos.
 */
export function lugaresDelMosaico(n: number): [columnas: number, filas: number][] {
  if (n <= 0) return []
  if (n === 1) return [[4, 2]]
  if (n === 2) return [[2, 2], [2, 2]]
  if (n === 3) return [[2, 2], [2, 1], [2, 1]]
  if (n === 4) return [[2, 2], [2, 1], [1, 1], [1, 1]]
  const lugares: [number, number][] = [[2, 2], [1, 1], [1, 1], [1, 1], [1, 1]]
  let faltan = n - 5
  for (; faltan >= 4; faltan -= 4) lugares.push([1, 1], [1, 1], [1, 1], [1, 1])
  if (faltan === 3) lugares.push([2, 1], [1, 1], [1, 1])
  if (faltan === 2) lugares.push([2, 1], [2, 1])
  if (faltan === 1) lugares.push([4, 1])
  return lugares
}

export function DestinosDiseno({ tema, destinos, numero, esPreview, abrir, paginaDe }: Props) {
  const tr = useTraductor()
  const forma = tema.diseno.destinos
  const titulos: CSSProperties = { fontFamily: tema.fontHeading }

  // Con página propia es un link de verdad: lo siguen los buscadores y se abre en otra pestaña.
  const nombre = (d: Producto) => {
    const pagina = paginaDe(d)
    return pagina
      ? <Link href={pagina} className="tur-des-nombre" onClick={(e) => e.stopPropagation()}>{tr.d(d.nombre)}</Link>
      : <button type="button" className="tur-des-nombre" onClick={(e) => { e.stopPropagation(); abrir(d) }}>{tr.d(d.nombre)}</button>
  }
  const foto = (d: Producto, clase = 'tur-des-foto', estilo?: CSSProperties) => (
    <div className={clase} style={{ background: tema.surfaceSoft, color: tema.muted, ...estilo }}>
      {d.imgUrl ? <img src={d.imgUrl} alt={tr.d(d.nombre)} loading="lazy" /> : <MapPin size={28} aria-hidden="true" />}
    </div>
  )
  const zona = (d: Producto, color: string = tema.muted) => d.cat ? <p className="tur-des-zona" style={{ color }}>{tr.d(d.cat)}</p> : null
  const precio = (d: Producto, color: string = tema.text) => <span className="tur-des-precio" style={{ color }}>{textoPrecioTurismo(d.precio, tr).etiqueta}</span>
  const consultar = (d: Producto, tipo: 'lleno' | 'blanco' | 'borde' | 'icono' = 'lleno') => {
    const url = urlWhatsappMensaje(numero, mensajeWhatsappDestino(d.nombre, d.precio, undefined, tr))
    if (!url) return null
    const estilo: CSSProperties =
      tipo === 'lleno' ? { background: tema.primary, color: tema.onPrimary }
        : tipo === 'borde' ? { border: `1px solid ${tema.oscuro ? tema.accent : tema.border}`, color: tema.oscuro ? tema.accent : tema.text }
          : { background: '#FFFFFF', color: '#18181B' }
    return (
      <a
        href={esPreview ? undefined : url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className={tipo === 'icono' ? 'tur-des-wa tur-des-wa--icono' : 'tur-des-wa'}
        aria-label={`${tr.t('Consultar por WhatsApp')}: ${tr.d(d.nombre)}`}
        style={{ ...estilo, borderRadius: tema.diseno.radioBoton }}
      >
        <IconoWhatsapp size={tipo === 'icono' ? 19 : 16} />{tipo !== 'icono' && <span>{tr.t('Consultar')}</span>}
      </a>
    )
  }
  const caja = (d: Producto, clase: string, contenido: ReactNode, estilo?: CSSProperties) => (
    <article key={d.id} data-destino={d.id} className={`tur-des ${clase}`} onClick={() => abrir(d)} style={estilo}>{contenido}</article>
  )
  const tarjeta: CSSProperties = { background: tema.surface, border: `1px solid ${tema.border}`, borderRadius: tema.radius, overflow: 'hidden' }

  // Con uno, dos o cuatro no queda media fila vacía.
  const n = destinos.length
  const columnas = (max: number) => ({ '--tur-cols': n === 4 ? 2 : Math.min(max, n) } as CSSProperties)

  if (forma === 'foto') {
    return (
      <div className="tur-des-grilla" style={columnas(3)}>
        {destinos.map((d) => caja(d, 'tur-des-sobre', <>
          <div className="tur-des-pie">
            {zona(d, 'rgba(255,255,255,0.88)')}
            <h3 style={{ ...titulos, fontSize: 23 }}>{nombre(d)}</h3>
            <div className="tur-des-linea" style={{ borderTop: '1px solid rgba(255,255,255,0.24)' }}>{precio(d, '#FFFFFF')}{consultar(d, 'blanco')}</div>
          </div>
        </>, { ...fondoFoto(d, tema), borderRadius: tema.radius, minHeight: 360 }))}
      </div>
    )
  }

  if (forma === 'apaisadas') {
    return (
      <div className="tur-des-grilla tur-des-grilla--2" style={columnas(2)}>
        {destinos.map((d) => caja(d, 'tur-des-apaisada', <>
          {foto(d)}
          <div>
            {zona(d)}
            <h3 style={{ ...titulos, fontSize: 20 }}>{nombre(d)}</h3>
            {precio(d)}
            <div style={{ marginTop: 'auto', paddingTop: 14 }}>{consultar(d)}</div>
          </div>
        </>, tarjeta))}
      </div>
    )
  }

  if (forma === 'lista') {
    return (
      <div style={{ borderTop: `1px solid ${tema.border}` }}>
        {destinos.map((d) => caja(d, 'tur-des-renglon', <>
          {foto(d, 'tur-des-foto', { borderRadius: 4 })}
          <div>
            <h3 style={{ ...titulos, fontSize: 'clamp(18px, 2vw, 24px)' }}>{nombre(d)}</h3>
            {zona(d)}
          </div>
          {precio(d, tema.oscuro ? tema.accent : tema.text)}
          {consultar(d, 'borde')}
        </>, { borderBottom: `1px solid ${tema.border}` }))}
      </div>
    )
  }

  if (forma === 'mosaico') {
    const lugares = lugaresDelMosaico(destinos.length)
    return (
      <div className="tur-des-mosaico">
        {destinos.map((d, i) => caja(d, 'tur-des-sobre', <>
          <div className="tur-des-pie tur-des-pie--mosaico">
            <div>
              <h3 style={{ ...titulos, fontSize: lugares[i][1] === 2 ? 'clamp(22px, 2.6vw, 34px)' : 18 }}>{nombre(d)}</h3>
              {precio(d, 'rgba(255,255,255,0.92)')}
            </div>
            {consultar(d, 'icono')}
          </div>
        </>, { ...fondoFoto(d, tema), borderRadius: tema.radius, '--c': lugares[i][0], '--f': lugares[i][1] } as CSSProperties))}
      </div>
    )
  }

  if (forma === 'alternados') {
    const resto = destinos.slice(ALTERNADOS)
    return (
      <>
        <div className="tur-des-alternados">
          {destinos.slice(0, ALTERNADOS).map((d) => caja(d, 'tur-des-alternado', <>
            {foto(d, 'tur-des-foto', { borderRadius: tema.radius })}
            <div>
              {zona(d)}
              <h3 style={{ ...titulos, fontSize: 'clamp(24px, 3vw, 36px)' }}>{nombre(d)}</h3>
              {precio(d)}
              <div style={{ marginTop: 20 }}>{consultar(d)}</div>
            </div>
          </>))}
        </div>
        {resto.length > 0 && (
          <div className="tur-des-chicas" style={{ borderTop: `1px solid ${tema.border}` }}>
            {resto.map((d) => caja(d, 'tur-des-chica', <>
              {foto(d, 'tur-des-foto', { borderRadius: tema.radius })}
              <div>
                <h3 style={{ ...titulos, fontSize: 18 }}>{nombre(d)}</h3>
                {precio(d, tema.muted)}
              </div>
              {consultar(d, 'icono')}
            </>))}
          </div>
        )}
      </>
    )
  }

  if (forma === 'redondos') {
    return (
      <div className="tur-des-redondos">
        {destinos.map((d) => caja(d, 'tur-des-redondo', <>
          {foto(d, 'tur-des-foto', { borderRadius: '50%' })}
          <h3 style={{ ...titulos, fontSize: 18 }}>{nombre(d)}</h3>
          {precio(d, tema.muted)}
          {consultar(d)}
        </>))}
      </div>
    )
  }

  if (forma === 'compactas') {
    return (
      <div className="tur-des-grilla" style={{ ...columnas(3), gap: 16, maxWidth: n === 1 ? 460 : undefined }}>
        {destinos.map((d) => caja(d, 'tur-des-compacta', <>
          {foto(d, 'tur-des-foto', { borderRadius: Math.max(0, tema.radius - 4) })}
          <div>
            <h3 style={{ ...titulos, fontSize: 17 }}>{nombre(d)}</h3>
            {precio(d, tema.muted)}
          </div>
          {consultar(d, 'borde')}
        </>, tarjeta))}
      </div>
    )
  }

  if (forma === 'altas') {
    return (
      <div className="tur-des-altas" tabIndex={0} role="group" aria-label={tr.t('Destinos')} style={{ '--tur-cols': n <= 4 ? n : n % 4 === 0 || n % 3 !== 0 ? 4 : 3 } as CSSProperties}>
        {destinos.map((d) => caja(d, 'tur-des-alta', <>
          {foto(d, 'tur-des-foto', { borderRadius: tema.radius })}
          <div style={{ borderTop: `3px solid ${tema.accent}` }}>
            <h3 style={{ ...titulos, fontSize: 21 }}>{nombre(d)}</h3>
            {precio(d, tema.muted)}
            <div style={{ marginTop: 'auto', paddingTop: 14 }}>{consultar(d)}</div>
          </div>
        </>))}
      </div>
    )
  }

  if (forma === 'recorrido') {
    return (
      <ol className="tur-des-recorrido" style={{ '--linea': tema.primary } as CSSProperties}>
        {destinos.map((d) => (
          <li key={d.id}>
            <i aria-hidden="true" style={{ background: tema.bg, borderColor: tema.primary }} />
            {caja(d, 'tur-des-parada', <>
              {foto(d, 'tur-des-foto', { borderRadius: tema.radius - 6 })}
              <div>
                <h3 style={{ ...titulos, fontSize: 19 }}>{nombre(d)}</h3>
                {precio(d, tema.muted)}
              </div>
              {consultar(d)}
            </>)}
          </li>
        ))}
      </ol>
    )
  }

  return (
    <div className="tur-des-grilla" style={columnas(3)}>
      {destinos.map((d) => caja(d, 'tur-des-tarjeta', <>
        {foto(d)}
        <div>
          {zona(d)}
          <h3 style={{ ...titulos, fontSize: 20 }}>{nombre(d)}</h3>
          <div className="tur-des-linea" style={{ borderTop: `1px solid ${tema.border}` }}>{precio(d)}{consultar(d)}</div>
        </div>
      </>, tarjeta))}
    </div>
  )
}

function fondoFoto(d: Producto, tema: PlantillaTurismoDef): CSSProperties {
  const velo = 'linear-gradient(180deg, rgba(12,12,14,0.05) 0%, rgba(12,12,14,0.42) 50%, rgba(12,12,14,0.88) 100%)'
  return { background: d.imgUrl ? `${velo}, url(${d.imgUrl}) center / cover no-repeat` : `${velo}, ${tema.accent}`, color: '#FFFFFF' }
}

export const CSS_DESTINOS = `
  .tur-des { position: relative; min-width: 0; cursor: pointer; }
  .tur-des h3 { margin: 0; font-weight: 700; line-height: 1.22; overflow-wrap: break-word; }
  .tur-des-nombre { display: inline; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: inherit; text-decoration: none; cursor: pointer; }
  .tur-des:hover .tur-des-nombre { text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 1px; }
  .tur-des-zona { margin: 0 0 6px; font-size: 13px; font-weight: 600; }
  .tur-des-precio { display: block; font-size: 15px; font-weight: 700; line-height: 1.35; }
  .tur-des-foto { display: grid; place-items: center; overflow: hidden; }
  .tur-des-foto > img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .tur-des-wa { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 44px; padding: 0 16px; font-size: 14px; font-weight: 700; text-decoration: none; white-space: nowrap; flex-shrink: 0; transition: opacity 180ms ease; }
  .tur-des-wa:hover { opacity: 0.88; }
  .tur-des-wa--icono { width: 44px; padding: 0; }
  .tur-des-linea { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 16px; padding-top: 14px; }
  .tur-des-grilla { display: grid; grid-template-columns: repeat(var(--tur-cols), minmax(0, 1fr)); gap: 24px; }

  .tur-des-tarjeta { display: flex; flex-direction: column; }
  .tur-des-tarjeta > .tur-des-foto { aspect-ratio: 16 / 11; max-height: 340px; width: 100%; }
  .tur-des-tarjeta > div:last-child { display: flex; flex-direction: column; flex: 1; padding: 20px; }
  .tur-des-tarjeta .tur-des-linea { margin-top: auto; }
  .tur-des-tarjeta h3 { margin-bottom: 16px; }

  .tur-des-sobre { display: flex; flex-direction: column; justify-content: flex-end; overflow: hidden; }
  .tur-des-pie { padding: 22px; }

  .tur-des-apaisada { display: grid; grid-template-columns: 42% 1fr; min-height: 210px; }
  .tur-des-apaisada > div:last-child { display: flex; flex-direction: column; align-items: flex-start; padding: 22px; }
  .tur-des-apaisada h3 { margin-bottom: 8px; }

  .tur-des-renglon { display: grid; grid-template-columns: 96px minmax(0, 1fr) auto auto; align-items: center; gap: 24px; padding: 16px 0; }
  .tur-des-renglon > .tur-des-foto { height: 68px; }
  .tur-des-renglon .tur-des-zona { margin: 4px 0 0; }

  .tur-des-mosaico { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-auto-rows: 230px; gap: 8px; }
  .tur-des-mosaico > .tur-des { grid-column: span var(--c); grid-row: span var(--f); }
  .tur-des-pie--mosaico { display: flex; align-items: flex-end; justify-content: space-between; gap: 10px; padding: 16px; }
  .tur-des-pie--mosaico .tur-des-precio { margin-top: 4px; font-size: 14px; }

  .tur-des-alternados { display: grid; gap: clamp(32px, 5vw, 64px); }
  .tur-des-alternado { display: grid; grid-template-columns: 1.25fr 1fr; align-items: center; gap: clamp(24px, 5vw, 72px); }
  .tur-des-alternado:nth-child(even) { grid-template-columns: 1fr 1.25fr; }
  .tur-des-alternado:nth-child(even) > .tur-des-foto { order: 2; }
  .tur-des-alternado > .tur-des-foto { aspect-ratio: 16 / 10; }
  .tur-des-alternado h3 { margin-bottom: 10px; }
  .tur-des-chicas { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 40px; margin-top: clamp(32px, 5vw, 64px); padding-top: 32px; }
  .tur-des-chica { display: grid; grid-template-columns: 96px minmax(0, 1fr) auto; align-items: center; gap: 16px; }
  .tur-des-chica > .tur-des-foto { height: 72px; }
  .tur-des-chica .tur-des-precio { margin-top: 3px; font-size: 14px; }

  .tur-des-redondos { display: flex; flex-wrap: wrap; justify-content: center; gap: 44px 32px; }
  .tur-des-redondo { display: flex; flex-direction: column; align-items: center; gap: 8px; width: calc((100% - 96px) / 4); text-align: center; }
  .tur-des-redondo > .tur-des-foto { width: min(100%, 220px); aspect-ratio: 1; margin-bottom: 10px; }
  .tur-des-redondo > .tur-des-wa { margin-top: auto; }

  .tur-des-compacta { display: grid; grid-template-columns: 84px minmax(0, 1fr); align-items: center; gap: 14px; padding: 14px; }
  .tur-des-compacta > .tur-des-foto { height: 84px; }
  .tur-des-compacta .tur-des-precio { margin-top: 4px; font-size: 14px; }
  .tur-des-compacta > .tur-des-wa { grid-column: 1 / -1; }

  .tur-des-altas { display: grid; grid-template-columns: repeat(var(--tur-cols), minmax(0, 1fr)); gap: 32px 12px; }
  .tur-des-alta { display: flex; flex-direction: column; }
  .tur-des-alta > .tur-des-foto { aspect-ratio: 3 / 4; width: 100%; max-height: 480px; }
  .tur-des-alta > div:last-child { display: flex; flex-direction: column; flex: 1; align-items: flex-start; padding-top: 14px; }
  .tur-des-alta .tur-des-precio { margin-top: 6px; }

  .tur-des-recorrido { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 56px; margin: 0; padding: 0; list-style: none; }
  .tur-des-recorrido > li { position: relative; padding: 16px 0 16px 40px; }
  .tur-des-recorrido > li::before { content: ''; position: absolute; left: 9px; top: 0; bottom: 0; border-left: 2px dashed var(--linea); opacity: 0.55; }
  .tur-des-recorrido > li:nth-child(-n+2)::before { top: 50%; }
  .tur-des-recorrido > li:nth-last-child(-n+2)::before { bottom: 50%; }
  .tur-des-recorrido > li > i { position: absolute; left: 0; top: 50%; width: 20px; height: 20px; margin-top: -10px; border: 5px solid; border-radius: 50%; }
  .tur-des-parada { display: grid; grid-template-columns: 116px minmax(0, 1fr) auto; align-items: center; gap: 16px; }
  .tur-des-parada > .tur-des-foto { height: 84px; }
  .tur-des-parada .tur-des-precio { margin-top: 4px; font-size: 14px; }

  @media (max-width: 960px) {
    .tur-des-grilla { grid-template-columns: repeat(min(2, var(--tur-cols)), minmax(0, 1fr)); }
    .tur-des-grilla--2 { grid-template-columns: 1fr; }
    .tur-des-redondo { width: calc((100% - 64px) / 3); }
    .tur-des-recorrido, .tur-des-chicas { grid-template-columns: 1fr; }
    .tur-des-recorrido > li:nth-child(2)::before { top: 0; }
    .tur-des-recorrido > li:nth-last-child(2)::before { bottom: 0; }
    .tur-des-recorrido > li:first-child::before { top: 50%; }
    .tur-des-mosaico { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 190px; }
    .tur-des-mosaico > .tur-des { grid-column: span 1; grid-row: span 1; }
    .tur-des-mosaico > .tur-des:first-child { grid-column: span 2; grid-row: span 1; }
    .tur-des-mosaico > .tur-des:last-child:nth-child(even) { grid-column: span 2; }
    .tur-des-pie--mosaico { padding: 12px; }
  }
  @media (max-width: 767px) {
    /* De a una, con la siguiente asomada: se entiende que se desliza. */
    .tur-des-altas { display: flex; gap: 12px; margin: 0 -20px; padding: 0 20px 8px; overflow-x: auto; scroll-snap-type: x proximity; scroll-padding: 0 20px; -webkit-overflow-scrolling: touch; }
    .tur-des-alta { flex: 0 0 72%; scroll-snap-align: start; }
    .tur-des-alta:only-child { flex-basis: 100%; }
    .tur-des-alternado, .tur-des-alternado:nth-child(even) { grid-template-columns: 1fr; gap: 16px; }
    .tur-des-alternado:nth-child(even) > .tur-des-foto { order: 0; }
    .tur-des-renglon { grid-template-columns: 76px minmax(0, 1fr) auto; gap: 4px 14px; padding: 14px 0; }
    .tur-des-renglon > .tur-des-foto { grid-row: 1 / span 2; height: 76px; }
    .tur-des-renglon > div:nth-child(2) { grid-column: 2 / -1; align-self: end; }
    .tur-des-renglon > .tur-des-precio { grid-column: 2; font-size: 14px; }
    .tur-des-redondos { gap: 32px 16px; }
    .tur-des-redondo { width: calc((100% - 16px) / 2); }
  }
  @media (max-width: 640px) {
    .tur-des-grilla { grid-template-columns: 1fr; }
    .tur-des-apaisada { grid-template-columns: 38% 1fr; min-height: 180px; }
    .tur-des-apaisada > div:last-child { padding: 16px; }
    .tur-des-recorrido > li { padding-left: 32px; }
    .tur-des-parada { grid-template-columns: 84px minmax(0, 1fr); gap: 4px 14px; }
    .tur-des-parada > .tur-des-foto { grid-row: 1 / span 2; height: 100%; min-height: 96px; }
    .tur-des-parada > .tur-des-wa { justify-self: start; margin-top: 6px; }
  }
  @media (prefers-reduced-motion: reduce) { .tur-des-wa { transition: none; } }
`
