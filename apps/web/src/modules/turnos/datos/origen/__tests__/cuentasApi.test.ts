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

beforeEach(() => { vi.clearAllMocks(); api.getMembers.mockResolvedValue([]) })

describe('cuentas del equipo', () => {
  it('cada rol de Turnos pide a la API solo los permisos de reservas que usa', () => {
    expect(permisosDeCuenta(profesional)).toContain('reservas.view')
    const nada = { ...profesional, permisos: Object.fromEntries(Object.keys(profesional.permisos).map(k => [k, 'no'])) as typeof profesional.permisos }
    expect(permisosDeCuenta(nada)).toEqual(['reservas.view'])
    const todo = { ...profesional, permisos: Object.fromEntries(Object.keys(profesional.permisos).map(k => [k, 'todo'])) as typeof profesional.permisos }
    expect(permisosDeCuenta(todo)).toEqual(['reservas.view', 'reservas.manage', 'reservas.config', 'config.team.view', 'config.edit', 'config.domains.manage'])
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

  it('si ya tenía su cuenta de Turnos, usa esa con el rol nuevo y no manda otra invitación', async () => {
    api.getRoles.mockResolvedValue([{ id: 'rol-1', name: nombreDeCuenta(profesional), description: null, permissions: permisosDeCuenta(profesional), notificationEvents: null }])
    api.getMembers.mockResolvedValue([{ id: 'm-9', email: 'nico@sur.invalid', status: 'ACTIVE', role: { id: 'rol-viejo', name: 'Turnos · Recepción' } }])
    const r = await cuentasApi.invitar({ nombre: 'Nico', email: 'Nico@sur.invalid' }, profesional)
    expect(api.inviteMember).not.toHaveBeenCalled()
    expect(api.updateMember).toHaveBeenCalledWith('m-9', { roleId: 'rol-1' })
    expect(r).toEqual({ memberId: 'm-9', cuentaRolId: 'rol-1', clave: '', yaTenia: true })
  })

  it('una cuenta con otro rol del negocio no se toca: la API rechaza la invitación', async () => {
    api.getRoles.mockResolvedValue([])
    api.createRole.mockResolvedValue({ id: 'rol-1' })
    api.getMembers.mockResolvedValue([{ id: 'm-1', email: 'ana@sur.invalid', status: 'ACTIVE', role: { id: 'r-admin', name: 'admin' } }])
    api.inviteMember.mockRejectedValue(new Error('Ese email ya es miembro de este negocio'))
    await expect(cuentasApi.invitar({ nombre: 'Ana', email: 'ana@sur.invalid' }, profesional)).rejects.toThrow('ya es miembro')
    expect(api.updateMember).not.toHaveBeenCalled()
  })

  it('el dueño no se invita: ya entra con su cuenta', async () => {
    await expect(cuentasApi.invitar({ nombre: 'Yo', email: 'yo@sur.invalid' }, dueno)).rejects.toThrow()
    expect(api.inviteMember).not.toHaveBeenCalled()
  })
})
