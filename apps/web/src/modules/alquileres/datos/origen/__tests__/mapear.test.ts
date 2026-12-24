import { describe, expect, it } from 'vitest'
import { codigoDe } from '../../index'
import type { Bloqueo as BloqueoApi, Config, Recurso, Reserva as ReservaApi, Servicio } from '@/lib/reservasApi/tipos'
import {
  alquileresDeConfig, aperturaDeHorario, bloqueosDeApi, franjasDeApi, bloqueosDeNoches, calendarioDeApi, clienteIdDe, direccionDeConfig, ingresoDeApi, publicoDeConfig, clientesDeReservas, estadoDeApi, fechaArgentina, negocioDeApi,
  negocioDelSitio, propiedadDeApi, reservaDeApi, salonDeApi, tipoDeRecurso, tipoDeRubro, unidadDeApi, momentoTxt, plazoDeSena,
} from '../mapear'

const recurso = (r: Partial<Recurso> = {}): Recurso => ({
  id: 'r1', modulo: 'ALQUILERES', tipo: 'CANCHA', nombre: 'Cancha 1', descripcion: null, cupo: 1,
  duracionMinutos: 60, pasoMinutos: 60, margenMinutos: null, maximoSeguidos: 3, precio: 45000,
  horario: null, datos: null, orden: 0, activo: true, ...r,
})

const servicio = (s: Partial<Servicio> = {}): Servicio => ({
  id: 's1', modulo: 'ALQUILERES', nombre: 'Clásico', descripcion: null, duracionMinutos: 240, precio: 200000,
  reservableOnline: true, recursoIds: [], orden: 0, activo: true, ...s,
})

const reserva = (r: Partial<ReservaApi> = {}): ReservaApi => ({
  id: 'x1', modulo: 'ALQUILERES', recursoId: 'r1', servicioId: null, codigo: 'ABCDEF', estado: 'CONFIRMADA', origen: 'TIENDA',
  inicio: '2026-11-20T20:00:00.000Z', fin: '2026-11-20T21:00:00.000Z', fecha: '2026-11-20', inicioMinutos: 1020, finMinutos: 1080,
  cantidad: 1, retenidaHasta: null, clienteId: null, clienteNombre: 'Sofía Paz', clienteTelefono: '0000 11-2233', clienteEmail: null,
  notas: null, notaInterna: null, servicio: null, extras: null, precio: 40000, sena: 0, pagado: 0, pagoMetodo: null,
  confirmadaEn: null, completadaEn: null, canceladaEn: null, canceladaPor: null, motivoCancelacion: null, reprogramaciones: 0,
  version: 1, creadaEn: '2026-11-10T15:00:00.000Z', ...r,
})

const config = (c: Partial<Config> = {}): Config => ({
  modulo: 'ALQUILERES', activo: true, confirmacion: 'AUTOMATICA', retencionMinutos: 15, anticipacionMinimaMinutos: 0,
  anticipacionMaximaDias: 180, cancelacionHastaHoras: 48, reprogramacionHastaHoras: 48, reprogramacionesMaximas: 1,
  senaPorcentaje: 30, senaReembolsable: true, maximoActivasPorCliente: 0, listaDeEspera: false, margenMinutos: 0, horario: {}, ...c,
})

describe('fechaArgentina', () => {
  it('toma el día de Argentina (UTC−3), no el de UTC', () => {
    expect(fechaArgentina('2026-11-20T13:00:00.000Z')).toBe('2026-11-20')
    expect(fechaArgentina('2026-11-21T02:30:00.000Z')).toBe('2026-11-20')
  })
})

describe('tipoDeRecurso y tipoDeRubro', () => {
  it('cada modo tiene su tipo de recurso', () => {
    expect(tipoDeRecurso('cancha')).toBe('CANCHA')
    expect(tipoDeRecurso('bloque')).toBe('SALON')
    expect(tipoDeRecurso('estadia')).toBe('ALOJAMIENTO')
  })
  it('el modo sale del primer subrubro conocido', () => {
    expect(tipoDeRubro(['cabana'])).toEqual({ tipo: 'estadia', rubro: 'cabana' })
    expect(tipoDeRubro(['no-existe', 'salon-cumples'])).toEqual({ tipo: 'bloque', rubro: 'salon-cumples' })
  })
  it('sin subrubro conocido, canchas', () => {
    expect(tipoDeRubro(['no-existe'])).toEqual({ tipo: 'cancha', rubro: 'canchas' })
    expect(tipoDeRubro(null)).toEqual({ tipo: 'cancha', rubro: 'canchas' })
  })
})

describe('estadoDeApi', () => {
  it('traduce los siete estados', () => {
    expect(estadoDeApi('VENCIDA')).toBeNull()
    expect(estadoDeApi('RETENIDA')).toBe('pendiente')
    expect(estadoDeApi('PENDIENTE')).toBe('pendiente')
    expect(estadoDeApi('CONFIRMADA')).toBe('confirmada')
    expect(estadoDeApi('COMPLETADA')).toBe('completada')
    expect(estadoDeApi('AUSENTE')).toBe('cancelada')
    expect(estadoDeApi('CANCELADA')).toBe('cancelada')
  })
})

describe('unidadDeApi', () => {
  it('la tarifa por hora sale del precio de la franja', () => {
    const u = unidadDeApi(recurso({ precio: 30000, duracionMinutos: 30, descripcion: 'Pádel', datos: { foto: '/f.jpg' } }))
    expect(u).toEqual({ id: 'r1', nombre: 'Cancha 1', detalle: 'Pádel', tarifaHora: 60000, foto: '/f.jpg' })
  })
})

describe('salonDeApi', () => {
  it('los paquetes son los servicios activos de ese salón', () => {
    const salon = recurso({ id: 'sa', tipo: 'SALON', duracionMinutos: 240, margenMinutos: 60, datos: { capacidad: 60, deposito: 50000 } })
    const s = salonDeApi(salon, [
      servicio({ id: 'p1', recursoIds: ['sa'], descripcion: 'Torta\nDJ' }),
      servicio({ id: 'p2', recursoIds: ['otro'] }),
      servicio({ id: 'p3', recursoIds: ['sa'], activo: false }),
    ])
    expect(s.duracionBloque).toBe(240)
    expect(s.limpieza).toBe(60)
    expect(s.capacidad).toBe(60)
    expect(s.deposito).toBe(50000)
    expect(s.paquetes).toEqual([{ id: 'p1', nombre: 'Clásico', precio: 200000, hastaInvitados: 60, incluye: ['Torta', 'DJ'] }])
  })
})

describe('propiedadDeApi', () => {
  it('lee check-in, noches mínimas y la tarifa de datos, con los defaults del servidor', () => {
    const p = propiedadDeApi(recurso({ tipo: 'ALOJAMIENTO', precio: 80000, datos: { checkIn: 900, nochesMinimas: 2, tarifa: { limpieza: 15000 } } }))
    expect(p.checkIn).toBe(900)
    expect(p.checkOut).toBe(600)
    expect(p.tarifa).toEqual({ precioNoche: 80000, temporadas: [], finDeSemanaPct: 0, limpieza: 15000, minNoches: 2 })
    expect(p.modalidad).toBe('noche')
  })
  it('un campo con otro tipo toma el default', () => {
    const p = propiedadDeApi(recurso({ tipo: 'ALOJAMIENTO', datos: { huespedes: 'cuatro', tipo: 'Castillo' } }))
    expect(typeof p.huespedes).toBe('number')
    expect(p.tipo).toBe('Cabaña')
  })
})

describe('reservaDeApi', () => {
  it('una estadía va con entrada y salida en días de Argentina', () => {
    const r = reservaDeApi(reserva({ fecha: '2026-11-20', inicio: '2026-11-20T17:00:00.000Z', fin: '2026-11-23T13:00:00.000Z' }), 'estadia')
    expect(r?.entrada).toBe('2026-11-20')
    expect(r?.salida).toBe('2026-11-23')
    expect(r?.fecha).toBeUndefined()
  })
  it('una cancha va con fecha, inicio y fin', () => {
    const r = reservaDeApi(reserva(), 'cancha')
    expect(r).toMatchObject({ fecha: '2026-11-20', inicio: 1020, fin: 1080, unidadId: 'r1', estado: 'confirmada', creada: '2026-11-10' })
  })
  it('una vencida no se muestra', () => {
    expect(reservaDeApi(reserva({ estado: 'VENCIDA' }), 'cancha')).toBeNull()
  })
  it('la seña pagada y el saldo salen de lo pagado', () => {
    const r = reservaDeApi(reserva({ sena: 10000, pagado: 10000, precio: 40000 }), 'cancha')
    expect(r?.senaPagada).toBe(true)
    expect(r?.saldoPagado).toBe(false)
    expect(r?.total).toBe(40000)
  })
  it('los extras van por id y la nota interna gana', () => {
    const r = reservaDeApi(reserva({ extras: [{ id: 'luz', nombre: 'Luz', precio: 5000 }], notas: 'del cliente', notaInterna: 'del negocio' }), 'cancha')
    expect(r?.extras).toEqual(['luz'])
    expect(r?.nota).toBe('del negocio')
  })
})

describe('clientes', () => {
  it('sin ficha, el cliente es su teléfono (solo dígitos)', () => {
    expect(clienteIdDe(reserva({ clienteTelefono: '3757 55-0101' }))).toBe('tel:3757550101')
    expect(clienteIdDe(reserva({ clienteTelefono: null, clienteEmail: 'Ana@Mail.com' }))).toBe('mail:ana@mail.com')
    expect(clienteIdDe(reserva({ clienteTelefono: null, clienteEmail: null, clienteNombre: 'Ana Gil' }))).toBe('nom:ana gil')
    expect(clienteIdDe(reserva({ clienteId: 'c-9' }))).toBe('c-9')
  })
  it('dos reservas con el mismo teléfono son un solo cliente', () => {
    const cs = clientesDeReservas([reserva({ id: 'a', clienteTelefono: '3757 55-0101' }), reserva({ id: 'b', clienteTelefono: '3757550101' })])
    expect(cs).toHaveLength(1)
    expect(cs[0]).toMatchObject({ id: 'tel:3757550101', nombre: 'Sofía Paz', telefono: '3757 55-0101' })
  })
})

describe('bloqueosDeApi', () => {
  const b = (x: Partial<BloqueoApi> = {}): BloqueoApi => ({
    id: 'b1', modulo: 'ALQUILERES', recursoId: 'a', inicio: '2026-11-25T03:00:00.000Z', fin: '2026-11-27T03:00:00.000Z', motivo: 'Pintura', createdAt: '2026-11-01T00:00:00.000Z', ...x,
  })
  it('un bloqueo de una unidad queda con sus días de Argentina', () => {
    expect(bloqueosDeApi([b()], ['a', 'b'])).toEqual([{ id: 'b1', unidadId: 'a', desde: '2026-11-25', hasta: '2026-11-27', motivo: 'Pintura', origen: 'dueno' }])
  })
  it('un bloqueo de todo el negocio se reparte en cada unidad', () => {
    const bs = bloqueosDeApi([b({ recursoId: null, motivo: null })], ['a', 'b'])
    expect(bs.map(x => x.unidadId)).toEqual(['a', 'b'])
    expect(new Set(bs.map(x => x.id)).size).toBe(2)
    expect(bs[0].motivo).toBe('Bloqueado')
  })
})

describe('aperturaDeHorario', () => {
  it('los días van con lunes en 0 y el tramo del más temprano al más tarde', () => {
    expect(aperturaDeHorario({ '1': [[540, 780], [960, 1320]], '6': [[600, 1200]] }, 'cancha')).toEqual({ dias: [0, 5], desde: 540, hasta: 1320 })
    expect(aperturaDeHorario({ '0': [[600, 1200]] }, 'bloque')).toEqual({ dias: [6], desde: 600, hasta: 1200 })
  })
  it('sin horario, la estadía está abierta siempre (no tiene apertura)', () => {
    expect(aperturaDeHorario(null, 'estadia')).toEqual({ dias: [0, 1, 2, 3, 4, 5, 6], desde: 0, hasta: 1440 })
    expect(aperturaDeHorario({}, 'estadia')).toEqual({ dias: [0, 1, 2, 3, 4, 5, 6], desde: 0, hasta: 1440 })
  })
  it('sin horario, canchas y salones están cerrados, como los trata el servidor', () => {
    expect(aperturaDeHorario({}, 'cancha').dias).toEqual([])
    expect(aperturaDeHorario(null, 'bloque').dias).toEqual([])
  })
})

describe('reservaDeApi sin recurso conocido', () => {
  it('la forma sale del modo del negocio, no del recurso', () => {
    const r = reservaDeApi(reserva({ recursoId: 'borrado', fecha: '2026-11-20', fin: '2026-11-22T13:00:00.000Z' }), 'estadia')
    expect(r).toMatchObject({ unidadId: 'borrado', entrada: '2026-11-20', salida: '2026-11-22' })
  })
})

describe('negocioDeApi', () => {
  it('arma el negocio con la config, los recursos de su modo y los defaults de lo que la API no guarda', () => {
    const n = negocioDeApi({
      tipo: 'cancha', rubro: 'canchas',
      negocio: { nombre: 'Complejo', slug: 'complejo', telefono: null },
      config: config({ senaPorcentaje: 50, cancelacionHastaHoras: 24, horario: { '1': [[540, 1380]] } }),
      recursos: [
        recurso({ id: 'c1', datos: { extras: [{ id: 'luz', nombre: 'Luz', precio: 5000 }] } }),
        recurso({ id: 'c2', datos: { extras: [{ id: 'luz', nombre: 'Luz', precio: 5000 }, { id: 'pel', nombre: 'Pelotas', precio: 3000 }] } }),
      ],
      servicios: [],
      bloqueos: [],
    })
    expect(n.senaPct).toBe(50)
    expect(n.cancelaHastaHoras).toBe(24)
    expect(n.unidades.map(u => u.id)).toEqual(['c1', 'c2'])
    expect(n.extras.map(e => e.id)).toEqual(['luz', 'pel'])
    expect(n.reglasPrecio).toEqual([])
    expect(n.pasoMin).toBe(60)
    expect(n.maxFranjas).toBe(3)
    expect(n.mensajes).toHaveLength(4)
    expect(n.equipo).toEqual([])
    expect(n.calendariosExternos).toEqual([])
    expect(n.telefono).toBe('')
  })
})

describe('negocioDeApi: el turno, los extras y la dirección de un negocio por hora', () => {
  const LUZ = { id: 'luz', nombre: 'Luz', precio: 5000 }
  const base = { tipo: 'cancha' as const, rubro: 'canchas', negocio: { nombre: 'Complejo', slug: 'complejo', telefono: null }, servicios: [], bloqueos: [] }

  it('sin ninguna cancha, el turno y los extras salen de la config', () => {
    const n = negocioDeApi({ ...base, recursos: [], config: { ...config(), datos: { alquileres: { turno: { duracionMin: 90, pasoMin: 30, maxFranjas: 2 }, extras: [LUZ] } } } })
    expect([n.duracionMin, n.pasoMin, n.maxFranjas, n.extras]).toEqual([90, 30, 2, [LUZ]])
  })
  it('con canchas, manda la config: es donde el dueño lo guardó', () => {
    const n = negocioDeApi({ ...base, recursos: [recurso({ duracionMinutos: 60, pasoMinutos: 60, maximoSeguidos: 3, datos: { extras: [] } })], config: { ...config(), datos: { alquileres: { turno: { duracionMin: 90, pasoMin: 90, maxFranjas: 1 }, extras: [LUZ] } } } })
    expect([n.duracionMin, n.pasoMin, n.maxFranjas, n.extras]).toEqual([90, 90, 1, [LUZ]])
  })
  it('una config que no tiene el turno ni los extras (un negocio de antes): valen los de las canchas', () => {
    const n = negocioDeApi({ ...base, recursos: [recurso({ duracionMinutos: 60, pasoMinutos: 30, maximoSeguidos: 3, datos: { extras: [LUZ] } })], config: { ...config(), datos: { publico: { alias: 'x' } } } })
    expect([n.duracionMin, n.pasoMin, n.maxFranjas, n.extras]).toEqual([60, 30, 3, [LUZ]])
  })
  it('sin config y sin canchas: 60, 60 y 1, sin extras', () => {
    const n = negocioDeApi({ ...base, recursos: [], config: config() })
    expect([n.duracionMin, n.pasoMin, n.maxFranjas, n.extras]).toEqual([60, 60, 1, []])
  })
  it('un turno mal guardado en la config no se usa', () => {
    const n = negocioDeApi({ ...base, recursos: [], config: { ...config(), datos: { alquileres: { turno: { duracionMin: 'noventa' }, extras: 'luz' } } } })
    expect([n.duracionMin, n.pasoMin, n.maxFranjas, n.extras]).toEqual([60, 60, 1, []])
  })
  it('la dirección es la que cargó en su panel; si no, la del negocio', () => {
    expect(negocioDeApi({ ...base, recursos: [], config: { ...config(), datos: { publico: { direccion: 'Av. Brasil 120' } } } }).direccion).toBe('Av. Brasil 120')
    expect(negocioDeApi({ ...base, negocio: { ...base.negocio, direccion: 'Ruta 12' }, recursos: [], config: config() }).direccion).toBe('Ruta 12')
    expect(direccionDeConfig({ direccion: 'Av. Brasil 120' })).toBe('Av. Brasil 120')
    expect(direccionDeConfig({ direccion: 7 })).toBe('')
    expect(direccionDeConfig(null)).toBe('')
  })
  it('alquileresDeConfig lee con cuidado: lo que falta o no tiene la forma queda en null', () => {
    const R = { dias: [5, 6], desde: 1080, hasta: 1440, ajuste: 20 }
    expect(alquileresDeConfig({ alquileres: { turno: { duracionMin: 90, pasoMin: 30, maxFranjas: 2 }, extras: [LUZ], reglasPrecio: [R] } })).toEqual({ turno: { duracionMin: 90, pasoMin: 30, maxFranjas: 2 }, extras: [LUZ], reglasPrecio: [R] })
    expect(alquileresDeConfig({ alquileres: { turno: { duracionMin: 90 }, reglasPrecio: [{ dias: 'finde' }] } })).toEqual({ turno: null, extras: null, reglasPrecio: null })
    expect(alquileresDeConfig(null)).toEqual({ turno: null, extras: null, reglasPrecio: null })
  })
  it('las reglas de precio del negocio salen de la config; si no las tiene, de la primera cancha; si no, ninguna', () => {
    const R = { dias: [5, 6], desde: 1080, hasta: 1440, ajuste: 20 }
    const base = { tipo: 'cancha' as const, rubro: 'canchas', negocio: { nombre: 'C', slug: 'c', telefono: null }, servicios: [], bloqueos: [] }
    expect(negocioDeApi({ ...base, recursos: [], config: { ...config(), datos: { alquileres: { reglasPrecio: [R] } } } }).reglasPrecio).toEqual([R])
    expect(negocioDeApi({ ...base, recursos: [recurso({ datos: { reglasPrecio: [R] } })], config: config() }).reglasPrecio).toEqual([R])
    expect(negocioDeApi({ ...base, recursos: [recurso()], config: config() }).reglasPrecio).toEqual([])
  })
})

describe('bloqueosDeNoches', () => {
  it('junta las noches seguidas en un rango que termina el día en que ya se puede entrar', () => {
    const b = bloqueosDeNoches({ recursoId: 'p1', ocupadas: ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-20'] })
    expect(b.map(x => [x.unidadId, x.desde, x.hasta])).toEqual([['p1', '2026-12-10', '2026-12-13'], ['p1', '2026-12-20', '2026-12-21']])
  })
  it('no depende del orden ni de noches repetidas, y sin noches no hay nada', () => {
    expect(bloqueosDeNoches({ recursoId: 'p1', ocupadas: ['2026-12-11', '2026-12-10', '2026-12-11'] }).map(x => [x.desde, x.hasta])).toEqual([['2026-12-10', '2026-12-12']])
    expect(bloqueosDeNoches({ recursoId: 'p1', ocupadas: [] })).toEqual([])
  })
  it('cruza el fin de mes', () => {
    expect(bloqueosDeNoches({ recursoId: 'p1', ocupadas: ['2026-12-31', '2027-01-01'] }).map(x => [x.desde, x.hasta])).toEqual([['2026-12-31', '2027-01-02']])
  })
})

describe('negocioDelSitio', () => {
  const tienda = {
    business: { name: 'Cabañas del Monte SRL', subdomain: 'cabanas-del-monte', subrubros: ['cabana'] },
    appearance: { storeName: 'Cabañas del Monte', tagline: 'A diez minutos de las Cataratas', logoUrl: null },
    contact: { whatsapp: '0000 15-0000' },
    payment: { transferAlias: 'monte.cabanas', transferHolder: 'Monte SRL' },
  }
  const alojamiento = (id: string, datos: Record<string, unknown> = {}) => recurso({
    id, tipo: 'ALOJAMIENTO', nombre: `Cabaña ${id}`, precio: 90000, duracionMinutos: null,
    datos: { nochesMinimas: 2, fotos: ['/a.jpg'], direccion: 'Ruta 12 km 5', ciudad: 'Puerto Iguazú', tarifa: { temporadas: [{ id: 't', nombre: 'Alta', desde: '2026-12-20', hasta: '2027-01-10', precioNoche: 150000 }], finDeSemanaPct: 20, limpieza: 8000 }, ...datos },
  })

  it('arma el negocio de estadía con lo público: nombre, contacto, propiedades y noches ocupadas', () => {
    const { tipo, negocio } = negocioDelSitio({
      tienda, config: config({ senaPorcentaje: 30, cancelacionHastaHoras: 48 }),
      recursos: [alojamiento('p1'), alojamiento('p2')],
      noches: [{ recursoId: 'p1', ocupadas: ['2026-12-10', '2026-12-11'] }, { recursoId: 'p2', ocupadas: [] }],
    })
    expect(tipo).toBe('estadia')
    expect(negocio).toMatchObject({ nombre: 'Cabañas del Monte', descripcion: 'A diez minutos de las Cataratas', slug: 'cabanas-del-monte', telefono: '0000 15-0000', direccion: 'Ruta 12 km 5', ciudad: 'Puerto Iguazú', senaPct: 30 })
    expect(negocio.propiedades.map(p => p.id)).toEqual(['p1', 'p2'])
    expect(negocio.bloqueos.map(b => [b.unidadId, b.desde, b.hasta])).toEqual([['p1', '2026-12-10', '2026-12-12']])
    expect(negocio.pagos).toMatchObject({ alias: 'monte.cabanas', titular: 'Monte SRL' })
  })

  it('muestra la tarifa completa, que es la que cobra el servidor: temporadas, fin de semana y limpieza', () => {
    const { negocio } = negocioDelSitio({ tienda, config: config(), recursos: [alojamiento('p1')], noches: [] })
    expect(negocio.propiedades[0].tarifa).toEqual({ precioNoche: 90000, temporadas: [{ id: 't', nombre: 'Alta', desde: '2026-12-20', hasta: '2027-01-10', precioNoche: 150000 }], finDeSemanaPct: 20, limpieza: 8000, minNoches: 2 })
  })

  it('una propiedad guardada como "por mes" se ofrece por noche: el servidor todavía no cobra por mes', () => {
    const { negocio } = negocioDelSitio({ tienda, config: config(), recursos: [alojamiento('p1', { modalidad: 'mes', mensual: { precioMes: 500000, minMeses: 3, maxMeses: 12, deposito: 0 } })], noches: [] })
    expect(negocio.propiedades[0].modalidad).toBe('noche')
  })

  it('el WhatsApp y el alias que el negocio cargó en su panel mandan sobre los de la tienda', () => {
    const { negocio } = negocioDelSitio({ tienda, config: { ...config(), publico: { alias: 'cabanas.reservas', titular: 'Ana Monte', telefono: '0000 15-1111' } }, recursos: [alojamiento('p1')], noches: [] })
    expect(negocio.telefono).toBe('0000 15-1111')
    expect(negocio.pagos).toMatchObject({ alias: 'cabanas.reservas', titular: 'Ana Monte' })
  })

  it('sin nombre de tienda usa el del negocio; sin contacto ni alias, quedan vacíos', () => {
    const { negocio } = negocioDelSitio({
      tienda: { business: tienda.business, appearance: null, contact: null, payment: null },
      config: config(), recursos: [alojamiento('p1', { direccion: '', ciudad: '' })], noches: [],
    })
    expect(negocio).toMatchObject({ nombre: 'Cabañas del Monte SRL', descripcion: '', telefono: '', direccion: '', ciudad: '' })
    expect(negocio.pagos.alias).toBe('')
  })

  it('deja afuera lo que no es del modo del negocio', () => {
    const { negocio } = negocioDelSitio({ tienda, config: config(), recursos: [alojamiento('p1'), recurso({ id: 'c1', tipo: 'CANCHA' })], noches: [] })
    expect(negocio.propiedades.map(p => p.id)).toEqual(['p1'])
    expect(negocio.unidades).toEqual([])
  })
})

describe('el sitio de un negocio por hora', () => {
  const tienda = { business: { name: 'Complejo', subdomain: 'complejo', subrubros: ['canchas'] }, appearance: null, contact: { whatsapp: '0000 15-0000' }, payment: null }

  it('franjasDeApi: las franjas del servidor tal cual, libres si queda lugar', () => {
    expect(franjasDeApi({ fecha: '2026-12-05', recursoId: 'c1', duracionMinutos: 60, cerrado: false, franjas: [{ inicioMinutos: 1200, finMinutos: 1260, libres: 1, cupo: 1, seguidas: 2 }, { inicioMinutos: 1260, finMinutos: 1320, libres: 0, cupo: 1 }] }))
      .toEqual([{ inicio: 1200, fin: 1260, libre: true }, { inicio: 1260, fin: 1320, libre: false }])
  })
  it('un día cerrado no tiene franjas, aunque el servidor mande alguna', () => {
    expect(franjasDeApi({ fecha: '2026-12-05', recursoId: 'c1', duracionMinutos: 60, cerrado: true, franjas: [{ inicioMinutos: 1200, finMinutos: 1260, libres: 1, cupo: 1 }] })).toEqual([])
  })
  it('arma el negocio con sus canchas, el turno que tienen, sus extras y el horario', () => {
    const cancha = recurso({ id: 'c1', nombre: 'Cancha 1', precio: 60000, duracionMinutos: 90, pasoMinutos: 90, maximoSeguidos: 2, datos: { foto: '/c.jpg', extras: [{ id: 'luz', nombre: 'Luz', precio: 5000 }] } })
    const { tipo, negocio } = negocioDelSitio({ tienda, config: config({ horario: { '1': [[540, 1440]] } }), recursos: [cancha], noches: [] })
    expect(tipo).toBe('cancha')
    expect(negocio.unidades).toEqual([{ id: 'c1', nombre: 'Cancha 1', detalle: '', tarifaHora: 40000, foto: '/c.jpg', propio: { duracionMin: 90, maxFranjas: 2, extras: [{ id: 'luz', nombre: 'Luz', precio: 5000 }], reglasPrecio: [] } }])
    // El sitio no ve `datos` de la config: el turno y los extras salen de las canchas.
    expect([negocio.duracionMin, negocio.pasoMin, negocio.maxFranjas]).toEqual([90, 90, 2])
    expect(negocio.extras).toEqual([{ id: 'luz', nombre: 'Luz', precio: 5000 }])
    expect(negocio.apertura).toEqual({ dias: [0], desde: 540, hasta: 1440 })
  })
  it('muestra la dirección que el negocio cargó en su panel', () => {
    const { negocio } = negocioDelSitio({ tienda, config: { ...config(), publico: { direccion: 'Av. Brasil 120', telefono: '0000 15-1111' } }, recursos: [recurso({ id: 'c1' })], noches: [] })
    expect(negocio.direccion).toBe('Av. Brasil 120')
    expect(negocio.telefono).toBe('0000 15-1111')
  })
  it('cada cancha trae lo que tiene guardado: después de un guardado a medias puede no coincidir con el resto', () => {
    const LUZ = { id: 'luz', nombre: 'Luz', precio: 5000 }
    const alDia = recurso({ id: 'c1', precio: 60000, duracionMinutos: 90, pasoMinutos: 90, maximoSeguidos: 2, datos: { foto: '', extras: [LUZ] }, orden: 0 })
    const atrasada = recurso({ id: 'c2', precio: 40000, duracionMinutos: 60, pasoMinutos: 60, maximoSeguidos: 3, datos: { foto: '', extras: [] }, orden: 1 })
    const { negocio } = negocioDelSitio({ tienda, config: config(), recursos: [alDia, atrasada], noches: [] })
    expect(negocio.unidades.map(u => u.propio)).toEqual([
      { duracionMin: 90, maxFranjas: 2, extras: [LUZ], reglasPrecio: [] },
      { duracionMin: 60, maxFranjas: 3, extras: [], reglasPrecio: [] },
    ])
  })
  it('el panel no lo necesita: sus canchas no lo traen', () => {
    const n = negocioDeApi({ tipo: 'cancha', rubro: 'canchas', negocio: { nombre: 'C', slug: 'c', telefono: null }, config: config(), recursos: [recurso({ id: 'c1' })], servicios: [], bloqueos: [] })
    expect(n.unidades[0]).not.toHaveProperty('propio')
  })
  it('un negocio real calcula la seña al peso, como el servidor', () => {
    expect(negocioDelSitio({ tienda, config: config(), recursos: [recurso({ id: 'c1' })], noches: [] }).negocio.pagos.senaAlPeso).toBe(true)
  })
  it('sin dirección cargada queda vacía (el sitio no muestra dónde)', () => {
    expect(negocioDelSitio({ tienda, config: config(), recursos: [recurso({ id: 'c1' })], noches: [] }).negocio.direccion).toBe('')
  })
})

describe('lo propio de Alquileres en los campos libres', () => {
  it('cuántos huéspedes vienen sale de datos de la reserva, solo en una estadía y si es un número', () => {
    const base = { fecha: '2026-11-20', fin: '2026-11-22T13:00:00.000Z' }
    expect(reservaDeApi(reserva({ ...base, datos: { huespedes: 3, canal: 'sitio' } }), 'estadia')?.huespedes).toBe(3)
    expect(reservaDeApi(reserva({ ...base, datos: { huespedes: 'tres' } }), 'estadia')).not.toHaveProperty('huespedes')
    expect(reservaDeApi(reserva({ ...base, datos: null }), 'estadia')).not.toHaveProperty('huespedes')
    expect(reservaDeApi(reserva({ datos: { huespedes: 3 } }), 'cancha')).not.toHaveProperty('huespedes')
  })
  it('publicoDeConfig lee con cuidado: lo que falta o no es texto queda vacío', () => {
    expect(publicoDeConfig({ alias: 'a.b', titular: 7 })).toEqual({ alias: 'a.b', titular: '', telefono: '' })
    expect(publicoDeConfig(null)).toEqual({ alias: '', titular: '', telefono: '' })
    expect(publicoDeConfig(['alias'])).toEqual({ alias: '', titular: '', telefono: '' })
  })
  it('el panel lee el alias y el WhatsApp de datos.publico de su config', () => {
    const n = negocioDeApi({
      tipo: 'estadia', rubro: 'cabana', negocio: { nombre: 'Monte', slug: 'monte', telefono: null },
      config: config({ datos: { publico: { alias: 'monte.cabanas', titular: 'Monte SRL', telefono: '0000 15-0000' }, mensajes: {} } }),
      recursos: [], servicios: [], bloqueos: [],
    })
    expect(n.telefono).toBe('0000 15-0000')
    expect(n.pagos).toMatchObject({ alias: 'monte.cabanas', titular: 'Monte SRL' })
  })
})

describe('el código de una reserva', () => {
  it('en un negocio real es el que generó la API: el mismo que recibió quien reservó', () => {
    const r = reservaDeApi(reserva({ id: '7676e461-8209-46d0-a39b-6282f2bdf09b', codigo: 'Q2R4PS' }), 'cancha')
    expect(r?.codigo).toBe('Q2R4PS')
    expect(codigoDe(r!)).toBe('Q2R4PS')
  })
  it('en la demo, que no tiene código, sale del id', () => {
    expect(codigoDe({ id: 'n1abcdef' })).toBe('ABCDEF')
  })
})

describe('calendarios de Airbnb', () => {
  const bloqueo = (b: Partial<BloqueoApi>): BloqueoApi => ({ id: 'b1', modulo: 'ALQUILERES', recursoId: 'p1', inicio: '2026-12-20T18:00:00.000Z', fin: '2026-12-27T13:00:00.000Z', motivo: 'Airbnb', createdAt: '2026-11-25T00:00:00.000Z', ...b })

  it('un bloqueo que vino de un calendario sale como "ical", con el calendario del que vino', () => {
    const [b] = bloqueosDeApi([bloqueo({ origen: 'ICAL', calendarioId: 'cal-1', externoTipo: 'RESERVADO' })], ['p1'])
    expect(b).toMatchObject({ unidadId: 'p1', desde: '2026-12-20', hasta: '2026-12-27', origen: 'ical', calendarioId: 'cal-1', motivo: 'Airbnb' })
  })
  it('uno de Airbnb dice si allá es una reserva o un cierre a mano; uno del dueño no lleva ese dato', () => {
    expect(bloqueosDeApi([bloqueo({ origen: 'ICAL', calendarioId: 'cal-1', externoTipo: 'RESERVADO' })], ['p1'])[0].externoTipo).toBe('RESERVADO')
    expect(bloqueosDeApi([bloqueo({ origen: 'ICAL', calendarioId: 'cal-1', externoTipo: 'CERRADO' })], ['p1'])[0].externoTipo).toBe('CERRADO')
    expect(bloqueosDeApi([bloqueo({ origen: 'ICAL', calendarioId: 'cal-1' })], ['p1'])[0]).not.toHaveProperty('externoTipo')
    expect(bloqueosDeApi([bloqueo({ origen: 'DUENO' })], ['p1'])[0]).not.toHaveProperty('externoTipo')
  })
  it('una reserva dice por dónde entró: la que cargó el negocio es "directo", la del sitio es "sitio"', () => {
    expect(reservaDeApi(reserva({ origen: 'PANEL' }), 'cancha')?.canal).toBe('directo')
    expect(reservaDeApi(reserva({ origen: 'TIENDA' }), 'cancha')?.canal).toBe('sitio')
    expect(reservaDeApi(reserva({ origen: 'PANEL', datos: { canal: 'sitio' } }), 'cancha')?.canal).toBe('sitio')
  })
  it('uno del dueño (o de una API que todavía no manda el origen) sigue siendo del dueño', () => {
    expect(bloqueosDeApi([bloqueo({ origen: 'DUENO' })], ['p1'])[0].origen).toBe('dueno')
    expect(bloqueosDeApi([bloqueo({})], ['p1'])[0]).not.toHaveProperty('calendarioId')
    expect(bloqueosDeApi([bloqueo({})], ['p1'])[0].origen).toBe('dueno')
  })
  it('ingresoDeApi traduce una estadía importada: la propiedad, el neto y el bruto; sin huésped no deja la clave', () => {
    const fila = { id: 'i1', recursoId: 'p1', canal: 'airbnb' as const, codigo: 'HM1', entrada: '2026-12-20', salida: '2026-12-27', noches: 7, huesped: 'Ana', montoBruto: 597400, comision: 17400, limpieza: 10000, montoNeto: 580000, moneda: 'ARS' }
    expect(ingresoDeApi(fila)).toEqual({ id: 'i1', unidadId: 'p1', canal: 'airbnb', codigo: 'HM1', entrada: '2026-12-20', salida: '2026-12-27', noches: 7, huesped: 'Ana', neto: 580000, bruto: 597400, comision: 17400, moneda: 'ARS' })
    expect(ingresoDeApi({ ...fila, huesped: null })).not.toHaveProperty('huesped')
  })
  it('calendarioDeApi traduce el estado: cuándo se bajó, por qué falló y con qué reservas choca', () => {
    const c = calendarioDeApi({
      id: 'cal-1', recursoId: 'p1', nombre: 'Airbnb', url: 'https://www.airbnb.com/calendar/ical/1.ics', activo: true,
      ultimaSync: '2026-11-25T13:10:00.000Z', ultimoError: null,
      conflictos: [{ reservaId: 'x1', codigo: 'Q2R4PS', desde: '2026-12-21', hasta: '2026-12-24' }],
    }, '2026-11-25')
    expect(c).toEqual({
      id: 'cal-1', unidadId: 'p1', nombre: 'Airbnb', url: 'https://www.airbnb.com/calendar/ical/1.ics',
      ultimaSync: '2026-11-25', ultimaSyncEn: '2026-11-25T13:10:00.000Z',
      conflictos: [{ reservaId: 'x1', codigo: 'Q2R4PS', entrada: '2026-12-21', salida: '2026-12-24' }],
    })
  })
  it('uno que nunca se bajó o que falló lo dice', () => {
    const base = { id: 'cal-1', recursoId: 'p1', nombre: 'Airbnb', url: 'u', activo: true, conflictos: [] }
    const nunca = calendarioDeApi({ ...base, ultimaSync: null, ultimoError: null }, '2026-11-25')
    expect(nunca.ultimaSync).toBe('2026-11-25')
    expect(nunca).not.toHaveProperty('ultimaSyncEn')
    expect(calendarioDeApi({ ...base, ultimaSync: '2026-11-25T13:10:00.000Z', ultimoError: 'Airbnb respondió 403.' }, '2026-11-25').error).toBe('Airbnb respondió 403.')
  })
})

describe('el plazo de la seña', () => {
  const p = { estado: 'PENDIENTE' as const, retenidaHasta: '2026-12-25T13:40:00.000Z', pagado: 0 }
  it('solo una pendiente sin ningún pago se libera sola', () => {
    expect(plazoDeSena(p)).toBe(p.retenidaHasta)
    expect(plazoDeSena({ ...p, pagado: 1000 })).toBeNull()
    expect(plazoDeSena({ ...p, estado: 'RETENIDA' })).toBeNull()
    expect(plazoDeSena({ ...p, retenidaHasta: null })).toBeNull()
  })
  it('se dice en hora de Argentina, también cuando cambia el día', () => {
    expect(momentoTxt(p.retenidaHasta)).toBe('viernes 25 de diciembre a las 10:40')
    expect(momentoTxt('2026-12-26T01:05:00.000Z')).toBe('viernes 25 de diciembre a las 22:05')
  })
})

describe('el cobro online', () => {
  it('sale de la config; una API que no lo manda es que no se cobra', () => {
    const p = { tipo: 'estadia' as const, rubro: 'cabanas', negocio: { nombre: 'Cabañas', slug: 'cab' } as never, recursos: [], servicios: [], bloqueos: [] }
    expect(negocioDeApi({ ...p, config: config({ senaOnline: true }) }).pagos.mpConectado).toBe(true)
    expect(negocioDeApi({ ...p, config: config() }).pagos.mpConectado).toBe(false)
  })
})
