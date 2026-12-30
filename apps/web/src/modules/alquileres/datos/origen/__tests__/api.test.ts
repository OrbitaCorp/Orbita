import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Config, Paginado, Recurso, Reserva } from '@/lib/reservasApi/tipos'

const panel = vi.hoisted(() => ({
  config: vi.fn(), recursos: vi.fn(), servicios: vi.fn(), bloqueos: vi.fn(), agenda: vi.fn(),
  crearRecurso: vi.fn(), editarRecurso: vi.fn(), borrarRecurso: vi.fn(), guardarConfig: vi.fn(),
  crear: vi.fn(), pago: vi.fn(), confirmar: vi.fn(), completar: vi.fn(), cancelar: vi.fn(),
  crearBloqueo: vi.fn(), borrarBloqueo: vi.fn(),
  calendarios: vi.fn(), conectarCalendario: vi.fn(), desconectarCalendario: vi.fn(), sincronizarCalendario: vi.fn(),
}))
const panelGetBusiness = vi.hoisted(() => vi.fn())
const alquileresPanel = vi.hoisted(() => ({ ingresos: vi.fn(), registros: vi.fn(), crearRegistro: vi.fn(), cambiarRegistro: vi.fn(), borrarRegistro: vi.fn(), crearSerie: vi.fn(), terminarSerie: vi.fn(), vistaPreviaDeAirbnb: vi.fn(), importarDeAirbnb: vi.fn(), borrarLoDeAirbnb: vi.fn(), borrarAvisoDeAirbnb: vi.fn() }))
vi.mock('@/lib/reservasApi/cliente', () => ({ panel }))
vi.mock('../alquileresApi', () => ({ alquileresPanel }))
vi.mock('@/lib/api', () => ({ panelGetBusiness }))

import { DIAS_POR_PEDIDO, armarCarga, canchasDesfasadas, cargarApi, conReservas, crearRecargador, type Crudo, escriturasDe, gananciasDe, hayQueRefrescar, modoDeRecarga, origenApi, reservasEntre, traerCrudo, tramosDeFechas } from '../api'
import { HechoConAviso } from '../aviso'
import type { Bloqueo, Propiedad, Reserva as ReservaPanel } from '../../index'

/** Un negocio de estadía ya cargado, con una cabaña y una reserva pendiente, y las escrituras sobre él. */
async function conCabana() {
  panel.recursos.mockResolvedValue([recurso({ id: 'p1', tipo: 'ALOJAMIENTO', nombre: 'Arrayán', precio: 85000, duracionMinutos: null, datos: { checkIn: 840, checkOut: 600, nochesMinimas: 2, tarifa: { limpieza: 15000, finDeSemanaPct: 20 } } })])
  const base = { recursoId: 'p1', fecha: '2026-12-04', inicio: '2026-12-04T17:00:00.000Z', fin: '2026-12-07T13:00:00.000Z', inicioMinutos: 840, finMinutos: 600, clienteNombre: 'Ana', clienteTelefono: '1', clienteEmail: null, clienteId: null, extras: null, creadaEn: '2026-11-20T00:00:00.000Z', notas: null }
  panel.agenda.mockResolvedValue({ data: [{ ...base, id: 'x1', estado: 'PENDIENTE', precio: 255000, sena: 76500, pagado: 0 }], total: 1, page: 1, limit: 100 })
  const datos = await cargarApi('2026-11-23')
  const recargar = vi.fn().mockResolvedValue(undefined)
  return { datos, recargar, e: escriturasDe(datos, recargar) }
}

const recurso = (r: Partial<Recurso>): Recurso => ({
  id: 'r', modulo: 'ALQUILERES', tipo: 'CANCHA', nombre: 'X', descripcion: null, cupo: 1, duracionMinutos: 60, pasoMinutos: 60,
  margenMinutos: null, maximoSeguidos: 1, precio: 1000, horario: null, datos: null, orden: 0, activo: true, ...r,
})
const config = { modulo: 'ALQUILERES', activo: true, confirmacion: 'AUTOMATICA', retencionMinutos: 15, anticipacionMinimaMinutos: 0, anticipacionMaximaDias: 180, cancelacionHastaHoras: 48, reprogramacionHastaHoras: 48, reprogramacionesMaximas: 1, senaPorcentaje: 30, senaReembolsable: true, maximoActivasPorCliente: 0, listaDeEspera: false, margenMinutos: 0, horario: {} } satisfies Config
const pagina = (n: number, total: number): Paginado<Reserva> => ({ data: Array.from({ length: n }, (_, i) => ({ id: `r${i}` }) as Reserva), total, page: 1, limit: 100 })

beforeEach(() => {
  vi.resetAllMocks()
  panelGetBusiness.mockResolvedValue({ id: 'b', name: 'Cabañas', subdomain: 'cabanas', description: null, industry: 'alquileres', subrubros: ['cabana'] })
  panel.config.mockResolvedValue(config)
  panel.recursos.mockResolvedValue([])
  panel.servicios.mockResolvedValue([])
  panel.bloqueos.mockResolvedValue([])
  panel.agenda.mockResolvedValue(pagina(0, 0))
  panel.calendarios.mockResolvedValue([])
  alquileresPanel.registros.mockResolvedValue([])
  alquileresPanel.ingresos.mockResolvedValue({ filas: [], resumen: { estadias: 0, ultimaImportacion: null, hasta: null } })
})

describe('tramosDeFechas', () => {
  it('parte el rango en tramos de hasta 90 días que lo cubren entero', () => {
    const t = tramosDeFechas('2026-01-01', '2026-07-01')
    expect(t).toHaveLength(3)
    expect(t[0]).toEqual(['2026-01-01', '2026-03-31'])
    expect(t[t.length - 1][1]).toBe('2026-07-01')
    expect(DIAS_POR_PEDIDO).toBe(90)
  })
})

describe('lo que trae el panel', () => {
  it('llega tan lejos como lo que vende el sitio: 365 días, en reservas y en bloqueos', async () => {
    await cargarApi('2026-01-01')
    expect(panel.bloqueos).toHaveBeenCalledWith('ALQUILERES', expect.any(String), '2027-01-01')
    expect(panel.agenda.mock.calls.at(-1)?.[0]).toMatchObject({ hasta: '2027-01-01' })
  })
})

describe('reservasEntre', () => {
  it('trae todas las páginas de un tramo', async () => {
    panel.agenda.mockResolvedValueOnce(pagina(500, 630)).mockResolvedValueOnce(pagina(130, 630))
    const rs = await reservasEntre('2026-11-01', '2026-11-30')
    expect(rs).toHaveLength(630)
    // De a 500, el máximo que acepta la API: un complejo con historial son pocos pedidos por carga.
    expect(panel.agenda).toHaveBeenNthCalledWith(2, expect.objectContaining({ modulo: 'ALQUILERES', page: 2, limit: 500 }))
  })
  it('pide los tramos de a cuatro y los devuelve en orden', async () => {
    let ahora = 0, tope = 0
    panel.agenda.mockImplementation(async (q: { desde: string }) => {
      tope = Math.max(tope, ++ahora)
      // Los primeros tardan más: aunque lleguen después, van primero.
      await new Promise(r => setTimeout(r, q.desde < '2026-06' ? 12 : 1))
      ahora--
      return { data: [{ id: q.desde }], total: 1 }
    })
    const rs = await reservasEntre('2026-01-01', '2027-06-30')
    expect(tope).toBe(4)
    expect(rs.map(r => r.id)).toEqual([...rs.map(r => r.id)].sort())
    expect(rs.length).toBe(panel.agenda.mock.calls.length)
  })
  it('un tramo con menos de una página es un solo pedido', async () => {
    panel.agenda.mockResolvedValue(pagina(120, 120))
    await reservasEntre('2026-11-01', '2026-11-30')
    expect(panel.agenda).toHaveBeenCalledTimes(1)
  })
})

describe('volver a traer el panel sin pedir de nuevo las reservas', () => {
  it('con las reservas que ya tenía, cargarApi no le pide la agenda a la API y trae lo demás', async () => {
    const { datos } = await conCabana()
    panel.agenda.mockClear()
    panel.config.mockClear()
    const otra = await cargarApi('2026-11-23', datos.reservasApi)
    expect(panel.agenda).not.toHaveBeenCalled()
    expect(panel.config).toHaveBeenCalledTimes(1)
    expect(otra.reservas).toEqual(datos.reservas)
    expect(otra.clientes).toEqual(datos.clientes)
  })

  it('guardar la configuración, lo que se alquila o un bloqueo no vuelve a pedir las reservas; reservar o cambiar una reserva, sí', async () => {
    const { datos, e, recargar } = await conCabana()
    await e.configurar('estadia', { senaPct: 50 })
    expect(recargar).toHaveBeenLastCalledWith({ sinReservas: true })
    await e.configurar('estadia', { propiedades: [{ ...datos.negocio.propiedades[0], nombre: 'Otra' }] })
    expect(recargar).toHaveBeenLastCalledWith({ sinReservas: true })
    await e.agregarBloqueo('estadia', { id: 'l', unidadId: 'p1', desde: '2026-12-20', hasta: '2026-12-23', motivo: 'Uso propio', origen: 'dueno' })
    expect(recargar).toHaveBeenLastCalledWith({ sinReservas: true })
    await e.quitarBloqueo('estadia', 'abc')
    expect(recargar).toHaveBeenLastCalledWith({ sinReservas: true })

    // Si la API no devuelve la reserva (no debería), se trae todo de nuevo.
    await e.cambiarReserva('x1', { estado: 'cancelada' })
    expect(recargar).toHaveBeenLastCalledWith()
  })
})

describe('tocar una reserva no vuelve a pedir el panel: se usa la que devolvió la API', () => {
  const r = (id: string, o: Record<string, unknown> = {}) => ({ id, estado: 'CONFIRMADA', ...o }) as unknown as Reserva

  it('conReservas: reemplaza la que cambió por su id y suma la nueva al final, sin tocar las demás', () => {
    const antes = [r('a'), r('b', { estado: 'PENDIENTE' }), r('c')]
    const despues = conReservas(antes, [r('b'), r('nueva')])
    expect(despues.map(x => x.id)).toEqual(['a', 'b', 'c', 'nueva'])
    expect(despues[1].estado).toBe('CONFIRMADA')
    expect(antes[1].estado).toBe('PENDIENTE')
    expect(conReservas(antes, [])).toEqual(antes)
  })

  it('con lo que ya trajo, el panel se vuelve a armar sin ningún pedido', async () => {
    panel.recursos.mockResolvedValue([recurso({ id: 'c1', tipo: 'CANCHA', nombre: 'Cancha 1', precio: 40000 })])
    panelGetBusiness.mockResolvedValue({ id: 'b', name: 'Complejo', subdomain: 'complejo', description: null, industry: 'alquileres', subrubros: ['canchas'] })
    const crudo = await traerCrudo('2026-11-23')
    vi.clearAllMocks()
    const nueva = { id: 'n1', recursoId: 'c1', codigo: 'ABC123', estado: 'CONFIRMADA', origen: 'PANEL', fecha: '2026-12-05', inicio: '2026-12-06T00:00:00.000Z', fin: '2026-12-06T02:00:00.000Z', inicioMinutos: 1260, finMinutos: 1380, clienteId: null, clienteNombre: 'Leo Paz', clienteTelefono: '1', clienteEmail: null, extras: null, precio: 80000, sena: 24000, pagado: 0, notas: null, notaInterna: null, servicioId: null, creadaEn: '2026-11-23T15:00:00.000Z' } as unknown as Reserva
    const carga = armarCarga({ ...crudo, reservasApi: conReservas(crudo.reservasApi, [nueva]) })
    expect(carga.reservas.map(x => x.id)).toEqual(['n1'])
    expect(carga.reservas[0]).toMatchObject({ unidadId: 'c1', fecha: '2026-12-05', inicio: 1260, fin: 1380, total: 80000 })
    expect(carga.clientes.map(c => c.nombre)).toEqual(['Leo Paz'])
    for (const pedido of [panel.agenda, panel.config, panel.recursos, panel.bloqueos, panelGetBusiness]) expect(pedido).not.toHaveBeenCalled()
  })

  it('modoDeRecarga: qué se vuelve a pedir después de cada escritura', () => {
    const FRESCO = 30_000
    // Sin nada que decir (importar ganancias, sincronizar con Airbnb): todo.
    expect(modoDeRecarga(undefined, 'cancha', FRESCO)).toBe('completa')
    // La config, lo que se alquila, un bloqueo: todo menos las reservas.
    expect(modoDeRecarga({ sinReservas: true }, 'cancha', FRESCO)).toBe('sin-reservas')
    // Una reserva, por hora: nada, se usa la que devolvió la API.
    expect(modoDeRecarga({ reservas: [r('a')] }, 'cancha', FRESCO)).toBe('local')
    // Una reserva de un alojamiento: lo demás sí se pide (los cruces con Airbnb dependen de las reservas).
    expect(modoDeRecarga({ reservas: [r('a')] }, 'estadia', FRESCO)).toBe('sin-reservas')
    // Si la última carga completa es de hace rato, todo: así entra lo que se reservó por otro lado.
    expect(modoDeRecarga({ reservas: [r('a')] }, 'cancha', 121_000)).toBe('completa')
    expect(modoDeRecarga({ sinReservas: true }, 'estadia', 121_000)).toBe('completa')
    // Todavía no hay nada traído (no debería pasar): todo.
    expect(modoDeRecarga({ reservas: [r('a')] }, null, FRESCO)).toBe('completa')
  })

  it('hayQueRefrescar: al volver a la pestaña, solo con el panel cargado y más de dos minutos desde la última carga completa', () => {
    expect(hayQueRefrescar(true, 121_000, true)).toBe(true)
    expect(hayQueRefrescar(true, 60_000, true)).toBe(false)
    // La pestaña sigue escondida: no se pide nada.
    expect(hayQueRefrescar(false, 500_000, true)).toBe(false)
    // Todavía no cargó (o falló la carga): de eso se ocupa "Reintentar".
    expect(hayQueRefrescar(true, 500_000, false)).toBe(false)
  })

  it('agendar un turno pasa la reserva que devolvió la API (la del pago, si se anotó la seña)', async () => {
    const { e, recargar } = await conCanchas()
    const turno: ReservaPanel = { id: 'n1', unidadId: 'c1', clienteId: 'k', estado: 'confirmada', creada: '2026-11-23', fecha: '2026-12-05', inicio: 1260, fin: 1380, extras: [], total: 80000, sena: 24000, senaPagada: false, saldoPagado: false }
    panel.crear.mockResolvedValue({ id: 'nueva', sena: 24000, pagado: 0 })
    await e.reservar('cancha', turno, { id: 'k', nombre: 'Leo', telefono: '' })
    expect(recargar).toHaveBeenLastCalledWith({ reservas: [{ id: 'nueva', sena: 24000, pagado: 0 }] })

    panel.pago.mockResolvedValue({ id: 'nueva', sena: 24000, pagado: 24000 })
    await e.reservar('cancha', { ...turno, senaPagada: true }, { id: 'k', nombre: 'Leo', telefono: '' })
    expect(recargar).toHaveBeenLastCalledWith({ reservas: [{ id: 'nueva', sena: 24000, pagado: 24000 }] })
  })

  it('registrar la seña pasa la reserva como quedó después del último paso', async () => {
    const { e, recargar } = await conCabana()
    panel.pago.mockResolvedValue({ id: 'x1', estado: 'PENDIENTE', pagado: 76500 })
    panel.confirmar.mockResolvedValue({ id: 'x1', estado: 'CONFIRMADA', pagado: 76500 })
    await e.cambiarReserva('x1', { estado: 'confirmada', senaPagada: true })
    expect(recargar).toHaveBeenLastCalledWith({ reservas: [{ id: 'x1', estado: 'CONFIRMADA', pagado: 76500 }] })
  })

  it('cancelar conserva la seña en pesos (la API devuelve ahí qué pasó con ella) y suma a quien pasó de la lista de espera', async () => {
    const { datos, e, recargar } = await conCabana()
    panel.cancelar.mockResolvedValue({ id: 'x1', estado: 'CANCELADA', sena: 'PERDIDA', promovida: { id: 'x2', estado: 'CONFIRMADA' } })
    await e.cambiarReserva('x1', { estado: 'cancelada' })
    const [{ reservas }] = recargar.mock.calls.at(-1) as [{ reservas: Reserva[] }]
    expect(reservas).toHaveLength(2)
    expect(reservas[0]).toMatchObject({ id: 'x1', estado: 'CANCELADA', sena: 76500, recursoId: datos.reservasApi[0].recursoId })
    expect(reservas[0]).not.toHaveProperty('promovida')
    expect(reservas[1]).toEqual({ id: 'x2', estado: 'CONFIRMADA' })
  })
})

describe('cargarApi', () => {
  it('sin config de Alquileres avisa que el negocio no lo tiene configurado', async () => {
    panel.config.mockResolvedValue(null)
    await expect(cargarApi('2026-11-18')).rejects.toThrow('Este negocio todavía no tiene Alquileres configurado.')
  })

  it('el modo sale del rubro y solo entran los recursos de ese modo', async () => {
    panel.recursos.mockResolvedValue([recurso({ id: 'p1', tipo: 'ALOJAMIENTO' }), recurso({ id: 'c1', tipo: 'CANCHA' })])
    const d = await cargarApi('2026-11-18')
    expect(d.tipo).toBe('estadia')
    expect(d.negocio.propiedades.map(p => p.id)).toEqual(['p1'])
    expect(d.negocio.unidades).toEqual([])
    expect(d.negocio.nombre).toBe('Cabañas')
    expect(d.negocio.slug).toBe('cabanas')
    expect(panel.config).toHaveBeenCalledWith('ALQUILERES')
  })

  it('no muestra las reservas vencidas', async () => {
    panel.recursos.mockResolvedValue([recurso({ id: 'c1' })])
    panelGetBusiness.mockResolvedValue({ id: 'b', name: 'Complejo', subdomain: 'complejo', description: null, industry: 'alquileres', subrubros: ['canchas'] })
    const base = { recursoId: 'c1', fecha: '2026-11-18', inicio: '2026-11-18T20:00:00.000Z', fin: '2026-11-18T21:00:00.000Z', inicioMinutos: 1020, finMinutos: 1080, clienteNombre: 'A', clienteTelefono: '1', clienteEmail: null, clienteId: null, extras: null, precio: 1, sena: 0, pagado: 0, creadaEn: '2026-11-01T00:00:00.000Z', notas: null }
    panel.agenda.mockResolvedValueOnce({ data: [{ ...base, id: 'ok', estado: 'CONFIRMADA' }, { ...base, id: 'no', estado: 'VENCIDA' }], total: 2, page: 1, limit: 100 })
    const d = await cargarApi('2026-11-18')
    expect(d.reservas.map(r => r.id)).toEqual(['ok'])
    expect(d.clientes).toHaveLength(1)
  })
})

describe('cargarApi con recursos desactivados', () => {
  it('pide también los inactivos, conserva sus reservas y solo lista los activos', async () => {
    panelGetBusiness.mockResolvedValue({ id: 'b', name: 'Complejo', subdomain: 'complejo', description: null, industry: 'alquileres', subrubros: ['canchas'] })
    panel.recursos.mockResolvedValue([recurso({ id: 'c1' }), recurso({ id: 'c2', activo: false })])
    const base = { fecha: '2026-11-18', inicio: '2026-11-18T20:00:00.000Z', fin: '2026-11-18T21:00:00.000Z', inicioMinutos: 1020, finMinutos: 1080, clienteNombre: 'A', clienteTelefono: '1', clienteEmail: null, clienteId: null, extras: null, precio: 1, sena: 0, pagado: 0, creadaEn: '2026-11-01T00:00:00.000Z', notas: null, estado: 'COMPLETADA' }
    panel.agenda.mockResolvedValueOnce({ data: [{ ...base, id: 'a', recursoId: 'c1' }, { ...base, id: 'b', recursoId: 'c2' }], total: 2, page: 1, limit: 100 })
    const d = await cargarApi('2026-11-18')
    expect(panel.recursos).toHaveBeenCalledWith('ALQUILERES', true)
    expect(d.negocio.unidades.map(u => u.id)).toEqual(['c1'])
    expect(d.reservas.map(r => r.id).sort()).toEqual(['a', 'b'])
  })
})

describe('lo que el panel real escribe en la API (estadía)', () => {
  it('lee la tarifa completa de la propiedad: el servidor cobra con la misma cuenta', async () => {
    const { datos } = await conCabana()
    expect(datos.negocio.propiedades[0].tarifa).toEqual({ precioNoche: 85000, temporadas: [], finDeSemanaPct: 20, limpieza: 15000, minNoches: 2 })
  })

  it('guardar las propiedades crea las nuevas, edita las que cambiaron, borra las que se quitaron y recarga', async () => {
    const { datos, recargar, e } = await conCabana()
    const p1 = datos.negocio.propiedades[0]
    const nueva: Propiedad = { ...p1, id: 'c-local', nombre: 'Lapacho' }
    await e.configurar('estadia', { propiedades: [{ ...p1, nombre: 'Arrayán II' }, nueva] })
    expect(panel.editarRecurso).toHaveBeenCalledWith('p1', expect.objectContaining({ nombre: 'Arrayán II', tipo: 'ALOJAMIENTO', orden: 0 }))
    expect(panel.crearRecurso).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Lapacho', orden: 1 }))
    expect(panel.borrarRecurso).not.toHaveBeenCalled()
    expect(recargar).toHaveBeenCalledTimes(1)

    await e.configurar('estadia', { propiedades: [] })
    expect(panel.borrarRecurso).toHaveBeenCalledWith('p1')
  })

  it('guardar la seña o el plazo de cancelación va a la config', async () => {
    const { e } = await conCabana()
    await e.configurar('estadia', { senaPct: 50 })
    expect(panel.guardarConfig).toHaveBeenCalledWith({ modulo: 'ALQUILERES', senaPorcentaje: 50 })
  })

  it('lo que la API todavía no guarda falla con un mensaje, en vez de decir "guardado"', async () => {
    const { e, recargar } = await conCabana()
    await expect(Promise.resolve().then(() => e.configurar('estadia', { mensajes: [] }))).rejects.toThrow(/todavía no se guarda/)
    expect(recargar).not.toHaveBeenCalled()
  })

  it('una reserva a mano se crea en la API; si ya pagó la seña, se anota el pago', async () => {
    const { e, recargar } = await conCabana()
    panel.crear.mockResolvedValue({ id: 'nueva', sena: 76500 })
    const r: ReservaPanel = { id: 'n1', unidadId: 'p1', clienteId: 'k', estado: 'confirmada', creada: '2026-11-23', entrada: '2026-12-10', salida: '2026-12-13', extras: [], total: 255000, sena: 76500, senaPagada: true, saldoPagado: false }
    await e.reservar('estadia', r, { id: 'k', nombre: 'Leo Paz', telefono: '3757 55-0102' })
    expect(panel.crear).toHaveBeenCalledWith(expect.objectContaining({ recursoId: 'p1', fecha: '2026-12-10', fechaHasta: '2026-12-13', estado: 'CONFIRMADA', cliente: { nombre: 'Leo Paz', telefono: '3757 55-0102' } }))
    expect(panel.pago).toHaveBeenCalledWith('nueva', { monto: 76500, metodo: 'OTRO' })
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('registrar la seña anota el pago y confirma; cancelar cancela', async () => {
    const { e } = await conCabana()
    await e.cambiarReserva('x1', { estado: 'confirmada', senaPagada: true })
    expect(panel.pago).toHaveBeenCalledWith('x1', { monto: 76500, metodo: 'OTRO' })
    expect(panel.confirmar).toHaveBeenCalledWith('x1')
    await e.cambiarReserva('x1', { estado: 'cancelada' })
    expect(panel.cancelar).toHaveBeenCalledWith('x1', {})
  })

  it('al cancelar una cobrada, lo que elige el dueño sobre la seña llega a la API', async () => {
    const { e } = await conCabana()
    await e.cambiarReserva('x1', { estado: 'cancelada', mantenerSena: true })
    expect(panel.cancelar).toHaveBeenLastCalledWith('x1', { mantenerSena: true })
    await e.cambiarReserva('x1', { estado: 'cancelada', mantenerSena: false })
    expect(panel.cancelar).toHaveBeenLastCalledWith('x1', { mantenerSena: false })
  })

  it('bloquear y quitar un bloqueo', async () => {
    const { e } = await conCabana()
    const b: Bloqueo = { id: 'local', unidadId: 'p1', desde: '2026-12-20', hasta: '2026-12-23', motivo: 'Uso propio', origen: 'dueno' }
    await e.agregarBloqueo('estadia', b)
    expect(panel.crearBloqueo).toHaveBeenCalledWith({ modulo: 'ALQUILERES', recursoId: 'p1', fechaDesde: '2026-12-20', minutoDesde: 840, fechaHasta: '2026-12-23', minutoHasta: 600, motivo: 'Uso propio' })
    await e.quitarBloqueo('estadia', 'abc:p1')
    expect(panel.borrarBloqueo).toHaveBeenCalledWith('abc')
  })
})

/** Un complejo ya cargado, con dos canchas (turnos de una hora, hasta tres seguidos), y las escrituras sobre él. */
async function conCanchas(o: { recursos?: Recurso[]; datos?: Record<string, unknown> | null; subrubro?: string } = {}) {
  panelGetBusiness.mockResolvedValue({ id: 'b', name: 'Complejo', subdomain: 'complejo', description: null, industry: 'alquileres', subrubros: [o.subrubro ?? 'canchas'] })
  panel.config.mockResolvedValue({ ...config, horario: { '1': [[540, 1440]] }, datos: o.datos ?? null })
  panel.recursos.mockResolvedValue(o.recursos ?? [unaCancha('c1', 0), unaCancha('c2', 1)])
  const datos = await cargarApi('2026-11-23')
  const recargar = vi.fn().mockResolvedValue(undefined)
  return { datos, recargar, e: escriturasDe(datos, recargar) }
}
const unaCancha = (id: string, orden: number): Recurso => recurso({ id, tipo: 'CANCHA', nombre: `Cancha ${orden + 1}`, descripcion: 'Fútbol 5', precio: 40000, duracionMinutos: 60, pasoMinutos: 60, maximoSeguidos: 3, datos: { foto: '', extras: [] }, orden })
const LUZ = { id: 'luz', nombre: 'Luz', precio: 3000 }
const nuevaCancha = (id: string, nombre: string) => ({ id, nombre, detalle: '', tarifaHora: 40000, foto: '' })
/** Lo que una promesa rechaza, sin tirar. */
const rechazo = (accion: () => unknown) => Promise.resolve().then(accion).then(() => null, (x: unknown) => x)

describe('lo que el panel real escribe en la API (canchas)', () => {
  it('guardar las canchas crea las nuevas, edita las que cambiaron y borra las quitadas, con el turno del negocio', async () => {
    const { datos, recargar, e } = await conCanchas()
    const [c1] = datos.negocio.unidades
    await e.configurar('cancha', { unidades: [{ ...c1, tarifaHora: 50000 }, nuevaCancha('u-local', 'Cancha 3')] })
    expect(panel.editarRecurso).toHaveBeenCalledTimes(1)
    expect(panel.editarRecurso).toHaveBeenCalledWith('c1', expect.objectContaining({ tipo: 'CANCHA', precio: 50000, duracionMinutos: 60, pasoMinutos: 60, maximoSeguidos: 3, orden: 0 }))
    expect(panel.crearRecurso).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'CANCHA', nombre: 'Cancha 3', precio: 40000, orden: 1, datos: { foto: '', extras: [] } }))
    expect(panel.borrarRecurso).toHaveBeenCalledWith('c2')
    expect(panel.guardarConfig).not.toHaveBeenCalled()
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('cambiar el largo del turno lo guarda en la config y reescribe todas las canchas con el precio del turno nuevo', async () => {
    const { recargar, e } = await conCanchas()
    await e.configurar('cancha', { cancelaHastaHoras: 48, duracionMin: 90, pasoMin: 90, maxFranjas: 3 })
    expect(panel.guardarConfig).toHaveBeenCalledWith(expect.objectContaining({ datos: { alquileres: { turno: { duracionMin: 90, pasoMin: 90, maxFranjas: 3 } } } }))
    expect(panel.editarRecurso).toHaveBeenCalledTimes(2)
    for (const id of ['c1', 'c2']) expect(panel.editarRecurso).toHaveBeenCalledWith(id, expect.objectContaining({ duracionMinutos: 90, pasoMinutos: 90, maximoSeguidos: 3, precio: 60000 }))
    // Primero la config (donde vive la verdad), después las canchas.
    expect(panel.guardarConfig.mock.invocationCallOrder[0]).toBeLessThan(panel.editarRecurso.mock.invocationCallOrder[0])
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('guardar las reglas sin tocar el turno no reescribe las canchas', async () => {
    const { e } = await conCanchas()
    await e.configurar('cancha', { cancelaHastaHoras: 24, duracionMin: 60, pasoMin: 60, maxFranjas: 3 })
    expect(panel.guardarConfig).toHaveBeenCalledWith({ modulo: 'ALQUILERES', cancelacionHastaHoras: 24, reprogramacionHastaHoras: 24 })
    expect(panel.editarRecurso).not.toHaveBeenCalled()
  })

  it('guardar los extras los deja en la config y en cada cancha', async () => {
    const { e } = await conCanchas()
    await e.configurar('cancha', { extras: [LUZ] })
    expect(panel.guardarConfig).toHaveBeenCalledWith({ modulo: 'ALQUILERES', datos: { alquileres: { extras: [LUZ] } } })
    expect(panel.editarRecurso).toHaveBeenCalledTimes(2)
    for (const id of ['c1', 'c2']) expect(panel.editarRecurso).toHaveBeenCalledWith(id, expect.objectContaining({ datos: { foto: '', extras: [LUZ] }, precio: 40000 }))
  })

  it('una cancha nueva nace con el turno y los extras del negocio, que salen de la config', async () => {
    const alDia = (id: string, orden: number) => ({ ...unaCancha(id, orden), duracionMinutos: 90, pasoMinutos: 30, maximoSeguidos: 2, precio: 60000, datos: { foto: '', extras: [LUZ] } })
    const { datos, e } = await conCanchas({ datos: { alquileres: { turno: { duracionMin: 90, pasoMin: 30, maxFranjas: 2 }, extras: [LUZ] } }, recursos: [alDia('c1', 0), alDia('c2', 1)] })
    await e.configurar('cancha', { unidades: [...datos.negocio.unidades, nuevaCancha('u-local', 'Pádel 1')] })
    expect(panel.crearRecurso).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Pádel 1', duracionMinutos: 90, pasoMinutos: 30, maximoSeguidos: 2, precio: 60000, datos: { foto: '', extras: [LUZ] } }))
    expect(panel.editarRecurso).not.toHaveBeenCalled()
  })

  it('guardar el horario (y la dirección) va a la config y no toca las canchas', async () => {
    const { recargar, e } = await conCanchas()
    await e.configurar('cancha', { apertura: { dias: [0], desde: 600, hasta: 1320 }, direccion: 'Av. Brasil 120' })
    expect(panel.guardarConfig).toHaveBeenCalledWith({ modulo: 'ALQUILERES', horario: { '1': [[600, 1320]] }, datos: { publico: { direccion: 'Av. Brasil 120' } } })
    expect(panel.editarRecurso).not.toHaveBeenCalled()
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('sin ninguna cancha, guardar las reglas igual queda en la config', async () => {
    const { recargar, e } = await conCanchas({ recursos: [] })
    await e.configurar('cancha', { cancelaHastaHoras: 48, duracionMin: 90, pasoMin: 90, maxFranjas: 1 })
    expect(panel.guardarConfig).toHaveBeenCalledWith(expect.objectContaining({ datos: { alquileres: { turno: { duracionMin: 90, pasoMin: 90, maxFranjas: 1 } } } }))
    expect(panel.crearRecurso).not.toHaveBeenCalled()
    expect(panel.editarRecurso).not.toHaveBeenCalled()
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('guardar la seña y si se devuelve va a la config, como en la estadía', async () => {
    const { e } = await conCanchas()
    await e.configurar('cancha', { senaPct: 50 })
    expect(panel.guardarConfig).toHaveBeenCalledWith({ modulo: 'ALQUILERES', senaPorcentaje: 50 })
    expect(panel.editarRecurso).not.toHaveBeenCalled()
  })

  it('lo que el panel real no guarda (precios por horario, mensajes) falla con un mensaje', async () => {
    const { e, recargar } = await conCanchas()
    expect(await rechazo(() => e.configurar('cancha', { reglasPrecio: [] }))).toMatchObject({ message: 'Esto todavía no se guarda en el panel.' })
    expect(recargar).not.toHaveBeenCalled()
  })

  const turno = (o: Partial<ReservaPanel> = {}): ReservaPanel => ({ id: 'n1', unidadId: 'c1', clienteId: 'k', estado: 'confirmada', creada: '2026-11-23', fecha: '2026-12-05', inicio: 1260, fin: 1380, extras: ['luz'], total: 83000, sena: 24900, senaPagada: true, saldoPagado: false, ...o })
  const LEO = { id: 'k', nombre: 'Leo Paz', telefono: '0000 55-0102' }

  it('un turno a mano se crea en la API con la duración total; si ya pagó la seña, se anota la que calculó el servidor', async () => {
    const { e, recargar } = await conCanchas()
    panel.crear.mockResolvedValue({ id: 'nueva', sena: 24890 })
    await e.reservar('cancha', turno(), LEO)
    expect(panel.crear).toHaveBeenCalledWith({ modulo: 'ALQUILERES', recursoId: 'c1', fecha: '2026-12-05', inicioMinutos: 1260, duracionMinutos: 120, extras: ['luz'], cliente: { nombre: 'Leo Paz', telefono: '0000 55-0102' }, estado: 'CONFIRMADA' })
    expect(panel.pago).toHaveBeenCalledWith('nueva', { monto: 24890, metodo: 'OTRO' })
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('si el horario se acaba de ocupar (409), llega el mensaje de la API y no se recarga', async () => {
    const { e, recargar } = await conCanchas()
    panel.crear.mockRejectedValue(new Error('Ese horario se acaba de ocupar. Elegí otro.'))
    const error = await rechazo(() => e.reservar('cancha', turno(), LEO))
    expect(error).not.toBeInstanceOf(HechoConAviso)
    expect((error as Error).message).toBe('Ese horario se acaba de ocupar. Elegí otro.')
    expect(recargar).not.toHaveBeenCalled()
  })

  it('si la reserva se creó pero el pago de la seña falló, recarga y avisa: volver a agendar la duplicaría', async () => {
    const { e, recargar } = await conCanchas()
    panel.crear.mockResolvedValue({ id: 'nueva', sena: 24890 })
    panel.pago.mockRejectedValue(new Error('No se pudo registrar el pago.'))
    const error = await rechazo(() => e.reservar('cancha', turno(), LEO))
    expect(error).toBeInstanceOf(HechoConAviso)
    expect((error as HechoConAviso).titulo).toBe('Se guardó una parte')
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  const lluvia = (unidadId: string): Bloqueo => ({ id: `local-${unidadId}`, unidadId, desde: '2026-12-05', hasta: '2026-12-06', motivo: 'Lluvia', origen: 'dueno' })

  it('bloquear un día manda el día entero', async () => {
    const { e } = await conCanchas()
    await e.agregarBloqueo('cancha', lluvia('c1'))
    expect(panel.crearBloqueo).toHaveBeenCalledWith({ modulo: 'ALQUILERES', recursoId: 'c1', fechaDesde: '2026-12-05', motivo: 'Lluvia' })
  })

  it('bloquear todas las canchas de una: un pedido por cancha y una sola recarga', async () => {
    const { e, recargar } = await conCanchas()
    await e.agregarBloqueos!('cancha', [lluvia('c1'), lluvia('c2')])
    expect(panel.crearBloqueo).toHaveBeenCalledTimes(2)
    expect(panel.crearBloqueo).toHaveBeenCalledWith({ modulo: 'ALQUILERES', recursoId: 'c2', fechaDesde: '2026-12-05', motivo: 'Lluvia' })
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('quitar varios bloqueos de una: no repite el mismo id de la API, y una sola recarga', async () => {
    const { e, recargar } = await conCanchas()
    await e.quitarBloqueos!('cancha', ['x:c1', 'x:c2', 'y'])
    expect(panel.borrarBloqueo.mock.calls).toEqual([['x'], ['y']])
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('si falla a mitad (creó una cancha y la segunda no), recarga y avisa que se guardó una parte: volver a guardar no duplica', async () => {
    const { datos, e, recargar } = await conCanchas()
    panel.crearRecurso.mockResolvedValueOnce({ id: 'nueva-1' }).mockRejectedValueOnce(new Error('Ya hay un recurso con ese nombre.'))
    const error = await rechazo(() => e.configurar('cancha', { unidades: [...datos.negocio.unidades, nuevaCancha('u-a', 'Cancha 3'), nuevaCancha('u-b', 'Cancha 3')] }))
    expect(error).toBeInstanceOf(HechoConAviso)
    expect((error as HechoConAviso).titulo).toBe('Se guardó una parte')
    expect((error as HechoConAviso).message).toBe('Ya hay un recurso con ese nombre. Revisá cómo quedó y volvé a guardar lo que falte.')
    // Se recarga: el formulario se vuelve a montar con la cancha que sí se creó, ya con su id de la API.
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('si además no se puede volver a traer el panel, se dice que hay que recargar la página antes de volver a guardar', async () => {
    const { datos, e, recargar } = await conCanchas()
    panel.crearRecurso.mockResolvedValueOnce({ id: 'nueva-1' }).mockRejectedValueOnce(new Error('Se cortó la conexión.'))
    recargar.mockRejectedValue(new Error('Se cortó la conexión.'))
    const error = await rechazo(() => e.configurar('cancha', { unidades: [...datos.negocio.unidades, nuevaCancha('u-a', 'Cancha 3'), nuevaCancha('u-b', 'Cancha 4')] }))
    expect(error).toBeInstanceOf(HechoConAviso)
    expect((error as HechoConAviso).titulo).toBe('Se guardó una parte')
    // El formulario sigue con las canchas nuevas sin su id de la API: volver a guardar sin recargar duplicaría la que sí entró.
    expect((error as HechoConAviso).message).toBe('Se cortó la conexión. No pudimos actualizar la pantalla: recargá la página antes de volver a guardar, así no se duplica lo que ya entró.')
  })

  it('si lo que cortó el guardado fue la conexión, el aviso lo dice en castellano', async () => {
    const { datos, e } = await conCanchas()
    panel.crearRecurso.mockResolvedValueOnce({ id: 'nueva-1' }).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const error = await rechazo(() => e.configurar('cancha', { unidades: [...datos.negocio.unidades, nuevaCancha('u-a', 'Cancha 3'), nuevaCancha('u-b', 'Cancha 4')] }))
    expect((error as HechoConAviso).message).toBe('No pudimos conectarnos. Revisá cómo quedó y volvé a guardar lo que falte.')
  })

  it('si falla la primera escritura es un rechazo común: llega el mensaje de la API y no se recarga', async () => {
    const { datos, e, recargar } = await conCanchas()
    panel.crearRecurso.mockRejectedValue(new Error('Ya hay un recurso con ese nombre.'))
    const error = await rechazo(() => e.configurar('cancha', { unidades: [...datos.negocio.unidades, nuevaCancha('u-a', 'Cancha 1')] }))
    expect(error).not.toBeInstanceOf(HechoConAviso)
    expect((error as Error).message).toBe('Ya hay un recurso con ese nombre.')
    expect(recargar).not.toHaveBeenCalled()
  })

  it('un negocio de salones sigue sin guardar', async () => {
    const { e, recargar } = await conCanchas({ subrubro: 'salon-cumples', recursos: [] })
    for (const accion of [() => e.configurar('bloque', { cancelaHastaHoras: 24 }), () => e.agregarBloqueo('bloque', lluvia('s1')), () => e.reservar('bloque', turno(), LEO)]) {
      expect(await rechazo(accion)).toMatchObject({ message: 'Por ahora el panel no guarda salones.' })
    }
    expect(panel.guardarConfig).not.toHaveBeenCalled()
    expect(recargar).not.toHaveBeenCalled()
  })
})

describe('canchas que quedaron con el turno o los extras de antes (un guardado que falló por la mitad)', () => {
  // La config ya dice turnos de 90 con luz; la primera cancha se llegó a reescribir y la segunda no.
  const TURNO_90 = { duracionMin: 90, pasoMin: 90, maxFranjas: 3 }
  const reescrita = (id: string, orden: number): Recurso => ({ ...unaCancha(id, orden), duracionMinutos: 90, pasoMinutos: 90, precio: 60000, datos: { foto: '', extras: [LUZ] } })
  const aMedias = () => conCanchas({ datos: { alquileres: { turno: TURNO_90, extras: [LUZ] } }, recursos: [reescrita('c1', 0), unaCancha('c2', 1)] })

  it('se sabe cuáles son: las que no tienen el turno o los extras del negocio', async () => {
    expect(canchasDesfasadas((await aMedias()).datos)).toEqual(['c2'])
    expect(canchasDesfasadas((await conCanchas()).datos)).toEqual([])
    expect(canchasDesfasadas((await conCabana()).datos)).toEqual([])
  })

  it('cualquier guardado las termina de reescribir, aunque esta vez el turno no haya cambiado', async () => {
    const { e } = await aMedias()
    await e.configurar('cancha', { cancelaHastaHoras: 24, ...TURNO_90 })
    expect(panel.editarRecurso).toHaveBeenCalledTimes(1)
    expect(panel.editarRecurso).toHaveBeenCalledWith('c2', expect.objectContaining({ duracionMinutos: 90, pasoMinutos: 90, maximoSeguidos: 3, precio: 60000, datos: { foto: '', extras: [LUZ] } }))
  })

  it('"Terminar de guardar" (un guardado sin cambios) las reescribe; sin ninguna desfasada no hay nada que guardar', async () => {
    const { e, recargar } = await aMedias()
    await e.configurar('cancha', {})
    expect(panel.editarRecurso).toHaveBeenCalledTimes(1)
    expect(panel.editarRecurso).toHaveBeenCalledWith('c2', expect.objectContaining({ duracionMinutos: 90 }))
    expect(panel.guardarConfig).not.toHaveBeenCalled()
    expect(recargar).toHaveBeenCalledTimes(1)

    const alDia = await conCanchas()
    expect(await rechazo(() => alDia.e.configurar('cancha', {}))).toMatchObject({ message: 'Esto todavía no se guarda en el panel.' })
  })
})

describe('registrar un pago y que el paso siguiente falle', () => {
  it('recarga y avisa que se guardó una parte: reintentar sin recargar anotaría la seña dos veces', async () => {
    const { e, recargar } = await conCabana()
    panel.pago.mockResolvedValue({})
    panel.confirmar.mockRejectedValue(new Error('No se pudo confirmar.'))
    const error = await rechazo(() => e.cambiarReserva('x1', { estado: 'confirmada', senaPagada: true }))
    expect(panel.pago).toHaveBeenCalledTimes(1)
    expect(error).toBeInstanceOf(HechoConAviso)
    expect((error as HechoConAviso).titulo).toBe('Se guardó una parte')
    expect(recargar).toHaveBeenCalledTimes(1)
  })
})

describe('la estadía después de abrir las escrituras a las canchas', () => {
  it('guardar el turno que manda la pantalla Reglas de la estadía no escribe nada de canchas ni toca datos', async () => {
    const { datos, e } = await conCabana()
    // Reglas manda siempre el turno, aunque en la estadía no se use.
    await e.configurar('estadia', { cancelaHastaHoras: 72, pasoMin: datos.negocio.pasoMin, duracionMin: datos.negocio.duracionMin, maxFranjas: datos.negocio.maxFranjas, propiedades: datos.negocio.propiedades })
    expect(panel.guardarConfig).toHaveBeenCalledWith({ modulo: 'ALQUILERES', cancelacionHastaHoras: 72, reprogramacionHastaHoras: 72 })
    expect(panel.crearRecurso).not.toHaveBeenCalled()
    expect(panel.editarRecurso).not.toHaveBeenCalled()
  })

  it('bloquear varias propiedades de una usa las horas de entrada y de salida de cada una', async () => {
    const { e, recargar } = await conCabana()
    await e.agregarBloqueos!('estadia', [{ id: 'l', unidadId: 'p1', desde: '2026-12-20', hasta: '2026-12-23', motivo: 'Uso propio', origen: 'dueno' }])
    expect(panel.crearBloqueo).toHaveBeenCalledWith({ modulo: 'ALQUILERES', recursoId: 'p1', fechaDesde: '2026-12-20', minutoDesde: 840, fechaHasta: '2026-12-23', minutoHasta: 600, motivo: 'Uso propio' })
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('si falla a mitad de guardar propiedades, también recarga y avisa que se guardó una parte', async () => {
    const { datos, e, recargar } = await conCabana()
    const p1 = datos.negocio.propiedades[0]
    panel.crearRecurso.mockResolvedValue({ id: 'nueva' })
    panel.editarRecurso.mockRejectedValue(new Error('Ese nombre ya está en uso.'))
    const error = await rechazo(() => e.configurar('estadia', { propiedades: [{ ...p1, nombre: 'Arrayán II' }, { ...p1, id: 'c-local', nombre: 'Lapacho' }] }))
    expect(error).toBeInstanceOf(HechoConAviso)
    expect((error as HechoConAviso).titulo).toBe('Se guardó una parte')
    expect(recargar).toHaveBeenCalledTimes(1)
  })
})

describe('lo que se guardó pero no se pudo volver a traer', () => {
  it('no es "No se pudo guardar": se dice que quedó guardado y que hay que recargar', async () => {
    const { e, recargar } = await conCabana()
    recargar.mockRejectedValue(new Error('Se cortó la conexión.'))
    panel.borrarBloqueo.mockResolvedValue({ ok: true })
    const error = await Promise.resolve().then(() => e.quitarBloqueo('estadia', 'b1')).catch((x: unknown) => x)
    expect(error).toBeInstanceOf(HechoConAviso)
    expect((error as HechoConAviso).titulo).toBe('Se guardó, pero no pudimos actualizar la pantalla')
    expect((error as HechoConAviso).message).toBe('Recargá la página para ver cómo quedó.')
    expect(panel.borrarBloqueo).toHaveBeenCalledTimes(1)
  })

  it('si lo que falla es la escritura, sigue siendo un rechazo con el mensaje de la API', async () => {
    const { e, recargar } = await conCabana()
    panel.borrarBloqueo.mockRejectedValue(new Error('Ese bloqueo ya no existe.'))
    const error = await Promise.resolve().then(() => e.quitarBloqueo('estadia', 'b1')).catch((x: unknown) => x)
    expect(error).not.toBeInstanceOf(HechoConAviso)
    expect((error as Error).message).toBe('Ese bloqueo ya no existe.')
    expect(recargar).not.toHaveBeenCalled()
  })
})

describe('origenApi', () => {
  it('es el origen de la API', () => {
    expect(origenApi.tipo).toBe('api')
  })
})

describe('calendarios de Airbnb en el panel real', () => {
  const deLaApi = { id: 'cal-1', recursoId: 'p1', nombre: 'Airbnb', url: 'https://www.airbnb.com/calendar/ical/1.ics', activo: true, ultimaSync: '2026-11-23T13:10:00.000Z', ultimoError: null, conflictos: [] }

  it('carga los calendarios conectados con su estado', async () => {
    panel.calendarios.mockResolvedValue([deLaApi])
    const { datos } = await conCabana()
    expect(panel.calendarios).toHaveBeenCalledWith('ALQUILERES')
    expect(datos.negocio.calendariosExternos).toEqual([{ id: 'cal-1', unidadId: 'p1', nombre: 'Airbnb', url: deLaApi.url, ultimaSync: '2026-11-23', ultimaSyncEn: '2026-11-23T13:10:00.000Z', conflictos: [] }])
  })

  it('si la API todavía no tiene calendarios (un 404: se desplegó el front antes), el panel carga igual, sin ellos', async () => {
    panel.calendarios.mockRejectedValue(Object.assign(new Error('Cannot GET /reservas/calendarios'), { status: 404 }))
    const { datos } = await conCabana()
    expect(datos.negocio.calendariosExternos).toEqual([])
    expect(datos.negocio.propiedades).toHaveLength(1)
  })

  it('cualquier otra falla al traer los calendarios no se esconde como "no hay calendarios": la carga falla y se puede reintentar', async () => {
    panel.calendarios.mockRejectedValue(Object.assign(new Error('No pudimos traer los calendarios.'), { status: 500 }))
    await expect(conCabana()).rejects.toThrow('No pudimos traer los calendarios.')
    panel.calendarios.mockRejectedValue(new Error('Failed to fetch'))
    await expect(conCabana()).rejects.toThrow('Failed to fetch')
  })

  it('trae cuántas noches bloquea cada calendario, contadas por el servidor', async () => {
    panel.calendarios.mockResolvedValue([{ ...deLaApi, noches: 9 }])
    const { datos } = await conCabana()
    expect(datos.negocio.calendariosExternos[0].noches).toBe(9)
  })

  it('conectar manda el enlace a la API y recarga; desconectar y sincronizar, lo mismo', async () => {
    const { e, recargar } = await conCabana()
    panel.conectarCalendario.mockResolvedValue(deLaApi)
    await e.agregarCalendario('estadia', { id: 'tmp', unidadId: 'p1', nombre: 'Airbnb', url: deLaApi.url, ultimaSync: '2026-11-23' }, [])
    expect(panel.conectarCalendario).toHaveBeenCalledWith({ modulo: 'ALQUILERES', recursoId: 'p1', nombre: 'Airbnb', url: deLaApi.url })
    await e.quitarCalendario('estadia', 'cal-1')
    expect(panel.desconectarCalendario).toHaveBeenCalledWith('cal-1')
    panel.sincronizarCalendario.mockResolvedValue(deLaApi)
    await e.sincronizarCalendario('estadia', 'cal-1')
    expect(panel.sincronizarCalendario).toHaveBeenCalledWith('cal-1')
    expect(recargar).toHaveBeenCalledTimes(3)
  })

  it('si quedó conectado pero Airbnb no dejó bajarlo, no se festeja: se avisa con el motivo, y el calendario queda a la vista', async () => {
    const { e, recargar } = await conCabana()
    panel.conectarCalendario.mockResolvedValue({ ...deLaApi, ultimaSync: '2026-11-23T13:10:00.000Z', ultimoError: 'Airbnb respondió 403.' })
    const intento = e.agregarCalendario('estadia', { id: 'tmp', unidadId: 'p1', nombre: 'Airbnb', url: deLaApi.url, ultimaSync: '2026-11-23' }, [])
    await expect(intento).rejects.toBeInstanceOf(HechoConAviso)
    await expect(intento).rejects.toMatchObject({ titulo: 'Quedó conectado, pero todavía no se pudo bajar', message: 'Airbnb respondió 403. Probá con “Sincronizar ahora” en un rato.' })
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('sincronizar ahora y que Airbnb no deje bajarlo no es "Calendario sincronizado": se dice el motivo, con lo nuevo ya a la vista', async () => {
    const { e, recargar } = await conCabana()
    panel.sincronizarCalendario.mockResolvedValue({ ...deLaApi, ultimoError: 'Airbnb respondió 404.' })
    const intento = e.sincronizarCalendario('estadia', 'cal-1')
    await expect(intento).rejects.toBeInstanceOf(HechoConAviso)
    await expect(intento).rejects.toMatchObject({ titulo: 'No se pudo bajar el calendario', message: 'Airbnb respondió 404. Lo que ya estaba bloqueado sigue bloqueado.' })
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('si Airbnb rechaza el enlace, llega el mensaje de la API y no se recarga', async () => {
    const { e, recargar } = await conCabana()
    panel.conectarCalendario.mockRejectedValue(new Error('Pegá el enlace de Airbnb que termina en .ics'))
    await expect(e.agregarCalendario('estadia', { id: 'tmp', unidadId: 'p1', nombre: '', url: 'https://otro.sitio/a.ics', ultimaSync: '2026-11-23' }, [])).rejects.toThrow(/enlace de Airbnb/)
    expect(recargar).not.toHaveBeenCalled()
  })
})

describe('ganancias de Airbnb en el panel real', () => {
  const fila = { id: 'i1', recursoId: 'p1', canal: 'airbnb', codigo: 'HM1', entrada: '2026-12-20', salida: '2026-12-27', noches: 7, huesped: 'Ana', montoBruto: 597400, comision: 17400, limpieza: 10000, montoNeto: 580000, moneda: 'ARS' }
  const resumen = { estadias: 1, ultimaImportacion: '2026-11-25T10:00:00.000Z', hasta: '2026-12-27' }

  it('carga las estadías importadas del mismo rango que las reservas y las deja en el negocio', async () => {
    alquileresPanel.ingresos.mockResolvedValue({ filas: [fila], resumen })
    const { datos } = await conCabana()
    expect(alquileresPanel.ingresos).toHaveBeenCalledWith('2026-05-21', '2027-11-23')
    expect(datos.negocio.ingresosExternos).toEqual([{ id: 'i1', unidadId: 'p1', canal: 'airbnb', codigo: 'HM1', entrada: '2026-12-20', salida: '2026-12-27', noches: 7, huesped: 'Ana', neto: 580000, bruto: 597400, comision: 17400, moneda: 'ARS' }])
    expect(datos.resumenDeGanancias).toEqual(resumen)
  })

  it('si la API todavía no tiene esa ruta (404), el panel carga igual, sin ganancias', async () => {
    alquileresPanel.ingresos.mockRejectedValue(Object.assign(new Error('Cannot GET /alquileres/ingresos'), { status: 404 }))
    const { datos, recargar } = await conCabana()
    expect(datos.negocio.ingresosExternos).toEqual([])
    expect(datos.resumenDeGanancias).toBeNull()
    expect(datos.negocio.propiedades).toHaveLength(1)
    // Sin la ruta no se ofrece importar.
    expect(gananciasDe(datos, recargar)).toBeUndefined()
  })

  it('cualquier otra falla al traerlas hace fallar la carga', async () => {
    alquileresPanel.ingresos.mockRejectedValue(Object.assign(new Error('No pudimos traer las ganancias.'), { status: 500 }))
    await expect(conCabana()).rejects.toThrow('No pudimos traer las ganancias.')
  })

  it('un negocio de canchas no pide ganancias ni ofrece importarlas', async () => {
    panelGetBusiness.mockResolvedValue({ id: 'b', name: 'Complejo', subdomain: 'complejo', description: null, industry: 'alquileres', subrubros: ['canchas'] })
    const datos = await cargarApi('2026-11-23')
    expect(alquileresPanel.ingresos).not.toHaveBeenCalled()
    expect(datos.resumenDeGanancias).toBeNull()
    expect(gananciasDe(datos, vi.fn())).toBeUndefined()
  })

  it('la vista previa le pide a la API con el texto, y no recarga', async () => {
    alquileresPanel.ingresos.mockResolvedValue({ filas: [], resumen })
    const { datos, recargar } = await conCabana()
    const vista = { estadias: 1, desde: '2026-12-20', hasta: '2026-12-27', totales: [], descartadas: [], otrasFilas: 0, avisos: [] }
    alquileresPanel.vistaPreviaDeAirbnb.mockResolvedValue(vista)
    const g = gananciasDe(datos, recargar)!
    expect(g.resumen).toEqual(resumen)
    await expect(g.vistaPrevia('a,b')).resolves.toEqual(vista)
    expect(alquileresPanel.vistaPreviaDeAirbnb).toHaveBeenCalledWith('a,b')
    expect(recargar).not.toHaveBeenCalled()
  })

  it('importar llama a la API con el texto y las uniones, y recarga', async () => {
    const { datos, recargar } = await conCabana()
    alquileresPanel.importarDeAirbnb.mockResolvedValue({ creadas: 1, actualizadas: 0, sinImportar: 0 })
    await expect(gananciasDe(datos, recargar)!.importar('a,b', [{ nombre: 'Cabaña', recursoId: 'p1' }])).resolves.toEqual({ creadas: 1, actualizadas: 0, sinImportar: 0 })
    expect(alquileresPanel.importarDeAirbnb).toHaveBeenCalledWith('a,b', [{ nombre: 'Cabaña', recursoId: 'p1' }])
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('si la API rechaza el archivo, llega su mensaje y no se recarga', async () => {
    const { datos, recargar } = await conCabana()
    alquileresPanel.importarDeAirbnb.mockRejectedValue(new Error('Al archivo le falta la columna del monto.'))
    await expect(gananciasDe(datos, recargar)!.importar('x', [])).rejects.toThrow('Al archivo le falta la columna del monto.')
    expect(recargar).not.toHaveBeenCalled()
  })

  it('si se importó pero no se pudo volver a traer, se dice que se importó (con la cuenta) y que hay que recargar', async () => {
    const { datos, recargar } = await conCabana()
    recargar.mockRejectedValue(new Error('Se cortó la conexión.'))
    alquileresPanel.importarDeAirbnb.mockResolvedValue({ creadas: 3, actualizadas: 1, sinImportar: 0 })
    const error = await gananciasDe(datos, recargar)!.importar('a,b', []).catch((x: unknown) => x)
    expect(error).toBeInstanceOf(HechoConAviso)
    expect((error as HechoConAviso).titulo).toBe('Ganancias importadas')
    expect((error as HechoConAviso).message).toBe('3 estadías nuevas, 1 actualizada. No pudimos actualizar la pantalla: recargá la página para verlas.')
  })

  it('borrar lo de un aviso llama a la API con su nombre y recarga', async () => {
    const { datos, recargar } = await conCabana()
    alquileresPanel.borrarAvisoDeAirbnb.mockResolvedValue({ ok: true, borradas: 2 })
    await gananciasDe(datos, recargar)!.borrarAviso('Cabaña con pileta')
    expect(alquileresPanel.borrarAvisoDeAirbnb).toHaveBeenCalledWith('Cabaña con pileta')
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('borrar llama a la API y recarga', async () => {
    const { datos, recargar } = await conCabana()
    alquileresPanel.borrarLoDeAirbnb.mockResolvedValue({ ok: true, borradas: 3 })
    await gananciasDe(datos, recargar)!.borrar()
    expect(alquileresPanel.borrarLoDeAirbnb).toHaveBeenCalledTimes(1)
    expect(recargar).toHaveBeenCalledTimes(1)
  })
})

describe('el recargador del panel: qué se aplica y cuándo se vuelven a montar los formularios', () => {
  /** Un panel de canchas ya cargado, con el reloj y la API en manos del test. */
  async function conRecargador() {
    panelGetBusiness.mockResolvedValue({ id: 'b', name: 'Complejo', subdomain: 'complejo', description: null, industry: 'alquileres', subrubros: ['canchas'] })
    panel.recursos.mockResolvedValue([recurso({ id: 'c1', tipo: 'CANCHA', nombre: 'Cancha 1', precio: 40000 })])
    const inicial = await traerCrudo('2026-11-23')
    let ahora = 1_000_000
    const aplicar = vi.fn<(c: Crudo, o: { remontar: boolean }) => void>()
    const traer = vi.fn<(reservas?: Reserva[]) => Promise<Crudo>>(async reservas => ({ ...inicial, reservasApi: reservas ?? inicial.reservasApi }))
    const r = crearRecargador({ traer, ahora: () => ahora, aplicar })
    r.empezar(inicial)
    return { r, aplicar, traer, inicial, pasan: (ms: number) => { ahora += ms } }
  }
  const unaReserva = (id: string) => ({ id, recursoId: 'c1', estado: 'CONFIRMADA' }) as unknown as Reserva

  it('después de guardar, los formularios se vuelven a montar con lo que quedó', async () => {
    const { r, aplicar, traer, inicial } = await conRecargador()
    await r.recargar({ sinReservas: true })
    expect(traer).toHaveBeenCalledWith(inicial.reservasApi)
    expect(aplicar).toHaveBeenLastCalledWith(expect.anything(), { remontar: true })
  })

  it('el refresco al volver a la pestaña trae todo pero NO vuelve a montar los formularios: lo que el dueño está escribiendo no se pierde', async () => {
    const { r, aplicar, traer, pasan } = await conRecargador()
    pasan(3 * 60_000)
    await r.recargar({ sinRemontar: true })
    expect(traer).toHaveBeenCalledWith()
    expect(aplicar).toHaveBeenCalledTimes(1)
    expect(aplicar).toHaveBeenLastCalledWith(expect.anything(), { remontar: false })
  })

  it('dice cuánto hace de la última carga completa, si ya cargó y si hay una recarga en curso', async () => {
    const { r, traer, pasan } = await conRecargador()
    pasan(90_000)
    expect(r.estado()).toEqual({ cargado: true, msDesdeLaCompleta: 90_000, ocupado: false })
    let soltar: (c: Crudo) => void = () => undefined
    traer.mockImplementationOnce(() => new Promise<Crudo>(ok => { soltar = ok }))
    const enCurso = r.recargar()
    expect(r.estado().ocupado).toBe(true)
    soltar((await conRecargador()).inicial)
    await enCurso
    expect(r.estado()).toMatchObject({ ocupado: false, msDesdeLaCompleta: 0 })
  })

  it('una recarga vieja que llega tarde no pisa lo que se escribió después', async () => {
    const { r, aplicar, traer, inicial, pasan } = await conRecargador()
    pasan(3 * 60_000)
    let soltar: (c: Crudo) => void = () => undefined
    traer.mockImplementationOnce(() => new Promise<Crudo>(ok => { soltar = ok }))
    // El refresco al volver a la pestaña sale...
    const refresco = r.recargar({ sinRemontar: true })
    // ...y antes de que llegue se agenda un turno (después de más de dos minutos, eso también trae todo).
    await r.recargar({ reservas: [unaReserva('nueva')] })
    expect(aplicar).toHaveBeenCalledTimes(1)
    // Llega el refresco, con lo que había antes del turno: se descarta.
    soltar(inicial)
    await refresco
    expect(aplicar).toHaveBeenCalledTimes(1)
  })

  it('si una recarga que iba a volver a montar los formularios queda tapada por otra, la que se aplica los monta igual', async () => {
    const { r, aplicar, traer, inicial, pasan } = await conRecargador()
    let soltar: (c: Crudo) => void = () => undefined
    traer.mockImplementationOnce(() => new Promise<Crudo>(ok => { soltar = ok }))
    // Se guardó la config: su recarga (que monta de nuevo los formularios, con los ids que puso la API) está en camino...
    const trasGuardar = r.recargar({ sinReservas: true })
    // ...y en el medio entra el refresco silencioso, que termina primero.
    pasan(3 * 60_000)
    await r.recargar({ sinRemontar: true })
    expect(aplicar).toHaveBeenLastCalledWith(expect.anything(), { remontar: true })
    soltar(inicial)
    await trasGuardar
    expect(aplicar).toHaveBeenCalledTimes(1)
  })

  it('un turno recién agendado en un negocio por hora se aplica sin pedirle nada a la API', async () => {
    const { r, aplicar, traer } = await conRecargador()
    await r.recargar({ reservas: [unaReserva('nueva')] })
    expect(traer).not.toHaveBeenCalled()
    expect(aplicar.mock.calls[0][0].reservasApi.map(x => x.id)).toEqual(['nueva'])
  })
})

describe('precios por horario en el panel real', () => {
  const DESCUENTO = { dias: [0, 1, 2, 3, 4], desde: 600, hasta: 1020, ajuste: -15 }
  const conRecursosYDatos = async (recursos: Recurso[], datos: Record<string, unknown> | null) => {
    panelGetBusiness.mockResolvedValue({ id: 'b', name: 'Complejo', subdomain: 'complejo', description: null, industry: 'alquileres', subrubros: ['canchas'] })
    panel.config.mockResolvedValue({ ...config, horario: { '1': [[540, 1440]] }, datos })
    panel.recursos.mockResolvedValue(recursos)
    const d = await cargarApi('2026-11-23')
    const recargar = vi.fn().mockResolvedValue(undefined)
    return { datos: d, recargar, e: escriturasDe(d, recargar) }
  }
  const cancha = (id: string, orden: number, datos: Record<string, unknown> = { foto: '', extras: [] }) => recurso({ id, tipo: 'CANCHA', nombre: `Cancha ${orden + 1}`, descripcion: 'Fútbol 5', precio: 40000, duracionMinutos: 60, pasoMinutos: 60, maximoSeguidos: 3, datos, orden })

  it('guardar las reglas las deja en la config y en cada cancha', async () => {
    const { e, recargar } = await conRecursosYDatos([cancha('c1', 0), cancha('c2', 1)], null)
    await e.configurar('cancha', { reglasPrecio: [DESCUENTO] })
    expect(panel.guardarConfig).toHaveBeenCalledWith({ modulo: 'ALQUILERES', datos: { alquileres: { reglasPrecio: [DESCUENTO] } } })
    expect(panel.editarRecurso).toHaveBeenCalledTimes(2)
    for (const id of ['c1', 'c2']) expect(panel.editarRecurso).toHaveBeenCalledWith(id, expect.objectContaining({ datos: { foto: '', extras: [], reglasPrecio: [DESCUENTO] }, precio: 40000 }))
    expect(recargar).toHaveBeenCalledTimes(1)
  })

  it('quitarlas todas las saca de la config y de cada cancha', async () => {
    const conReglas = { foto: '', extras: [], reglasPrecio: [DESCUENTO] }
    const { e } = await conRecursosYDatos([cancha('c1', 0, conReglas)], { alquileres: { reglasPrecio: [DESCUENTO] } })
    await e.configurar('cancha', { reglasPrecio: [] })
    expect(panel.guardarConfig).toHaveBeenCalledWith({ modulo: 'ALQUILERES', datos: { alquileres: { reglasPrecio: [] } } })
    expect(panel.editarRecurso).toHaveBeenCalledWith('c1', expect.objectContaining({ datos: { foto: '', extras: [] } }))
  })

  it('una cancha que no tiene las reglas del negocio cuenta como desfasada, y cualquier guardado la termina', async () => {
    const conReglas = { foto: '', extras: [], reglasPrecio: [DESCUENTO] }
    const { datos, e } = await conRecursosYDatos([cancha('c1', 0, conReglas), cancha('c2', 1)], { alquileres: { reglasPrecio: [DESCUENTO] } })
    expect(canchasDesfasadas(datos)).toEqual(['c2'])
    await e.configurar('cancha', {})
    expect(panel.editarRecurso).toHaveBeenCalledTimes(1)
    expect(panel.editarRecurso).toHaveBeenCalledWith('c2', expect.objectContaining({ datos: conReglas }))
  })
})
