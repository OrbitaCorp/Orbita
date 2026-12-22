// Actividades y salas: lo que se dicta (con duración y cupo por defecto, el
// color con el que se ve en la grilla) y dónde. Los profes viven en Equipo.
//
// Al guardar, la grilla sigue a lo que se cambió: una sala renombrada se lleva
// sus clases con el nombre nuevo; las de una sala quitada pasan a la primera, y
// las de una actividad quitada salen de la grilla (se avisa cuántas). Lo
// reservado se cuida igual que en la grilla: una actividad con lugares tomados
// por delante no se quita ni cambia de duración (eso mueve sus clases), y nada
// queda pisándose en una misma sala. La barra de guardar dice qué falta.
import { ArrowRight, Plus, Trash2 } from 'lucide-react'
import { DIAS_CORTOS, hhmm } from '@/lib/reservas/fechas'
import { COLORES_ACTIVIDAD, lugaresDe, type Actividad, type ClaseSemanal, type Inscripcion } from '../../datos'
import { useReloj } from '../../datos/reloj'
import { BarraGuardar, Campo, Encabezado, Seccion, Selector, useBorrador } from '@/design-system/reservas/piezas'
import { Punto, TOPES, campoNum, numHasta, type PropsConfig } from '../piezas'

const CSS = `
  .gac-fila { grid-template-columns: 12px minmax(0, 1.4fr) 128px 104px auto; }
  .gac-fila > .gac-punto { align-self: end; margin-bottom: 17px; }
  .gac-sala { grid-template-columns: minmax(0, 1fr) auto; }
  @media (max-width: 640px) {
    /* El nombre va solo arriba, con el botón de quitar; duración y cupo abajo, a la par. */
    .gac-fila { grid-template-columns: 12px minmax(0, 1fr) minmax(0, 1fr) auto; }
    .gac-fila > .gac-punto { grid-row: 1; margin-bottom: 15px; }
    .gac-fila > .gac-nombre { grid-column: 2 / 4; }
    .gac-fila > .gac-dura { grid-column: 2; }
    .gac-fila > .gac-cupo { grid-column: 3; }
    .gac-fila > .gac-quitar { grid-column: 4; grid-row: 1; }
  }
`

/** Una sala mientras se edita: `antes` es el nombre que tenía (null si es nueva), para llevarle sus clases si se renombra. */
interface SalaEnEdicion { id: string; nombre: string; antes: string | null }

const unaLinea = (t: string) => t.replace(/\s+/g, ' ').trim()
const plano = (t: string) => unaLinea(t).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const salasDe = (salas: string[]): SalaEnEdicion[] => salas.map((s, i) => ({ id: `s${i}`, nombre: s, antes: s }))

/** Las clases que se pisan en una misma sala, con las duraciones de `actividades` (de a pares, en el orden de la grilla). */
function choques(clases: ClaseSemanal[], actividades: Actividad[]): [ClaseSemanal, ClaseSemanal][] {
  const dura = (c: ClaseSemanal) => actividades.find(a => a.id === c.actividadId)?.duracion ?? 60
  const out: [ClaseSemanal, ClaseSemanal][] = []
  for (let i = 0; i < clases.length; i++) {
    for (let j = i + 1; j < clases.length; j++) {
      const a = clases[i], b = clases[j]
      if (a.dia === b.dia && a.sala && plano(a.sala) === plano(b.sala) && a.inicio < b.inicio + dura(b) && b.inicio < a.inicio + dura(a)) out.push([a, b])
    }
  }
  return out
}

export default function Actividades({ negocio, inscripciones, onGuardar, onIrEquipo }: PropsConfig & { inscripciones: Inscripcion[]; onIrEquipo: () => void }) {
  const { hoy, ahora } = useReloj()
  const b = useBorrador({ actividades: negocio.actividades, salas: salasDe(negocio.salas) })
  const v = b.v
  const editar = (id: string, c: Partial<Actividad>) => b.set('actividades', v.actividades.map(a => (a.id === id ? { ...a, ...c } : a)))
  const clasesDe = (actividadId: string) => negocio.clases.filter(c => c.actividadId === actividadId).length
  // Los lugares que una clase tiene por delante (desde ahora): eso no se mueve ni se queda sin clase.
  const porDelante = (c: ClaseSemanal) => inscripciones
    .filter(i => i.claseId === c.id && i.estado === 'reservada' && (i.fecha > hoy || (i.fecha === hoy && c.inicio > ahora)))
    .reduce((s, i) => s + lugaresDe(i), 0)
  const conReservas = (actividadId: string) => negocio.clases.some(c => c.actividadId === actividadId && porDelante(c) > 0)

  // Cómo queda todo si se guarda ahora: las actividades y las salas limpias, y la grilla que las sigue.
  const actividades = v.actividades.map(a => ({ ...a, nombre: unaLinea(a.nombre) }))
  const salas = v.salas.map(s => ({ ...s, nombre: unaLinea(s.nombre) })).filter(s => s.nombre)
  const nombresDeSalas = salas.map(s => s.nombre)
  // La sala de cada clase: la misma con su nombre nuevo si se renombró; si se quitó, la primera que queda.
  const salaNueva = (sala: string) => (!sala ? sala : salas.find(s => s.antes === sala)?.nombre ?? nombresDeSalas[0] ?? sala)
  const quedan = negocio.clases.filter(c => actividades.some(a => a.id === c.actividadId))
  const clases = quedan.map(c => ({ ...c, sala: salaNueva(c.sala) }))
  const fuera = negocio.clases.length - quedan.length

  // Lo que no deja guardar, dicho en la barra.
  const quitadaConReservas = negocio.actividades.find(a => !actividades.some(x => x.id === a.id) && conReservas(a.id))
  const duracionConReservas = actividades.find(a => { const antes = negocio.actividades.find(x => x.id === a.id); return !!antes && antes.duracion !== a.duracion && conReservas(a.id) })
  const yaSePisaban = choques(negocio.clases, negocio.actividades)
  const pisan = choques(clases, actividades).find(([x, y]) => !yaSePisaban.some(([p, q]) => p.id === x.id && q.id === y.id))
  const nombreDe = (c: ClaseSemanal) => actividades.find(a => a.id === c.actividadId)?.nombre ?? 'Una clase'
  const salaRepetida = nombresDeSalas.find((s, i) => nombresDeSalas.findIndex(x => plano(x) === plano(s)) !== i)
  const motivo = actividades.some(a => a.nombre.length < 2) ? 'Ponele un nombre a cada actividad.'
    : actividades.some(a => a.cupo < 1) ? 'Poné el cupo de cada actividad.'
    : nombresDeSalas.length === 0 ? 'Dejá al menos una sala con nombre.'
    : salaRepetida ? `Hay dos salas que se llaman «${salaRepetida}».`
    : quitadaConReservas ? `«${quitadaConReservas.nombre}» tiene lugares reservados por delante: liberalos (o esperá a que pasen) antes de quitarla.`
    : duracionConReservas ? `Cambiarle la duración a «${duracionConReservas.nombre}» mueve clases con lugares reservados por delante: liberalos antes.`
    : pisan ? `Así se pisarían ${nombreDe(pisan[0])} y ${nombreDe(pisan[1])} del ${DIAS_CORTOS[pisan[0].dia].toLowerCase()} a las ${hhmm(pisan[0].inicio)} en ${pisan[0].sala}: movelas desde la grilla antes de guardar.`
    : undefined

  const guardar = async () => {
    if (motivo) return
    // Los profes que daban una actividad quitada dejan de darla.
    const profes = negocio.profes.map(p => ({ ...p, actividades: p.actividades.filter(id => actividades.some(a => a.id === id)) }))
    const ok = await onGuardar({ actividades, salas: nombresDeSalas, clases, profes }, 'Actividades y salas guardadas', fuera ? `${fuera} ${fuera === 1 ? 'clase salió' : 'clases salieron'} de la grilla.` : undefined)
    // Lo que queda en pantalla es lo que se guardó (sin espacios de más ni salas vacías): la barra no queda prendida.
    if (ok) b.setV({ actividades, salas: salasDe(nombresDeSalas) })
  }
  return (
    <div className="rv-pagina rv-pagina--form">
      <style>{CSS}</style>
      <Encabezado rotulo="Negocio" titulo="Actividades y salas" bajada="Lo que se dicta y dónde. La duración y el cupo son los de cada clase nueva; en la grilla se ajustan clase por clase." />
      <div className="rv-pila">
        <Seccion titulo="Actividades" bajada="Cada una con su color en la grilla."
          acciones={<button type="button" className="rv-btn rv-btn--sm" onClick={() => b.set('actividades', [...v.actividades, { id: `a${Date.now().toString(36)}`, nombre: '', duracion: 60, cupo: 12, color: COLORES_ACTIVIDAD[v.actividades.length % COLORES_ACTIVIDAD.length] }])}><Plus size={15} aria-hidden /> Agregar</button>}>
          <div className="gip-filas">
            {v.actividades.map(a => {
              const n = clasesDe(a.id)
              return (
                <div key={a.id} className="gip-fila gac-fila">
                  <span className="gac-punto"><Punto color={a.color} /></span>
                  <span className="gac-nombre"><Campo label="Nombre" value={a.nombre} onChange={x => editar(a.id, { nombre: x })} placeholder="Nueva actividad" maxLength={60} ayuda={negocio.actividades.some(x => x.id === a.id) ? `${n} ${n === 1 ? 'clase' : 'clases'} por semana en la grilla` : 'Nueva: sumale clases desde la grilla.'} /></span>
                  <span className="gac-dura"><Selector label="Dura" valor={a.duracion} onChange={x => editar(a.id, { duracion: x })} opciones={[...new Set([30, 45, 50, 60, 75, 90, 120, 150, a.duracion])].sort((x, y) => x - y).map(m => ({ id: m, label: `${m} min` }))} /></span>
                  <span className="gac-cupo"><Campo label="Cupo" value={campoNum(a.cupo)} onChange={x => editar(a.id, { cupo: numHasta(x, TOPES.cupo) })} inputMode="numeric" placeholder="12" /></span>
                  <span className="gac-quitar"><button type="button" className="rv-btn rv-btn--icono" onClick={() => b.set('actividades', v.actividades.filter(x => x.id !== a.id))} aria-label={`Quitar ${a.nombre || 'actividad'}`} disabled={v.actividades.length <= 1}><Trash2 size={16} aria-hidden /></button></span>
                </div>
              )
            })}
          </div>
        </Seccion>
        <Seccion titulo="Salas" bajada="Dos clases no pueden pisarse en la misma sala. Si renombrás una sala, sus clases la siguen; si la quitás, pasan a la primera."
          acciones={<button type="button" className="rv-btn rv-btn--sm" onClick={() => b.set('salas', [...v.salas, { id: `n${Date.now().toString(36)}`, nombre: '', antes: null }])}><Plus size={15} aria-hidden /> Agregar</button>}>
          <div className="gip-filas">
            {v.salas.map((s, i) => (
              <div key={s.id} className="gip-fila gac-sala">
                <Campo label={`Sala ${i + 1}`} value={s.nombre} onChange={x => b.set('salas', v.salas.map(y => (y.id === s.id ? { ...y, nombre: x } : y)))} placeholder="Salón principal" maxLength={40} />
                <button type="button" className="rv-btn rv-btn--icono" onClick={() => b.set('salas', v.salas.filter(y => y.id !== s.id))} aria-label={`Quitar ${s.nombre || `la sala ${i + 1}`}`} disabled={v.salas.length <= 1}><Trash2 size={16} aria-hidden /></button>
              </div>
            ))}
          </div>
        </Seccion>
        <div className="rv-card rv-card--pad rv-entre">
          <div style={{ minWidth: 0 }}><div className="rv-h3">Los profes están en Equipo</div><p className="rv-ayuda" style={{ margin: '3px 0 0' }}>Quién da cada actividad, su color en la grilla y las invitaciones al panel.</p></div>
          <button type="button" className="rv-btn rv-btn--sm" onClick={onIrEquipo}>Ir a Equipo <ArrowRight size={14} aria-hidden /></button>
        </div>
      </div>
      <BarraGuardar cambiado={b.cambiado} onGuardar={() => void guardar()} onDescartar={b.descartar} motivo={motivo}
        nota={fuera ? `${fuera} ${fuera === 1 ? 'clase sale' : 'clases salen'} de la grilla con la actividad que quitaste.` : 'Al quitar una actividad, sus clases salen de la grilla.'} />
    </div>
  )
}
