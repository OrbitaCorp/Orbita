/** Lo que se ve en la dirección de un negocio que vende solo en el mostrador. */
export default function SinSitio({ nombre }: { nombre?: string | null }) {
  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeContent: 'center', gap: 8, padding: 24, textAlign: 'center', background: 'var(--color-surface)', color: 'var(--color-text)' }}>
      <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em' }}>{nombre || 'Este comercio'}</h1>
      <p style={{ margin: 0, color: 'var(--color-body)' }}>Atiende en su local. Todavía no vende por internet.</p>
    </main>
  )
}
