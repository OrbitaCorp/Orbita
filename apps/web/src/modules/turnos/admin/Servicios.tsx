// Servicios del negocio: nombre, duración, precio, seña y si se reserva online.
// Una tabla, como el catálogo de Tienda (en celular, una tarjeta por servicio), o
// un tablero con una tarjeta por servicio: lo elige cada persona (VerComo.tsx);
// con buscador y un filtro por estado que dice cuántos están publicados.
//
// Crear es lo primero que se ve (el botón del encabezado y el del estado vacío).
// Cada servicio se edita, se pausa o se elimina: pausar lo saca del sitio y de
// "Nuevo turno" sin borrarlo (los turnos ya dados no se tocan) y se reanuda
// cuando se quiera; eliminar lo borra de verdad, con confirmación. La lista
// vive en PanelTurnos, así un servicio nuevo aparece también al agendar.
import { useId, useState } from 'react'
import { Plus } from 'lucide-react'
import { Encabezado, Modal, Vacio } from '@/design-system/reservas/piezas'
import { VerTutorial } from './TutorialTurnos'
import { pesos, duracionTxt, pideSena, senaDe, senaRotulo, type Recurso, type RubroTurnos } from '@/modules/turnos/datos'
import CambiarPrecios from './CambiarPrecios'
import { Campo, Selector, Segmentado } from './configuracion/ui'
import { ErrorCampo, Borrar, Buscador, Llave } from './piezasPanel'
import { sinAcentos, type ServicioPanel } from '../datos/agenda'
import { useForma } from './VerComo'

const DURACIONES = [10, 15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 120, 150, 180, 240]
/** Hasta cuántos servicios se ven sin buscador. */
const POCOS = 6
type Filtro = 'todos' | 'publicados' | 'pausados'

const CSS = `
  .tu-sv-filtros { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 14px; }
  .tu-sv-filtros > .tu-buscar { flex: 1 1 240px; }
  .tu-sv-nombre { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .tu-sv-nombre > div { min-width: 0; }
  .tu-sv-nombre b { display: block; font-size: 14px; font-weight: 600; color: var(--color-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tu-sv-nombre small { display: block; margin-top: 2px; font-size: 12.5px; color: var(--color-muted); }
  .rv-tabla tr[data-pausado='true'] td { color: var(--color-muted); }
  .tu-sv-carta { display: flex; flex-direction: column; gap: 4px; }
  .tu-sv-carta > b { font-size: 17px; font-weight: 600; letter-spacing: -0.01em; color: var(--color-text); overflow-wrap: anywhere; }
  .tu-sv-carta > span { font-size: 13.5px; color: var(--color-muted); }
  .tu-sv-carta > strong { margin: 8px 0 10px; font-size: 24px; line-height: 1.15; font-weight: 650; letter-spacing: -0.02em; color: var(--color-text); }
  .tu-sv-carta[data-pausado='true'] > :is(b, strong) { color: var(--color-muted); }
  .tu-sv-online { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: auto; font-size: 13.5px; color: var(--color-body); }
  .tu-sv-carta > .tu-sv-acciones { margin-top: 12px; }
  .tu-sv-carta > .tu-sv-acciones > .rv-btn { flex: 1; }
  .tu-sv-acciones { display: flex; gap: 6px; justify-content: flex-end; flex-wrap: wrap; }
  .tu-sv-quien { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 16px; }
  .tu-sv-quien > .rv-chip > i { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
  .tu-sv-estado { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 12px 0; border-top: 1px solid var(--color-border); }
  .tu-sv-estado > div { flex: 1; min-width: 0; }
  .tu-sv-estado b { display: block; font-size: 13.5px; font-weight: 600; color: var(--color-text); }
  .tu-sv-estado small { display: block; font-size: 12.5px; color: var(--color-muted); margin-top: 2px; line-height: 1.45; }
  @media (max-width: 768px) {
    .tu-sv-quien > .rv-chip { min-height: 44px; }
    .tu-sv-filtros > .rv-seg { width: 100%; display: flex; }
    .tu-sv-filtros > .rv-seg > button { flex: 1; }
    .tu-sv-acciones { width: 100%; }
    .tu-sv-acciones > .rv-btn { flex: 1; }
  }
`

interface Props {
  rubro: RubroTurnos
  servicios: ServicioPanel[]
  /** Las agendas del negocio: qué servicio hace cada una. */
  recursos: Recurso[]
  /** Cambia varios precios juntos. */
  onPrecios: (precios: { id: string; precio: number }[]) => Promise<void>
  /** `silencio`: guarda sin mostrar el aviso (la llave ya se ve cambiar). */
  onGuardar: (s: ServicioPanel, silencio?: boolean) => void
  onBorrar: (id: string) => void
  /** Pausar (true) saca el servicio del sitio y de Nuevo turno; reanudar (false) lo devuelve. */
  onPausar: (id: string, pausado: boolean) => void
  /** Se llegó desde el "+" del celular: entra con el formulario abierto. */
  alta?: boolean
}

const servicioNuevo = (nombre = ''): ServicioPanel => ({ id: '', nombre, duracion: 30, precio: 0, online: true, estado: 'activo' })

export default function Servicios({ rubro, servicios, recursos, onPrecios, onGuardar, onBorrar, onPausar, alta = false }: Props) {
  const { forma, verComo } = useForma('servicios')
  const [q, setQ] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [editando, setEditando] = useState<ServicioPanel | null>(alta ? servicioNuevo() : null)
  const [precios, setPrecios] = useState(false)
  const texto = sinAcentos(q.trim())
  const pausados = servicios.filter(s => s.estado === 'pausado')
  const lista = servicios
    .filter(s => filtro === 'todos' || (filtro === 'publicados' ? s.estado === 'activo' : s.estado === 'pausado'))
    .filter(s => !texto || sinAcentos(s.nombre).includes(texto))
  const conSena = pideSena(rubro)
  const nuevo = (nombre = '') => setEditando(servicioNuevo(nombre))
  // Pausado no se reserva de ninguna forma: la llave queda apagada y trabada.
  const interruptor = (s: ServicioPanel) => <Llave on={s.online && s.estado !== 'pausado'} disabled={s.estado === 'pausado'} onChange={v => onGuardar({ ...s, online: v }, true)} label={`Reserva online de ${s.nombre}`} />
  const acciones = (s: ServicioPanel) => {
    const pausado = s.estado === 'pausado'
    return (
      <div className="tu-sv-acciones">
        <button type="button" className="rv-btn rv-btn--sm" onClick={() => onPausar(s.id, !pausado)} aria-label={`${pausado ? 'Reanudar' : 'Pausar'} ${s.nombre}`}>{pausado ? 'Reanudar' : 'Pausar'}</button>
        <button type="button" className="rv-btn rv-btn--sm" onClick={() => setEditando(s)} aria-label={`Editar ${s.nombre}`}>Editar</button>
      </div>
    )
  }

  return (
    <div className="rv-pagina">
      <style>{CSS}</style>
      <Encabezado
        titulo="Servicios"
        acciones={<>
          {servicios.filter(s => s.precio > 0).length > 1 && <button type="button" onClick={() => setPrecios(true)} className="rv-btn">Cambiar precios</button>}
          <button type="button" onClick={() => nuevo()} className="rv-btn rv-btn--primario"><Plus size={16} /> Nuevo servicio</button>
        </>}
      />

      {servicios.length > 0 && verComo}

      {/* Con pocos servicios se ven todos juntos: el buscador y el filtro aparecen cuando hacen falta. */}
      {(servicios.length > POCOS || pausados.length > 0) && <div className="tu-sv-filtros">
        <Buscador value={q} onChange={setQ} placeholder="Buscar servicios" />
        <Segmentado label="Mostrar" valor={filtro} onChange={setFiltro} opciones={[
          { id: 'todos', label: 'Todos' }, { id: 'publicados', label: 'Publicados' }, { id: 'pausados', label: 'Pausados' },
        ]} />
      </div>}

      {lista.length === 0 ? (
        <Vacio
          titulo={servicios.length === 0 ? 'Todavía no cargaste ningún servicio' : texto ? `Nada coincide con “${q.trim()}”` : filtro === 'pausados' ? 'No hay servicios pausados' : 'No hay servicios publicados'}
          texto={servicios.length === 0 ? 'Sin eso, tus clientes no tienen qué reservar. Empezá por el que más vendés.' : texto ? 'Probá con otra palabra o creá el servicio.' : filtro === 'pausados' ? 'Pausar un servicio lo saca de tu página sin borrarlo: lo hacés desde su fila.' : 'Reanudá alguno de los pausados o creá uno nuevo.'}
          accion={<button type="button" onClick={() => nuevo(texto ? q.trim() : '')} className="rv-btn rv-btn--primario"><Plus size={16} /> {texto ? `Crear “${q.trim()}”` : 'Nuevo servicio'}</button>}
        />
      ) : forma === 'tablero' ? (
        <div className="tuf-grilla">
          {lista.map(s => {
            const pausado = s.estado === 'pausado'
            const sena = conSena && s.precio ? senaDe(s.precio, rubro) : 0
            return (
              <article key={s.id} className="tuf-pieza tu-sv-carta" data-pausado={pausado}>
                <b>{s.nombre}</b>
                <span className="rv-num">{duracionTxt(s.duracion)}{pausado ? ' · pausado' : sena ? ` · ${senaRotulo(rubro).toLowerCase()} ${pesos(sena)}` : ''}</span>
                <strong className="rv-num">{pesos(s.precio)}</strong>
                <div className="tu-sv-online">Reserva online{interruptor(s)}</div>
                {acciones(s)}
              </article>
            )
          })}
        </div>
      ) : (
        <div className="rv-card" style={{ overflow: 'hidden', padding: '0 14px' }}>
          <table className="rv-tabla">
            <thead>
              <tr>
                <th scope="col">Servicio</th>
                <th scope="col">Duración</th>
                <th scope="col">Precio</th>
                {conSena && <th scope="col">{senaRotulo(rubro)}</th>}
                <th scope="col">Reserva online</th>
                <th scope="col"><span className="rv-sr">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {lista.map(s => {
                const pausado = s.estado === 'pausado'
                const sena = conSena && s.precio ? senaDe(s.precio, rubro) : 0
                return (
                  <tr key={s.id} data-pausado={pausado}>
                    <td>
                      <div className="tu-sv-nombre">
                        <div>
                          <b>{s.nombre}</b>
                          {pausado && <small>Pausado</small>}
                        </div>
                      </div>
                    </td>
                    <td data-label="Duración"><span className="rv-num">{duracionTxt(s.duracion)}</span></td>
                    <td data-label="Precio"><span className="rv-num">{pesos(s.precio)}</span></td>
                    {conSena && <td data-label={senaRotulo(rubro)}><span className="rv-num">{sena ? pesos(sena) : '—'}</span></td>}
                    <td data-label="Reserva online">
                      {interruptor(s)}
                    </td>
                    <td>
                      {acciones(s)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {precios && <CambiarPrecios servicios={servicios} onCerrar={() => setPrecios(false)} onGuardar={onPrecios} />}
      {editando && (
        <FormServicio
          key={editando.id || 'nuevo'}
          inicial={editando}
          rubro={rubro}
          recursos={recursos}
          onCerrar={() => setEditando(null)}
          onGuardar={s => { onGuardar(s); setEditando(null) }}
          onPausar={pausado => { onPausar(editando.id, pausado); setEditando(null) }}
          onBorrar={id => { onBorrar(id); setEditando(null) }}
        />
      )}
    </div>
  )
}

/** Alta y edición de un servicio. Sin `id` es uno nuevo. */
function FormServicio({ inicial, rubro, recursos, onCerrar, onGuardar, onPausar, onBorrar }: {
  inicial: ServicioPanel; rubro: RubroTurnos; recursos: Recurso[]; onCerrar: () => void; onGuardar: (s: ServicioPanel) => void; onPausar: (pausado: boolean) => void; onBorrar: (id: string) => void
}) {
  const [nombre, setNombre] = useState(inicial.nombre)
  const [duracion, setDuracion] = useState(inicial.duracion)
  const [precio, setPrecio] = useState(inicial.precio ? String(inicial.precio) : '')
  const [online, setOnline] = useState(inicial.online)
  // Quién lo hace: vacío es todos. Una agenda que ya no está no cuenta.
  const [quienes, setQuienes] = useState<string[]>((inicial.recursoIds ?? []).filter(id => recursos.some(r => r.id === id)))
  const elegirQuien = (id: string) => {
    const antes = quienes.length ? quienes : recursos.map(r => r.id)
    const sigue = antes.includes(id) ? antes.filter(x => x !== id) : [...antes, id]
    // Alguien lo tiene que hacer; y con todos marcados se guarda «todos», así entra también quien se sume después.
    if (sigue.length) setQuienes(sigue.length === recursos.length ? [] : sigue)
  }
  const [error, setError] = useState('')
  const idOnline = useId()
  const esNuevo = !inicial.id
  const pausado = inicial.estado === 'pausado'
  const monto = Math.max(0, Math.round(Number(precio.replace(',', '.')) || 0))
  const sena = monto ? senaDe(monto, rubro) : 0
  const duraciones = (DURACIONES.includes(inicial.duracion) ? DURACIONES : [...DURACIONES, inicial.duracion].sort((a, b) => a - b))
    .map(d => ({ id: d, label: duracionTxt(d) }))

  const guardar = () => {
    if (!nombre.trim()) { setError('Ponele un nombre al servicio.'); return }
    onGuardar({ id: inicial.id || `s${Date.now()}`, nombre: nombre.trim(), duracion, precio: monto, online, estado: inicial.estado, recursoIds: quienes })
  }

  return (
    <Modal
      titulo={esNuevo ? 'Nuevo servicio' : inicial.nombre}
      accion={<VerTutorial clave="servicios/form" />}
      onCerrar={onCerrar}
      onEnviar={guardar}
      pie={<>
        <button type="button" onClick={onCerrar} className="rv-btn">Cancelar</button>
        <button type="submit" className="rv-btn rv-btn--primario">{esNuevo ? 'Crear servicio' : 'Guardar cambios'}</button>
      </>}
    >
      <Campo label="Nombre" value={nombre} onChange={v => { setNombre(v); setError('') }} placeholder="Ej.: Corte y lavado" maxLength={50} />
      {error && <ErrorCampo>{error}</ErrorCampo>}
      <Selector label="Duración" valor={duracion} onChange={setDuracion} opciones={duraciones} />
      <Campo
        label="Precio" type="number" mono prefijo="$" value={precio} onChange={setPrecio} placeholder="0"
        ayuda={sena > 0 ? `La seña es de ${pesos(sena)}.` : undefined}
      />
      {recursos.length > 1 && (
        <>
          <div className="tuc-rotulo" style={{ marginBottom: 8 }}>{rubro.modo === 'profesional' ? 'Quién lo hace' : 'Dónde se hace'}</div>
          <div className="tu-sv-quien" role="group" aria-label={rubro.modo === 'profesional' ? 'Quién lo hace' : 'Dónde se hace'}>
            {recursos.map(r => <button key={r.id} type="button" className="rv-chip rv-chip--borde" aria-pressed={!quienes.length || quienes.includes(r.id)} onClick={() => elegirQuien(r.id)}><i aria-hidden style={{ background: r.color }} />{r.nombre}</button>)}
          </div>
        </>
      )}
      <div className="tu-sv-estado" data-ayuda="turnos-servicio-online">
        <div>
          <b id={idOnline}>Se reserva online</b>
          {!online && <small>Solo lo agendás vos.</small>}
        </div>
        <button type="button" role="switch" aria-checked={online} aria-labelledby={idOnline} className="rv-switch" onClick={() => setOnline(!online)} />
      </div>

      {!esNuevo && (
        <div className="tu-sv-estado">
          <div>
            <b>{pausado ? 'Pausado' : 'Publicado'}</b>
            <small>{pausado ? 'No se ofrece hasta que lo reanudes.' : 'Pausarlo no lo borra.'}</small>
          </div>
          <button type="button" className="rv-btn rv-btn--sm" onClick={() => onPausar(!pausado)}>{pausado ? 'Reanudar' : 'Pausar'}</button>
        </div>
      )}

      {!esNuevo && (
        <Borrar
          etiqueta="Eliminar servicio"
          pregunta={<>¿Eliminar <b>{inicial.nombre}</b>? Deja de ofrecerse y no se puede recuperar. Los turnos que ya están agendados no se tocan.</>}
          onBorrar={() => onBorrar(inicial.id)}
        />
      )}
    </Modal>
  )
}
