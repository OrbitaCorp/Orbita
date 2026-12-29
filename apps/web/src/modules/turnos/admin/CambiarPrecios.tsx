// Cambiar varios precios juntos: un porcentaje para todos los servicios o para
// los que se dejan marcados, viendo cómo queda cada uno antes de guardar.
import { useState } from 'react'
import { Modal } from '@/design-system/reservas/piezas'
import { pesos } from '@/modules/turnos/datos'
import type { ServicioPanel } from '../datos/agenda'
import { Campo } from './configuracion/ui'
import { ErrorCampo } from './piezasPanel'

/** El precio con ese porcentaje de más (o de menos), redondeado: a $100 desde $1.000, a $10 los más chicos. */
export function precioAjustado(precio: number, porcentaje: number): number {
  const nuevo = precio * (1 + porcentaje / 100)
  const paso = nuevo >= 1000 ? 100 : 10
  return Math.max(0, Math.round(nuevo / paso) * paso)
}

const CSS = `
  .tu-pr-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: -4px 0 16px; }
  .tu-pr-fila { display: flex; align-items: center; gap: 12px; min-height: 48px; border-top: 1px solid var(--color-border); font-size: 14px; cursor: pointer; }
  .tu-pr-fila > input { width: 18px; height: 18px; accent-color: var(--color-primary); flex-shrink: 0; }
  .tu-pr-fila > span { flex: 1; min-width: 0; overflow-wrap: anywhere; color: var(--color-text); }
  .tu-pr-fila > small { font-size: 13px; color: var(--color-muted); }
  .tu-pr-fila > b { font-weight: 600; color: var(--color-text); }
  @media (max-width: 768px) { .tu-pr-chips > .rv-chip { min-height: 44px; } }
`

export default function CambiarPrecios({ servicios, onCerrar, onGuardar }: {
  servicios: ServicioPanel[]
  onCerrar: () => void
  onGuardar: (precios: { id: string; precio: number }[]) => Promise<void>
}) {
  const conPrecio = servicios.filter(s => s.precio > 0)
  const [porcentaje, setPorcentaje] = useState('10')
  const [sin, setSin] = useState<string[]>([])
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const n = Number(porcentaje.trim().replace(',', '.'))
  const vale = porcentaje.trim() !== '' && Number.isFinite(n) && n >= -90 && n <= 500
  const cambios = !vale ? [] : conPrecio.filter(s => !sin.includes(s.id)).map(s => ({ id: s.id, antes: s.precio, precio: precioAjustado(s.precio, n) })).filter(c => c.precio !== c.antes)

  const guardar = async () => {
    if (guardando) return
    if (!vale) { setError('Escribí un porcentaje entre -90 y 500.'); return }
    if (!cambios.length) { setError('Con eso no cambia ningún precio.'); return }
    setGuardando(true)
    await onGuardar(cambios.map(({ id, precio }) => ({ id, precio })))
    onCerrar()
  }
  return (
    <Modal titulo="Cambiar precios" bajada="Los turnos ya dados quedan con el precio que tenían." onCerrar={onCerrar} onEnviar={() => void guardar()}
      pie={<>
        <button type="button" disabled={guardando} onClick={onCerrar} className="rv-btn">Cancelar</button>
        <button type="submit" disabled={guardando} className="rv-btn rv-btn--primario">{guardando ? 'Guardando…' : 'Guardar los precios'}</button>
      </>}>
      <style>{CSS}</style>
      <Campo label="Cuánto suben" ayuda="Para bajarlos, con un menos adelante: -10." mono sufijo="%" value={porcentaje} onChange={v => { setPorcentaje(v); setError('') }} maxLength={6} />
      <div className="tu-pr-chips" role="group" aria-label="Porcentajes">
        {[5, 10, 15, 20, 30].map(p => <button key={p} type="button" className="rv-chip rv-chip--borde" aria-pressed={n === p} onClick={() => { setPorcentaje(String(p)); setError('') }}>{p}%</button>)}
      </div>
      {error && <ErrorCampo>{error}</ErrorCampo>}
      {conPrecio.map(s => {
        const va = !sin.includes(s.id)
        return (
          <label key={s.id} className="tu-pr-fila">
            <input type="checkbox" checked={va} onChange={() => setSin(va ? [...sin, s.id] : sin.filter(x => x !== s.id))} />
            <span>{s.nombre}</span>
            {va && vale && precioAjustado(s.precio, n) !== s.precio ? <><small className="rv-num">{pesos(s.precio)}</small><b className="rv-num">{pesos(precioAjustado(s.precio, n))}</b></> : <b className="rv-num">{pesos(s.precio)}</b>}
          </label>
        )
      })}
    </Modal>
  )
}
