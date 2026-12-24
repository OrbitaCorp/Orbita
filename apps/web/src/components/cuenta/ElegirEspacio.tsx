// "¿A qué espacio querés entrar?": la lista que se ve al entrar cuando la cuenta
// tiene más de uno. La usan el login y la vuelta de Google, adentro de su tarjeta.
import { useState } from 'react'
import { ChevronRight, LoaderCircle } from 'lucide-react'
import { AuthError } from '@/lib/auth/authClient'
import type { Vuelta } from '@/lib/auth/volverAlPanel'
import { detalleDe, elegirEspacio, type ElegirEspacio as Opciones } from '@/lib/auth/espacios'

export function ElegirEspacio({ opciones, vuelta, onVolver }: { opciones: Opciones; vuelta?: Vuelta | null; onVolver: () => void }) {
  const [entrando, setEntrando] = useState<string | null>(null)
  const [error, setError] = useState('')

  const entrar = async (id: string) => {
    setEntrando(id)
    setError('')
    try {
      window.location.assign(await elegirEspacio(opciones.ticket, id, vuelta))
    } catch (e) {
      // 401: pasaron los minutos que dura el comprobante. Hay que volver a entrar.
      setError(e instanceof AuthError && e.status === 401 ? e.message : 'No pudimos entrar. Probá de nuevo.')
      setEntrando(null)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'left' }}>
      {error && (
        <div role="alert" style={{
          background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.25)',
          borderRadius: 8, padding: '10px 12px', fontSize: 12.5, color: 'var(--color-error)',
        }}>
          {error}
        </div>
      )}
      {opciones.espacios.map(e => (
        <button
          key={e.id} type="button" className="ds-hover" disabled={entrando !== null} aria-busy={entrando === e.id} onClick={() => void entrar(e.id)}
          style={{
            display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 60, padding: '10px 14px', borderRadius: 10,
            background: 'var(--color-bg)', border: '1px solid var(--color-border)', color: 'var(--color-text)',
            font: 'inherit', textAlign: 'left', cursor: entrando ? 'default' : 'pointer', opacity: entrando && entrando !== e.id ? 0.55 : 1,
          }}
        >
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 15, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.nombre}</span>
            <span style={{ display: 'block', marginTop: 2, fontSize: 12.5, color: 'var(--color-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{detalleDe(e)}</span>
          </span>
          {entrando === e.id
            ? <LoaderCircle size={18} className="animate-spin" color="var(--color-muted)" aria-hidden />
            : <ChevronRight size={18} color="var(--color-muted)" aria-hidden />}
        </button>
      ))}
      <button type="button" className="ds-hover" onClick={onVolver} disabled={entrando !== null}
        style={{ minHeight: 44, marginTop: 4, background: 'none', border: 'none', borderRadius: 8, color: 'var(--color-muted)', fontSize: 13, fontWeight: 500, textAlign: 'center', cursor: 'pointer' }}>
        Volver al login
      </button>
    </div>
  )
}
