// Panel → Mi negocio: el código de conversión de Google Ads. Es opcional y solo para quien ya hace anuncios: va plegado.
import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Cargando } from '@/design-system/reservas/Cargando'
import { panelConversionGoogle, panelGuardarConversionGoogle, panelQuitarConversionGoogle, type ApiConversionGoogle } from '@/lib/api'

const boton: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, padding: '10px 18px', borderRadius: 10, fontSize: 14.5, fontWeight: 700, cursor: 'pointer',
}
const texto: React.CSSProperties = { margin: 0, fontSize: 14, lineHeight: 1.55, color: 'var(--color-muted)' }

export const ANCLA_GOOGLE_ADS = 'google-ads'

export function ConversionGoogle({ abierta = false }: { abierta?: boolean }) {
  // undefined = todavía no se sabe, o la API no contestó: no se muestra.
  const [conversion, setConversion] = useState<ApiConversionGoogle | null | undefined>(undefined)
  const [codigo, setCodigo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelado = false
    panelConversionGoogle().then((r) => { if (!cancelado) setConversion(r.conversion) }).catch(() => {})
    return () => { cancelado = true }
  }, [])

  if (conversion === undefined) return null

  const hacer = async (que: () => Promise<{ conversion: ApiConversionGoogle | null }>) => {
    setOcupado(true)
    setError(null)
    try {
      setConversion((await que()).conversion)
      setCodigo('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos guardarlo. Probá de nuevo.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <details id={ANCLA_GOOGLE_ADS} open={abierta || undefined} style={{ marginTop: 18, background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 14 }}>
      <summary style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 60, padding: '12px 20px', cursor: 'pointer', listStyle: 'none' }}>
        <span>
          <strong style={{ display: 'block', fontSize: 15.5 }}>Si hacés anuncios en Google</strong>
          <span style={{ fontSize: 14, color: 'var(--color-muted)' }}>{conversion ? 'Tu página le avisa a Google cada contacto' : 'Opcional: avisale a Google cuáles te traen contactos'}</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--color-muted)' }} />
      </summary>
      <div style={{ padding: '4px 20px 20px', display: 'grid', gap: 14 }}>
        {conversion ? (
          <>
            <p style={texto}>
              Cuando alguien que vino de un anuncio toca Llamar o WhatsApp, Google lo suma como conversión. Puede tardar un día en aparecer en tu cuenta.
            </p>
            <p style={{ margin: 0, fontSize: 14, overflowWrap: 'anywhere' }}>Tu código: <strong>{conversion.conversionId}/{conversion.label}</strong></p>
            <div>
              <button type="button" disabled={ocupado} onClick={() => hacer(panelQuitarConversionGoogle)} style={{ ...boton, border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)' }}>
                {ocupado ? <Cargando texto="Quitando" /> : 'Quitar el código'}
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); void hacer(() => panelGuardarConversionGoogle(codigo)) }} style={{ display: 'grid', gap: 14 }}>
            <p style={texto}>
              Si en tu cuenta de Google Ads creás una conversión de tu sitio web, Google te da un código. Copialo entero y pegalo acá: nosotros sacamos lo que hace falta.
              Los contactos que ves en el Inicio se cuentan igual, sin esto.
            </p>
            <label style={{ display: 'grid', gap: 6, fontSize: 14, fontWeight: 600 }}>
              El código que te dio Google
              <textarea
                required rows={4} maxLength={5000} value={codigo} onChange={(e) => setCodigo(e.target.value)} spellCheck={false} placeholder="AW-123456789/AbCdEfGhIjK"
                style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--color-border-strong)', background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 16, fontWeight: 400, lineHeight: 1.5, fontFamily: 'inherit', resize: 'vertical' }}
              />
            </label>
            <div>
              <button type="submit" disabled={ocupado} style={{ ...boton, border: 'none', background: 'var(--color-primary)', color: 'var(--color-on-primary)' }}>
                {ocupado ? <Cargando texto="Guardando" /> : 'Guardar código'}
              </button>
            </div>
          </form>
        )}
        {error && <p role="alert" style={{ margin: 0, padding: '12px 14px', borderRadius: 10, background: 'var(--color-error-bg)', color: 'var(--chip-error-fg)', fontSize: 14 }}>{error}</p>}
      </div>
    </details>
  )
}
