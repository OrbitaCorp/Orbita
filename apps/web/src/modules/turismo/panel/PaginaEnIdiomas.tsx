// Panel → Mi Página: la página también en inglés y portugués (plan Avanzado). Se prende y se apaga; lo traduce Orbi.
import { useEffect, useState } from 'react'
import { Cargando } from '@/design-system/reservas/Cargando'
import { panelElegirIdiomas, panelIdiomas, panelIdiomasAlDia, type ApiIdiomas } from '@/lib/api'
import type { OtroIdioma } from '../idiomas'

const OPCIONES: { id: OtroIdioma; nombre: string }[] = [{ id: 'en', nombre: 'Inglés' }, { id: 'pt', nombre: 'Portugués' }]
const texto: React.CSSProperties = { margin: 0, fontSize: 14, lineHeight: 1.55, color: 'var(--color-muted)' }

/** Después de guardar algo que ve el pasajero. Si falla no importa: lo completa el primero que entre en ese idioma. */
export function traducirLoNuevo(): void {
  panelIdiomasAlDia().catch(() => {})
}

export function PaginaEnIdiomas({ pagina }: { pagina: string }) {
  // null = todavía no se sabe, o la API no contestó: no se muestra.
  const [estado, setEstado] = useState<ApiIdiomas | null>(null)
  const [ocupado, setOcupado] = useState<'guardando' | 'traduciendo' | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelado = false
    panelIdiomas().then((r) => { if (!cancelado) setEstado(r) }).catch(() => {})
    return () => { cancelado = true }
  }, [])

  if (!estado) return null

  const traducir = async () => {
    setOcupado('traduciendo')
    setError(null)
    try {
      setEstado(await panelIdiomasAlDia())
    } catch {
      setError('No pudimos terminar la traducción. Lo que falta se ve en español.')
    } finally {
      setOcupado(null)
    }
  }

  const cambiar = async (id: OtroIdioma) => {
    const prender = !estado.idiomas.includes(id)
    setOcupado('guardando')
    setError(null)
    let nuevo: ApiIdiomas
    try {
      nuevo = await panelElegirIdiomas(prender ? [...estado.idiomas, id] : estado.idiomas.filter((i) => i !== id))
      setEstado(nuevo)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos guardarlo. Probá de nuevo.')
      setOcupado(null)
      return
    }
    if (prender && nuevo.faltan > 0) await traducir()
    else setOcupado(null)
  }

  return (
    <section style={{ marginBottom: 28, padding: '18px 20px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 14, display: 'grid', gap: 12 }}>
      <div>
        <h2 style={{ margin: '0 0 4px', fontSize: 17, fontWeight: 800 }}>Tu página en otros idiomas</h2>
        <p style={texto}>
          {estado.disponible
            ? 'Orbi traduce lo que cargaste y el pasajero elige el idioma arriba de tu página. Los mensajes te llegan en su idioma, con el nombre del destino como lo escribiste vos.'
            : 'Para los turistas que no hablan español. Viene con el plan Avanzado: lo sumás desde Configuración → Suscripción.'}
        </p>
      </div>
      {estado.disponible && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 28px' }}>
          {OPCIONES.map((o) => {
            const prendido = estado.idiomas.includes(o.id)
            return (
              <div key={o.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 15, fontWeight: 600, cursor: ocupado ? 'default' : 'pointer' }}>
                  <input type="checkbox" role="switch" checked={prendido} disabled={ocupado !== null} onChange={() => void cambiar(o.id)} style={{ width: 20, height: 20, accentColor: 'var(--color-primary)' }} />
                  {o.nombre}
                </label>
                {prendido && pagina && (
                  <a href={`${pagina}/${o.id}`} target="_blank" rel="noopener noreferrer" aria-label={`Ver la página en ${o.nombre.toLowerCase()}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: 14, fontWeight: 600, color: 'var(--color-primary)' }}>
                    Ver
                  </a>
                )}
              </div>
            )
          })}
        </div>
      )}
      {ocupado === 'traduciendo' && <p style={texto}><Cargando texto="Traduciendo tu página, puede tardar un minuto" /></p>}
      {!ocupado && estado.disponible && estado.idiomas.length > 0 && estado.faltan > 0 && (
        <p style={texto}>
          {estado.faltan === 1 ? 'Queda 1 texto en español.' : `Quedan ${estado.faltan} textos en español.`}{' '}
          <button type="button" onClick={() => void traducir()} style={{ minHeight: 44, padding: '0 4px', border: 'none', background: 'none', color: 'var(--color-primary)', fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Traducir ahora</button>
        </p>
      )}
      {error && <p role="alert" style={{ margin: 0, padding: '12px 14px', borderRadius: 10, background: 'var(--color-error-bg)', color: 'var(--chip-error-fg)', fontSize: 14 }}>{error}</p>}
    </section>
  )
}
