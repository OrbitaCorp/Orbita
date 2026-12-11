import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({
  createRole: vi.fn(), getMembers: vi.fn(), getRoles: vi.fn(), inviteMember: vi.fn(), removeMember: vi.fn(), updateMember: vi.fn(), updateRole: vi.fn(),
}))
vi.mock('@/lib/api', () => api)

import { cuentasApi, nombreDeCuenta, permisosDeCuenta } from '../cuentasApi'
import { rolesDe } from '../../equipo'
import { rubroPorKey } from '../..'

const roles = rolesDe(rubroPorKey('barberia'))
const dueno = roles.find(r => r.fijo)!
const profesional = roles.find(r => r.id === 'profesional')!

beforeEach(() => { vi.clearAllMocks() })

describe('cuentas del equipo', () => {
  it('cada rol de Turnos pide a la API solo los permisos de reservas que usa', () => {
    expect(permisosDeCuenta(profesional)).toContain('reservas.view')
    const nada = { ...profesional, permisos: Object.fromEntries(Object.keys(profesional.permisos).map(k => [k, 'no'])) as typeof profesional.permisos }
    expect(permisosDeCuenta(nada)).toEqual(['reservas.view'])
    const todo = { ...profesional, permisos: Object.fromEntries(Object.keys(profesional.permisos).map(k => [k, 'todo'])) as typeof profesional.permisos }
    expect(permisosDeCuenta(todo)).toEqual(['reservas.view', 'reservas.manage', 'reservas.config', 'config.team.view'])
  })

  it('invitar crea el rol del negocio la primera vez y manda la invitación con él', async () => {
    api.getRoles.mockResolvedValue([])
    api.createRole.mockResolvedValue({ id: 'rol-1' })
    api.inviteMember.mockResolvedValue({ id: 'm-1', tempPassword: 'clave' })
    const r = await cuentasApi.invitar({ nombre: ' Nico ', email: 'Nico@Sur.invalid' }, profesional)
    expect(api.createRole).toHaveBeenCalledWith(expect.objectContaining({ name: nombreDeCuenta(profesional), permissions: permisosDeCuenta(profesional) }))
    expect(api.inviteMember).toHaveBeenCalledWith({ name: 'Nico', email: 'nico@sur.invalid', roleId: 'rol-1' })
    expect(r).toEqual({ memberId: 'm-1', cuentaRolId: 'rol-1', clave: 'clave' })
  })

  it('reusa el rol guardado y le pone los permisos al día', async () => {
    api.getRoles.mockResolvedValue([{ id: 'rol-1', name: 'Viejo', description: null, permissions: ['reservas.view'], notificationEvents: null }])
    api.inviteMember.mockResolvedValue({ id: 'm-2', tempPassword: 'x' })
    const conCambios = { ...profesional, cuentaRolId: 'rol-1', permisos: { ...profesional.permisos, 'agenda.editar': 'todo' as const } }
    await cuentasApi.invitar({ nombre: 'Ana', email: 'ana@sur.invalid' }, conCambios)
    expect(api.createRole).not.toHaveBeenCalled()
    expect(api.updateRole).toHaveBeenCalledWith('rol-1', expect.objectContaining({ name: nombreDeCuenta(conCambios), permissions: permisosDeCuenta(conCambios) }))
  })

  it('el dueño no se invita: ya entra con su cuenta', async () => {
    await expect(cuentasApi.invitar({ nombre: 'Yo', email: 'yo@sur.invalid' }, dueno)).rejects.toThrow()
    expect(api.inviteMember).not.toHaveBeenCalled()
  })
})
