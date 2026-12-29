// Quién entra a la caja. Las cuentas son las del negocio (/members), las mismas de los demás módulos: acá solo se suman
// cajeros, se les da una contraseña nueva o se los saca. Los permisos finos de cada rol todavía no se tocan desde el POS.
import { useState } from 'react'
import { Check, Copy, Plus } from 'lucide-react'
import { getMembers, getRoles, inviteMember, removeMember, resetMemberPassword, type ApiMember, type ApiRole } from '@/lib/api'
import { Campo, Chip, Encabezado, Modal, Nota, Selector, Sigla, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { usePos } from './usePos'
import { useTraer } from './useTraer'

const traer = async () => { const [personas, roles] = await Promise.all([getMembers(), getRoles()]); return { personas, roles } }
/** El rol que viene de fábrica se llama "empleado"; acá es quien está en la caja. */
export const nombreRol = (rol: string) => (rol === 'owner' ? 'Propietario' : rol === 'empleado' ? 'Cajero' : rol.charAt(0).toUpperCase() + rol.slice(1))

export default function Equipo() {
  const { quien, avisar } = usePos()
  const { datos, error, recargar } = useTraer(traer)
  const [ventana, setVentana] = useState<{ es: 'sumar' } | { es: 'persona'; p: ApiMember } | { es: 'clave'; nombre: string; email: string; clave: string } | null>(null)
  const cerrar = () => setVentana(null)
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado titulo="Equipo" bajada="Cada persona entra con su cuenta, y cada venta queda a su nombre."
        acciones={datos ? <button type="button" className="rv-btn rv-btn--primario" onClick={() => setVentana({ es: 'sumar' })}><Plus size={16} aria-hidden /> Sumar a alguien</button> : undefined} />
      {!datos ? error ? <Vacio titulo="No pudimos traer el equipo" texto={error} accion={<button type="button" className="rv-btn" onClick={recargar}>Probar de nuevo</button>} /> : <Cargando texto="Buscando el equipo…" forma="pagina" /> : (
        <section className="rv-card rv-card--pad">
          <div className="rv-lista">
            {datos.personas.map(p => {
              const dentro = <><b>{p.name}{p.id === quien.miembroId && ' (vos)'}</b><small>{p.email}</small>
                <span className="pos-der" style={{ fontSize: 14, fontWeight: 500 }}>{nombreRol(p.role.name)}{p.status === 'PENDING' && <Chip tono="aviso">Todavía no entró</Chip>}</span></>
              const fijo = p.id === quien.miembroId || p.role.name === 'owner'
              return <div key={p.id} className="pos-persona"><Sigla nombre={p.name} />{fijo ? <div className="pos-fila">{dentro}</div> : <button type="button" className="pos-fila" onClick={() => setVentana({ es: 'persona', p })}>{dentro}</button>}</div>
            })}
          </div>
        </section>
      )}
      {ventana?.es === 'sumar' && datos && <Sumar roles={datos.roles} onCerrar={cerrar} onListo={(nombre, email, clave) => { setVentana({ es: 'clave', nombre, email, clave }); recargar() }} />}
      {ventana?.es === 'persona' && <Persona p={ventana.p} puedeSacar={quien.rol === 'owner'} onCerrar={cerrar}
        onClave={clave => { setVentana({ es: 'clave', nombre: ventana.p.name, email: ventana.p.email, clave }); recargar() }}
        onSacar={() => { cerrar(); recargar(); avisar('Ya no puede entrar', ventana.p.name) }} />}
      {ventana?.es === 'clave' && <Clave {...ventana} onCerrar={cerrar} />}
    </div>
  )
}

function Sumar({ roles, onCerrar, onListo }: { roles: ApiRole[]; onCerrar: () => void; onListo: (nombre: string, email: string, clave: string) => void }) {
  const elegibles = roles.filter(r => r.name !== 'owner')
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
    try { const r = await inviteMember({ name: nombre.trim(), email: mail, roleId: rol }); onListo(r.name, r.email, r.tempPassword) } catch (x) { setMal({ general: (x as Error).message }); setGuardando(false) }
  }
  return (
    <Modal titulo="Sumar a alguien" onCerrar={onCerrar} onEnviar={() => void enviar()} pie={<button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Creando la cuenta…' : 'Crear su cuenta'}</button>}>
      <div className="pos-pila">
        <Campo label="Nombre" value={nombre} onChange={setNombre} error={mal.nombre} maxLength={80} autoComplete="off" />
        <Campo label="Email" type="email" value={email} onChange={setEmail} error={mal.email} maxLength={120} autoComplete="off" />
        {elegibles.length > 1 && <Selector label="Rol" valor={rol} onChange={setRol} opciones={elegibles.map(r => ({ id: r.id, label: nombreRol(r.name) }))} />}
        <p className="rv-bajada" style={{ margin: 0, fontSize: 13.5 }}>Va a poder vender, fiar y manejar la caja. Los precios, los costos y anular ventas quedan para vos.</p>
        {mal.general && <p className="rv-error" role="alert" style={{ margin: 0 }}>{mal.general}</p>}
      </div>
    </Modal>
  )
}

function Persona({ p, puedeSacar, onCerrar, onClave, onSacar }: { p: ApiMember; puedeSacar: boolean; onCerrar: () => void; onClave: (c: string) => void; onSacar: () => void }) {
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
      <button type="button" className="rv-btn rv-btn--primario" disabled={ocupado} onClick={() => void hacer(async () => { onClave((await resetMemberPassword(p.id, false)).tempPassword) })}>Darle otra contraseña</button>
    </>}>
      <p className="rv-bajada" style={{ margin: 0 }}>{sacar ? 'No va a poder entrar más. Lo que vendió queda como está.' : p.status === 'PENDING' ? 'Todavía no entró. Si perdió la contraseña, dale otra.' : 'Si se olvidó la contraseña, dale otra: la anterior deja de andar.'}</p>
      {error && <p className="rv-error" role="alert">{error}</p>}
    </Modal>
  )
}

function Clave({ nombre, email, clave, onCerrar }: { nombre: string; email: string; clave: string; onCerrar: () => void }) {
  const [copiada, setCopiada] = useState(false)
  const copiar = async () => { try { await navigator.clipboard.writeText(`${email}\n${clave}`); setCopiada(true) } catch { setCopiada(false) } }
  return (
    <Modal titulo={`La cuenta de ${nombre}`} onCerrar={onCerrar} ancho={460} pie={<button type="button" className="rv-btn rv-btn--primario" onClick={onCerrar}>Listo</button>}>
      <div className="pos-pila">
        <dl className="pos-cuenta"><div><dt>Email</dt><dd>{email}</dd></div><div><dt>Contraseña</dt><dd className="rv-mono">{clave}</dd></div></dl>
        <button type="button" className="rv-btn" onClick={() => void copiar()}>{copiada ? <><Check size={16} aria-hidden /> Copiado</> : <><Copy size={16} aria-hidden /> Copiar los dos</>}</button>
        <Nota tono="info">Pasáselos ahora: la contraseña no se vuelve a mostrar. Sirve por 24 horas y al entrar elige la suya.</Nota>
      </div>
    </Modal>
  )
}
