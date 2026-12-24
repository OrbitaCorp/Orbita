// "Pagar la seña" con el Mercado Pago del negocio: pide el link a la API y va
// ahí. Mercado Pago vuelve al enlace personal (MiTurno.tsx, MiReserva.tsx), que
// acredita el pago. Lo usan Turnos y Alquileres: la confirmación y el enlace personal.
import { useState } from 'react'
import { sitio as sitioApi } from '@/lib/reservasApi/cliente'

const pesos = (n: number) => `$${Math.round(n).toLocaleString('es-AR')}`

/** "Pagar la seña": pide el link de Mercado Pago y va ahí. Vuelve al enlace personal de la reserva. */
export function PagarSena({ slug, token, monto, className = 'tur-btn' }: { slug: string; token: string; monto: number; className?: string }) {
  const [yendo, setYendo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pagar = async () => {
    setYendo(true); setError(null)
    try {
      const { url } = await sitioApi(slug).pagarSena(token)
      window.location.href = url
    } catch (e) {
      setYendo(false)
      setError(e instanceof Error && e.message ? e.message : 'No pudimos abrir Mercado Pago. Probá de nuevo.')
    }
  }
  return (
    <div style={{ marginTop: 20 }}>
      <button type="button" className={className} disabled={yendo} onClick={() => void pagar()} style={{ minHeight: 48, whiteSpace: 'normal', lineHeight: 1.3, paddingBlock: 10 }}>
        {yendo ? 'Abriendo Mercado Pago…' : `Pagar la seña de ${pesos(monto)} con Mercado Pago`}
      </button>
      {error && <p role="alert" style={{ margin: '10px 0 0', fontSize: 14, color: 'var(--color-error)' }}>{error}</p>}
    </div>
  )
}
