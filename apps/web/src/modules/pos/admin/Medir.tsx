import { useRef, useState } from 'react'
import { Modal, Segmentado } from '@/design-system/reservas/piezas'
import { UNIDADES, enTexto, importeDe, leerMilesimas, milesimasDe, milesimasParaCampo, type Medida } from '../datos/medida'
import { leerImporte, pesos } from '../datos/plata'
import type { Producto } from '../datos/tipos'

/**
 * Cuánto lleva de algo que va por kilo o por metro: los gramos, o la plata («dame $5.000»). Sirve con cualquier balanza,
 * también con una que no imprime nada.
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
  const enGramos = unidad === 'KG'
  // «3*asado» son tres kilos; «250*asado», 250 gramos.
  const [texto, setTexto] = useState(medida ? (enGramos ? String(medida.milesimas) : milesimasParaCampo(medida.milesimas)) : !sugerida ? '' : String(enGramos && sugerida < 20 ? sugerida * 1000 : sugerida))
  const [error, setError] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  const plata = por === 'importe' ? leerImporte(texto) : null
  // Con coma es lo que muestra la balanza, en kilos: 1,250.
  const milesimas = por === 'cantidad' ? (enGramos && /^\d+$/.test(texto.trim()) ? Number(texto) : leerMilesimas(texto)) : plata ? milesimasDe(plata, producto.precio) : null
  const importe = !milesimas ? 0 : plata ?? importeDe(producto.precio, milesimas)
  // Poner 2 por dos kilos es fácil, y son 2 gramos.
  const raro = por === 'cantidad' && enGramos && /^\d{1,2}$/.test(texto.trim()) && Number(texto) > 0
  const atajos = por === 'importe' ? [2000, 5000, 10000].map(n => [pesos(n), String(n)]) : enGramos ? [['100 g', '100'], ['250 g', '250'], ['½ kg', '500'], ['1 kg', '1000']] : [1, 2, 5].map(n => [`${n} m`, String(n)])
  const enviar = () => {
    if (!milesimas || importe <= 0) { setError(por === 'importe' ? 'Poné cuánta plata.' : `Poné cuántos ${enGramos ? 'gramo' : nombre}s.`); return }
    onListo({ unidad, milesimas, precio: producto.precio }, importe)
  }
  return (
    <Modal titulo={producto.nombre} bajada={`${pesos(producto.precio)} el ${nombre}`} onCerrar={onCerrar} onEnviar={enviar} foco={campo} ancho={420}
      pie={<button type="submit" className="rv-btn rv-btn--primario rv-btn--lg rv-btn--ancho">{medida ? 'Cambiar' : 'Agregar a la venta'}</button>}>
      <div className="pos-pila">
        <Segmentado label="Cómo lo pide" valor={por} onChange={p => { setPor(p); setTexto(''); setError(''); campo.current?.focus() }} lleno opciones={[{ id: 'cantidad', label: enGramos ? 'En gramos' : `Por ${nombre}` }, { id: 'importe', label: 'Por importe' }]} />
        <div className="rv-campo pos-plata">
          <label htmlFor="pos-medir">{por === 'importe' ? 'Cuánta plata' : `Cuántos ${enGramos ? 'gramo' : nombre}s`}</label>
          <input ref={campo} id="pos-medir" className="rv-input" inputMode="decimal" autoComplete="off" maxLength={16} value={texto} placeholder={por === 'importe' ? '5000' : enGramos ? '1250' : '2,5'}
            onFocus={e => e.target.select()} onChange={e => { setTexto(e.target.value); setError('') }} aria-invalid={error ? true : undefined} aria-describedby="pos-medir-n" />
          <span id="pos-medir-n" className={error ? 'rv-error' : 'rv-ayuda'} role={error ? 'alert' : undefined}>
            {error || (raro ? `Son ${texto.trim()} gramos. Para ${texto.trim()} ${Number(texto) === 1 ? 'kilo' : 'kilos'} poné ${Number(texto) * 1000}.` : por === 'cantidad' && enGramos ? 'También como lo muestra la balanza: 1,250.' : '\u00a0')}
          </span>
        </div>
        <div className="pos-opciones pos-atajos">{atajos.map(([n, v]) => <button key={v} type="button" className="rv-btn" onClick={() => { setTexto(v); setError(''); campo.current?.focus() }}>{n}</button>)}</div>
        <div className="pos-total"><span className="pos-n">{milesimas ? enTexto({ unidad, milesimas }) : 'Total'}</span><strong className="pos-n" style={{ fontSize: 26 }}>{pesos(importe)}</strong></div>
      </div>
    </Modal>
  )
}
