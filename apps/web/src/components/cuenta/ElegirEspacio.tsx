// "¿A qué espacio querés entrar?": la grilla que se ve al entrar cuando la
// cuenta tiene más de uno. La usan el login, la vuelta de Google y la app,
// adentro de su tarjeta, que se ensancha según cuántos hay (anchoDeLaTarjeta).
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { LoaderCircle, Search } from 'lucide-react'
import { useAlVolverAtras } from '@/hooks/useAlVolverAtras'
import { AuthError } from '@/lib/auth/authClient'
import type { Vuelta } from '@/lib/auth/volverAlPanel'
import { elegirEspacio, type ElegirEspacio as Opciones } from '@/lib/auth/espacios'
import { CON_BUSCADOR, columnasDe, espaciosAMostrar, rubroDeEspacio } from './rubrosDeEspacios'

const CSS = `
  .ee { display: flex; flex-direction: column; gap: 14px; text-align: left; }
  .ee-error { background: rgba(239,68,68,0.08); border: 1px solid rgba(239,68,68,0.25); border-radius: 8px; padding: 10px 12px; font-size: 12.5px; color: var(--color-error); }
  .ee-buscar { position: relative; display: block; }
  .ee-buscar svg { position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: var(--color-muted); pointer-events: none; }
  .ee-buscar input { box-sizing: border-box; width: 100%; height: 46px; padding: 0 14px 0 42px; border-radius: 10px; border: 1px solid var(--color-border); outline: none; background: var(--color-bg); color: var(--color-text); font: inherit; font-size: 16px; }
  .ee-buscar input::placeholder { color: var(--color-muted); }
  .ee-grilla { display: grid; grid-template-columns: repeat(var(--ee-columnas), minmax(0, 1fr)); gap: 10px; }
  .ee-espacio { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; min-height: 104px; box-sizing: border-box; padding: 14px; border-radius: 12px; background: var(--color-bg); border: 1px solid var(--color-border); color: var(--color-text); font: inherit; text-align: left; transition: border-color 180ms ease, opacity 180ms ease; }
  .ee-espacio:hover:not(:disabled), .ee-espacio:focus-visible { border-color: var(--color-primary); }
  .ee-espacio:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  .ee-espacio:disabled:not([aria-busy='true']) { opacity: 0.5; }
  .ee-espacio > svg { flex-shrink: 0; margin-bottom: 12px; color: var(--color-muted); }
  .ee-nombre { font-size: 14.5px; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
  .ee-detalle { margin-top: 3px; font-size: 12.5px; line-height: 1.35; color: var(--color-muted); overflow-wrap: anywhere; }
  .ee-vacio { margin: 0; padding: 28px 0; font-size: 14px; color: var(--color-muted); text-align: center; }
  .ee-volver { align-self: center; min-height: 44px; padding: 0 16px; background: none; border: none; border-radius: 8px; color: var(--color-muted); font: inherit; font-size: 13px; font-weight: 500; }
  @media (max-width: 860px) { .ee-grilla { grid-template-columns: repeat(min(var(--ee-columnas), 3), minmax(0, 1fr)); } }
  @media (max-width: 600px) { .ee-grilla { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } .ee-espacio { padding: 12px; } }
  @media (prefers-reduced-motion: reduce) { .ee-espacio { transition: none; } }
`

export function ElegirEspacio({ opciones, vuelta, onVolver }: { opciones: Opciones; vuelta?: Vuelta | null; onVolver: () => void }) {
  const [entrando, setEntrando] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const buscador = useRef<HTMLInputElement>(null)
  useAlVolverAtras(() => setEntrando(null))

  const total = opciones.espacios.length
  const visibles = espaciosAMostrar(opciones.espacios, busqueda)
  const repetidos = (nombre: string) => opciones.espacios.filter(e => e.nombre === nombre).length > 1

  // Con mouse se puede escribir de una; en el celular abriría el teclado encima de la grilla.
  useEffect(() => {
    if (window.matchMedia('(hover: hover)').matches) buscador.current?.focus({ preventScroll: true })
  }, [])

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
    <div className="ee">
      <style>{CSS}</style>
      {error && <div role="alert" className="ee-error">{error}</div>}

      {total >= CON_BUSCADOR && (
        <form role="search" onSubmit={e => { e.preventDefault(); if (visibles.length === 1 && !entrando) void entrar(visibles[0].id) }}>
          <label className="ee-buscar">
            <Search size={17} strokeWidth={1.7} aria-hidden />
            <input ref={buscador} type="search" className="ds-field" value={busqueda} onChange={e => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre o rubro" aria-label="Buscar un espacio" autoComplete="off" />
          </label>
        </form>
      )}

      {visibles.length === 0 ? (
        <p role="status" className="ee-vacio">No hay ningún espacio con “{busqueda.trim()}”.</p>
      ) : (
        <div className="ee-grilla" style={{ '--ee-columnas': columnasDe(total) } as CSSProperties}>
          {visibles.map(e => {
            const { label, Icon } = rubroDeEspacio(e)
            return (
              <button key={e.id} type="button" className="ds-hover ee-espacio" disabled={entrando !== null} aria-busy={entrando === e.id} onClick={() => void entrar(e.id)}>
                {entrando === e.id
                  ? <LoaderCircle size={20} className="animate-spin" aria-hidden />
                  : <Icon size={20} strokeWidth={1.6} aria-hidden />}
                <span className="ee-nombre">{e.nombre}</span>
                {/* Dos con el mismo nombre se distinguen por su dirección. */}
                <span className="ee-detalle">{repetidos(e.nombre) ? `${label} · ${e.subdominio}` : label}</span>
              </button>
            )
          })}
        </div>
      )}

      <button type="button" className="ds-hover ee-volver" onClick={onVolver} disabled={entrando !== null}>Volver al login</button>
    </div>
  )
}
