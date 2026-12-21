// Lo que dice una pantalla del panel cuando algo depende del plan de Turnos:
// qué plan lo incluye y cuánto sale, con un botón a Suscripción. Va donde
// estaría el botón de sumar (Equipo, Espacios), así se entiende antes de
// completar un formulario. Los textos salen de datos/planes.ts.
import { ArrowRight } from 'lucide-react'
import type { AvisoDePlan } from '../datos/planes'

export default function AvisoPlan({ aviso, onVerPlanes }: { aviso: AvisoDePlan; onVerPlanes: () => void }) {
  return (
    <section className="rv-card rv-card--pad" role="note" aria-label={aviso.titulo} style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 16 }}>
      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
        <b style={{ display: 'block', fontSize: 14.5, fontWeight: 600, color: 'var(--color-text)' }}>{aviso.titulo}</b>
        <span style={{ display: 'block', marginTop: 3, fontSize: 13.5, lineHeight: 1.5, color: 'var(--color-body)' }}>{aviso.texto}</span>
      </div>
      <button type="button" onClick={onVerPlanes} className={`rv-btn${aviso.tipo === 'frena' ? ' rv-btn--primario' : ''}`}>Ver planes <ArrowRight size={15} aria-hidden /></button>
    </section>
  )
}
