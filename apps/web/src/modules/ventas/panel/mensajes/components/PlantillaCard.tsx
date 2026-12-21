import { Edit2, Trash2 } from 'lucide-react'
import { MenuContextual } from '../../../_shared/components'
import type { Plantilla, CategoriaPlantilla } from '../mock/mensajes.mock'

interface Props {
  p:           Plantilla
  onEditar:    (p: Plantilla) => void
  onEliminar:  (id: string) => void
}

const CATEGORIA_LABELS: Record<CategoriaPlantilla, string> = {
  pedido: 'Pedido', retiro: 'Retiro', envio: 'Envío', postventa: 'Postventa', otro: 'Otro',
}

function ResaltarVariables({ texto }: { texto: string }) {
  return (
    <>
      {texto.split(/(\{[^}]+\})/).map((part, i) =>
        part.startsWith('{') ? (
          <span key={i} style={{ color: 'var(--color-primary)', fontWeight: 600, fontFamily: '"Geist Mono", monospace' }}>
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  )
}

// En el celular: nombre arriba y la categoría como texto apagado debajo (sin
// pastilla), el menú a la derecha y el texto un poco más grande.
const CSS = `
@media (max-width: 768px) {
  .plc { background: var(--color-surface) !important; border-radius: 16px !important; padding: 6px 4px 14px 16px !important; }
  .plc-cab { display: grid !important; grid-template-columns: minmax(0, 1fr) auto; column-gap: 8px !important; row-gap: 2px; align-items: center; margin-bottom: 6px !important; min-height: 44px; }
  .plc-nombre { grid-column: 1; grid-row: 1; font-size: 15px !important; padding-top: 6px; }
  .plc-cat { grid-column: 1; grid-row: 2; justify-self: start; height: auto !important; padding: 0 !important; background: transparent !important; color: var(--color-muted) !important; font-size: 13px !important; font-weight: 400 !important; }
  .plc-cab > :last-child { grid-column: 2; grid-row: 1 / span 2; }
  .plc-txt { margin-right: 12px; font-size: 14px !important; line-height: 1.5 !important; padding: 10px 12px !important; background: var(--color-surface-alt) !important; border-radius: 10px !important; }
}
`

export function PlantillaCard({ p, onEditar, onEliminar }: Props) {
  return (
    <div className="plc" style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', borderRadius: 12, padding: '16px 18px' }}>
      <style>{CSS}</style>
      {/* Encabezado */}
      <div className="plc-cab" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <span className="plc-nombre" style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text)', flex: 1 }}>
          {p.nombre}
        </span>
        <span className="plc-cat" style={{ display: 'inline-flex', alignItems: 'center', height: 20, padding: '0 8px', borderRadius: 9999, background: 'var(--color-primary-bg)', color: 'var(--color-primary)', fontSize: 10.5, fontWeight: 600 }}>
          {CATEGORIA_LABELS[p.categoria]}
        </span>
        <MenuContextual items={[
          { label: 'Editar', Icono: Edit2, onClick: () => onEditar(p) },
          { label: 'Eliminar', Icono: Trash2, onClick: () => onEliminar(p.id), destructivo: true, separadorAntes: true },
        ]} />
      </div>

      {/* Preview del texto */}
      <div className="plc-txt" style={{ fontSize: 13, color: 'var(--color-body)', lineHeight: 1.6, padding: 12, background: 'var(--color-surface)', borderRadius: 8 }}>
        <ResaltarVariables texto={p.texto} />
      </div>
    </div>
  )
}
