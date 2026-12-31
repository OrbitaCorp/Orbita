// Panel → Inicio de Traslados: cuánta gente tocó Llamar o WhatsApp en la página en los últimos 30 días. Es lo que el dueño
// quiere saber cuando paga un anuncio. Se cuenta solo: no hay que configurar nada.
import { useEffect, useState } from 'react'
import { panelResumenContactos, type ApiResumenContactos } from '@/lib/api'
import { compararContactos } from '../contactos'

const suave: React.CSSProperties = { color: 'var(--color-muted)', fontSize: 14, lineHeight: 1.5 }
const numero: React.CSSProperties = { fontVariantNumeric: 'tabular-nums', fontWeight: 700 }
const contactos = (n: number) => (n === 1 ? '1 contacto' : `${n.toLocaleString('es-AR')} contactos`)

export function ResultadosContacto({ alMedirAnuncios }: { alMedirAnuncios?: () => void }) {
  const [r, setR] = useState<ApiResumenContactos | null>(null)

  useEffect(() => {
    let cancelado = false
    // Si no llega, el Inicio queda como siempre: esto es un dato más, no algo que frenar.
    panelResumenContactos().then((x) => { if (!cancelado) setR(x) }).catch(() => {})
    return () => { cancelado = true }
  }, [])

  if (!r) return null
  const comparacion = compararContactos(r.total, r.totalAnterior)
  const datos = [
    ['Tocaron Llamar', r.llamadas],
    ['Tocaron WhatsApp', r.whatsapp],
    ['Vinieron de un anuncio de Google', r.deAnuncios],
    ['Visitas a tu página', r.visitas],
  ] as const

  return (
    <section aria-label="Contactos desde tu página" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 16, padding: '22px 24px', marginBottom: 22 }}>
      <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Contactos desde tu página</h2>
      <p style={{ ...suave, margin: '2px 0 0' }}>Últimos {r.dias} días</p>

      {r.total === 0 ? (
        <p style={{ ...suave, margin: '14px 0 0', fontSize: 15 }}>
          Todavía nadie tocó Llamar ni WhatsApp{r.visitas > 0 ? `, y tu página tuvo ${r.visitas === 1 ? '1 visita' : `${r.visitas.toLocaleString('es-AR')} visitas`}` : ''}. Cuando pase, lo vas a ver acá.
        </p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '20px 40px', marginTop: 14 }}>
          <div>
            <div style={{ ...numero, fontSize: 40, lineHeight: 1.1, fontWeight: 800 }}>{r.total.toLocaleString('es-AR')}</div>
            {comparacion && <p style={{ ...suave, margin: '4px 0 0' }}>{comparacion}</p>}
            <dl style={{ margin: '14px 0 0' }}>
              {datos.map(([nombre, valor]) => (
                <div key={nombre} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '8px 0', borderTop: '1px solid var(--color-border)', fontSize: 14.5 }}>
                  <dt>{nombre}</dt><dd style={{ ...numero, margin: 0 }}>{valor.toLocaleString('es-AR')}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: 14.5, fontWeight: 700 }}>Desde dónde te contactaron</h3>
            <ol style={{ listStyle: 'none', margin: '10px 0 0', padding: 0 }}>
              {r.lugares.map((l) => (
                <li key={l.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '8px 0', borderTop: '1px solid var(--color-border)', fontSize: 14.5 }}>
                  <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{l.nombre}</span>
                  <span style={{ ...numero, whiteSpace: 'nowrap' }} aria-label={contactos(l.contactos)}>{l.contactos.toLocaleString('es-AR')}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      <p style={{ ...suave, margin: '14px 0 0', fontSize: 13 }}>
        Contamos quién tocó el botón, no si después habló con vos.
        {alMedirAnuncios && (
          <>
            {' '}
            <button type="button" onClick={alMedirAnuncios} style={{ minHeight: 44, padding: 0, border: 'none', background: 'none', color: 'var(--color-text)', font: 'inherit', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3, cursor: 'pointer' }}>
              Avisarle también a Google Ads
            </button>
          </>
        )}
      </p>
    </section>
  )
}
