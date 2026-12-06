// La cuenta del cliente en el sitio de Turnos: el turno que espera a que ingrese y cómo se ve la lista.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const guardar = vi.fn()
vi.mock('@/lib/reservasApi/cliente', () => ({ sitio: () => ({ guardar }), ReservasApiError: class extends Error {} }))
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => sesion }))

let sesion: { status: string; user: unknown } = { status: 'loading', user: null }
const { completarConCuenta, guardarSiSePuede, recordarPorGuardar, rutaIngresar, tomarPorGuardar, useCuenta } = await import('../cuenta')
const { diaConAnio, estadoEnLista } = await import('../MisTurnosReal')
const { rutaDelNegocio } = await import('../piezas')

const TOKEN = 'Ab3_-9xKqLmNoPqRsTuVwXyZ01234567'
const MIN = 60_000

beforeEach(() => {
  const datos = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => { datos.set(k, v) }, removeItem: (k: string) => { datos.delete(k) },
  })
})
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

describe('el turno que espera a que la persona ingrese', () => {
  it('se lee una sola vez', () => {
    recordarPorGuardar('rios', TOKEN, 0)
    expect(tomarPorGuardar('rios', MIN)).toBe(TOKEN)
    expect(tomarPorGuardar('rios', MIN)).toBeNull()
  })

  it('vence a los 15 minutos, y vencido también se borra', () => {
    recordarPorGuardar('rios', TOKEN, 0)
    expect(tomarPorGuardar('rios', 15 * MIN)).toBeNull()
    expect(tomarPorGuardar('rios', MIN)).toBeNull()
  })

  it('es de ese negocio: en el sitio de otro no aparece', () => {
    recordarPorGuardar('rios', TOKEN, 0)
    expect(tomarPorGuardar('otro', MIN)).toBeNull()
    expect(tomarPorGuardar('rios', MIN)).toBe(TOKEN)
  })

  it('sin almacenamiento, o con algo roto adentro, no falla', () => {
    sessionStorage.setItem('orbita-turno-por-guardar:rios', '{roto')
    expect(tomarPorGuardar('rios')).toBeNull()
    vi.stubGlobal('sessionStorage', { getItem() { throw new Error('bloqueado') }, setItem() { throw new Error('bloqueado') }, removeItem() {} })
    expect(() => recordarPorGuardar('rios', TOKEN)).not.toThrow()
    expect(tomarPorGuardar('rios')).toBeNull()
  })

  it('la URL para ingresar vuelve a Mis turnos, sin el token', () => {
    recordarPorGuardar('rios', TOKEN)
    const url = rutaIngresar('rios', rutaDelNegocio('rios')('mis-turnos', ''))
    expect(url).toBe('/tienda/rios/login?returnTo=%2Ftienda%2Frios%2Fmis-turnos')
    expect(url).not.toContain(TOKEN)
  })
})

describe('la sesión', () => {
  const cliente = (subdomain: string) => ({ type: 'customer', customer: { id: 'c1', firstName: 'Ana', lastName: null, email: 'ana@example.com', avatarUrl: null }, business: { subdomain } })

  it('cuenta solo la de un cliente de este negocio', () => {
    sesion = { status: 'loading', user: null }
    expect(useCuenta('rios')).toBeUndefined()
    sesion = { status: 'authenticated', user: cliente('rios') }
    expect(useCuenta('rios')).toEqual({ id: 'c1', nombre: 'Ana', nombreCompleto: 'Ana', email: 'ana@example.com' })
    expect(useCuenta('otro')).toBeNull()
    sesion = { status: 'authenticated', user: { type: 'member', business: { subdomain: 'rios' } } }
    expect(useCuenta('rios')).toBeNull()
    sesion = { status: 'unauthenticated', user: null }
    expect(useCuenta('rios')).toBeNull()
  })

  it('con apellido, la reserva lleva nombre y apellido', () => {
    sesion = { status: 'authenticated', user: { ...cliente('rios'), customer: { id: 'c1', firstName: 'Ana', lastName: 'Ríos', email: null, avatarUrl: null } } }
    expect(useCuenta('rios')).toMatchObject({ nombre: 'Ana', nombreCompleto: 'Ana Ríos', email: null })
  })

  it('la reserva se completa con la cuenta sin pisar lo que ya se escribió', () => {
    const vacio = { nombre: '', email: '', tel: '' }
    expect(completarConCuenta(vacio, { nombre: 'Ana Ríos', email: 'ana@example.com' })).toEqual({ nombre: 'Ana Ríos', email: 'ana@example.com', tel: '' })
    expect(completarConCuenta({ ...vacio, nombre: 'Juan Paz' }, { nombre: 'Ana Ríos', email: null })).toEqual({ nombre: 'Juan Paz', email: '', tel: '' })
    const escrito = { nombre: 'Juan Paz', email: 'juan@example.com', tel: '' }
    expect(completarConCuenta(escrito, { nombre: 'Ana Ríos', email: 'ana@example.com' })).toBe(escrito)
    expect(completarConCuenta(vacio, null)).toBe(vacio)
  })

  it('si guardar falla, la reserva no se entera', async () => {
    guardar.mockResolvedValueOnce({ guardada: true }).mockRejectedValueOnce(new Error('sin red'))
    await expect(guardarSiSePuede('rios', TOKEN)).resolves.toBe(true)
    await expect(guardarSiSePuede('rios', TOKEN)).resolves.toBe(false)
  })
})

describe('la lista', () => {
  it('cada estado en palabras; lo confirmado que ya pasó no dice "Confirmado"', () => {
    expect(estadoEnLista('CONFIRMADA', false)).toBe('Confirmado')
    expect(estadoEnLista('PENDIENTE', false)).toBe('Por confirmar')
    expect(estadoEnLista('CONFIRMADA', true)).toBe('Pasado')
    expect(estadoEnLista('CANCELADA', true)).toBe('Cancelado')
    expect(estadoEnLista('AUSENTE', true)).toBe('No fuiste')
  })

  it('lleva el año solo si no es el actual', () => {
    expect(diaConAnio('2026-12-03', '2026-11-30')).toBe('Jueves 3 de diciembre')
    expect(diaConAnio('2027-01-12', '2026-11-30')).toBe('Martes 12 de enero de 2027')
  })
})
