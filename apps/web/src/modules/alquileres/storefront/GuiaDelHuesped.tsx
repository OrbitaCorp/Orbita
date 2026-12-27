// La guía de la unidad, como la ve el huésped en su reserva (y el dueño, en la
// vista previa del panel). Lo general se ve con la reserva confirmada; el wifi
// y cómo entrar, desde 48 horas antes y con todo pago.
import { Fragment, type ReactNode } from 'react'
import type { DatosDe } from '../datos/registros'

export interface GuiaVisible extends Pick<DatosDe['guia'], 'llegada' | 'normas' | 'contacto' | 'recomendaciones'> {
  wifi: string | null
  claveWifi: string | null
  acceso: string | null
  /** Por qué todavía no se ven el wifi y el acceso. */
  faltaPara: 'pago' | 'fecha' | null
}

export const HORAS_ANTES = 48

/** Qué ve el huésped de una guía: la misma regla que aplica la API en un negocio real. Sin confirmar, nada. */
export function guiaVisible(g: DatosDe['guia'], o: { confirmada: boolean; falta: number; horasParaLlegar: number }): GuiaVisible | null {
  if (!o.confirmada) return null
  const general = { llegada: g.llegada, normas: g.normas, contacto: g.contacto, recomendaciones: g.recomendaciones }
  const faltaPara = !(g.wifi || g.claveWifi || g.acceso) ? null : o.falta > 0 ? 'pago' as const : o.horasParaLlegar > HORAS_ANTES ? 'fecha' as const : null
  return faltaPara ? { ...general, wifi: null, claveWifi: null, acceso: null, faltaPara } : { ...general, wifi: g.wifi || null, claveWifi: g.claveWifi || null, acceso: g.acceso || null, faltaPara: null }
}

const CSS = `
  .alg h2 { margin: 0; font-size: 18px; font-weight: 600; color: var(--color-text); }
  .alg dl { margin: 0; }
  .alg dl > div { padding: 12px 0; border-top: 1px solid var(--color-border); }
  .alg dl > div:first-child { border-top: none; }
  .alg dl > div:last-child { padding-bottom: 0; }
  .alg dt { font-size: 13px; font-weight: 600; color: var(--color-muted); }
  .alg dd { margin: 3px 0 0; font-size: 15px; line-height: 1.55; color: var(--color-text); white-space: pre-wrap; overflow-wrap: anywhere; }
  .alg dd a { color: var(--chip-primary-fg); text-decoration: underline; }
  .alg-falta { margin: 12px 0 0; padding: 12px 14px; border-radius: 12px; background: var(--color-surface); font-size: 14px; line-height: 1.5; color: var(--color-body); }
`

/** El texto del dueño, con los enlaces (el del mapa, casi siempre) para tocar. Solo http y https. */
const conEnlaces = (s: string): ReactNode => s.split(/(https?:\/\/[^\s]*[^\s.,;:)])/).map((p, i) =>
  i % 2 ? <a key={i} href={p} target="_blank" rel="noopener noreferrer">{p}</a> : <Fragment key={i}>{p}</Fragment>)

const FALTA = {
  pago: `El wifi y cómo entrar aparecen acá cuando esté todo pago, desde ${HORAS_ANTES} horas antes de tu llegada.`,
  fecha: `El wifi y cómo entrar aparecen acá ${HORAS_ANTES} horas antes de tu llegada.`,
}

export default function GuiaDelHuesped({ guia, titulo = 'Para tu llegada' }: { guia: GuiaVisible | null; titulo?: string }) {
  if (!guia) return null
  const partes: [string, ReactNode][] = []
  const sumar = (rotulo: string, v: string | null) => { if (v?.trim()) partes.push([rotulo, conEnlaces(v.trim())]) }
  sumar('Cómo llegar', guia.llegada)
  sumar('Cómo entrar', guia.acceso)
  if (guia.wifi?.trim() || guia.claveWifi?.trim()) partes.push(['Wifi', <>{guia.wifi?.trim() && <>Red: <b>{guia.wifi.trim()}</b></>}{guia.wifi?.trim() && guia.claveWifi?.trim() && <br />}{guia.claveWifi?.trim() && <>Clave: <b className="rv-num">{guia.claveWifi.trim()}</b></>}</>])
  sumar('Normas', guia.normas)
  sumar('Con quién hablar', guia.contacto)
  sumar('Para conocer', guia.recomendaciones)
  if (!partes.length && !guia.faltaPara) return null
  return (
    <section className="rv-card rv-card--pad alg" aria-label={titulo}>
      <style>{CSS}</style>
      <h2>{titulo}</h2>
      {partes.length > 0 && <dl>{partes.map(([rotulo, v]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{v}</dd></div>)}</dl>}
      {guia.faltaPara && <p className="alg-falta">{FALTA[guia.faltaPara]}</p>}
    </section>
  )
}
