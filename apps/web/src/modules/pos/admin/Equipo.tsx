// Quién entra a la caja. Las cuentas son las del negocio (/members), las mismas de los demás módulos: acá se
// suman cajeros y se elige qué puede hacer cada rol en la caja. Lo que ese rol puede en los otros módulos no se toca.
import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { createRole, deleteRole, getMembers, getRoles, inviteMember, removeMember, resetMemberPassword, updateMember, updateRole, type ApiMember, type ApiRole } from '@/lib/api'
import { Campo, Chip, FilaSwitch, Modal, Nota, Seccion, Selector, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { GESTIONA, TAREAS, VENDE, permisosCon, queHace } from '../datos/tareas'
import { usePos } from './usePos'
import { useTraer } from './useTraer'
import { Encabezado, dosLetras } from './Cabeza'

const traer = async () => { const [personas, roles] = await Promise.all([getMembers(), getRoles()]); return { personas, roles } }
/** El rol que viene de fábrica se llama "empleado"; acá es quien está en la caja. */
export const nombreRol = (rol: string) => (rol === 'owner' ? 'Propietario' : rol === 'empleado' ? 'Cajero' : rol.charAt(0).toUpperCase() + rol.slice(1))

/** Cómo entra alguien, y si le llegó por correo. */
interface Cuenta { nombre: string; email: string; clave: string; mandado: boolean; nueva: boolean }

/** Los que se le pueden dar a alguien: el propietario es uno solo y puede todo. */
const elegiblesDe = (roles: ApiRole[]) => roles.filter(r => r.name !== 'owner')

export default function Equipo() {
  const { quien, avisar } = usePos()
  const { datos, error, recargar } = useTraer(traer)
  const [ventana, setVentana] = useState<{ es: 'sumar' } | { es: 'persona'; p: ApiMember } | { es: 'rol'; rol?: ApiRole } | ({ es: 'clave' } & Cuenta) | null>(null)
  const cerrar = () => setVentana(null)
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado titulo="Equipo" bajada="Cada persona entra con su cuenta, y cada venta queda a su nombre."
        acciones={datos ? <button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana({ es: 'sumar' })}>Sumar a alguien</button> : undefined} />
      <div className="rv-pila">
      {!datos ? error ? <Vacio titulo="No pudimos traer el equipo" texto={error} accion={<button type="button" className="rv-btn" onClick={recargar}>Probar de nuevo</button>} /> : <Cargando texto="Buscando el equipo…" forma="pagina" /> : <>
        <section className="rv-card rv-card--pad">
          <div className="rv-lista">
            {datos.personas.map(p => {
              const dentro = <><b>{p.name}{p.id === quien.miembroId && ' (vos)'}</b><small>{p.email}</small>
                <span className="pos-der" style={{ fontSize: 14, fontWeight: 500 }}>{nombreRol(p.role.name)}{p.status === 'PENDING' && <Chip tono="aviso">Todavía no entró</Chip>}</span></>
              const fijo = p.id === quien.miembroId || p.role.name === 'owner'
              return <div key={p.id} className="pos-persona"><span className="pos-avatar" aria-hidden>{dosLetras(p.name)}</span>{fijo ? <div className="pos-fila">{dentro}</div> : <button type="button" className="pos-fila" onClick={() => setVentana({ es: 'persona', p })}>{dentro}</button>}</div>
            })}
          </div>
        </section>
        <Seccion titulo="Qué puede hacer cada rol" bajada="Todos los que tengan ese rol pueden lo mismo.">
          <div className="pos-pila">
            <div className="rv-lista">
              {elegiblesDe(datos.roles).filter(r => r.name !== 'admin').map(r => (
                <button key={r.id} type="button" className="pos-fila" onClick={() => setVentana({ es: 'rol', rol: r })}>
                  <b>{nombreRol(r.name)}</b><small>{queHace(r.permissions)}</small><span className="pos-der" style={{ fontSize: 14, fontWeight: 500 }}>{r.memberCount === 1 ? '1 persona' : r.memberCount ? `${r.memberCount} personas` : 'nadie'}</span>
                </button>
              ))}
            </div>
            <div><button type="button" className="rv-btn" onClick={() => setVentana({ es: 'rol' })}>Rol nuevo</button></div>
          </div>
        </Seccion>
      </>}
      </div>
      {ventana?.es === 'sumar' && datos && <Sumar roles={datos.roles} onCerrar={cerrar} onListo={c => { setVentana({ es: 'clave', ...c }); recargar() }} />}
      {ventana?.es === 'rol' && datos && <FormRol rol={ventana.rol} roles={datos.roles} onCerrar={cerrar} onListo={que => { cerrar(); recargar(); avisar(...que) }} />}
      {ventana?.es === 'persona' && datos && <Persona p={ventana.p} roles={elegiblesDe(datos.roles)} onRol={rol => { cerrar(); recargar(); avisar('Rol cambiado', `${ventana.p.name} ahora es ${nombreRol(rol)}`) }} puedeSacar={quien.rol === 'owner'} onCerrar={cerrar}
        onClave={(clave, mandado) => { setVentana({ es: 'clave', nombre: ventana.p.name, email: ventana.p.email, clave, mandado, nueva: false }); recargar() }}
        onSacar={() => { cerrar(); recargar(); avisar('Ya no puede entrar', ventana.p.name) }} />}
      {ventana?.es === 'clave' && <Clave {...ventana} onCerrar={cerrar} />}
    </div>
  )
}

function Sumar({ roles, onCerrar, onListo }: { roles: ApiRole[]; onCerrar: () => void; onListo: (c: Cuenta) => void }) {
  const elegibles = elegiblesDe(roles)
  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [rol, setRol] = useState(elegibles.find(r => r.name === 'empleado')?.id ?? elegibles[0]?.id ?? '')
  const [mal, setMal] = useState<{ nombre?: string; email?: string; general?: string }>({})
  const [guardando, setGuardando] = useState(false)
  const enviar = async () => {
    if (guardando) return
    const mail = email.trim().toLowerCase()
    const e = { ...(!nombre.trim() && { nombre: 'Poné el nombre.' }), ...(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail) && { email: 'Revisá el email.' }) }
    setMal(e)
    if (Object.keys(e).length || !rol) return
    setGuardando(true)
    try { const r = await inviteMember({ name: nombre.trim(), email: mail, roleId: rol }); onListo({ nombre: r.name, email: r.email, clave: r.tempPassword, mandado: r.emailSent !== false, nueva: true }) } catch (x) { setMal({ general: (x as Error).message }); setGuardando(false) }
  }
  return (
    <Modal titulo="Sumar a alguien" onCerrar={onCerrar} onEnviar={() => void enviar()} pie={<button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Creando la cuenta…' : 'Crear su cuenta'}</button>}>
      <div className="pos-pila">
        <Campo label="Nombre" value={nombre} onChange={setNombre} error={mal.nombre} maxLength={80} autoComplete="off" />
        <Campo label="Email" type="email" value={email} onChange={setEmail} error={mal.email} maxLength={120} autoComplete="off" />
        {elegibles.length > 1 && <Selector label="Rol" valor={rol} onChange={setRol} opciones={elegibles.map(r => ({ id: r.id, label: nombreRol(r.name) }))} />}
        <p className="rv-bajada" style={{ margin: 0, fontSize: 13.5 }}>{queHace(elegibles.find(r => r.id === rol)?.permissions ?? [])} Se cambia abajo, en su rol.</p>
        {mal.general && <p className="rv-error" role="alert" style={{ margin: 0 }}>{mal.general}</p>}
      </div>
    </Modal>
  )
}

/** Un rol de la caja: su nombre y, de a una, las tareas que puede hacer. */
export function FormRol({ rol, roles, onCerrar, onListo }: { rol?: ApiRole; roles: ApiRole[]; onCerrar: () => void; onListo: (que: [string, string]) => void }) {
  const [nombre, setNombre] = useState(rol ? nombreRol(rol.name) : '')
  const [todo, setTodo] = useState(rol?.permissions.includes(GESTIONA) ?? false)
  const [tareas, setTareas] = useState(() => TAREAS.filter(t => rol?.permissions.includes(t.codigo)).map(t => t.id))
  const [mal, setMal] = useState('')
  const [error, setError] = useState('')
  const [borrar, setBorrar] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const hacer = async (que: () => Promise<[string, string]>) => { if (ocupado) return; setOcupado(true); setError(''); try { onListo(await que()) } catch (e) { setError((e as Error).message); setOcupado(false) } }
  const enviar = () => {
    const n = nombre.trim()
    if (!n) { setMal('Poné el nombre.'); return }
    if (!rol?.isDefault && roles.some(r => r.id !== rol?.id && nombreRol(r.name).toLowerCase() === n.toLowerCase())) { setMal('Ya hay un rol con ese nombre.'); return }
    const permissions = permisosCon(rol?.permissions ?? [], { todo, tareas })
    void hacer(async () => {
      // A un rol nuevo de la caja no le llegan correos: los avisos por email son de la tienda.
      if (rol) await updateRole(rol.id, { name: rol.isDefault ? rol.name : n, description: rol.description ?? undefined, color: rol.color ?? undefined, notificationEvents: rol.notificationEvents, permissions })
      else await createRole({ name: n, permissions, notificationEvents: [] })
      return ['Rol guardado', n]
    })
  }
  if (borrar) return (
    <Modal titulo={`¿Borrar el rol ${nombreRol(rol!.name)}?`} onCerrar={() => setBorrar(false)} ancho={420} pie={<>
      <button type="button" className="rv-btn" onClick={() => setBorrar(false)}>Volver</button>
      <button type="button" className="rv-btn rv-btn--primario" disabled={ocupado} onClick={() => void hacer(async () => { await deleteRole(rol!.id); return ['Rol borrado', nombreRol(rol!.name)] })}>Borrar rol</button>
    </>}><p className="rv-bajada" style={{ margin: 0 }}>Nadie lo está usando. No se puede deshacer.</p>{error && <p className="rv-error" role="alert">{error}</p>}</Modal>
  )
  const deOtros = rol?.permissions.some(c => c !== VENDE && c !== GESTIONA && !TAREAS.some(t => t.codigo === c))
  return (
    <Modal titulo={rol ? nombreRol(rol.name) : 'Rol nuevo'} bajada="Siempre puede vender, fiar, y abrir y cerrar la caja." onCerrar={onCerrar} onEnviar={enviar} ancho={500} pie={<>
      {rol && !rol.isDefault && !rol.memberCount && <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => setBorrar(true)}>Borrar</button>}
      <button type="submit" className="rv-btn rv-btn--primario" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
    </>}>
      <div className="pos-pila">
        {!rol?.isDefault && <Campo label="Nombre" value={nombre} onChange={v => { setNombre(v); setMal('') }} error={mal} placeholder="Encargado" maxLength={40} autoComplete="off" />}
        <FilaSwitch titulo="Puede todo" ayuda="Lo de abajo y además la configuración, las sucursales y los medios de cobro." on={todo} onChange={setTodo} />
        {!todo && <div role="group" aria-label="También puede">
          <h3 className="rv-h3" style={{ margin: '0 0 4px' }}>También puede</h3>
          {TAREAS.map(t => <FilaSwitch key={t.id} titulo={t.nombre} ayuda={t.ayuda} on={tareas.includes(t.id)} onChange={on => setTareas(l => (on ? [...l, t.id] : l.filter(x => x !== t.id)))} />)}
        </div>}
        {deOtros && <p className="rv-bajada" style={{ margin: 0, fontSize: 13 }}>Lo que este rol puede hacer en la tienda o en otros módulos no cambia.</p>}
        {error && <p className="rv-error" role="alert" style={{ margin: 0 }}>{error}</p>}
      </div>
    </Modal>
  )
}

function Persona({ p, roles, onRol, puedeSacar, onCerrar, onClave, onSacar }: { p: ApiMember; roles: ApiRole[]; onRol: (rol: string) => void; puedeSacar: boolean; onCerrar: () => void; onClave: (clave: string, mandado: boolean) => void; onSacar: () => void }) {
  const [sacar, setSacar] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const hacer = async (que: () => Promise<void>) => { setOcupado(true); setError(''); try { await que() } catch (e) { setError((e as Error).message); setOcupado(false) } }
  return (
    <Modal titulo={sacar ? `¿Sacar a ${p.name}?` : p.name} bajada={sacar ? undefined : p.email} onCerrar={onCerrar} ancho={460} pie={sacar ? <>
      <button type="button" className="rv-btn" onClick={() => setSacar(false)}>Volver</button>
      <button type="button" className="rv-btn rv-btn--peligro" disabled={ocupado} onClick={() => void hacer(async () => { await removeMember(p.id); onSacar() })}>Sacar del equipo</button>
    </> : <>
      {puedeSacar && <button type="button" className="rv-btn rv-btn--peligro rv-modal-izq" onClick={() => setSacar(true)}>Sacar</button>}
      <button type="button" className="rv-btn rv-btn--primario" disabled={ocupado} onClick={() => void hacer(async () => { const r = await resetMemberPassword(p.id, true); onClave(r.tempPassword, r.emailSent) })}>Darle otra contraseña</button>
    </>}>
      {!sacar && roles.length > 1 && <div style={{ marginBottom: 16 }}><Selector label="Rol" valor={roles.find(r => r.name === p.role.name)?.id ?? ''} ayuda={queHace(roles.find(r => r.name === p.role.name)?.permissions ?? [])}
        onChange={id => { const r = roles.find(x => x.id === id); if (r && r.name !== p.role.name && !ocupado) void hacer(async () => { await updateMember(p.id, { roleId: id }); onRol(r.name) }) }} opciones={roles.map(r => ({ id: r.id, label: nombreRol(r.name) }))} /></div>}
      <p className="rv-bajada" style={{ margin: 0 }}>{sacar ? 'No va a poder entrar más, y se lo avisamos por correo. Lo que vendió queda a su nombre.' : p.status === 'PENDING' ? 'Todavía no entró. Si perdió la contraseña, dale otra: le llega por correo.' : 'Si se olvidó la contraseña, dale otra: la anterior deja de andar y le llega por correo.'}</p>
      {error && <p className="rv-error" role="alert">{error}</p>}
    </Modal>
  )
}

export function Clave({ nombre, email, clave, mandado, nueva, onCerrar }: Cuenta & { onCerrar: () => void }) {
  const [copiada, setCopiada] = useState(false)
  const copiar = async () => { try { await navigator.clipboard.writeText(`${email}\n${clave}`); setCopiada(true) } catch { setCopiada(false) } }
  return (
    <Modal titulo={`La cuenta de ${nombre}`} onCerrar={onCerrar} ancho={460} pie={<button type="button" className="rv-btn rv-btn--primario" onClick={onCerrar}>Listo</button>}>
      <div className="pos-pila">
        <dl className="pos-cuenta"><div><dt>Email</dt><dd>{email}</dd></div><div><dt>Contraseña</dt><dd className="rv-mono">{clave}</dd></div></dl>
        <button type="button" className="rv-btn" onClick={() => void copiar()}>{copiada ? <><Check size={16} aria-hidden /> Copiado</> : <><Copy size={16} aria-hidden /> Copiar los dos</>}</button>
        {mandado
          ? <Nota tono="info">Le mandamos un correo para {nueva ? 'entrar' : 'elegir una nueva'}. Si no lo ve, pasale estos datos: la contraseña no se vuelve a mostrar. Sirve por {nueva ? '24 horas' : '3 días'} y al entrar elige la suya.</Nota>
          : <Nota tono="aviso">El correo no salió. Pasale estos datos ahora: la contraseña no se vuelve a mostrar. Sirve por {nueva ? '24 horas' : '3 días'} y al entrar elige la suya.</Nota>}
      </div>
    </Modal>
  )
}
