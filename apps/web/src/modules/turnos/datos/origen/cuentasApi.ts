// Las cuentas del equipo de un negocio real de Turnos: que quien se suma reciba el
// mail y entre al panel con su usuario.
//
// No hay cuentas propias de Turnos: cada persona con mail es un miembro del negocio
// (las mismas cuentas que el equipo de la tienda, POST /members/invite). El mail de
// invitación, la contraseña temporal y el login son los de siempre.
//
// Los permisos finos (solo su agenda, ver teléfonos, liquidar) son de Turnos: los
// aplica el panel (equipo.ts → puedeDe) y también la API, con la misma ficha y el mismo
// rol (apps/api/src/reservas/dominio/alcance-turnos.ts). Para llegar a esas rutas, cada
// rol de Turnos tiene un rol del negocio con los permisos de reservas que necesita
// (`Turnos · <rol>`, su id queda en el rol: `cuentaRolId`).
import {
  createRole, getMembers, getRoles, inviteMember, removeMember, updateMember, updateRole,
  type ApiRole,
} from '@/lib/api'
import type { Rol } from '@/modules/turnos/datos/equipo'
import { ApiError } from '@/lib/api'

export type EstadoCuenta = 'PENDING' | 'ACTIVE'

/** Cómo terminó guardar a alguien con mail: la contraseña temporal de la invitación, o qué falló. */
export interface ResultadoCuenta {
  clave?: string
  /** Ya tenía su cuenta de Turnos en el negocio: se usó esa, sin mandar otra invitación. */
  yaTenia?: boolean
  error?: string
  /** Falló antes: ni siquiera quedó en el equipo. */
  noSumado?: boolean
}

export interface EscrituraCuentas {
  /** Invita a la persona con su rol: le llega el mail. Devuelve el id del miembro y el del rol del negocio. */
  invitar(p: { nombre: string; email: string }, rol: Rol): Promise<{ memberId: string; cuentaRolId: string; clave: string; yaTenia?: boolean }>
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
  // "Configuración, sitio y suscripción": los datos del negocio, la apariencia y el dominio son del negocio, no de reservas.
  if (algo('config.editar')) out.push('config.edit', 'config.domains.manage')
  return out
}

const PREFIJO = 'Turnos · '
export const nombreDeCuenta = (rol: Rol) => `${PREFIJO}${rol.nombre}`.slice(0, 60)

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
    const email = p.email.trim().toLowerCase()
    // Si ya tiene una cuenta de Turnos (la invitación salió y el panel no llegó a guardarla), se usa esa.
    // Una cuenta con otro rol del negocio (un administrador, alguien de la tienda) no se toca: la API rechaza la invitación y se avisa.
    const suya = (await getMembers()).find(m => m.email.toLowerCase() === email && m.role.name.startsWith(PREFIJO))
    if (suya) {
      if (suya.role.id !== cuentaRolId) await updateMember(suya.id, { roleId: cuentaRolId })
      return { memberId: suya.id, cuentaRolId, clave: '', yaTenia: true }
    }
    const m = await inviteMember({ name: p.nombre.trim(), email, roleId: cuentaRolId })
    return { memberId: m.id, cuentaRolId, clave: m.tempPassword }
  },
  async cambiarRol(memberId, rol) {
    if (esDueno(rol)) throw new Error('El rol de dueño no se le puede dar a otra persona desde acá.')
    const cuentaRolId = await rolDelNegocio(rol)
    await updateMember(memberId, { roleId: cuentaRolId })
    return cuentaRolId
  },
  async quitar(memberId) {
    // Una cuenta que ya no está (se sacó antes, o desde otra computadora) es lo que se buscaba.
    try { await removeMember(memberId) } catch (e) { if (!(e instanceof ApiError && e.status === 404)) throw e }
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
