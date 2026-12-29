import { useRef, useState } from 'react'
import { Modal, Segmentado } from '@/design-system/reservas/piezas'
import { UNIDADES, enTexto, importeDe, leerMilesimas, milesimasDe, milesimasParaCampo, type Medida } from '../datos/medida'
import { leerImporte, pesos } from '../datos/plata'
import type { Producto } from '../datos/tipos'

/**
 * Cuánto lleva de algo que va por kilo o por metro: se escribe lo que dice la balanza, o la plata («dame $5.000»). Sirve
 * con cualquier balanza, también con una que no imprime nada.
 */
export function Medir({ producto, medida, sugerida = 0, onCerrar, onListo }: {
  producto: Producto
  /** La que ya tenía, si se está cambiando. */
  medida: Medida | null
  sugerida?: number
  onCerrar: () => void
  onListo: (medida: Medida, importe: number) => void
}) {
  const unidad = producto.unidad ?? 'KG'
  const { nombre } = UNIDADES[unidad]
  const [por, setPor] = useState<'cantidad' | 'importe'>('cantidad')
  const [texto, setTexto] = useState(medida ? milesimasParaCampo(medida.milesimas) : sugerida ? String(sugerida) : '')
  const [error, setError] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  const plata = por === 'importe' ? leerImporte(texto) : null
  const milesimas = por === 'cantidad' ? leerMilesimas(texto) : plata ? milesimasDe(plata, producto.precio) : null
  const importe = !milesimas ? 0 : plata ?? importeDe(producto.precio, milesimas)
  // Escribir 250 por 250 gramos es fácil, y son 250 kilos.
  const raro = por === 'cantidad' && unidad === 'KG' && /^\d{3,4}$/.test(texto.trim())
  const enviar = () => {
    if (!milesimas || importe <= 0) { setError(por === 'importe' ? 'Poné cuánta plata.' : `Poné cuántos ${nombre}s.`); return }
    onListo({ unidad, milesimas, precio: producto.precio }, importe)
  }
  return (
    <Modal titulo={producto.nombre} bajada={`${pesos(producto.precio)} el ${nombre}`} onCerrar={onCerrar} onEnviar={enviar} foco={campo} ancho={420}
      pie={<button type="submit" className="rv-btn rv-btn--primario rv-btn--lg rv-btn--ancho">{medida ? 'Cambiar' : 'Agregar a la venta'}</button>}>
      <div className="pos-pila">
        <Segmentado label="Cómo lo pide" valor={por} onChange={p => { setPor(p); setTexto(''); setError(''); campo.current?.focus() }} lleno opciones={[{ id: 'cantidad', label: `Por ${nombre}` }, { id: 'importe', label: 'Por importe' }]} />
        <div className="rv-campo pos-plata">
          <label htmlFor="pos-medir">{por === 'importe' ? 'Cuánta plata' : `Cuántos ${nombre}s`}</label>
          <input ref={campo} id="pos-medir" className="rv-input" inputMode="decimal" autoComplete="off" maxLength={16} value={texto} placeholder={por === 'importe' ? '5000' : unidad === 'KG' ? '1,250' : '2,5'}
            onFocus={e => e.target.select()} onChange={e => { setTexto(e.target.value); setError('') }} aria-invalid={error ? true : undefined} aria-describedby="pos-medir-n" />
          <span id="pos-medir-n" className={error ? 'rv-error' : 'rv-ayuda'} role={error ? 'alert' : undefined}>
            {error || (raro ? `Son ${texto.trim()} kilos. Para ${texto.trim()} gramos poné ${milesimasParaCampo(Number(texto))}.` : por === 'cantidad' && unidad === 'KG' ? 'Un cuarto es 0,250.' : ' ')}
          </span>
        </div>
        <div className="pos-total"><span className="pos-n">{milesimas ? enTexto({ unidad, milesimas }) : 'Total'}</span><strong className="pos-n" style={{ fontSize: 26 }}>{pesos(importe)}</strong></div>
      </div>
    </Modal>
  )
}
