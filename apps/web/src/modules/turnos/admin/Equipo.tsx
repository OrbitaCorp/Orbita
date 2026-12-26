// El equipo del negocio: quién trabaja, con qué rol entra al panel, cuándo
// atiende y cómo cobra. Dos pestañas: las personas y los roles con sus permisos.
//
// Los roles salen del rubro (una barbería trae Barbero y Aprendiz; un
// consultorio, Secretaría y Administración) y se pueden ajustar o crear nuevos.
// En los rubros donde cada turno es con una persona, quien tiene un rol que
// atiende tiene su propia columna en la agenda: sus días y su horario se editan
// acá mismo. "Ver su panel" muestra el panel tal como lo ve esa persona.
//
// Invitar abre el mismo modal de Tienda, hecho con las piezas del kit
// (InvitarPersona); editar abre la ficha con su agenda y su pago. Todo vive en
// PanelTurnos, así quien se suma acá aparece en la agenda, al dar un turno y
// en Ganancias.
//
// En cada tarjeta se ve cuánto se le paga: comisión, sueldo fijo o lo que sea.
//
// Con el plan Independiente no hay equipo: queda la ficha de quien atiende (sus días y su horario, que no se editan
// en otro lado) y, donde iría "Invitar miembro", qué plan lo incluye. En la prueba gratis se puede todo.
import { useState } from 'react'
import { Check, Eye, Mail, MapPin, Pencil, Plus, UserPlus } from 'lucide-react'
import { Encabezado, Modal, Sigla } from '@/design-system/reservas/piezas'
import { VerTutorial } from './TutorialTurnos'
import { type Recurso, type RubroTurnos, type Turno } from '@/modules/turnos/datos'
import type { Semana, Tramo } from '@/modules/turnos/horario'
import { Campo, Dos, Selector } from './configuracion/ui'
import type { ResultadoCuenta } from '../datos/origen/cuentasApi'
import { ErrorCampo, Borrar, CamposAgenda, agendaDeForm, agendaFormDe, errorAgenda } from './piezasPanel'
import { Ocupacion, ResumenAgenda, ocupacionDe } from './Espacios'
import RolesPermisos from './Roles'
import { CamposPago } from './PagoPersona'
import InvitarPersona from './InvitarPersona'
import AvisoPlan from './AvisoPlan'
import { CADA_TXT, COLORES_EQUIPO, lugarAlquiler, pagoInicialDe, plata, sinPagoDefinido, type Pago, type Persona, type Rol, type VerComo } from '../datos/equipo'
import { avisoDeEquipo, type PlanDelPanel } from '../datos/planes'

const CSS = `
  .tu-per-tabs { margin-bottom: 16px; }
  .tu-per-nota { font-size: 13px; line-height: 1.5; color: var(--color-muted); margin: 0 0 12px; }
  .tu-per-pago { display: flex; align-items: center; gap: 12px; width: 100%; margin: 12px 0 14px; padding: 11px 12px; border-radius: var(--rv-r-sm); border: 1px solid var(--color-border); background: var(--color-surface); font: inherit; color: inherit; text-align: left; cursor: pointer; }
  .tu-per-pago[data-fijo='true'] { cursor: default; }
  .tu-per-pago-txt { flex: 1; min-width: 0; }
  .tu-per-pago-tipo { display: block; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-muted); }
  .tu-per-pago-det { display: block; margin-top: 2px; font-size: 12.5px; line-height: 1.4; color: var(--color-body); }
  .tu-per-pago-valor { flex-shrink: 0; font-family: var(--rv-mono); font-size: 18px; font-weight: 600; letter-spacing: -0.02em; color: var(--color-text); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .tu-per-pago-definir { flex-shrink: 0; font-size: 13px; font-weight: 600; color: var(--color-primary); }
  .tu-per-pago:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
  @media (max-width: 768px) {
    .tu-per-tabs > .rv-seg { display: flex; width: 100%; }
    .tu-per-tabs > .rv-seg > button { flex: 1; }
  }
`

type Agenda = { atiende: number[]; horario: string; dias: string }

/** Cuánto se le paga a alguien, para la tarjeta: el tipo, el número grande y el detalle. */
function pagoTarjeta(p: Pago, r: RubroTurnos): { tipo: string; valor: string; detalle: string } {
  const liquida = `se liquida ${CADA_TXT[p.cada]}`
  if (p.forma === 'comision') return { tipo: 'Comisión', valor: `${p.comision}%`, detalle: `De cada turno que atiende · ${liquida}` }
  if (p.forma === 'sueldo') return { tipo: 'Sueldo fijo', valor: plata(p.sueldo), detalle: `Por mes · ${liquida}` }
  if (p.forma === 'mixto') return { tipo: 'Sueldo + comisión', valor: `${plata(p.sueldo)} + ${p.comision}%`, detalle: `Fijo por mes más su parte de cada turno · ${liquida}` }
  return { tipo: 'Alquila', valor: plata(p.alquiler), detalle: `Te paga por usar ${lugarAlquiler(r)} · ${CADA_TXT[p.cada]}` }
}

interface Props {
  rubro: RubroTurnos
  semana: Semana
  personas: Persona[]
  roles: Rol[]
  recursos: Recurso[]
  /** Los turnos de hoy. */
  turnos: Turno[]
  /** En qué tramos atiende cada agenda hoy. */
  jornada: (recursoId: string) => Tramo[]
  /** De la primera apertura al último cierre del negocio hoy. */
  rango: Tramo
  /** `agenda` son los días y el horario de quien atiende (rubros por profesional); null = no tiene agenda propia. */
  /** Con la API devuelve la contraseña temporal de la invitación (o el error de la cuenta). */
  onGuardar: (p: Persona, agenda: Agenda | null) => void | Promise<ResultadoCuenta | undefined>
  onBorrar: (id: string) => void
  onGuardarRol: (r: Rol) => void
  onBorrarRol: (id: string) => void
  onVerComo: (c: VerComo) => void
  /** Un negocio real: la invitación es de verdad (ver InvitarPersona). */
  real?: boolean
  /** Si se ve y se cambia cómo cobra cada uno. Sin el permiso de ganancias, la API no lo manda. */
  verPago?: boolean
  /** El plan de Órbita (un negocio real). Sin él no se frena nada acá: decide la API. */
  plan?: PlanDelPanel | null
  onVerPlanes?: () => void
}

export default function Equipo({ rubro, semana, personas, roles, recursos, turnos, jornada, rango, onGuardar, onBorrar, onGuardarRol, onBorrarRol, onVerComo, real = false, verPago: conPago = true, plan, onVerPlanes }: Props) {
  const aviso = avisoDeEquipo(plan)
  // Sin equipo no hay a quién invitar, ni roles, ni a quién pagarle.
  const sinEquipo = aviso?.tipo === 'frena'
  const verPago = conPago && !sinEquipo
  const [tab, setTab] = useState<'personas' | 'roles'>('personas')
  const [editando, setEditando] = useState<Persona | null>(null)
  const [invitando, setInvitando] = useState(false)
  // La última persona invitada: desde la pantalla de éxito se puede seguir a su ficha.
  const [invitadaId, setInvitadaId] = useState('')
  const porPersona = rubro.modo === 'profesional'
  const rolDe = (id: string) => roles.find(r => r.id === id)
  const invitar = async ({ nombre, email, rolId }: { nombre: string; email: string; rolId: string }) => {
    const id = `p${Date.now()}`
    const persona: Persona = {
      id, nombre, email, telefono: '', rolId, pago: pagoInicialDe(), pendiente: true,
      color: COLORES_EQUIPO.find(c => !personas.some(p => p.color === c)) ?? COLORES_EQUIPO[personas.length % COLORES_EQUIPO.length],
    }
    // Si su rol atiende, entra con la agenda del negocio: todos los días que abre, en su horario.
    const r = await onGuardar(persona, porPersona && rolDe(rolId)?.atiende ? agendaDeForm(agendaFormDe(null, semana)) : null)
    setInvitadaId(id)
    return r ?? undefined
  }

  return (
    <div className="rv-pagina">
      <style>{CSS}</style>
      <Encabezado
        rotulo={`${personas.length} ${personas.length === 1 ? 'persona' : 'personas'}${sinEquipo ? '' : ` · ${roles.length} roles`}`}
        titulo="Equipo"
        bajada={sinEquipo ? (porPersona ? 'Tu ficha: los días y el horario en que atendés.' : 'Tu ficha en el negocio.')
          : 'Quién trabaja en el negocio, con qué rol entra al panel y cómo cobra. Cada uno ve solo lo que su rol le permite.'}
        acciones={sinEquipo ? undefined : <button type="button" onClick={() => setInvitando(true)} data-ayuda="turnos-invitar" className="rv-btn rv-btn--primario"><UserPlus size={16} /> Invitar miembro</button>}
      />

      {aviso && onVerPlanes && <AvisoPlan aviso={aviso} onVerPlanes={onVerPlanes} />}

      {!sinEquipo && <div className="tu-per-tabs">
        <div className="rv-seg" role="group" aria-label="Qué ver del equipo">
          <button type="button" aria-pressed={tab === 'personas'} onClick={() => setTab('personas')}>Personas</button>
          <button type="button" aria-pressed={tab === 'roles'} onClick={() => setTab('roles')}>Roles y permisos</button>
        </div>
      </div>}

      {tab === 'roles' && !sinEquipo ? (
        <RolesPermisos rubro={rubro} roles={roles} personas={personas} onGuardar={onGuardarRol} onBorrar={onBorrarRol} onVerComo={onVerComo} />
      ) : (
        <div className="tu-eq-grid">
          {personas.map(p => {
            const rol = rolDe(p.rolId)
            const rec = p.recursoId ? recursos.find(r => r.id === p.recursoId) : undefined
            const tramos = rec ? jornada(rec.id) : []
            const pct = rec ? ocupacionDe(rec.id, turnos, tramos) : 0
            const pg = p.pago ? pagoTarjeta(p.pago, rubro) : null
            return (
              <article key={p.id} className="rv-card rv-card--pad tu-eq-card">
                <div className="tu-eq-cab">
                  <Sigla nombre={p.nombre} color={p.color} size={44} />
                  <div>
                    <b>{p.nombre}</b>
                    <small>{rol?.nombre ?? 'Sin rol'}{p.pendiente ? ' · invitación pendiente' : ''}</small>
                  </div>
                  {porPersona && rec && <Ocupacion valor={pct} />}
                </div>

                {porPersona && rec
                  ? <ResumenAgenda recurso={rec} semana={semana} turnos={turnos} tramos={tramos} rango={rango} verbo="atiende" />
                  : <p className="tu-per-nota">{rol?.descripcion}</p>}

                <div className="tu-eq-datos" style={{ marginTop: porPersona && rec ? 7 : 0 }}>
                  {!porPersona && rec && <span><MapPin size={14} /> Atiende en {rec.nombre}</span>}
                  {p.email && <span><Mail size={14} /> <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.email}</span></span>}
                </div>

                {!verPago ? null : pg ? (
                  <button type="button" className="ds-hover tu-per-pago" onClick={() => setEditando(p)} aria-label={`Cómo cobra ${p.nombre}: ${pg.tipo}, ${pg.valor}. ${pg.detalle}. Cambiar`}>
                    <span className="tu-per-pago-txt">
                      <span className="tu-per-pago-tipo">{pg.tipo}</span>
                      <span className="tu-per-pago-det">{pg.detalle}</span>
                    </span>
                    <span className="tu-per-pago-valor">{pg.valor}</span>
                  </button>
                ) : sinPagoDefinido(p) ? (
                  <button type="button" className="ds-hover tu-per-pago" onClick={() => setEditando(p)} aria-label={`Definir cómo cobra ${p.nombre}`}>
                    <span className="tu-per-pago-txt">
                      <span className="tu-per-pago-tipo">Cómo cobra: sin definir</span>
                      <span className="tu-per-pago-det">Mientras tanto no se le liquida nada: lo que factura queda para el negocio.</span>
                    </span>
                    <span className="tu-per-pago-definir">Definir</span>
                  </button>
                ) : (
                  <div className="tu-per-pago" data-fijo="true">
                    <span className="tu-per-pago-txt">
                      <span className="tu-per-pago-tipo">Dueño</span>
                      <span className="tu-per-pago-det">No se liquida: lo que factura queda para el negocio.</span>
                    </span>
                  </div>
                )}

                <div className="tu-eq-pie">
                  {!rol?.fijo && !sinEquipo && <button type="button" className="rv-btn rv-btn--sm" onClick={() => onVerComo({ rolId: p.rolId, personaId: p.id })} aria-label={`Ver el panel como ${p.nombre}`}><Eye size={14} /> Ver su panel</button>}
                  <button type="button" className="rv-btn rv-btn--sm" onClick={() => setEditando(p)} aria-label={`Editar a ${p.nombre}`}><Pencil size={14} /> Editar</button>
                </div>
              </article>
            )
          })}

          {!sinEquipo && <button type="button" onClick={() => setInvitando(true)} className="tu-eq-nuevo">
            <Plus size={22} strokeWidth={1.6} />
            Invitar miembro
          </button>}
        </div>
      )}

      {invitando && (
        <InvitarPersona
          rubro={rubro} roles={roles} personas={personas} pago={pagoInicialDe()} real={real}
          onCerrar={() => setInvitando(false)}
          onInvitar={invitar}
          onConfigurar={() => { setInvitando(false); setEditando(personas.find(p => p.id === invitadaId) ?? null) }}
        />
      )}

      {editando && (
        <FormPersona
          key={editando.id || 'nueva'}
          inicial={editando}
          verPago={verPago}
          solo={sinEquipo}
          rubro={rubro}
          semana={semana}
          roles={roles}
          recursos={recursos}
          personas={personas}
          turnosHoy={turnos.filter(t => t.recursoId === editando.recursoId && t.estado !== 'cancelado').length}
          onCerrar={() => setEditando(null)}
          onGuardar={(p, agenda) => { onGuardar(p, agenda); setEditando(null) }}
          onBorrar={id => { onBorrar(id); setEditando(null) }}
        />
      )}
    </div>
  )
}

/** Alta y edición de una persona: sus datos, el rol, cuándo atiende y cómo cobra. Sin `id` es alguien nuevo. */
function FormPersona({ inicial, verPago, solo, rubro, semana, roles, recursos, personas, turnosHoy, onCerrar, onGuardar, onBorrar }: {
  inicial: Persona; verPago: boolean; /** Atiende solo (plan Independiente): sin rol que elegir ni invitación que mandar. */ solo: boolean; rubro: RubroTurnos; semana: Semana; roles: Rol[]; recursos: Recurso[]; personas: Persona[]; turnosHoy: number
  onCerrar: () => void; onGuardar: (p: Persona, agenda: Agenda | null) => void; onBorrar: (id: string) => void
}) {
  const esNueva = !inicial.id
  const porPersona = rubro.modo === 'profesional'
  const suRecurso = inicial.recursoId ? recursos.find(r => r.id === inicial.recursoId) ?? null : null
  const [nombre, setNombre] = useState(inicial.nombre)
  const [email, setEmail] = useState(inicial.email)
  const [telefono, setTelefono] = useState(inicial.telefono)
  const [rolId, setRolId] = useState(inicial.rolId)
  const [agenda, setAgenda] = useState(() => agendaFormDe(porPersona ? suRecurso : null, semana))
  const [cabina, setCabina] = useState(porPersona ? '' : inicial.recursoId ?? '')
  const [pago, setPago] = useState(inicial.pago ?? pagoInicialDe())
  const [error, setError] = useState<{ en: 'datos' | 'agenda'; texto: string } | null>(null)

  const rol = roles.find(r => r.id === rolId)
  const esDueno = !!roles.find(r => r.id === inicial.rolId)?.fijo
  const atiende = !!rol?.atiende
  // Sin nadie que atienda no hay agenda: el último no puede dejar de atender ni irse.
  const esLaUnicaAgenda = porPersona && !!suRecurso && recursos.length <= 1

  const guardar = () => {
    const limpio = nombre.trim().replace(/\s+/g, ' ')
    if (!limpio) { setError({ en: 'datos', texto: 'Escribí el nombre y el apellido.' }); return }
    const mail = email.trim().toLowerCase()
    if (mail && !/.+@.+\..+/.test(mail)) { setError({ en: 'datos', texto: 'Revisá el mail: le falta algo.' }); return }
    if (mail && personas.some(p => p.id !== inicial.id && p.email === mail)) { setError({ en: 'datos', texto: 'Ese mail ya es de otra persona del equipo.' }); return }
    if (porPersona && atiende) {
      const mal = errorAgenda(agenda)
      if (mal) { setError({ en: 'agenda', texto: mal }); return }
    }
    if (esLaUnicaAgenda && !atiende) { setError({ en: 'agenda', texto: 'Es la única persona que atiende: con ese rol la agenda quedaría vacía.' }); return }
    const persona: Persona = {
      id: inicial.id || `p${Date.now()}`, nombre: limpio, email: mail, telefono: telefono.trim(), rolId, color: inicial.color,
      pago: esDueno ? null : verPago ? pago : inicial.pago,
      ...(porPersona ? (inicial.recursoId ? { recursoId: inicial.recursoId } : {}) : atiende && cabina ? { recursoId: cabina } : {}),
      ...(esNueva && mail ? { pendiente: true } : inicial.pendiente ? { pendiente: true } : {}),
      ...(inicial.memberId ? { memberId: inicial.memberId } : {}),
    }
    onGuardar(persona, porPersona && atiende ? agendaDeForm(agenda) : null)
  }

  return (
    <Modal
      ancho={600}
      rotulo="Equipo"
      titulo={esNueva ? 'Sumar al equipo' : inicial.nombre}
      bajada={esNueva ? 'Elegí su rol: de eso depende qué ve cuando entra al panel.' : undefined}
      icono={esNueva ? undefined : <Sigla nombre={inicial.nombre} color={inicial.color} size={40} />}
      accion={<VerTutorial clave="equipo/persona" />}
      onCerrar={onCerrar}
      onEnviar={guardar}
      pie={<>
        <button type="button" onClick={onCerrar} className="rv-btn">Cancelar</button>
        <button type="submit" className="rv-btn rv-btn--primario"><Check size={16} /> {esNueva ? 'Sumar al equipo' : 'Guardar cambios'}</button>
      </>}
    >
      <Campo label="Nombre y apellido" value={nombre} onChange={v => { setNombre(v); setError(null) }} placeholder="Ej.: Julián Acosta" maxLength={40} />
      <Dos>
        {/* Cargarle un mail es invitarlo a tener su cuenta: sin equipo, solo se muestra si ya estaba. */}
        {(!solo || !!inicial.email) && <Campo label="Mail" ayuda={inicial.memberId ? 'Es con el que entra al panel: no se cambia desde acá.' : esNueva ? 'Ahí le llega la invitación para entrar a su panel.' : undefined} readOnly={!!inicial.memberId} type="email" value={email} onChange={v => { setEmail(v); setError(null) }} placeholder="nombre@mail.com" />}
        <Campo label="Teléfono" ayuda={esNueva ? 'Opcional.' : undefined} type="tel" mono value={telefono} onChange={setTelefono} placeholder="11 5555-0000" />
      </Dos>
      {error?.en === 'datos' && <ErrorCampo>{error.texto}</ErrorCampo>}

      {esDueno ? (
        <div className="rv-nota rv-nota--info" style={{ marginBottom: 16 }}>
          <Check size={15} aria-hidden />
          <span><b>{rol?.nombre}.</b> Ve y puede todo: su rol no se cambia.</span>
        </div>
      ) : solo ? null : (
        <Selector label="Rol" ayuda={rol?.descripcion} valor={rolId} onChange={v => { setRolId(v); setError(null) }} opciones={roles.filter(r => !r.fijo).map(r => ({ id: r.id, label: r.nombre }))} />
      )}

      {atiende && porPersona && (
        <div className="tu-seccion">
          <span className="rv-rotulo">Su agenda</span>
          <CamposAgenda id="tu-persona" valor={agenda} onChange={a => { setAgenda(a); setError(null) }} semana={semana} />
        </div>
      )}
      {atiende && rubro.modo === 'recurso' && (
        <Selector label="Dónde atiende" ayuda="Lo que factura esa agenda cuenta para su comisión." valor={cabina} onChange={setCabina}
          opciones={[...recursos.map(r => ({ id: r.id, label: r.nombre })), { id: '', label: 'Sin un espacio fijo' }]} />
      )}
      {error?.en === 'agenda' && <ErrorCampo>{error.texto}</ErrorCampo>}

      {!esDueno && verPago && (
        <div className="tu-seccion">
          <span className="rv-rotulo">Cómo cobra</span>
          <CamposPago pago={pago} onChange={setPago} rubro={rubro} nombre={nombre} />
        </div>
      )}

      {!esNueva && !esDueno && (
        <div style={{ marginTop: 16 }}>
          {esLaUnicaAgenda ? (
            <p className="rv-ayuda" style={{ margin: 0 }}>No se puede sacar del equipo: es la única persona que atiende turnos.</p>
          ) : (
            <Borrar
              etiqueta="Sacar del equipo"
              pregunta={<>¿Sacar a <b>{inicial.nombre}</b> del equipo? Deja de poder entrar al panel. {porPersona && suRecurso ? (turnosHoy > 0 ? `Sus ${turnosHoy} turno${turnosHoy === 1 ? '' : 's'} de hoy dejan de verse: reprogramalos antes.` : 'No tiene turnos para hoy.') : ''}</>}
              onBorrar={() => onBorrar(inicial.id)}
            />
          )}
        </div>
      )}
    </Modal>
  )
}
