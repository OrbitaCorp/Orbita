// Paso 1 del alta: elegir el rubro, con buscador y filtro por familia. Los
// rubros van todos en una sola grilla a lo ancho, ordenados por familia, para
// que entren a la vista sin deslizar. (Antes había al costado un panel "así va
// a quedar tu agenda" con un dial de ejemplo: no aportaba para elegir y le
// quitaba ancho a la grilla. Lo que importa del rubro elegido —cómo se agenda y
// la seña sugerida— ya lo dice la botonera de abajo, y el paso siguiente lo
// muestra entero.)
import { useMemo, useState } from 'react'
import { Check, Search, SearchX } from 'lucide-react'
import { FAMILIAS, RUBROS_TURNOS, type FamiliaId, type RubroTurnos } from '@/modules/turnos/datos'
import { MensajeError } from './campos'
import { plano } from './modelo'

const FAMILIA_CORTA: Record<FamiliaId, string> = { belleza: 'Belleza', salud: 'Salud', deporte: 'Bienestar', clases: 'Clases' }

export function PasoRubro({ elegido, onElegir, error }: {
  elegido: RubroTurnos | null
  onElegir: (r: RubroTurnos) => void
  /** Se quiso seguir sin elegir: el aviso va arriba de la grilla, no solo en la botonera. */
  error?: string
}) {
  const [busqueda, setBusqueda] = useState('')
  const [familia, setFamilia] = useState<'todas' | FamiliaId>('todas')

  const visibles = useMemo(() => {
    const q = plano(busqueda.trim())
    const orden = FAMILIAS.map(f => f.id)
    return RUBROS_TURNOS.filter(r =>
      (familia === 'todas' || r.familia === familia) &&
      (!q || plano(`${r.label} ${r.descripcion} ${r.servicios.map(s => s.nombre).join(' ')}`).includes(q)))
      .sort((a, b) => orden.indexOf(a.familia) - orden.indexOf(b.familia))
  }, [busqueda, familia])

  return (
    <div className="tuob-ancho">
      <div className="tuob-filtros">
        <label className="tuo-buscar">
          <Search size={16} aria-hidden />
          {/* Ejemplos que estén en Turnos (canchas pasó a Alquileres y las clases con cupo, a Gimnasio), y cortos: el campo mide 300 px. */}
          <input type="search" value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscá: barbería, uñas, kinesio…" aria-label="Buscar rubro" />
        </label>
        <div className="tuob-seg-scroll">
          <div className="tuo-seg" role="group" aria-label="Filtrar por familia">
            <button type="button" aria-pressed={familia === 'todas'} onClick={() => setFamilia('todas')}>Todos</button>
            {FAMILIAS.map(f => (
              <button key={f.id} type="button" aria-pressed={familia === f.id} onClick={() => setFamilia(f.id)}>
                <f.Icon size={14} strokeWidth={1.8} aria-hidden /> {FAMILIA_CORTA[f.id]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <MensajeError id="tuob-rubro-error">{error}</MensajeError>}

      <p role="status" aria-live="polite" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
        {visibles.length} rubros a la vista.
      </p>

      {visibles.length === 0 ? (
        <div className="tuob-vacio">
          <SearchX size={26} strokeWidth={1.6} aria-hidden />
          <div className="tuo-h2">No encontramos “{busqueda.trim()}”</div>
          <p style={{ margin: 0, fontSize: 13 }}>Probá con otra palabra o elegí el rubro más parecido: después podés cambiar todo.</p>
          <button type="button" className="tuo-btn tuo-btn--sm" onClick={() => { setBusqueda(''); setFamilia('todas') }}>Ver todos los rubros</button>
        </div>
      ) : (
        <div className="tuob-rubros tuob-rubros--fila">
          {visibles.map(r => {
            const sel = elegido?.key === r.key
            return (
              <button key={r.key} type="button" className="tuob-rubro tuob-rubro--fila" aria-pressed={sel} onClick={() => onElegir(r)}>
                {sel && <span className="tuob-tilde" aria-hidden><Check size={13} strokeWidth={3.2} /></span>}
                <span className="tuob-rubro-icono"><r.Icon size={20} strokeWidth={1.75} aria-hidden /></span>
                <span className="tuob-rubro-txt">
                  <b>{r.label}</b>
                  <small>{r.descripcion}</small>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
