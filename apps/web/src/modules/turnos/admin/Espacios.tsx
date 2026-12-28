// Los espacios donde se atiende: cabinas, consultorios o equipos. Cada
// tarjeta muestra de un vistazo cómo viene el día de ese espacio: cuánto está
// tomado, la jornada en línea (con el corte del mediodía a la vista) y los
// días que se usa.
//
// En los rubros donde cada turno es con una persona (barbería, consultorio) esta
// pantalla no existe: la agenda es de cada persona y se maneja desde Equipo.
// Crear y editar abren un modal; la lista vive en PanelTurnos, así el espacio
// que se suma acá aparece en la agenda y al dar un turno.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Encabezado, Modal } from '@/design-system/reservas/piezas'
import { VerTutorial } from './TutorialTurnos'
import { espaciosTxt, horaTxt, horarioDeRecurso, type Recurso, type RubroTurnos, type Turno } from '@/modules/turnos/datos'
import { AHORA, tramosTxt, type Semana, type Tramo } from '@/modules/turnos/horario'
import { Campo } from './configuracion/ui'
import { ErrorCampo, Borrar, CamposAgenda, IconoRecurso, agendaDeForm, agendaFormDe, errorAgenda } from './piezasPanel'
import { COLORES_EQUIPO, type Persona } from '../datos/equipo'
import { avisoDeAgendas, type PlanDelPanel } from '../datos/planes'
import AvisoPlan from './AvisoPlan'
import { useForma } from './VerComo'

// Una agenda (una persona en Equipo, un espacio acá) es una tarjeta; en renglones (data-forma), en la compu, una fila.
export const CSS_ESPACIOS = `
  .tu-eq-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 14px; }
  .tu-eq-card { display: flex; flex-direction: column; }
  .tu-eq-cab { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
  .tu-eq-cab > div { flex: 1; min-width: 0; }
  .tu-eq-cab b { display: block; font-size: 15px; font-weight: 600; color: var(--color-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-eq-cab small { display: block; font-size: 12.5px; color: var(--color-muted); margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tu-eq-linea { margin: 0 0 4px; font-size: 13px; line-height: 1.5; color: var(--color-body); overflow-wrap: anywhere; }
  .tu-eq-pie { display: flex; gap: 8px; margin-top: auto; padding-top: 12px; }
  .tu-eq-pie > .rv-btn { flex: 1; }
  @media (max-width: 480px) { .tu-eq-grid { grid-template-columns: minmax(0, 1fr); } }
  .tu-eq-grid[data-forma='tablero'] > .tu-eq-card { padding: 20px 22px; border: none; border-radius: 18px; background: var(--tuf-pieza); }
  .tu-eq-grid[data-forma='tablero'] .tu-eq-cab b { font-size: 17px; }
  /* En renglones: quién, cuándo atiende, cómo cobra y qué se puede hacer. Con poco ancho, cómo cobra va debajo de cuándo atiende. */
  @media (min-width: 769px) {
    .tu-eq-grid[data-forma='renglones'] { gap: 0; grid-template-columns: minmax(0, 1fr); border: 1px solid var(--color-border); border-radius: var(--rv-r); background: var(--color-bg); }
    [data-forma='renglones'] > .tu-eq-card { display: grid; grid-template: 'quien medio pie' 'quien cobra pie' / minmax(0, 1fr) minmax(0, 1.3fr) auto; gap: 2px 20px; align-items: center; min-height: 84px; padding: 14px 20px; border: 0; border-top: 1px solid var(--color-border); border-radius: 0; background: none; }
    [data-forma='renglones'] > .tu-eq-card:first-child { border-top-color: transparent; }
    [data-forma='renglones'] .tu-eq-cab { grid-area: quien; margin: 0; }
    [data-forma='renglones'] .tu-eq-medio { grid-area: medio; }
    [data-forma='renglones'] .tu-eq-cobra { grid-area: cobra; }
    [data-forma='renglones'] :is(.tu-eq-medio > .tu-eq-linea:last-child, .tu-eq-cobra > .tu-eq-linea) { margin: 0; }
    [data-forma='renglones'] .tu-eq-medio > .tu-eq-linea + .tu-eq-linea { color: var(--color-muted); }
    [data-forma='renglones'] .tu-eq-pie { grid-area: pie; flex-direction: column; margin: 0; padding: 0; }
    [data-forma='renglones'] .tu-eq-pie > .rv-btn { flex: 0 1 auto; }
  }
  @media (min-width: 1100px) {
    [data-forma='renglones'] > .tu-eq-card { grid-template: 'quien medio cobra pie' / minmax(200px, 1.1fr) minmax(0, 1.5fr) minmax(0, 1.2fr) 230px; gap: 28px; }
    [data-forma='renglones'] .tu-eq-pie { flex-direction: row; justify-content: flex-end; }
  }
`

/**
 * Una agenda (una persona o un espacio) en dos renglones: sus días con el horario, y cómo viene hoy.
 * Lo comparten las tarjetas de Equipo y las de esta pantalla.
 */
export function ResumenAgenda({ recurso: r, semana, turnos, tramos, verbo }: {
  recurso: Recurso; semana: Semana; turnos: Turno[]; tramos: Tramo[]; /** "atiende" para una persona, "se usa" para un espacio. */ verbo: string
}) {
  const lista = turnos.filter(t => t.recursoId === r.id && t.estado !== 'cancelado')
  const sigue = lista.filter(t => t.inicio > AHORA).sort((a, b) => a.inicio - b.inicio)[0]
  const horario = (tramos.length ? tramosTxt(tramos) : horarioDeRecurso(r, semana)) || 'Sin horario'
  return (
    <>
      <p className="tu-eq-linea">{r.dias ? `${r.dias} · ` : ''}<span className="rv-num">{horario}</span></p>
      <p className="tu-eq-linea">
        {tramos.length === 0 ? `Hoy no ${verbo}` : lista.length === 0 ? 'Hoy, sin turnos' : <>Hoy, {lista.length} turno{lista.length === 1 ? '' : 's'}{sigue && <>. El próximo, <span className="rv-num">{horaTxt(sigue.inicio)}</span></>}</>}
      </p>
    </>
  )
}

interface Props {
  rubro: RubroTurnos
  semana: Semana
  recursos: Recurso[]
  /** Los turnos de hoy. */
  turnos: Turno[]
  /** En qué tramos se usa cada espacio hoy. */
  jornada: (recursoId: string) => Tramo[]
  /** Quién atiende en cada espacio (rubros por cabina). */
  personas: Persona[]
  onGuardar: (r: Recurso) => void
  onBorrar: (id: string) => void
  /** El plan de Órbita (un negocio real): cuántos espacios entran. */
  plan?: PlanDelPanel | null
  onVerPlanes?: () => void
  /** Se llegó desde el "+" del celular: entra con el formulario abierto. */
  alta?: boolean
}

/** Uno en blanco, con el primer color que no use otro. */
const espacioNuevo = (recursos: Recurso[]): Recurso => ({
  id: '', nombre: '', rol: 'Espacio', horario: '', atiende: [], dias: '',
  color: COLORES_EQUIPO.find(c => !recursos.some(r => r.color === c)) ?? COLORES_EQUIPO[recursos.length % COLORES_EQUIPO.length],
})

export default function Espacios({ rubro, semana, recursos, turnos, jornada, personas, onGuardar, onBorrar, plan, onVerPlanes, alta = false }: Props) {
  const { forma, verComo } = useForma('espacios')
  const aviso = avisoDeAgendas(plan, recursos.length)
  const lleno = aviso?.tipo === 'frena'
  const [editando, setEditando] = useState<Recurso | null>(() => (alta && !lleno ? espacioNuevo(recursos) : null))
  const titulo = espaciosTxt(rubro)
  const uno = rubro.familia === 'salud' ? 'un consultorio' : rubro.familia === 'deporte' ? 'un equipo' : 'una cabina'
  // El ejemplo del campo Nombre al agregar uno: "Cabina 4", "Consultorio 4".
  const ejemplo = `${rubro.familia === 'salud' ? 'Consultorio' : rubro.familia === 'deporte' ? 'Equipo' : 'Cabina'} ${recursos.length + 1}`
  const nuevo = () => setEditando(espacioNuevo(recursos))

  return (
    <div className="rv-pagina">
      <Encabezado
        titulo={titulo}
        acciones={lleno ? undefined : <button type="button" onClick={nuevo} data-ayuda="turnos-espacio" className="rv-btn rv-btn--primario"><Plus size={16} /> Agregar {uno}</button>}
      />

      {aviso && onVerPlanes && <AvisoPlan aviso={aviso} onVerPlanes={onVerPlanes} />}

      {verComo}

      <div className="tu-eq-grid" data-forma={forma}>
        {recursos.map(r => {
          const tramos = jornada(r.id)
          const quien = personas.filter(p => p.recursoId === r.id)
          return (
            <article key={r.id} className="rv-card rv-card--pad tu-eq-card">
              <div className="tu-eq-cab">
                <IconoRecurso color={r.color} Icon={rubro.Icon} size={36} />
                <div><b>{r.nombre}</b><small>{r.rol}</small></div>
              </div>
              <div className="tu-eq-medio"><ResumenAgenda recurso={r} semana={semana} turnos={turnos} tramos={tramos} verbo="se usa" /></div>
              <div className="tu-eq-cobra">
              {quien.length > 0 && (
                <p className="tu-eq-linea">Atiende {quien.map(p => p.nombre.split(' ')[0]).join(' y ')}</p>
              )}
              </div>
              <div className="tu-eq-pie">
                <button type="button" className="rv-btn rv-btn--sm" onClick={() => setEditando(r)} aria-label={`Editar ${r.nombre}`}>Editar</button>
              </div>
            </article>
          )
        })}

      </div>

      {editando && (
        <FormEspacio
          key={editando.id || 'nuevo'}
          inicial={editando}
          semana={semana}
          uno={uno}
          ejemplo={ejemplo}
          turnosHoy={turnos.filter(t => t.recursoId === editando.id && t.estado !== 'cancelado').length}
          unico={recursos.length <= 1}
          onCerrar={() => setEditando(null)}
          onGuardar={r => { onGuardar(r); setEditando(null) }}
          onBorrar={id => { onBorrar(id); setEditando(null) }}
        />
      )}
    </div>
  )
}

/** Alta y edición de un espacio. Sin `id` es uno nuevo. */
function FormEspacio({ inicial, semana, uno, ejemplo, turnosHoy, unico, onCerrar, onGuardar, onBorrar }: {
  inicial: Recurso; semana: Semana; uno: string; ejemplo: string; turnosHoy: number; unico: boolean
  onCerrar: () => void; onGuardar: (r: Recurso) => void; onBorrar: (id: string) => void
}) {
  const esNuevo = !inicial.id
  const [nombre, setNombre] = useState(inicial.nombre)
  const [rol, setRol] = useState(inicial.rol)
  const [agenda, setAgenda] = useState(() => agendaFormDe(esNuevo ? null : inicial, semana))
  const [error, setError] = useState('')

  const guardar = () => {
    if (!nombre.trim()) { setError('Ponele un nombre.'); return }
    const mal = errorAgenda(agenda)
    if (mal) { setError(mal); return }
    onGuardar({ ...inicial, id: inicial.id || `r${Date.now()}`, nombre: nombre.trim(), rol: rol.trim() || inicial.rol, ...agendaDeForm(agenda) })
  }

  return (
    <Modal
      titulo={esNuevo ? `Agregar ${uno}` : inicial.nombre}
      accion={<VerTutorial clave="espacios/form" />}
      onCerrar={onCerrar}
      onEnviar={guardar}
      pie={<>
        <button type="button" onClick={onCerrar} className="rv-btn">Cancelar</button>
        <button type="submit" className="rv-btn rv-btn--primario">{esNuevo ? 'Agregar' : 'Guardar cambios'}</button>
      </>}
    >
      <Campo label="Nombre" value={nombre} onChange={v => { setNombre(v); setError('') }} placeholder={`Ej.: ${ejemplo}`} maxLength={40} />
      <Campo label="Tipo" value={rol} onChange={setRol} placeholder="Con camilla, planta baja…" maxLength={30} />
      <CamposAgenda id="tu-espacio" valor={agenda} onChange={a => { setAgenda(a); setError('') }} semana={semana} />
      {error && <ErrorCampo>{error}</ErrorCampo>}

      {!esNuevo && (unico ? (
        <p className="rv-ayuda" style={{ margin: '8px 0 0' }}>No se puede eliminar: la agenda necesita al menos un espacio.</p>
      ) : (
        <Borrar
          etiqueta="Eliminar"
          pregunta={<>¿Eliminar <b>{inicial.nombre}</b> de la agenda? {turnosHoy > 0 ? `Sus ${turnosHoy} turno${turnosHoy === 1 ? '' : 's'} de hoy dejan de verse: reprogramalos antes.` : 'No tiene turnos para hoy.'}</>}
          onBorrar={() => onBorrar(inicial.id)}
        />
      ))}
    </Modal>
  )
}
