import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Recurso } from '@/lib/reservasApi/tipos'

const api = vi.hoisted(() => ({ config: vi.fn(), recursos: vi.fn(), noches: vi.fn(), reservar: vi.fn(), disponibilidad: vi.fn() }))
const getStorefrontConfig = vi.hoisted(() => vi.fn())
// El error de la API, como el de verdad: lo que el sitio mira es el status.
const ReservasApiError = vi.hoisted(() => class extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
  get esConflicto() { return this.status === 409 }
})
vi.mock('@/lib/reservasApi/cliente', () => ({ sitio: () => api, ReservasApiError }))
vi.mock('@/lib/storefront/api', () => ({ getStorefrontConfig }))

import { DIAS_DE_CALENDARIO, cargarSitio, horariosDelSitio, reservarEnSitio, reservarTurnoEnSitio } from '../sitio'

const cabana = (id: string, r: Partial<Recurso> = {}): Recurso => ({
  id, modulo: 'ALQUILERES', tipo: 'ALOJAMIENTO', nombre: `Cabaña ${id}`, descripcion: null, cupo: 1, duracionMinutos: null, pasoMinutos: null,
  margenMinutos: null, maximoSeguidos: 1, precio: 90000, horario: null, datos: { nochesMinimas: 2 }, orden: 0, activo: true, ...r,
})
const config = (c: object = {}) => ({
  modulo: 'ALQUILERES', confirmacion: 'MANUAL', retencionMinutos: 15, anticipacionMinimaMinutos: 0, anticipacionMaximaDias: 365,
  cancelacionHastaHoras: 48, reprogramacionHastaHoras: 48, reprogramacionesMaximas: 1, senaPorcentaje: 50, senaReembolsable: true, listaDeEspera: false, horario: {}, ...c,
})
const pedido = { propiedadId: 'p1', entrada: '2026-12-10', salida: '2026-12-13', nombre: 'Ana Ríos', telefono: '0000 55-0101', email: '', notas: '', huespedes: 2, clave: 'k-1' }

beforeEach(() => {
  vi.clearAllMocks()
  getStorefrontConfig.mockResolvedValue({ business: { name: 'Cabañas del Monte', subdomain: 'monte', subrubros: ['cabana'] }, appearance: null, contact: null, payment: null })
  api.config.mockResolvedValue(config())
  api.recursos.mockResolvedValue([cabana('p1'), cabana('p2')])
  api.noches.mockImplementation(async (q: { recursoId: string; desde: string }) => ({ recursoId: q.recursoId, ocupadas: q.recursoId === 'p1' && q.desde === '2026-11-23' ? ['2026-12-10', '2026-12-11'] : [], nochesMinimas: 2, checkInMinutos: 840, checkOutMinutos: 600 }))
})

describe('cargarSitio', () => {
  it('arma el negocio con lo público y las noches ocupadas de cada propiedad', async () => {
    const c = await cargarSitio('monte', '2026-11-23')
    expect(c.tipo).toBe('estadia')
    expect(c.negocio.propiedades.map(p => p.id)).toEqual(['p1', 'p2'])
    expect(c.negocio.bloqueos.map(b => [b.unidadId, b.desde, b.hasta])).toEqual([['p1', '2026-12-10', '2026-12-12']])
    expect(c.confirmaElNegocio).toBe(true)
  })

  it('pide las noches hasta la anticipación máxima, en rangos que la API acepta (menos de 186 días)', async () => {
    const c = await cargarSitio('monte', '2026-11-23')
    expect(c.ultimoDia).toBe('2027-11-23')
    const deP1 = api.noches.mock.calls.map(([q]) => q).filter(q => q.recursoId === 'p1')
    expect(deP1.map(q => [q.desde, q.hasta])).toEqual([['2026-11-23', '2027-05-21'], ['2027-05-22', '2027-11-17'], ['2027-11-18', '2027-11-23']])
  })

  it('un negocio que deja reservar a más de un año no pide más que el año del calendario', async () => {
    api.config.mockResolvedValue(config({ anticipacionMaximaDias: 900 }))
    const c = await cargarSitio('monte', '2026-11-23')
    expect(c.ultimoDia).toBe('2027-11-23')
    expect(DIAS_DE_CALENDARIO).toBe(365)
  })

  it('con confirmación automática la reserva no nace pendiente', async () => {
    api.config.mockResolvedValue(config({ confirmacion: 'AUTOMATICA' }))
    expect((await cargarSitio('monte', '2026-11-23')).confirmaElNegocio).toBe(false)
  })

  it('si las reservas están en pausa, falla con el mensaje de la API', async () => {
    api.config.mockRejectedValue(new ReservasApiError(404, 'Las reservas online están pausadas por el momento.'))
    await expect(cargarSitio('monte', '2026-11-23')).rejects.toThrow('Las reservas online están pausadas por el momento.')
  })
})

describe('reservarEnSitio', () => {
  const deLaApi = { id: 'x1', recursoId: 'p1', codigo: 'HKA4NR', estado: 'PENDIENTE', fecha: '2026-12-10', fin: '2026-12-13T13:00:00.000Z', creadaEn: '2026-11-23T15:00:00.000Z', precio: 270000, sena: 135000, pagado: 0, extras: null, notas: '2 huéspedes', clienteNombre: 'Ana Ríos', clienteTelefono: '0000 55-0101', clienteEmail: null, clienteId: null, servicioId: null, token: 'tok-1' }

  it('manda el pedido sin precio y devuelve la reserva con su código, su token y si quedó pendiente', async () => {
    api.reservar.mockResolvedValue(deLaApi)
    const res = await reservarEnSitio('monte', pedido)
    expect(api.reservar).toHaveBeenCalledWith({ modulo: 'ALQUILERES', recursoId: 'p1', fecha: '2026-12-10', fechaHasta: '2026-12-13', clave: 'k-1', cliente: { nombre: 'Ana Ríos', telefono: '0000 55-0101' }, datos: { huespedes: 2, canal: 'sitio' } })
    expect(res).toMatchObject({ ok: true, hecha: { codigo: 'HKA4NR', token: 'tok-1', pendiente: true, reserva: { unidadId: 'p1', entrada: '2026-12-10', salida: '2026-12-13', total: 270000, sena: 135000, huespedes: 2 } } })
  })

  it('una reserva que nace confirmada no queda pendiente', async () => {
    api.reservar.mockResolvedValue({ ...deLaApi, estado: 'CONFIRMADA' })
    expect(await reservarEnSitio('monte', pedido)).toMatchObject({ ok: true, hecha: { pendiente: false } })
  })

  it('si las noches se ocuparon (409), avisa con el mensaje de la API y marca que hay que elegir otras', async () => {
    api.reservar.mockRejectedValue(new ReservasApiError(409, 'Esas fechas se acaban de ocupar. Elegí otras.'))
    expect(await reservarEnSitio('monte', pedido)).toEqual({ ok: false, mensaje: 'Esas fechas se acaban de ocupar. Elegí otras.', ocupado: true })
  })

  it('otro rechazo de la API (estadía mínima, anticipación) se muestra tal cual, sin pedir otras fechas', async () => {
    api.reservar.mockRejectedValue(new ReservasApiError(400, 'La estadía mínima es de 2 noches.'))
    expect(await reservarEnSitio('monte', pedido)).toEqual({ ok: false, mensaje: 'La estadía mínima es de 2 noches.', ocupado: false })
  })

  it('sin conexión no tira: explica que se puede reintentar sin duplicar', async () => {
    api.reservar.mockRejectedValue(new TypeError('Failed to fetch'))
    const res = await reservarEnSitio('monte', pedido)
    expect(res).toMatchObject({ ok: false, ocupado: false })
    expect(res.ok === false && res.mensaje).toMatch(/no se duplica/)
  })
})

describe('el sitio de un negocio por hora', () => {
  const cancha = (id: string): Recurso => ({ id, modulo: 'ALQUILERES', tipo: 'CANCHA', nombre: `Cancha ${id}`, descripcion: null, cupo: 1, duracionMinutos: 60, pasoMinutos: 60, margenMinutos: null, maximoSeguidos: 3, precio: 40000, horario: null, datos: { foto: '', extras: [] }, orden: 0, activo: true })
  const turno = { unidadId: 'c1', fecha: '2026-12-05', inicio: 1260, duracionMin: 120, extras: ['luz'], nombre: 'Leo Paz', telefono: '0000 55-0102', email: '', notas: '', clave: 'k-9' }
  const deLaApi = { id: 'x9', recursoId: 'c1', codigo: 'Q7W8E9', estado: 'CONFIRMADA', origen: 'TIENDA', fecha: '2026-12-05', inicio: '2026-12-06T00:00:00.000Z', fin: '2026-12-06T02:00:00.000Z', inicioMinutos: 1260, finMinutos: 1380, creadaEn: '2026-11-30T15:00:00.000Z', precio: 85000, sena: 25500, pagado: 0, extras: [{ id: 'luz', nombre: 'Luz', precio: 5000 }], notas: null, clienteNombre: 'Leo Paz', clienteTelefono: '0000 55-0102', clienteEmail: null, clienteId: null, token: 'tok-9' }

  it('cargarSitio de un complejo no pide noches: los horarios se piden por cancha y día, cuando hacen falta', async () => {
    getStorefrontConfig.mockResolvedValue({ business: { name: 'Complejo', subdomain: 'complejo', subrubros: ['canchas'] }, appearance: null, contact: null, payment: null })
    api.config.mockResolvedValue(config({ confirmacion: 'AUTOMATICA', horario: { '6': [[540, 1440]] } }))
    api.recursos.mockResolvedValue([cancha('c1'), cancha('c2')])
    const c = await cargarSitio('complejo', '2026-11-30')
    expect(c.tipo).toBe('cancha')
    expect(c.negocio.unidades.map(u => u.id)).toEqual(['c1', 'c2'])
    expect(c.confirmaElNegocio).toBe(false)
    expect(api.noches).not.toHaveBeenCalled()
    expect(api.disponibilidad).not.toHaveBeenCalled()
  })

  it('horariosDelSitio pide la disponibilidad de esa cancha ese día y devuelve las franjas del servidor', async () => {
    api.disponibilidad.mockResolvedValue({ fecha: '2026-12-05', recursoId: 'c1', duracionMinutos: 60, cerrado: false, franjas: [{ inicioMinutos: 1200, finMinutos: 1260, libres: 0, cupo: 1 }, { inicioMinutos: 1260, finMinutos: 1320, libres: 1, cupo: 1, seguidas: 2 }] })
    expect(await horariosDelSitio('complejo', 'c1', '2026-12-05')).toEqual([{ inicio: 1200, fin: 1260, libre: false }, { inicio: 1260, fin: 1320, libre: true }])
    expect(api.disponibilidad).toHaveBeenCalledTimes(1)
    expect(api.disponibilidad).toHaveBeenCalledWith({ modulo: 'ALQUILERES', recursoId: 'c1', fecha: '2026-12-05' })
  })

  it('si la API no da los horarios, llega su mensaje', async () => {
    api.disponibilidad.mockRejectedValue(new ReservasApiError(403, 'Las reservas están en pausa.'))
    await expect(horariosDelSitio('complejo', 'c1', '2026-12-05')).rejects.toThrow('Las reservas están en pausa.')
  })

  it('reservarTurnoEnSitio manda el turno con su clave y devuelve la reserva con el día y el horario, su código y su token', async () => {
    api.reservar.mockResolvedValue(deLaApi)
    const res = await reservarTurnoEnSitio('complejo', turno)
    expect(api.reservar).toHaveBeenCalledWith({ modulo: 'ALQUILERES', recursoId: 'c1', fecha: '2026-12-05', inicioMinutos: 1260, duracionMinutos: 120, extras: ['luz'], clave: 'k-9', cliente: { nombre: 'Leo Paz', telefono: '0000 55-0102' }, datos: { canal: 'sitio' } })
    expect(res).toMatchObject({ ok: true, hecha: { codigo: 'Q7W8E9', token: 'tok-9', pendiente: false, reserva: { unidadId: 'c1', fecha: '2026-12-05', inicio: 1260, fin: 1380, extras: ['luz'], total: 85000, sena: 25500 } } })
    expect(res.ok && res.hecha.reserva).not.toHaveProperty('entrada')
  })

  it('con confirmación manual el turno queda pendiente', async () => {
    api.reservar.mockResolvedValue({ ...deLaApi, estado: 'PENDIENTE' })
    expect(await reservarTurnoEnSitio('complejo', turno)).toMatchObject({ ok: true, hecha: { pendiente: true } })
  })

  it('si el horario se ocupó (409), avisa con el mensaje de la API y marca que hay que elegir otro', async () => {
    api.reservar.mockRejectedValue(new ReservasApiError(409, 'Ese horario se acaba de ocupar. Elegí otro.'))
    expect(await reservarTurnoEnSitio('complejo', turno)).toEqual({ ok: false, mensaje: 'Ese horario se acaba de ocupar. Elegí otro.', ocupado: true })
  })

  it('si el servidor rechaza el turno (ya pasó, falta anticipación), lo dice y no es un problema de conexión', async () => {
    api.reservar.mockRejectedValue(new ReservasApiError(400, 'Ese horario ya pasó.'))
    const res = await reservarTurnoEnSitio('complejo', turno)
    expect(res).toEqual({ ok: false, mensaje: 'Ese horario ya pasó.', ocupado: false })
  })

  it('sin conexión no tira: explica que se puede reintentar sin duplicar', async () => {
    api.reservar.mockRejectedValue(new TypeError('Failed to fetch'))
    const res = await reservarTurnoEnSitio('complejo', turno)
    expect(res).toMatchObject({ ok: false, ocupado: false, sinConexion: true })
    expect(res.ok === false && res.mensaje).toMatch(/no se duplica/)
  })
})
