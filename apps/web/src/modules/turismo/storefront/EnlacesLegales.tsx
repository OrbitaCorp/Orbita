// Los enlaces legales al pie de todo el sitio de Traslados. `inicio` es la portada, sin barra ni parámetros al final.
import type { CSSProperties } from 'react'
import { abrirPreferenciasDeCookies } from '@/lib/cookies/consentimiento'
import { useTraductor } from './IdiomaDelSitio'

const enlace: CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: 0, border: 'none', background: 'none', color: 'inherit', font: 'inherit', cursor: 'pointer' }

export function EnlacesLegales({ inicio }: { inicio: string }) {
  const { t } = useTraductor()
  return (
    <nav aria-label={t('Legales')} style={{ display: 'flex', flexWrap: 'wrap', columnGap: 20 }}>
      <a className="trs-link" style={enlace} href={`${inicio}/legales/terminos`}>{t('Términos y condiciones')}</a>
      <a className="trs-link" style={enlace} href={`${inicio}/legales/privacidad`}>{t('Política de privacidad')}</a>
      <a className="trs-link" style={enlace} href={`${inicio}/legales/cookies`}>{t('Política de cookies')}</a>
      <button type="button" className="trs-link" style={enlace} onClick={abrirPreferenciasDeCookies}>{t('Preferencias de cookies')}</button>
    </nav>
  )
}
