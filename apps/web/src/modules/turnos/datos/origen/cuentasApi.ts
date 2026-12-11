// Las cuentas del equipo de un negocio real de Turnos: que quien se suma reciba el
// mail y entre al panel con su usuario.
//
// No hay cuentas propias de Turnos: cada persona con mail es un miembro del negocio
// (las mismas cuentas que el equipo de la tienda, POST /members/invite). El mail de
// invitación, la contraseña temporal y el login son los de siempre.
//
// Los permisos finos (solo su agenda, ver teléfonos, liquidar) son de Turnos y los
// aplica el panel (equipo.ts → puedeDe). Para que la API lo deje hacer lo suyo, cada
// rol de Turnos tiene un rol del negocio con los permisos de reservas que necesita
// (`Turnos · <rol>`, su id queda en el rol: `cuentaRolId`).
import {
  createRole, getMembers, getRoles, inviteMember, removeMember, updateMember, updateRole,
  type ApiRole,
} from '@/lib/api'
import type { Rol } from '@/modules/turnos/datos/equipo'

export type EstadoCuenta = 'PENDING' | 'ACTIVE'

export interface EscrituraCuentas {
  /** Invita a la persona con su rol: le llega el mail. Devuelve el id del miembro y el del rol del negocio. */
  invitar(p: { nombre: string; email: string }, rol: Rol): Promise<{ memberId: string; cuentaRolId: string; clave: string }>
  /** Le cambia el rol a quien ya tiene cuenta. Devuelve el id del rol del negocio. */
  cambiarRol(memberId: string, rol: Rol): Promise<string>
  /** Saca la cuenta: ya no entra al panel. */
  quitar(memberId: string): Promise<void>
  /** Actualiza los permisos del rol del negocio de un rol de Turnos que ya tiene cuentas. */
  sincronizarRol(rol: Rol): Promise<string | null>
  /** Si cada cuenta ya entró (ACTIVE) o sigue con la invitación pendiente. Por id de miembro. */
  estados(): Promise<Record<string, EstadoCuenta>>
}

/** Los permisos de la API que necesita un rol de Turnos para hacer lo que su rol le deja en el panel. */
export function permisosDeCuenta(rol: Rol): string[] {
  const p = rol.permisos
  const algo = (...ids: (keyof Rol['permisos'])[]) => ids.some(id => p[id] !== 'no')
  const out = ['reservas.view']
  if (algo('agenda.editar', 'caja.cobrar')) out.push('reservas.manage')
  // El equipo, los pagos al equipo, los servicios y las reglas se guardan en la config de reservas.
  if (algo('servicios.editar', 'config.editar', 'equipo.editar', 'ganancias.liquidar')) out.push('reservas.config')
  if (algo('equipo.editar')) out.push('config.team.view')
  return out
}

export const nombreDeCuenta = (rol: Rol) => `Turnos · ${rol.nombre}`.slice(0, 60)

const mismos = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join()

/** El rol del negocio para un rol de Turnos: el guardado, o uno con su nombre, o uno nuevo. Siempre con sus permisos al día. */
async function rolDelNegocio(rol: Rol, existentes?: ApiRole[]): Promise<string> {
  const lista = existentes ?? await getRoles()
  const permisos = permisosDeCuenta(rol)
  const nombre = nombreDeCuenta(rol)
  const hay = lista.find(r => r.id === rol.cuentaRolId) ?? lista.find(r => r.name === nombre)
  if (!hay) return (await createRole({ name: nombre, description: `Rol de Turnos: ${rol.descripcion}`.slice(0, 200), permissions: permisos })).id
  if (hay.name !== nombre || !mismos(hay.permissions, permisos)) {
    await updateRole(hay.id, { name: nombre, description: hay.description ?? undefined, permissions: permisos, notificationEvents: hay.notificationEvents })
  }
  return hay.id
}

/** El dueño entra con su cuenta de dueño: su rol de Turnos no tiene rol del negocio. */
const esDueno = (rol: Rol) => !!rol.fijo

export const cuentasApi: EscrituraCuentas = {
  async invitar(p, rol) {
    if (esDueno(rol)) throw new Error('El dueño ya entra con su cuenta.')
    const cuentaRolId = await rolDelNegocio(rol)
    const m = await inviteMember({ name: p.nombre.trim(), email: p.email.trim().toLowerCase(), roleId: cuentaRolId })
    return { memberId: m.id, cuentaRolId, clave: m.tempPassword }
  },
  async cambiarRol(memberId, rol) {
    if (esDueno(rol)) throw new Error('El rol de dueño no se le puede dar a otra persona desde acá.')
    const cuentaRolId = await rolDelNegocio(rol)
    await updateMember(memberId, { roleId: cuentaRolId })
    return cuentaRolId
  },
  async quitar(memberId) {
    await removeMember(memberId)
  },
  async sincronizarRol(rol) {
    if (esDueno(rol) || !rol.cuentaRolId) return null
    return rolDelNegocio(rol)
  },
  async estados() {
    const miembros = await getMembers()
    return Object.fromEntries(miembros.map(m => [m.id, m.status]))
  },
}
