// El email con el que se registra ya está en la tienda: se confirma con un
// código, en la misma pantalla y sin volver a escribir nada, y entra directo.
import { useEffect, useState } from 'react'
import { AuthError } from '@/lib/auth/authClient'

/** Segundos entre un envío y el siguiente: lo que suele tardar en llegar el email. */
const ESPERA_REENVIO = 45

/** Lo que se escribe o se pega ("123 456", "Código: 123456") queda en 6 números. */
export const soloCodigo = (texto: string) => texto.replace(/\D/g, '').slice(0, 6)

export function mensajeDeCodigo(err: unknown): string {
  if (err instanceof AuthError && err.status === 429) return 'Demasiados intentos. Esperá unos minutos antes de volver a intentar.'
  if (err instanceof AuthError && err.status === 400) return 'El código no es correcto o venció. Revisalo o pedí otro.'
  return 'No se pudo confirmar. Revisá tu conexión y probá de nuevo.'
}

interface Props {
  email: string
  nombreTienda?: string | null
  hrefIngresar: string
  /** Confirma el código y entra. Si falla, lanza el error. */
  onConfirmar: (codigo: string) => Promise<void>
  onReenviar: () => Promise<void>
  onVolver: () => void
}

export function CodigoRegistro({ email, nombreTienda, hrefIngresar, onConfirmar, onReenviar, onVolver }: Props) {
  const [codigo, setCodigo] = useState('')
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [reenviando, setReenviando] = useState(false)
  const [espera, setEspera] = useState(ESPERA_REENVIO)

  useEffect(() => {
    if (espera <= 0) return
    const t = setTimeout(() => setEspera(s => s - 1), 1000)
    return () => clearTimeout(t)
  }, [espera])

  async function confirmar(e: React.FormEvent) {
    e.preventDefault()
    if (enviando) return
    setError('')
    setAviso('')
    if (codigo.length !== 6) {
      setError('Escribí los 6 números del código.')
      return
    }
    setEnviando(true)
    try {
      await onConfirmar(codigo)
      // Entró: la página está por cambiar, el botón queda deshabilitado.
    } catch (err) {
      setError(mensajeDeCodigo(err))
      setEnviando(false)
    }
  }

  async function reenviar() {
    if (reenviando) return
    setError('')
    setAviso('')
    setReenviando(true)
    try {
      await onReenviar()
      setCodigo('')
      setAviso('Te mandamos otro código.')
      setEspera(ESPERA_REENVIO)
    } catch (err) {
      setError(err instanceof AuthError && err.status === 429
        ? 'Pediste varios códigos seguidos. Esperá unos minutos antes de pedir otro.'
        : 'No se pudo enviar el código. Probá de nuevo.')
    } finally {
      setReenviando(false)
    }
  }

  const enlace: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, padding: '0 8px',
    background: 'none', border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600,
    color: 'var(--color-primary)', textDecoration: 'none',
  }
  const sinReenvio = espera > 0 || reenviando

  return (
    <>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-text)', textAlign: 'center', margin: '0 0 10px' }}>
        Confirmá tu email
      </h1>
      <p style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--color-body)', textAlign: 'center', margin: '0 0 20px', overflowWrap: 'anywhere' }}>
        Ese email ya está en {nombreTienda || 'esta tienda'}. Para entrar, escribí el código de 6 números que mandamos a{' '}
        <strong style={{ color: 'var(--color-text)' }}>{email}</strong>.
      </p>

      <form onSubmit={confirmar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label htmlFor="registro-codigo" style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text)', display: 'block', marginBottom: 6 }}>
            Código
          </label>
          {/* autoFocus: es lo único que hay para completar en este paso. */}
          <input
            id="registro-codigo"
            className="ds-field"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            value={codigo}
            onChange={e => { setCodigo(soloCodigo(e.target.value)); setError('') }}
            aria-invalid={!!error}
            aria-describedby={error ? 'registro-codigo-error registro-codigo-ayuda' : 'registro-codigo-ayuda'}
            style={{
              width: '100%', height: 56, boxSizing: 'border-box', borderRadius: 10, textAlign: 'center',
              fontSize: 24, fontWeight: 700, letterSpacing: '0.25em', fontVariantNumeric: 'tabular-nums',
              border: `1.5px solid ${error ? 'var(--color-error)' : 'var(--color-border)'}`,
              background: 'var(--color-bg)', color: 'var(--color-text)', outline: 'none',
            }}
          />
          <p id="registro-codigo-error" role="alert" style={{ margin: error ? '8px 0 0' : 0, fontSize: 13, color: 'var(--color-error)' }}>
            {error}
          </p>
          <p id="registro-codigo-ayuda" style={{ margin: '8px 0 0', fontSize: 13, lineHeight: 1.5, color: 'var(--color-muted)' }}>
            Vence en 15 minutos. Si no lo ves, revisá el correo no deseado. La contraseña que elegiste va a ser la de tu cuenta; si ya tenías otra, la reemplaza.
          </p>
        </div>

        <button type="submit" className="ds-hover" disabled={enviando} style={{
          width: '100%', height: 48, borderRadius: 10,
          background: enviando ? 'var(--color-surface-alt)' : 'var(--color-primary)',
          color: enviando ? 'var(--color-muted)' : '#fff',
          fontSize: 14, fontWeight: 700, border: 'none', cursor: enviando ? 'default' : 'pointer',
        }}>
          {enviando ? 'Confirmando…' : 'Confirmar y entrar'}
        </button>
      </form>

      <p role="status" style={{ margin: aviso ? '12px 0 0' : 0, fontSize: 13, textAlign: 'center', color: 'var(--color-body)' }}>
        {aviso}
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 8 }}>
        <button type="button" className="ds-link" onClick={reenviar} disabled={sinReenvio}
          style={{ ...enlace, ...(sinReenvio ? { color: 'var(--color-muted)', cursor: 'default' } : {}) }}>
          {reenviando ? 'Enviando…' : espera > 0 ? `Reenviar en ${espera} s` : 'Reenviar código'}
        </button>
        <button type="button" className="ds-link" onClick={onVolver} disabled={enviando} style={enlace}>
          Cambiar el email
        </button>
      </div>

      <div style={{ textAlign: 'center', fontSize: 13, color: 'var(--color-muted)' }}>
        ¿Te acordás de tu contraseña?{' '}
        <a href={hrefIngresar} className="ds-link" style={enlace}>Ingresá</a>
      </div>
    </>
  )
}
