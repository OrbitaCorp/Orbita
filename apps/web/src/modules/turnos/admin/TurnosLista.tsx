// Lista de turnos: la hora, quién y qué, y con quién. El estado aparece solo
// cuando pide atención (sin confirmar, en curso): "confirmado" es lo normal y
// repetirlo en cada fila tapa lo que importa. El precio y la duración están en
// el detalle, que se abre tocando la fila.
import { ESTADO_TURNO, horaTxt, type Turno, type Cliente, type Recurso } from '@/modules/turnos/datos'
import { ChipEstado } from '@/modules/turnos/_shared/components/ChipEstado'

const CSS = `
  .tu-tl { overflow: hidden; }
  .tu-tl-hora { width: 52px; flex-shrink: 0; font-size: 15px; font-weight: 600; color: var(--color-text); }
  .tu-tl-quien { flex: 1; min-width: 0; }
  .tu-tl-quien b { display: block; font-size: 14px; font-weight: 600; color: var(--color-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-tl-quien small { display: block; margin-top: 1px; font-size: 13px; color: var(--color-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-tl-vacio { padding: 36px 16px; text-align: center; font-size: 13.5px; color: var(--color-muted); }
`

export default function TurnosLista({ turnos, clientes, recursos, onAbrir, vacio = 'No quedan turnos por hoy.' }: {
  turnos: Turno[]; clientes: Cliente[]; recursos: Recurso[]; onAbrir: (t: Turno) => void; vacio?: string
}) {
  const nombre = (id: string) => clientes.find(c => c.id === id)?.nombre ?? '—'
  return (
    <div className="rv-card tu-tl">
      <style>{CSS}</style>
      {turnos.length === 0 && <div className="tu-tl-vacio">{vacio}</div>}
      <div className="tu-filas">
        {turnos.map(t => {
          const agenda = recursos.length > 1 ? recursos.find(r => r.id === t.recursoId)?.nombre : undefined
          const cliente = nombre(t.clienteId)
          return (
            <button key={t.id} type="button" onClick={() => onAbrir(t)} className="ds-hover tu-fila" aria-label={`${horaTxt(t.inicio)}, ${cliente}, ${t.servicio}, ${ESTADO_TURNO[t.estado].label}`}>
              <span className="tu-tl-hora rv-num">{horaTxt(t.inicio)}</span>
              <span className="tu-tl-quien"><b>{cliente}</b><small>{t.servicio}{agenda ? ` · ${agenda}` : ''}</small></span>
              {t.estado !== 'confirmado' && <ChipEstado estado={t.estado} size="sm" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
