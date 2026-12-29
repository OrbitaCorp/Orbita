// Camino Punto de venta, paso 2: qué negocio es. Se pueden marcar varios (un almacén con verdulería) y el panel recibe la
// suma de sus funciones. La lista es la del módulo (modules/pos/datos/subrubros.ts); la piel, la de "Qué vendés" de Tienda.
import { Check } from 'lucide-react'
import { CLAVES_SUBRUBROS, SUBRUBROS } from '@/modules/pos/datos/subrubros'
import { MensajeError } from './campos'

export function PasoMostrador({ elegidos, onCambio, error }: { elegidos: string[]; onCambio: (t: string[]) => void; error?: string }) {
  return (
    <div className="tuob-ancho tuob-ancho--medio">
      <p className="tuob-contador" role="status" aria-live="polite">
        {elegidos.length === 0 ? 'Podés elegir varios' : `${elegidos.length} elegido${elegidos.length === 1 ? '' : 's'}`}
      </p>
      {error && <MensajeError id="tuob-mostrador-error">{error}</MensajeError>}
      <div className="tuob-rubros tuob-rubros--tienda" role="group" aria-label="Qué negocio tenés">
        {CLAVES_SUBRUBROS.map(k => {
          const { Icon, nombre, bajada } = SUBRUBROS[k]
          const sel = elegidos.includes(k)
          return (
            <button key={k} type="button" className="tuob-rubro" aria-pressed={sel} onClick={() => onCambio(sel ? elegidos.filter(x => x !== k) : [...elegidos, k])}>
              {sel && <span className="tuob-tilde" aria-hidden><Check size={13} strokeWidth={3.2} /></span>}
              <span className="tuob-rubro-icono"><Icon size={20} strokeWidth={1.75} aria-hidden /></span>
              <b>{nombre}</b>
              <small>{bajada}</small>
            </button>
          )
        })}
      </div>
    </div>
  )
}
