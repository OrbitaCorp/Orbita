// Las opiniones de pasajeros, en las cuatro formas que usan las plantillas.
import type { CSSProperties } from 'react'
import { Star } from 'lucide-react'
import type { PublicTestimonial } from '@/lib/storefront/api'
import type { PlantillaTurismoDef } from '../tipos'
import { useTraductor } from './IdiomaDelSitio'

export function OpinionesDiseno({ tema, opiniones }: { tema: PlantillaTurismoDef; opiniones: PublicTestimonial[] }) {
  const { t } = useTraductor()
  const forma = tema.diseno.opiniones
  const estrellas = (o: PublicTestimonial) => (
    <span role="img" style={{ display: 'inline-flex', gap: 2, color: '#F59E0B' }} aria-label={t('{n} de 5 estrellas', { n: o.rating })}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={15} aria-hidden="true" fill={n <= o.rating ? '#F59E0B' : 'none'} />)}
    </span>
  )
  const quien = (o: PublicTestimonial) => (
    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.45 }}>
      <strong style={{ display: 'block' }}>{o.authorName}</strong>
      <span style={{ color: tema.muted }}>{[o.authorOrigin, o.serviceName].filter(Boolean).join(' · ')}</span>
    </p>
  )
  const opinion = (o: PublicTestimonial, estilo?: CSSProperties) => (
    <article key={o.id} style={{ display: 'flex', flexDirection: 'column', gap: 12, ...estilo }}>
      {estrellas(o)}
      <p style={{ margin: 0, flex: 1, fontSize: 15, lineHeight: 1.65 }}>“{o.text}”</p>
      {quien(o)}
    </article>
  )
  const caja: CSSProperties = { background: tema.surface, border: `1px solid ${tema.border}`, borderRadius: tema.radius, padding: 22 }

  if (forma === 'citas') {
    const [primera, ...resto] = opiniones
    // Una opinión larga en letra grande no se lee: baja un escalón.
    const tamano = primera.text.length > 220 ? 'clamp(18px, 2vw, 22px)' : 'clamp(21px, 2.8vw, 32px)'
    return (
      <>
        <article className="tur-opi-cita">
          {estrellas(primera)}
          <p style={{ margin: '16px 0 20px', fontFamily: tema.fontHeading, fontSize: tamano, lineHeight: 1.42, fontWeight: 600, textWrap: 'balance' }}>“{primera.text}”</p>
          {quien(primera)}
        </article>
        {resto.length > 0 && <div className="tur-opi-grilla" style={{ marginTop: 48, '--tur-cols': Math.min(3, resto.length) } as CSSProperties}>{resto.map((o) => opinion(o))}</div>}
      </>
    )
  }
  if (forma === 'columnas') {
    return <div className="tur-opi-columnas">{opiniones.map((o) => opinion(o, { borderTop: `2px solid ${tema.text}`, padding: '18px 0 32px' }))}</div>
  }
  if (forma === 'tira') {
    return <div className="tur-opi-tira" tabIndex={0} role="group" aria-label={t('Testimonios')}>{opiniones.map((o) => opinion(o, caja))}</div>
  }
  return <div className="tur-opi-grilla" style={{ '--tur-cols': Math.min(3, opiniones.length) } as CSSProperties}>{opiniones.map((o) => opinion(o, caja))}</div>
}

export const CSS_OPINIONES = `
  .tur-opi-grilla { display: grid; grid-template-columns: repeat(var(--tur-cols), minmax(0, 1fr)); gap: 24px; }
  .tur-opi-cita { max-width: 820px; margin: 0 auto; text-align: center; }
  .tur-opi-columnas { columns: 3; column-gap: 32px; }
  .tur-opi-columnas > article { break-inside: avoid; }
  .tur-opi-tira { display: flex; gap: 18px; margin: 0 -20px; padding: 4px 20px 12px; overflow-x: auto; scroll-snap-type: x proximity; scroll-padding: 0 20px; -webkit-overflow-scrolling: touch; }
  .tur-opi-tira > article { flex: 0 0 min(400px, 84%); scroll-snap-align: start; }
  @media (max-width: 960px) {
    .tur-opi-grilla { grid-template-columns: repeat(min(2, var(--tur-cols)), minmax(0, 1fr)); }
    .tur-opi-columnas { columns: 2; }
  }
  @media (max-width: 640px) {
    .tur-opi-grilla { grid-template-columns: 1fr; }
    .tur-opi-columnas { columns: 1; }
  }
`
