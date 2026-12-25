import { describe, expect, it } from 'vitest'
import type { Bloqueo as BloqueoApi, Recurso, Reserva as ReservaApi } from '@/lib/reservasApi/tipos'
import { precioTurnosSeguidos } from '@/lib/reservas/precio'
import { NEGOCIOS_DEMO, precioDelTurno, type Bloqueo, type Propiedad, type Reserva, type Unidad } from '../../index'
import { bloqueoDeDia, bloqueoParaApi, calendarioParaApi, cambiosDeCanchas, cambiosDePropiedades, configDeCambio, horarioDeApertura, idDeBloqueo, pasosDeCambio, pedidoDeReserva, pedidoDeTurnoDelSitio, pedidoDelSitio, recursoDeCancha, recursoDePropiedad } from '../escribir'
import { aperturaDeHorario, bloqueosDeApi, propiedadDeApi, unidadDeApi } from '../mapear'

const PROP: Propiedad = { ...NEGOCIOS_DEMO.estadia.propiedades[0], id: 'p1', nombre: 'Cabaña Arrayán', modalidad: 'noche', checkIn: 900, checkOut: 600, tarifa: { precioNoche: 85000, temporadas: [], finDeSemanaPct: 0, limpieza: 0, minNoches: 2 } }

const api = (r: Partial<ReservaApi>): ReservaApi => ({ id: 'x', estado: 'PENDIENTE', precio: 100000, sena: 30000, pagado: 0, ...r }) as ReservaApi

describe('recursoDePropiedad', () => {
  it('arma el recurso ALOJAMIENTO con lo que el servidor usa para reservar y lo descriptivo en datos', () => {
    const r = recursoDePropiedad(PROP, 2)
    expect(r).toMatchObject({ modulo: 'ALQUILERES', tipo: 'ALOJAMIENTO', nombre: 'Cabaña Arrayán', cupo: 1, precio: 85000, orden: 2, activo: true })
    expect(r.datos).toMatchObject({ checkIn: 900, checkOut: 600, nochesMinimas: 2, tipo: PROP.tipo, huespedes: PROP.huespedes, fotos: PROP.fotos, modalidad: 'noche' })
  })
  it('ida y vuelta: lo que se guarda se lee igual', () => {
    const r = recursoDePropiedad(PROP, 0)
    const vuelta = propiedadDeApi({ id: 'p1', modulo: 'ALQUILERES', tipo: 'ALOJAMIENTO', nombre: r.nombre, descripcion: r.descripcion ?? null, cupo: 1, duracionMinutos: null, pasoMinutos: null, margenMinutos: null, maximoSeguidos: 1, precio: r.precio ?? 0, horario: null, datos: r.datos ?? null, orden: 0, activo: true })
    expect(vuelta).toEqual({ ...PROP, mensual: undefined })
  })
})

describe('cambiosDePropiedades', () => {
  it('separa las nuevas, las que cambiaron y las que se quitaron', () => {
    const a = { ...PROP, id: 'a' }, b = { ...PROP, id: 'b' }, c = { ...PROP, id: 'c' }
    const d = cambiosDePropiedades([a, b, c], [a, { ...b, nombre: 'Otro nombre' }, { ...PROP, id: 'nueva' }])
    expect(d.crear.map(p => p.id)).toEqual(['nueva'])
    expect(d.editar.map(p => p.id)).toEqual(['b'])
    expect(d.borrar).toEqual(['c'])
  })
  it('sin cambios no hace nada', () => {
    expect(cambiosDePropiedades([PROP], [{ ...PROP }])).toEqual({ crear: [], editar: [], borrar: [] })
  })
})

describe('configDeCambio', () => {
  it('traduce el plazo de cancelación, la seña y si se devuelve', () => {
    expect(configDeCambio({ cancelaHastaHoras: 72 })).toEqual({ modulo: 'ALQUILERES', cancelacionHastaHoras: 72, reprogramacionHastaHoras: 72 })
    expect(configDeCambio({ senaPct: 40, pagos: { ...NEGOCIOS_DEMO.estadia.pagos, cancelaATiempo: 'credito' } })).toEqual({ modulo: 'ALQUILERES', senaPorcentaje: 40, senaReembolsable: false })
  })
  it('lo que no es de la config no genera ningún pedido', () => {
    expect(configDeCambio({ nombre: 'Otro' })).toBeNull()
    expect(configDeCambio({ propiedades: [] })).toBeNull()
  })
})

describe('pedidoDeReserva', () => {
  const r: Reserva = { id: 'n1', unidadId: 'p1', clienteId: 'k', estado: 'pendiente', creada: '2026-11-23', entrada: '2026-12-04', salida: '2026-12-07', huespedes: 3, extras: [], total: 255000, sena: 76500, senaPagada: false, saldoPagado: false, nota: 'Llegan tarde' }
  it('una estadía va con entrada, salida, el cliente, la nota y cuántos vienen; el precio lo pone el servidor', () => {
    const p = pedidoDeReserva(r, { id: 'k', nombre: 'Ana Ríos', telefono: '3757 55-0101', email: 'ana@ejemplo.com' })
    expect(p).toEqual({ modulo: 'ALQUILERES', recursoId: 'p1', fecha: '2026-12-04', fechaHasta: '2026-12-07', cliente: { nombre: 'Ana Ríos', telefono: '3757 55-0101', email: 'ana@ejemplo.com' }, notaInterna: 'Llegan tarde', datos: { huespedes: 3 }, estado: 'PENDIENTE' })
    expect(p).not.toHaveProperty('precio')
  })
  it('si ya pagó la seña nace confirmada', () => {
    expect(pedidoDeReserva({ ...r, estado: 'confirmada', senaPagada: true }, { id: 'k', nombre: 'Ana', telefono: '' }).estado).toBe('CONFIRMADA')
  })
  it('una cancha o un salón todavía no se guardan desde el panel real', () => {
    expect(() => pedidoDeReserva({ ...r, entrada: undefined, salida: undefined, fecha: '2026-12-04', inicio: 600, fin: 660 }, { id: 'k', nombre: 'Ana', telefono: '' })).toThrow(/estadías/)
  })
})

describe('pasosDeCambio', () => {
  it('registrar la seña: se anota el pago y se confirma', () => {
    expect(pasosDeCambio(api({}), { estado: 'confirmada', senaPagada: true })).toEqual([{ tipo: 'pago', monto: 30000 }, { tipo: 'confirmar' }])
  })
  it('registrar el saldo: lo que falta para llegar al total', () => {
    expect(pasosDeCambio(api({ estado: 'CONFIRMADA', pagado: 30000 }), { saldoPagado: true })).toEqual([{ tipo: 'pago', monto: 70000 }])
  })
  it('marcar realizada cobrando el saldo (primero se cierra: si la API no deja, el cobro no queda anotado), o dejándolo pendiente', () => {
    expect(pasosDeCambio(api({ estado: 'CONFIRMADA', pagado: 30000 }), { estado: 'completada', saldoPagado: true })).toEqual([{ tipo: 'completar' }, { tipo: 'pago', monto: 70000 }])
    expect(pasosDeCambio(api({ estado: 'CONFIRMADA', pagado: 30000 }), { estado: 'completada' })).toEqual([{ tipo: 'completar' }])
  })
  it('cancelar es un solo paso, y no se paga dos veces lo ya pagado', () => {
    expect(pasosDeCambio(api({ estado: 'CONFIRMADA' }), { estado: 'cancelada' })).toEqual([{ tipo: 'cancelar' }])
    expect(pasosDeCambio(api({ estado: 'CONFIRMADA', pagado: 100000 }), { saldoPagado: true })).toEqual([])
  })
})

describe('bloqueos', () => {
  const b: Bloqueo = { id: 'bl1', unidadId: 'p1', desde: '2026-12-10', hasta: '2026-12-14', motivo: 'Arreglo del techo', origen: 'dueno' }
  it('un bloqueo de fechas ocupa lo mismo que una estadía: de la entrada a la salida', () => {
    expect(bloqueoParaApi(b, PROP)).toEqual({ modulo: 'ALQUILERES', recursoId: 'p1', fechaDesde: '2026-12-10', minutoDesde: 900, fechaHasta: '2026-12-14', minutoHasta: 600, motivo: 'Arreglo del techo' })
  })
  it('el id que muestra el panel vuelve al id del bloqueo de la API', () => {
    expect(idDeBloqueo('abc-123')).toBe('abc-123')
    expect(idDeBloqueo('abc-123:p1')).toBe('abc-123')
  })
})

describe('pedidoDelSitio', () => {
  const base = { propiedadId: 'p1', entrada: '2026-12-10', salida: '2026-12-13', nombre: '  Ana Ríos ', telefono: ' 0000 55-0101 ', email: '', notas: '', huespedes: 3, clave: 'k-1' }

  it('pide las noches con la clave del intento y sin precio: lo calcula el servidor', () => {
    const p = pedidoDelSitio(base)
    expect(p).toEqual({ modulo: 'ALQUILERES', recursoId: 'p1', fecha: '2026-12-10', fechaHasta: '2026-12-13', clave: 'k-1', cliente: { nombre: 'Ana Ríos', telefono: '0000 55-0101' }, datos: { huespedes: 3, canal: 'sitio' } })
    expect(p).not.toHaveProperty('precio')
  })
  it('manda el email y la nota solo si los escribieron; los huéspedes van aparte', () => {
    const p = pedidoDelSitio({ ...base, email: ' ana@example.com ', notas: ' Llegamos tarde ', huespedes: 1 })
    expect(p.cliente).toEqual({ nombre: 'Ana Ríos', telefono: '0000 55-0101', email: 'ana@example.com' })
    expect(p.notas).toBe('Llegamos tarde')
    expect(p.datos).toEqual({ huespedes: 1, canal: 'sitio' })
  })
})

describe('configDeCambio: lo que el sitio muestra para coordinar la seña', () => {
  const pagos = NEGOCIOS_DEMO.estadia.pagos
  const actual = { negocio: { telefono: '', pagos: { ...pagos, alias: '', titular: '' } }, datos: null }

  it('el alias, el titular y el WhatsApp van a datos.publico, recortados', () => {
    const c = configDeCambio({ telefono: ' 0000 15-0000 ', pagos: { ...pagos, alias: ' monte.cabanas ', titular: 'Monte SRL' } }, actual)
    expect(c?.datos).toEqual({ publico: { alias: 'monte.cabanas', titular: 'Monte SRL', telefono: '0000 15-0000' } })
  })
  it('conserva lo demás que tenga guardado la config, adentro y afuera de publico', () => {
    const guardado = { mensajes: { confirmada: 'Hola' }, publico: { alias: 'viejo', horario: 'de 9 a 18' } }
    const c = configDeCambio({ pagos: { ...pagos, alias: 'nuevo', titular: '' } }, { negocio: { telefono: '0000 15-0000', pagos: { ...pagos, alias: 'viejo', titular: '' } }, datos: guardado })
    expect(c?.datos).toEqual({ mensajes: { confirmada: 'Hola' }, publico: { alias: 'nuevo', titular: '', telefono: '0000 15-0000', horario: 'de 9 a 18' } })
  })
  it('si nada de eso cambió, no manda datos (un cambio de seña no los pisa)', () => {
    const c = configDeCambio({ senaPct: 40, pagos: { ...pagos, alias: '', titular: '' } }, actual)
    expect(c).not.toHaveProperty('datos')
    expect(c).toMatchObject({ senaPorcentaje: 40 })
  })
  it('sin saber qué hay guardado no toca datos', () => {
    expect(configDeCambio({ telefono: '0000 15-0000' })).toBeNull()
  })
})

describe('calendarioParaApi', () => {
  it('conecta el enlace a la propiedad, con su nombre', () => {
    expect(calendarioParaApi({ id: 'tmp', unidadId: 'p1', nombre: ' Airbnb ', url: ' https://www.airbnb.com/calendar/ical/1.ics?s=a ', ultimaSync: '2026-11-25' }))
      .toEqual({ modulo: 'ALQUILERES', recursoId: 'p1', nombre: 'Airbnb', url: 'https://www.airbnb.com/calendar/ical/1.ics?s=a' })
  })
  it('sin nombre no manda nombre: el servidor lo llama "Airbnb"', () => {
    expect(calendarioParaApi({ id: 'tmp', unidadId: 'p1', nombre: '  ', url: 'https://www.airbnb.com/calendar/ical/1.ics', ultimaSync: '2026-11-25' })).not.toHaveProperty('nombre')
  })
})

// ─── Canchas (lo que se alquila por hora) ────────────────────────────────────

const TURNO = { duracionMin: 60, pasoMin: 60, maxFranjas: 3 }
const cancha = (o: Partial<Unidad> = {}): Unidad => ({ id: 'u1', nombre: 'Cancha 1', detalle: 'Fútbol 5 · sintético', tarifaHora: 40000, foto: 'f.jpg', ...o })
const LUZ = { id: 'e1', nombre: 'Luz', precio: 3000 }
/** El recurso como lo devuelve la API después de guardarlo. */
const guardadoComoRecurso = (g: ReturnType<typeof recursoDeCancha>, id = 'u1'): Recurso => ({
  id, modulo: 'ALQUILERES', tipo: 'CANCHA', nombre: g.nombre, descripcion: g.descripcion ?? null, cupo: 1,
  duracionMinutos: g.duracionMinutos ?? null, pasoMinutos: g.pasoMinutos ?? null, margenMinutos: null, maximoSeguidos: g.maximoSeguidos ?? 1,
  precio: g.precio ?? 0, horario: null, datos: g.datos ?? null, orden: g.orden ?? 0, activo: true,
})

describe('precioDelTurno', () => {
  it('la tarifa por hora por el largo del turno, redondeada a cien', () => {
    expect(precioDelTurno(40000, 60)).toBe(40000)
    expect(precioDelTurno(40000, 90)).toBe(60000)
    expect(precioDelTurno(37500, 90)).toBe(56300)
    expect(precioDelTurno(40000, 30)).toBe(20000)
  })
})

describe('recursoDeCancha', () => {
  it('arma el recurso CANCHA con el turno del negocio, el precio del turno y los extras en datos', () => {
    expect(recursoDeCancha(cancha({ nombre: ' Cancha 1 ' }), 2, TURNO, [LUZ])).toEqual({
      modulo: 'ALQUILERES', tipo: 'CANCHA', nombre: 'Cancha 1', descripcion: 'Fútbol 5 · sintético', cupo: 1,
      duracionMinutos: 60, pasoMinutos: 60, maximoSeguidos: 3, precio: 40000, orden: 2, activo: true,
      datos: { foto: 'f.jpg', extras: [LUZ] },
    })
  })
  it('ida y vuelta: lo que se guarda se lee igual', () => {
    expect(unidadDeApi(guardadoComoRecurso(recursoDeCancha(cancha(), 0, TURNO, [])))).toEqual(cancha())
  })
  it('una tarifa que no da un turno redondo: el total del front es el del servidor (precio × turnos)', () => {
    const guardado = recursoDeCancha(cancha({ tarifaHora: 37500 }), 0, { ...TURNO, duracionMin: 90, pasoMin: 90 }, [])
    expect(guardado.precio).toBe(56300)
    const leida = unidadDeApi(guardadoComoRecurso(guardado))
    // Lo que el dueño ve al volver a abrir: la hora que de verdad se cobra.
    expect(leida.tarifaHora).toBe(37533)
    for (const turnos of [1, 2, 3]) expect(precioTurnosSeguidos(leida.tarifaHora, 90, turnos, 0, 600).final, `${turnos} turnos`).toBe(56300 * turnos)
  })
  it('con turnos de media hora y de dos horas también coincide', () => {
    for (const [tarifa, dur] of [[33300, 30], [41700, 120], [28900, 90]] as const) {
      const guardado = recursoDeCancha(cancha({ tarifaHora: tarifa }), 0, { duracionMin: dur, pasoMin: dur, maxFranjas: 4 }, [])
      expect((guardado.precio ?? 0) % 100, `${tarifa} a ${dur}'`).toBe(0)
      const leida = unidadDeApi(guardadoComoRecurso(guardado))
      for (const turnos of [1, 2, 3, 4]) expect(precioTurnosSeguidos(leida.tarifaHora, dur, turnos, 0, 600).final, `${tarifa} a ${dur}' × ${turnos}`).toBe((guardado.precio ?? 0) * turnos)
    }
  })
})

describe('cambiosDeCanchas', () => {
  it('separa las nuevas, las que cambiaron y las que se quitaron', () => {
    const a = cancha({ id: 'a' }), b = cancha({ id: 'b' }), c = cancha({ id: 'c' })
    const d = cambiosDeCanchas([a, b, c], [a, { ...b, tarifaHora: 50000 }, cancha({ id: 'nueva' })])
    expect(d.crear.map(u => u.id)).toEqual(['nueva'])
    expect(d.editar.map(u => u.id)).toEqual(['b'])
    expect(d.borrar).toEqual(['c'])
  })
  it('sin cambios no hace nada', () => {
    expect(cambiosDeCanchas([cancha()], [cancha()])).toEqual({ crear: [], editar: [], borrar: [] })
  })
})

describe('horarioDeApertura', () => {
  it('el mismo tramo en cada día abierto, con el domingo del panel (6) en el 0 de la API', () => {
    expect(horarioDeApertura({ dias: [0, 6], desde: 540, hasta: 1440 })).toEqual({ '1': [[540, 1440]], '0': [[540, 1440]] })
  })
  it('ida y vuelta con lo que lee el panel, también cerrando a las 24', () => {
    const todos = { dias: [0, 1, 2, 3, 4, 5, 6], desde: 540, hasta: 1440 }
    expect(aperturaDeHorario(horarioDeApertura(todos), 'cancha')).toEqual(todos)
    const algunos = { dias: [1, 3, 6], desde: 600, hasta: 1320 }
    expect(aperturaDeHorario(horarioDeApertura(algunos), 'cancha')).toEqual(algunos)
  })
})

describe('configDeCambio: lo que es de un negocio por hora', () => {
  const pagos = NEGOCIOS_DEMO.cancha.pagos
  const ACTUAL = { negocio: { telefono: '', direccion: '', pagos: { ...pagos, alias: 'mi.alias', titular: '' }, pasoMin: 60, duracionMin: 60, maxFranjas: 1, extras: [] }, datos: { publico: { alias: 'mi.alias' }, otra: 1 } }

  it('el horario va a la config tal cual lo quiere la API', () => {
    expect(configDeCambio({ apertura: { dias: [0], desde: 600, hasta: 1320 } })).toEqual({ modulo: 'ALQUILERES', horario: { '1': [[600, 1320]] } })
  })
  it('el turno va entero a datos.alquileres.turno, con lo que no cambió, y conserva lo demás de datos', () => {
    expect(configDeCambio({ duracionMin: 90, pasoMin: 30 }, ACTUAL)?.datos).toEqual({ publico: { alias: 'mi.alias' }, otra: 1, alquileres: { turno: { duracionMin: 90, pasoMin: 30, maxFranjas: 1 } } })
  })
  it('si el turno que llega es el que ya estaba, no manda datos', () => {
    expect(configDeCambio({ cancelaHastaHoras: 24, duracionMin: 60, pasoMin: 60, maxFranjas: 1 }, ACTUAL)).toEqual({ modulo: 'ALQUILERES', cancelacionHastaHoras: 24, reprogramacionHastaHoras: 24 })
  })
  it('los extras van a datos.alquileres.extras y no pisan el turno guardado', () => {
    const con = { ...ACTUAL, datos: { alquileres: { turno: { duracionMin: 90, pasoMin: 90, maxFranjas: 2 } } } }
    expect(configDeCambio({ extras: [LUZ] }, con)?.datos).toEqual({ alquileres: { turno: { duracionMin: 90, pasoMin: 90, maxFranjas: 2 }, extras: [LUZ] } })
  })
  it('quitar todos los extras también se guarda', () => {
    const con = { negocio: { ...ACTUAL.negocio, extras: [LUZ] }, datos: { alquileres: { extras: [LUZ] } } }
    expect(configDeCambio({ extras: [] }, con)?.datos).toEqual({ alquileres: { extras: [] } })
  })
  it('la dirección va a datos.publico.direccion, recortada, al lado del alias', () => {
    expect(configDeCambio({ direccion: '  Av. Brasil 120 ' }, ACTUAL)?.datos).toEqual({ publico: { alias: 'mi.alias', direccion: 'Av. Brasil 120' }, otra: 1 })
  })
  it('el horario y la dirección juntos, como los manda la pantalla Horarios', () => {
    expect(configDeCambio({ apertura: { dias: [5], desde: 540, hasta: 1440 }, direccion: 'Av. Brasil 120' }, ACTUAL)).toEqual({ modulo: 'ALQUILERES', horario: { '6': [[540, 1440]] }, datos: { publico: { alias: 'mi.alias', direccion: 'Av. Brasil 120' }, otra: 1 } })
  })
  it('sin saber qué hay guardado no toca datos: ni el turno, ni los extras, ni la dirección', () => {
    expect(configDeCambio({ duracionMin: 90, extras: [LUZ], direccion: 'Av. Brasil 120' })).toBeNull()
  })
})

describe('pedidoDeReserva: un turno de cancha', () => {
  const ANA = { id: 'c1', nombre: 'Ana', telefono: '0000 55-1101' }
  const turno = (o: Partial<Reserva> = {}): Reserva => ({ id: 'n1', unidadId: 'u1', clienteId: 'c1', estado: 'confirmada', creada: '2026-12-01', fecha: '2026-12-05', inicio: 1260, fin: 1380, extras: ['e1'], total: 83000, sena: 0, senaPagada: false, saldoPagado: false, ...o })

  it('va con el día, la hora, la duración total y los extras; el precio lo pone el servidor', () => {
    const p = pedidoDeReserva(turno(), ANA, 'cancha')
    expect(p).toEqual({ modulo: 'ALQUILERES', recursoId: 'u1', fecha: '2026-12-05', inicioMinutos: 1260, duracionMinutos: 120, extras: ['e1'], cliente: { nombre: 'Ana', telefono: '0000 55-1101' }, estado: 'CONFIRMADA' })
    expect(p).not.toHaveProperty('precio')
  })
  it('sin extras no manda la lista; con seña sin pagar nace pendiente; la nota va como nota interna', () => {
    const p = pedidoDeReserva(turno({ extras: [], estado: 'pendiente', sena: 20000, nota: ' Traen pecheras ' }), ANA, 'cancha')
    expect(p).not.toHaveProperty('extras')
    expect(p.estado).toBe('PENDIENTE')
    expect(p.notaInterna).toBe('Traen pecheras')
  })
  it('sin día o sin horario no hay pedido', () => {
    expect(() => pedidoDeReserva(turno({ fecha: undefined }), ANA, 'cancha')).toThrow('Elegí el día y el horario.')
    expect(() => pedidoDeReserva(turno({ inicio: 1380, fin: 1380 }), ANA, 'cancha')).toThrow('Elegí el día y el horario.')
  })
  it('un salón todavía no se guarda desde el panel real', () => {
    expect(() => pedidoDeReserva(turno(), ANA, 'bloque')).toThrow('Por ahora el panel no guarda reservas de salones.')
  })
})

describe('bloqueoDeDia: bloquear una cancha', () => {
  const b = (o: Partial<Bloqueo> = {}): Bloqueo => ({ id: 'b', unidadId: 'u1', desde: '2026-12-05', hasta: '2026-12-06', motivo: 'Lluvia', origen: 'dueno', ...o })

  it('un día: el día entero, sin minutos (el servidor lo toma de 00:00 a 24:00)', () => {
    expect(bloqueoDeDia(b())).toEqual({ modulo: 'ALQUILERES', recursoId: 'u1', fechaDesde: '2026-12-05', motivo: 'Lluvia' })
  })
  it('varios días seguidos: hasta el último día incluido', () => {
    expect(bloqueoDeDia(b({ hasta: '2026-12-08' }))).toEqual({ modulo: 'ALQUILERES', recursoId: 'u1', fechaDesde: '2026-12-05', fechaHasta: '2026-12-07', motivo: 'Lluvia' })
  })
  it('ida y vuelta: el bloqueo que crea el servidor (de 00:00 a 24:00 de Argentina) se lee como ese día', () => {
    const delServidor = { id: 'b1', modulo: 'ALQUILERES', recursoId: 'u1', inicio: '2026-12-05T03:00:00.000Z', fin: '2026-12-06T03:00:00.000Z', motivo: 'Lluvia', origen: 'DUENO' } as BloqueoApi
    expect(bloqueosDeApi([delServidor], ['u1'])[0]).toMatchObject({ id: 'b1', unidadId: 'u1', desde: '2026-12-05', hasta: '2026-12-06', motivo: 'Lluvia', origen: 'dueno' })
  })
})

describe('pedidoDeTurnoDelSitio: un turno reservado desde el sitio', () => {
  const turno = { unidadId: 'u1', fecha: '2026-12-05', inicio: 1260, duracionMin: 120, extras: ['luz'], nombre: ' Leo Paz ', telefono: ' 0000 55-0102 ', email: '', notas: '', clave: 'k1' }

  it('va con el día, la hora, la duración total, los extras y la clave del intento; sin precio', () => {
    const p = pedidoDeTurnoDelSitio(turno)
    expect(p).toEqual({ modulo: 'ALQUILERES', recursoId: 'u1', fecha: '2026-12-05', inicioMinutos: 1260, duracionMinutos: 120, extras: ['luz'], clave: 'k1', cliente: { nombre: 'Leo Paz', telefono: '0000 55-0102' }, datos: { canal: 'sitio' } })
    expect(p).not.toHaveProperty('precio')
  })
  it('sin extras no manda la lista; el email y la nota, solo si los escribieron', () => {
    const p = pedidoDeTurnoDelSitio({ ...turno, extras: [], email: ' leo@ejemplo.com ', notas: ' Somos diez ' })
    expect(p).not.toHaveProperty('extras')
    expect(p.cliente).toEqual({ nombre: 'Leo Paz', telefono: '0000 55-0102', email: 'leo@ejemplo.com' })
    expect(p.notas).toBe('Somos diez')
  })
})

describe('vaciar el detalle de una cancha o la descripción de una propiedad', () => {
  it('vacío viaja como null, así la API lo borra (un texto vacío lo ignoraba y volvía el de antes)', () => {
    expect(recursoDeCancha(cancha({ detalle: '   ' }), 0, TURNO, []).descripcion).toBeNull()
    expect(recursoDePropiedad({ ...PROP, descripcion: '' }, 0).descripcion).toBeNull()
  })
  it('con texto, viaja recortado', () => {
    expect(recursoDeCancha(cancha({ detalle: ' Pádel · techada ' }), 0, TURNO, []).descripcion).toBe('Pádel · techada')
  })
})

describe('precios por horario: lo que se guarda', () => {
  const pagos = NEGOCIOS_DEMO.cancha.pagos
  const DESCUENTO = { dias: [0, 1, 2, 3, 4], desde: 600, hasta: 1020, ajuste: -15 }
  const ACTUAL = { negocio: { telefono: '', pagos, reglasPrecio: [] }, datos: { alquileres: { extras: [] } } }

  it('las reglas van a datos.alquileres.reglasPrecio, sin pisar lo demás', () => {
    expect(configDeCambio({ reglasPrecio: [DESCUENTO] }, ACTUAL)?.datos).toEqual({ alquileres: { extras: [], reglasPrecio: [DESCUENTO] } })
  })
  it('quitarlas todas también se guarda', () => {
    expect(configDeCambio({ reglasPrecio: [] }, { negocio: { ...ACTUAL.negocio, reglasPrecio: [DESCUENTO] }, datos: { alquileres: { reglasPrecio: [DESCUENTO] } } })?.datos).toEqual({ alquileres: { reglasPrecio: [] } })
  })
  it('si no cambiaron, no se manda nada', () => {
    expect(configDeCambio({ reglasPrecio: [] }, ACTUAL)).toBeNull()
  })
  it('recursoDeCancha copia las reglas del negocio a la cancha (de ahí las lee el servidor); sin reglas, no pone la clave', () => {
    expect(recursoDeCancha(cancha(), 0, TURNO, [], [DESCUENTO]).datos).toEqual({ foto: 'f.jpg', extras: [], reglasPrecio: [DESCUENTO] })
    expect(recursoDeCancha(cancha(), 0, TURNO, []).datos).toEqual({ foto: 'f.jpg', extras: [] })
  })
})
