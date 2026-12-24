// Los otros espacios de la cuenta, en el menú del avatar del panel de
// Alquileres (design-system/reservas/LayoutPanel, `pieCuenta`; en Turnos están
// en la tarjeta del negocio, EspaciosDelNegocio). Se
// monta al abrir el menú: recién ahí se pide la lista.
import { ArrowLeftRight, Plus } from 'lucide-react'
import { detalleDe } from '@/lib/auth/espacios'
import { useEspacios } from './useEspacios'

const ICONO = { color: 'var(--color-muted)', background: 'var(--color-surface-alt)' }

export function EspaciosEnReservas() {
  const { otros, abriendo, error, abrir, crear } = useEspacios(true)
  if (otros.length === 0 && !crear) return null
  return (
    <>
      {otros.length > 0 && <div className="rvp-flota-grupo" style={{ padding: '10px 10px 6px' }}>Cambiar de espacio</div>}
      {otros.map(e => (
        <button key={e.id} type="button" className="ds-hover rvp-flota-item" disabled={abriendo !== null} aria-busy={abriendo === e.id} onClick={() => abrir(e.id)}>
          <span aria-hidden className="rvp-flota-ico" style={ICONO}><ArrowLeftRight size={16} strokeWidth={1.7} /></span>
          <span><span className="rvp-flota-t">{e.nombre}</span><span className="rvp-flota-d">{abriendo === e.id ? 'Abriendo…' : detalleDe(e)}</span></span>
        </button>
      ))}
      {error && <p role="alert" style={{ margin: 0, padding: '4px 10px', fontSize: 12, color: 'var(--color-error)' }}>{error}</p>}
      {crear && (
        <a href={crear} className="ds-hover rvp-flota-item" style={{ textDecoration: 'none' }}>
          <span aria-hidden className="rvp-flota-ico" style={ICONO}><Plus size={16} strokeWidth={1.7} /></span>
          <span><span className="rvp-flota-t">Crear otro espacio</span></span>
        </a>
      )}
    </>
  )
}
