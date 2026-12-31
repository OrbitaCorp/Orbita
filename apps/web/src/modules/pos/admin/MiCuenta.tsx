// Lo de cada persona: su nombre, su email, su contraseña y qué correos recibe. Se entra desde el menú de la cuenta, con
// cualquier rol. La cuenta es la misma de los demás módulos (/member-profile).
import { useState } from 'react'
import { panelChangePassword, panelGetProfile, panelUpdateProfile, type MemberProfile } from '@/lib/api'
import { useAuth } from '@/hooks/useAuth'
import { Campo, FilaSwitch, Seccion, Vacio } from '@/design-system/reservas/piezas'
import { Cargando } from '@/design-system/reservas/Cargando'
import { VerificarEmail } from '@/modules/ventas/panel/perfil/VerificarEmail'
import { posApi, type MiAviso } from '../datos/api'
import { AVISOS } from '../datos/avisos'
import { usePos } from './usePos'
import { useTraer } from './useTraer'
import { Encabezado } from './Cabeza'

const traer = async () => { const [perfil, avisos] = await Promise.all([panelGetProfile(), posApi.misAvisos()]); return { perfil, avisos } }

export default function MiCuenta() {
  const { datos, error, recargar } = useTraer(traer)
  return (
    <div className="rv-pagina rv-pagina--form">
      <Encabezado titulo="Mi cuenta" />
      {!datos ? error ? <Vacio titulo="No pudimos traer tu cuenta" texto={error} accion={<button type="button" className="rv-btn" onClick={recargar}>Probar de nuevo</button>} /> : <Cargando texto="Buscando tu cuenta…" forma="pagina" /> : (
        <div className="rv-pila">
          <VerificarEmail key={datos.perfil.email} onVerificado={() => {}} />
          <Datos perfil={datos.perfil} onCambio={recargar} />
          <Avisos avisos={datos.avisos} />
          <Contrasena email={datos.perfil.email} />
        </div>
      )}
    </div>
  )
}

export function Datos({ perfil, onCambio }: { perfil: MemberProfile; onCambio: () => void }) {
  const { avisar } = usePos()
  const [nombre, setNombre] = useState(perfil.name)
  const [email, setEmail] = useState(perfil.email)
  const [clave, setClave] = useState('')
  const [mal, setMal] = useState<{ nombre?: string; email?: string; clave?: string; general?: string }>({})
  const [guardando, setGuardando] = useState(false)
  const mail = email.trim().toLowerCase()
  const cambiaEmail = mail !== perfil.email.toLowerCase()
  const cambia = cambiaEmail || nombre.trim() !== perfil.name
  const guardar = async () => {
    if (guardando) return
    const e = {
      ...(nombre.trim().length < 2 && { nombre: 'Poné tu nombre.' }),
      ...(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail) && { email: 'Revisá el email.' }),
      ...(cambiaEmail && !clave && { clave: 'Hace falta para cambiar el email.' }),
    }
    setMal(e)
    if (Object.keys(e).length) return
    setGuardando(true)
    try {
      await panelUpdateProfile({ name: nombre.trim(), ...(cambiaEmail && { email: mail, currentPassword: clave }) })
      setClave('')
      avisar('Guardado', cambiaEmail ? 'Desde ahora entrás con el email nuevo.' : undefined)
      onCambio()
    } catch (x) { setMal({ general: (x as Error).message }) }
    setGuardando(false)
  }
  return (
    <Seccion titulo="Tus datos" bajada="Tu nombre queda en cada venta que hacés.">
      <form className="pos-pila" noValidate onSubmit={e => { e.preventDefault(); void guardar() }}>
        <div className="pos-form">
          <Campo label="Nombre" value={nombre} onChange={setNombre} error={mal.nombre} maxLength={80} autoComplete="name" />
          <Campo label="Email" type="email" value={email} onChange={setEmail} error={mal.email} ayuda="Con este entrás, y acá te llegan los avisos." maxLength={120} autoComplete="email" />
          {cambiaEmail && <Campo label="Tu contraseña" type="password" value={clave} onChange={setClave} error={mal.clave} ayuda="Para confirmar que sos vos." maxLength={128} autoComplete="current-password" />}
        </div>
        {mal.general && <p className="rv-error" role="alert" style={{ margin: 0 }}>{mal.general}</p>}
        <div><button type="submit" className="rv-btn rv-btn--primario" disabled={!cambia || guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button></div>
      </form>
    </Seccion>
  )
}

export function Avisos({ avisos }: { avisos: MiAviso[] }) {
  const { tiene, puede, avisar } = usePos()
  const [apagados, setApagados] = useState(() => avisos.filter(a => !a.prendido).map(a => a.id))
  const suyos = AVISOS.filter(a => avisos.some(x => x.id === a.id) && (!a.con || tiene(a.con)))
  if (!suyos.length) return null
  const cambiar = async (id: MiAviso['id'], on: boolean) => {
    const antes = apagados
    const nuevos = on ? apagados.filter(x => x !== id) : [...apagados, id]
    setApagados(nuevos)
    try { await posApi.elegirAvisos(nuevos) } catch (e) { setApagados(antes); avisar('No se pudo guardar', (e as Error).message, 'error') }
  }
  return (
    <Seccion titulo="Qué te avisamos" bajada="En un solo correo a la mañana, y nada más si hay algo nuevo.">
      {suyos.map(a => (
        <FilaSwitch key={a.id} titulo={a.titulo} ayuda={a.id === 'caja' && !puede('reportes') ? 'Si te quedó abierta la que abriste vos.' : a.ayuda} on={!apagados.includes(a.id)} onChange={on => void cambiar(a.id, on)} />
      ))}
    </Seccion>
  )
}

export function Contrasena({ email }: { email: string }) {
  const { avisar } = usePos()
  const { login } = useAuth()
  const [abierta, setAbierta] = useState(false)
  const [v, setV] = useState({ actual: '', nueva: '', otra: '' })
  const [mal, setMal] = useState<{ actual?: string; nueva?: string; otra?: string; general?: string }>({})
  const [guardando, setGuardando] = useState(false)
  const poner = (k: keyof typeof v) => (x: string) => { setV(a => ({ ...a, [k]: x })); setMal(m => ({ ...m, [k]: undefined })) }
  const cerrar = () => { setAbierta(false); setV({ actual: '', nueva: '', otra: '' }); setMal({}) }
  const guardar = async () => {
    if (guardando) return
    const e = {
      ...(!v.actual && { actual: 'Poné la que usás ahora.' }),
      ...(v.nueva.length < 8 ? { nueva: 'Tiene que tener al menos 8 caracteres.' } : v.nueva !== v.otra && { otra: 'No es igual a la de arriba.' }),
    }
    setMal(e)
    if (Object.keys(e).length) return
    setGuardando(true)
    try {
      await panelChangePassword({ currentPassword: v.actual, newPassword: v.nueva })
      // El cambio cierra todas las sesiones, también esta: se vuelve a entrar con la nueva y se sigue vendiendo.
      const adentro = await login(email, v.nueva).then(r => 'type' in r && r.type === 'member', () => false)
      cerrar()
      avisar('Contraseña cambiada', adentro ? 'Se cerró la sesión en los otros dispositivos.' : 'Si te pide entrar de nuevo, usá la nueva.')
    } catch (x) { setMal({ general: (x as Error).message }) }
    setGuardando(false)
  }
  return (
    <Seccion titulo="Contraseña" acciones={abierta ? undefined : <button type="button" className="rv-btn" onClick={() => setAbierta(true)}>Cambiar contraseña</button>}>
      {abierta && (
        <form className="pos-pila" noValidate onSubmit={e => { e.preventDefault(); void guardar() }}>
          <div className="pos-form">
            <div className="pos-entero"><Campo label="La que usás ahora" type="password" value={v.actual} onChange={poner('actual')} error={mal.actual} maxLength={128} autoComplete="current-password" /></div>
            <Campo label="La nueva" type="password" value={v.nueva} onChange={poner('nueva')} error={mal.nueva} ayuda="Al menos 8 caracteres." maxLength={128} autoComplete="new-password" />
            <Campo label="La nueva, otra vez" type="password" value={v.otra} onChange={poner('otra')} error={mal.otra} maxLength={128} autoComplete="new-password" />
          </div>
          {mal.general && <p className="rv-error" role="alert" style={{ margin: 0 }}>{mal.general}</p>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="rv-btn rv-btn--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar contraseña'}</button>
            <button type="button" className="rv-btn" onClick={cerrar}>Cancelar</button>
          </div>
        </form>
      )}
    </Seccion>
  )
}
