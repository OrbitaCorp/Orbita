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
import { UserPlus } from 'lucide-react'
import { Encabezado, Modal, Sigla } from '@/design-system/reservas/piezas'
import { VerTutorial } from './TutorialTurnos'
import { pesos, type Recurso, type RubroTurnos, type Turno } from '@/modules/turnos/datos'
import type { Semana, Tramo } from '@/modules/turnos/horario'
import { Campo, Dos, Selector } from './configuracion/ui'
import type { ResultadoCuenta } from '../datos/origen/cuentasApi'
import { ErrorCampo, Borrar, CamposAgenda, agendaDeForm, agendaFormDe, errorAgenda } from './piezasPanel'
import { ResumenAgenda } from './Espacios'
import RolesPermisos from './Roles'
import { CamposPago } from './PagoPersona'
import InvitarPersona from './InvitarPersona'
import AvisoPlan from './AvisoPlan'
import { useForma } from './VerComo'
import { COLORES_EQUIPO, hoyISO, pagoInicialDe, pagoTxt, sinPagoDefinido, type Persona, type Rol, type VerComo } from '../datos/equipo'
import { avisoDeEquipo, type PlanDelPanel } from '../datos/planes'

const CSS = `
  .tu-per-tabs { margin-bottom: 16px; }
  .tu-per-nota { font-size: 13px; line-height: 1.5; color: var(--color-muted); margin: 0 0 12px; }
  @media (min-width: 769px) { [data-forma='renglones'] .tu-per-nota { margin: 0; } }
  .tu-per-pago { align-self: flex-start; min-height: 32px; padding: 0; border: none; background: none; font: inherit; font-size: 13px; color: var(--color-body); text-align: left; cursor: pointer; }
  .tu-per-pago[data-definir='true'] { font-weight: 600; color: var(--color-primary); }
  .tu-per-pago:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 4px; }
  @media (hover: hover) { .tu-per-pago:hover { text-decoration: underline; } }
  @media (max-width: 768px) {
    .tu-per-pago { min-height: 44px; }
    .tu-per-tabs > .rv-seg { display: flex; width: 100%; }
    .tu-per-tabs > .rv-seg > button { flex: 1; }
  }
`

type Agenda = { atiende: number[]; horario: string; dias: string }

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
  /** `agenda` son los días y el horario de quien atiende (rubros por profesional); null = no tiene agenda propia. */
  /** Con la API devuelve la contraseña temporal de la invitación (o el error de la cuenta). */
  onGuardar: (p: Persona, agenda: Agenda | null) => void | Promise<ResultadoCuenta | undefined>
  onBorrar: (id: string) => void
  /** Cuántos turnos tiene por delante una agenda: con alguno no se puede sacar a esa persona. */
  porDelante: (recursoId: string) => number
  /** Le pasa a otra agenda los que tiene por delante, a la misma hora. */
  onPasarTurnos: (de: string, a: string) => Promise<void>
  /** Lo que se le debe a alguien, si quien mira lo puede ver. */
  debeA?: (p: Persona) => number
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
  /** Se llegó desde el "+" del celular: entra con el formulario abierto. */
  alta?: boolean
}

export default function Equipo({ rubro, semana, personas, roles, recursos, turnos, jornada, onGuardar, onBorrar, porDelante, onPasarTurnos, debeA, onGuardarRol, onBorrarRol, onVerComo, real = false, verPago: conPago = true, plan, onVerPlanes, alta = false }: Props) {
  const { forma, verComo } = useForma('equipo')
  const aviso = avisoDeEquipo(plan)
  // Sin equipo no hay a quién invitar, ni roles, ni a quién pagarle.
  const sinEquipo = aviso?.tipo === 'frena'
  const verPago = conPago && !sinEquipo
  const [tab, setTab] = useState<'personas' | 'roles'>('personas')
  const [editando, setEditando] = useState<Persona | null>(null)
  const [invitando, setInvitando] = useState(alta && !sinEquipo)
  // La última persona invitada: desde la pantalla de éxito se puede seguir a su ficha.
  const [invitadaId, setInvitadaId] = useState('')
  const porPersona = rubro.modo === 'profesional'
  const rolDe = (id: string) => roles.find(r => r.id === id)
  const invitar = async ({ nombre, email, rolId }: { nombre: string; email: string; rolId: string }) => {
    const id = `p${Date.now()}`
    const persona: Persona = {
      id, nombre, email, telefono: '', rolId, pago: pagoInicialDe(), pendiente: true, desde: hoyISO(),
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
        titulo="Equipo"
        acciones={sinEquipo ? undefined : <button type="button" onClick={() => setInvitando(true)} data-ayuda="turnos-invitar" className="rv-btn rv-btn--primario"><UserPlus size={16} /> Invitar miembro</button>}
      />

      {aviso && onVerPlanes && <AvisoPlan aviso={aviso} onVerPlanes={onVerPlanes} />}

      {!sinEquipo && <div className="tu-per-tabs">
        <div className="rv-seg" role="group" aria-label="Qué ver del equipo">
          <button type="button" aria-pressed={tab === 'personas'} onClick={() => setTab('personas')}>Personas</button>
          <button type="button" aria-pressed={tab === 'roles'} onClick={() => setTab('roles')}>Roles y permisos</button>
        </div>
      </div>}

      {/* En las dos pestañas: si no, al pasar a los roles se perdería. */}
      {(!sinEquipo || personas.length > 1) && verComo}

      {tab === 'roles' && !sinEquipo ? (
        <RolesPermisos forma={forma} rubro={rubro} roles={roles} personas={personas} onGuardar={onGuardarRol} onBorrar={onBorrarRol} onVerComo={onVerComo} />
      ) : (
        <div className="tu-eq-grid" data-forma={forma}>
          {personas.map(p => {
            const rol = rolDe(p.rolId)
            const rec = p.recursoId ? recursos.find(r => r.id === p.recursoId) : undefined
            const tramos = rec ? jornada(rec.id) : []
            return (
              <article key={p.id} className="rv-card rv-card--pad tu-eq-card">
                <div className="tu-eq-cab">
                  <Sigla nombre={p.nombre} color={p.color} size={36} />
                  <div>
                    <b>{p.nombre}</b>
                    <small>{rol?.nombre ?? 'Sin rol'}{p.pendiente ? ' · invitación pendiente' : ''}</small>
                  </div>
                </div>

                <div className="tu-eq-medio">
                {porPersona && rec
                  ? <ResumenAgenda recurso={rec} semana={semana} turnos={turnos} tramos={tramos} verbo="atiende" />
                  : <p className="tu-per-nota">{rol?.descripcion}</p>}

                {!porPersona && rec && <p className="tu-eq-linea">Atiende en {rec.nombre}</p>}
                </div>

                <div className="tu-eq-cobra">
                {/* El dueño no se liquida: no lleva renglón. */}
                {verPago && (p.pago
                  ? <button type="button" className="tu-per-pago" onClick={() => setEditando(p)} aria-label={`Cómo cobra ${p.nombre}: ${pagoTxt(p.pago, rubro)}. Cambiar`}>{pagoTxt(p.pago, rubro)}</button>
                  : sinPagoDefinido(p) && <button type="button" className="tu-per-pago" data-definir="true" onClick={() => setEditando(p)} aria-label={`Definir cómo cobra ${p.nombre}`}>Definir cómo cobra</button>)}
                </div>

                <div className="tu-eq-pie">
                  {!rol?.fijo && !sinEquipo && <button type="button" className="rv-btn rv-btn--sm" onClick={() => onVerComo({ rolId: p.rolId, personaId: p.id })} aria-label={`Ver el panel como ${p.nombre}`}>Ver su panel</button>}
                  <button type="button" className="rv-btn rv-btn--sm" onClick={() => setEditando(p)} aria-label={`Editar a ${p.nombre}`}>Editar</button>
                </div>
              </article>
            )
          })}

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
          turnosPorDelante={porPersona && editando.recursoId ? porDelante(editando.recursoId) : 0}
          onPasarTurnos={a => onPasarTurnos(editando.recursoId ?? '', a)}
          debe={debeA && editando.id ? debeA(editando) : 0}
          onCerrar={() => setEditando(null)}
          onGuardar={(p, agenda) => { onGuardar(p, agenda); setEditando(null) }}
          onBorrar={id => { onBorrar(id); setEditando(null) }}
        />
      )}
    </div>
  )
}

/** Alta y edición de una persona: sus datos, el rol, cuándo atiende y cómo cobra. Sin `id` es alguien nuevo. */
function FormPersona({ inicial, verPago, solo, rubro, semana, roles, recursos, personas, turnosPorDelante, onPasarTurnos, debe, onCerrar, onGuardar, onBorrar }: {
  inicial: Persona; verPago: boolean; /** Atiende solo (plan Independiente): sin rol que elegir ni invitación que mandar. */ solo: boolean; rubro: RubroTurnos; semana: Semana; roles: Rol[]; recursos: Recurso[]; personas: Persona[]; turnosPorDelante: number; onPasarTurnos: (a: string) => Promise<void>; debe: number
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
      ...(esNueva ? { desde: hoyISO() } : inicial.desde ? { desde: inicial.desde } : {}),
    }
    onGuardar(persona, porPersona && atiende ? agendaDeForm(agenda) : null)
  }

  return (
    <Modal
      ancho={600}
      titulo={esNueva ? 'Sumar al equipo' : inicial.nombre}
      icono={esNueva ? undefined : <Sigla nombre={inicial.nombre} color={inicial.color} size={40} />}
      accion={<VerTutorial clave="equipo/persona" />}
      onCerrar={onCerrar}
      onEnviar={guardar}
      pie={<>
        <button type="button" onClick={onCerrar} className="rv-btn">Cancelar</button>
        <button type="submit" className="rv-btn rv-btn--primario">{esNueva ? 'Sumar al equipo' : 'Guardar cambios'}</button>
      </>}
    >
      <Campo label="Nombre y apellido" value={nombre} onChange={v => { setNombre(v); setError(null) }} placeholder="Ej.: Julián Acosta" maxLength={40} />
      <Dos>
        {/* Cargarle un mail es invitarlo a tener su cuenta: sin equipo, solo se muestra si ya estaba. */}
        {(!solo || !!inicial.email) && <Campo label="Mail" ayuda={inicial.memberId ? 'Con este mail entra al panel.' : undefined} readOnly={!!inicial.memberId} type="email" value={email} onChange={v => { setEmail(v); setError(null) }} placeholder="nombre@mail.com" />}
        <Campo label="Teléfono" type="tel" mono value={telefono} onChange={setTelefono} placeholder="Opcional" />
      </Dos>
      {error?.en === 'datos' && <ErrorCampo>{error.texto}</ErrorCampo>}

      {esDueno ? (
        <p className="rv-ayuda" style={{ margin: '0 0 16px' }}>{rol?.nombre}: ve y puede todo.</p>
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
        <Selector label="Dónde atiende" valor={cabina} onChange={setCabina}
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
          ) : turnosPorDelante > 0 ? (
            <SacarConTurnos nombre={inicial.nombre.split(' ')[0]} cuantos={turnosPorDelante} otros={recursos.filter(r => r.id !== suRecurso?.id)} onPasar={onPasarTurnos} />
          ) : (
            <Borrar
              etiqueta="Sacar del equipo"
              pregunta={<>¿Sacar a <b>{inicial.nombre}</b> del equipo? Deja de poder entrar al panel.{debe > 0 && <> Le debés <span className="rv-num">{pesos(debe)}</span>: registrá el pago en Ganancias antes de sacarlo de la lista.</>}</>}
              onBorrar={() => onBorrar(inicial.id)}
            />
          )}
        </div>
      )}
    </Modal>
  )
}

/** Con turnos por delante no se puede sacar a alguien: se los pasa a otra persona, de una vez. */
function SacarConTurnos({ nombre, cuantos, otros, onPasar }: { nombre: string; cuantos: number; otros: Recurso[]; onPasar: (a: string) => Promise<void> }) {
  const [pasando, setPasando] = useState(false)
  const pasar = async (id: string) => {
    setPasando(true)
    await onPasar(id)
    setPasando(false)
  }
  return (
    <div role="group" aria-label={`Pasar los turnos de ${nombre}`}>
      <p className="rv-ayuda" style={{ margin: '0 0 10px' }}>Para sacar a {nombre} del equipo, primero pasá {cuantos === 1 ? 'el turno que tiene' : `los ${cuantos} turnos que tiene`} por delante.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {otros.map(r => <button key={r.id} type="button" className="rv-btn" disabled={pasando} onClick={() => void pasar(r.id)}>{pasando ? 'Pasando…' : `Pasar a ${r.nombre.split(' ')[0]}`}</button>)}
      </div>
    </div>
  )
}
