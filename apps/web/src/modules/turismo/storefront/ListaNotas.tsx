// Las notas del blog como se listan en la portada, en /blog, al pie de otra nota y en la página de un destino.
import Link from 'next/link'
import type { NotaResumen } from '@/lib/storefront/api'
import type { PlantillaTurismoDef } from '../tipos'

interface Props<N extends NotaResumen> {
  tema: PlantillaTurismoDef
  notas: N[]
  href: (n: N) => string
  /** Nivel del título de cada nota, según lo que tenga arriba. */
  titulo?: 'h2' | 'h3'
}

export function ListaNotas<N extends NotaResumen>({ tema, notas, href, titulo: Titulo = 'h3' }: Props<N>) {
  return (
    <div className="nts">
      <style>{`
        .nts { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 290px), 1fr)); gap: 36px 28px; }
        .nts a { display: block; color: inherit; text-decoration: none; border-radius: ${Math.min(tema.radius, 12)}px; }
        .nts a:hover .nts-titulo { text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 1px; }
        .nts a:focus-visible { outline: 3px solid ${tema.accent}; outline-offset: 4px; }
        .nts img { display: block; width: 100%; aspect-ratio: 3 / 2; object-fit: cover; border-radius: ${Math.min(tema.radius, 12)}px; margin-bottom: 14px; }
      `}</style>
      {notas.map((n) => (
        <Link key={n.slug} href={href(n)}>
          {n.imageUrl && <img src={n.imageUrl} alt="" loading="lazy" />}
          <Titulo className="nts-titulo" style={{ margin: 0, fontFamily: tema.fontHeading, fontSize: 20, fontWeight: 700, lineHeight: 1.28, textWrap: 'balance' }}>{n.title}</Titulo>
          {n.excerpt && <p style={{ margin: '8px 0 0', fontSize: 16, lineHeight: 1.55, color: tema.muted }}>{n.excerpt}</p>}
        </Link>
      ))}
    </div>
  )
}
