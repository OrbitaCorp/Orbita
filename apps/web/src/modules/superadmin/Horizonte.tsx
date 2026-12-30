/** El planeta con sus anillos y el satélite quieto en su órbita. Va de fondo, adentro de algo con `position: relative` e `isolation: isolate`. */
export function Horizonte() {
  return (
    <div className="sa-horizonte" aria-hidden="true">
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none"><path d="M0 100 A1100 915 0 0 1 1000 100" /></svg>
      <i />
    </div>
  )
}
