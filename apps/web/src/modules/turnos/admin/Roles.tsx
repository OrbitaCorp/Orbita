// Roles y permisos del equipo. Cada rubro trae los suyos (una barbería tiene
// Barbero y Aprendiz; un consultorio, Secretaría y Administración): el dueño los
// ajusta permiso por permiso, los vuelve a como venían o crea uno propio.
//
// De cada rol se ve qué puede hacer en frases y cuánta gente lo tiene, y con
// "Ver su panel" se entra a mirar el panel tal como lo ve alguien con ese rol.
// Vive en la pestaña "Roles y permisos" de Equipo.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import type { RubroTurnos } from '@/modules/turnos/datos'
import { Campo, Selector } from './configuracion/ui'
import { Borrar, ErrorCampo, Llave } from './piezasPanel'
import { Modal } from '@/design-system/reservas/piezas'
import { VerTutorial } from './TutorialTurnos'
import type { FormaDe } from './formas'
import { sinAcentos } from '../datos/agenda'
import { PERMISOS_MINIMOS, normalizar, permisosDe, rolCambiado, rolDeFabrica, trabaDe, type Alcance, type Permiso, type Persona, type Rol, type VerComo } from '../datos/equipo'

const CSS = `
  .tu-rol-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
  .tu-rol { display: flex; flex-direction: column; gap: 6px; }
  .tu-rol-desc { font-size: 13px; line-height: 1.5; color: var(--color-muted); margin: 0; }
  .tu-rol-pie { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: auto; padding-top: 10px; }

  .tu-rol-grid[data-forma='tablero'] > .tu-rol { padding: 20px 22px; border: none; border-radius: 18px; background: var(--tuf-pieza); }
  /* En renglones, en la compu: qué es, qué puede y quién lo tiene. Con poco ancho, quién lo tiene va debajo. */
  @media (min-width: 769px) {
    .tu-rol-grid[data-forma='renglones'] { gap: 0; grid-template-columns: minmax(0, 1fr); border: 1px solid var(--color-border); border-radius: var(--rv-r); background: var(--color-bg); }
    [data-forma='renglones'] > .tu-rol { display: grid; grid-template: 'rol puede pie' 'rol gente pie' / minmax(0, 1fr) minmax(0, 1.6fr) auto; gap: 2px 20px; align-items: center; min-height: 76px; padding: 14px 20px; border: 0; border-top: 1px solid var(--color-border); border-radius: 0; background: none; }
    [data-forma='renglones'] > .tu-rol:first-child { border-top-color: transparent; }
    [data-forma='renglones'] > .tu-rol > h3 { grid-area: rol; }
    [data-forma='renglones'] > .tu-rol > .tu-rol-desc { grid-area: puede; }
    [data-forma='renglones'] > .tu-rol > .tu-rol-gente { grid-area: gente; color: var(--color-body); }
    [data-forma='renglones'] .tu-rol-pie { grid-area: pie; flex-direction: column; align-items: stretch; margin: 0; padding: 0; }
  }
  @media (min-width: 1100px) {
    [data-forma='renglones'] > .tu-rol { grid-template: 'rol puede gente pie' / minmax(180px, 1fr) minmax(0, 2fr) minmax(0, 1fr) 230px; gap: 28px; }
    [data-forma='renglones'] .tu-rol-pie { flex-direction: row; align-items: center; justify-content: flex-end; }
  }
  /* Editor: un renglón por permiso, con su alcance a la derecha. */
  .tu-rol-grupo { margin-top: 18px; }
  .tu-rol-grupo > .rv-rotulo { display: block; margin-bottom: 4px; }
  .tu-rol-permiso { display: flex; align-items: center; gap: 14px; padding: 12px 0; border-top: 1px solid var(--color-border); }
  .tu-rol-permiso > div:first-child { flex: 1; min-width: 0; }
  .tu-rol-permiso b { display: block; font-size: 13.5px; font-weight: 600; color: var(--color-text); }
  .tu-rol-permiso small { display: block; font-size: 12px; line-height: 1.45; color: var(--color-muted); margin-top: 2px; }
  .tu-rol-permiso small[data-traba] { color: var(--chip-warning-fg); }
  .tu-rol-alcance { flex-shrink: 0; }
  .tu-rol-alcance > button:disabled { opacity: 0.4; cursor: not-allowed; }
  .tu-rol-atiende { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 12px 0; border-top: 1px solid var(--color-border); }
  .tu-rol-atiende > div { flex: 1; min-width: 0; }
  @media (max-width: 640px) {
    .tu-rol-grid { grid-template-columns: minmax(0, 1fr); }
    .tu-rol-permiso { flex-direction: column; align-items: stretch; gap: 10px; }
    .tu-rol-alcance { display: flex; }
    .tu-rol-alcance > button { flex: 1; padding: 0 6px; }
    .tu-rol-pie .rv-btn { flex: 1; }
  }
`

interface Props {
  forma?: FormaDe<'equipo'>
  rubro: RubroTurnos
  roles: Rol[]
  personas: Persona[]
  onGuardar: (r: Rol) => void
  onBorrar: (id: string) => void
  /** Entrar a ver el panel como alguien con ese rol. */
  onVerComo?: (c: VerComo) => void
}

const NUEVO: Rol = { id: '', nombre: '', descripcion: '', deFabrica: false, atiende: false, permisos: PERMISOS_MINIMOS }

export default function RolesPermisos({ forma = 'renglones', rubro, roles, personas, onGuardar, onBorrar, onVerComo }: Props) {
  const [editando, setEditando] = useState<Rol | null>(null)
  const conRol = (id: string) => personas.filter(p => p.rolId === id)

  return (
    <>
      <style>{CSS}</style>
      <div className="tu-rol-grid" data-forma={forma}>
        {roles.map(rol => {
          const gente = conRol(rol.id)
          return (
            <article key={rol.id} className="rv-card rv-card--pad tu-rol">
              <h3 className="rv-h3">{rol.nombre}</h3>
              <p className="tu-rol-desc">{rol.descripcion || (rol.fijo ? 'Puede todo.' : 'Sin descripción.')}</p>
              <p className="tu-rol-desc tu-rol-gente">{gente.length === 0 ? 'Nadie lo tiene' : gente.length <= 3 ? gente.map(p => p.nombre.split(' ')[0]).join(', ') : `${gente.length} personas`}</p>
              <div className="tu-rol-pie">
                {!rol.fijo && onVerComo && (
                  <button type="button" className="rv-btn rv-btn--sm" onClick={() => onVerComo({ rolId: rol.id, personaId: gente[0]?.id })} aria-label={`Ver el panel como ${rol.nombre}`}>Ver su panel</button>
                )}
                {!rol.fijo && <button type="button" className="rv-btn rv-btn--sm" onClick={() => setEditando(rol)} aria-label={`Editar el rol ${rol.nombre}`}>Editar</button>}
              </div>
            </article>
          )
        })}

      </div>
      <button type="button" className="rv-btn" style={{ marginTop: 14 }} onClick={() => setEditando(NUEVO)}><Plus size={16} aria-hidden /> Crear un rol</button>

      {editando && (
        <EditorRol
          key={editando.id || 'nuevo'}
          inicial={editando}
          rubro={rubro}
          roles={roles}
          cuantos={conRol(editando.id).length}
          onCerrar={() => setEditando(null)}
          onGuardar={r => { onGuardar(r); setEditando(null) }}
          onBorrar={id => { onBorrar(id); setEditando(null) }}
        />
      )}
    </>
  )
}

/** Alta y edición de un rol: nombre, si atiende y el alcance de cada permiso. Sin `id` es uno nuevo. */
function EditorRol({ inicial, rubro, roles, cuantos, onCerrar, onGuardar, onBorrar }: {
  inicial: Rol; rubro: RubroTurnos; roles: Rol[]; cuantos: number; onCerrar: () => void; onGuardar: (r: Rol) => void; onBorrar: (id: string) => void
}) {
  const [rol, setRol] = useState(inicial)
  const [desde, setDesde] = useState('')
  const [error, setError] = useState('')
  const esNuevo = !inicial.id
  const permisos = permisosDe(rubro)
  const grupos = [...new Set(permisos.map(p => p.grupo))]
  const fabrica = rol.deFabrica ? rolDeFabrica(rol.id, rubro) : null
  const copiables = roles.filter(r => !r.fijo)

  const cambiar = (id: Permiso['id'], alcance: Alcance) => setRol(r => ({ ...r, permisos: normalizar({ ...r.permisos, [id]: alcance }) }))
  const copiarDe = (id: string) => {
    setDesde(id)
    const base = roles.find(r => r.id === id)
    setRol(r => ({ ...r, permisos: base ? base.permisos : PERMISOS_MINIMOS, atiende: base ? base.atiende : false }))
  }
  const guardar = () => {
    const nombre = rol.nombre.trim().replace(/\s+/g, ' ')
    if (!nombre) { setError('Ponele un nombre al rol.'); return }
    const repetido = roles.find(r => r.id !== rol.id && sinAcentos(r.nombre) === sinAcentos(nombre))
    if (repetido) { setError(`Ya hay un rol que se llama ${repetido.nombre}.`); return }
    onGuardar({ ...rol, id: rol.id || `rol${Date.now()}`, nombre, descripcion: rol.descripcion.trim(), permisos: normalizar(rol.permisos) })
  }

  return (
    <Modal
      ancho={680}
      titulo={esNuevo ? 'Crear un rol' : inicial.nombre}
      bajada={esNuevo ? undefined : cuantos > 1 ? `Los cambios valen para las ${cuantos} personas que lo tienen.` : undefined}
      accion={<VerTutorial clave="equipo/rol" />}
      onCerrar={onCerrar}
      onEnviar={guardar}
      pie={<>
        {fabrica && rolCambiado(rol, rubro) && (
          <button type="button" className="rv-btn rv-btn--fantasma rv-modal-izq" onClick={() => { setRol(fabrica); setError('') }}>Volver a como venía</button>
        )}
        <button type="button" onClick={onCerrar} className="rv-btn">Cancelar</button>
        <button type="submit" className="rv-btn rv-btn--primario">{esNuevo ? 'Crear rol' : 'Guardar cambios'}</button>
      </>}
    >
      <Campo label="Nombre del rol" value={rol.nombre} onChange={v => { setRol(r => ({ ...r, nombre: v })); setError('') }} placeholder="Ej.: Encargada de sucursal" maxLength={30} />
      {error && <ErrorCampo>{error}</ErrorCampo>}
      <Campo label="Para qué es" value={rol.descripcion} onChange={v => setRol(r => ({ ...r, descripcion: v }))} area maxLength={140} placeholder="Opcional" />
      {esNuevo && copiables.length > 0 && (
        <Selector label="Empezar desde" valor={desde} onChange={copiarDe}
          opciones={[{ id: '', label: 'De cero: solo ve su agenda' }, ...copiables.map(r => ({ id: r.id, label: `Igual que ${r.nombre}` }))]} />
      )}

      <div className="tu-rol-atiende" data-ayuda="turnos-rol-atiende">
        <div>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-text)' }}>Atiende turnos</div>
          {!esNuevo && cuantos > 0 && <div className="tuc-ayuda">Para cambiarlo, primero pasá a {cuantos === 1 ? 'la persona que lo tiene' : `las ${cuantos} personas que lo tienen`} a otro rol.</div>}
        </div>
        <Llave on={rol.atiende} onChange={atiende => setRol(r => ({ ...r, atiende }))} label="Atiende turnos" disabled={!esNuevo && cuantos > 0} />
      </div>

      {grupos.map(g => (
        <section key={g} className="tu-rol-grupo" aria-label={`Permisos de ${g.toLowerCase()}`}>
          <span className="rv-rotulo">{g}</span>
          {permisos.filter(p => p.grupo === g).map(p => {
            const valor = rol.permisos[p.id]
            const traba = trabaDe(p.id, rol.permisos, rubro)
            const opciones: { id: Alcance; label: string }[] = [{ id: 'no', label: 'No' }, ...(p.propio ? [{ id: 'propio' as const, label: p.propio }] : []), { id: 'todo', label: p.propio ? p.todo ?? 'Todo' : 'Sí' }]
            return (
              <div key={p.id} className="tu-rol-permiso">
                <div>
                  <b title={p.ayuda}>{p.label}</b>
                  {traba && <small data-traba>{traba.motivo}</small>}
                </div>
                <div role="radiogroup" aria-label={p.label} className="rv-seg tu-rol-alcance">
                  {opciones.map(o => (
                    <button key={o.id} type="button" role="radio" aria-checked={valor === o.id} disabled={!!traba?.alcances.includes(o.id)} onClick={() => cambiar(p.id, o.id)}>{o.label}</button>
                  ))}
                </div>
              </div>
            )
          })}
        </section>
      ))}

      {!esNuevo && !inicial.deFabrica && (
        <div style={{ marginTop: 18 }}>
          {cuantos > 0 ? (
            <p className="rv-ayuda" style={{ margin: 0 }}>No se puede eliminar mientras alguien lo tenga: pasá a {cuantos === 1 ? 'esa persona' : `esas ${cuantos} personas`} a otro rol desde Equipo.</p>
          ) : (
            <Borrar etiqueta="Eliminar rol" pregunta={<>¿Eliminar el rol <b>{inicial.nombre}</b>? Nadie lo tiene, así que no cambia nada para tu equipo.</>} onBorrar={() => onBorrar(inicial.id)} />
          )}
        </div>
      )}
    </Modal>
  )
}
