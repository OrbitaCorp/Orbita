// Los estilos que comparten las dos pantallas de Google Ads del panel.
import type { CSSProperties } from 'react'

export const campo: CSSProperties = {
  width: '100%', minHeight: 44, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--color-border-strong)',
  background: 'var(--color-bg)', color: 'var(--color-text)', fontSize: 16, fontWeight: 400, fontFamily: 'inherit',
}
export const primario: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 44, padding: '10px 18px', borderRadius: 10,
  border: 'none', background: 'var(--color-primary)', color: 'var(--color-on-primary)', fontSize: 14.5, fontWeight: 700, cursor: 'pointer',
}
export const secundario: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, padding: '8px 14px', borderRadius: 10,
  border: '1px solid var(--color-border)', background: 'var(--color-surface)', color: 'var(--color-text)', fontSize: 14, fontWeight: 600, cursor: 'pointer',
}
export const suave: CSSProperties = { color: 'var(--color-muted)', fontSize: 14, lineHeight: 1.5 }
export const tarjeta: CSSProperties = { background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 16, padding: '20px 22px' }
export const aviso: CSSProperties = { margin: '0 0 16px', padding: '12px 14px', borderRadius: 10, background: 'var(--color-error-bg)', color: 'var(--chip-error-fg)', fontSize: 14 }
