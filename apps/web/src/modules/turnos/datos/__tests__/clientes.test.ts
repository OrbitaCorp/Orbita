// Clientes con todo su historial, de /reservas/clientes (10/12).
import { describe, expect, it } from 'vitest'
import type { ClienteReservas, Estado, Reserva } from '@/lib/reservasApi/tipos'
import { clienteKey, clientesDeApi, clientesDeReservas, historialDeApi, principalDe, unidasA, unirDeApi, type Unidos } from '../origen/mapear'
import { conCambios, leerDatos } from '../origen/datosConfig'
import { clientesApi } from '../origen/api'

let serie = 0
const reserva = (fecha: string, estado: Estado, extra: Partial<Reserva> = {}): Reserva => ({
  id: `res-${++serie}`, recursoId: 'r1', estado, fecha, inicioMinutos: 600, finMinutos: 630, precio: 10000, sena: 0, pagado: estado === 'COMPLETADA' ? 10000 : 0,
  clienteId: null, clienteNombre: 'Ana Paz', clienteTelefono: '11 2233-4455', clienteEmail: null, notas: null, servicio: { nombre: 'Corte' },
  creadaEn: `${fecha}T10:00:00Z`, ...extra,
}) as unknown as Reserva

describe('clientes de la API', () => {
  const api: ClienteReservas[] = [
    { clave: 'tel:1122334455', nombre: 'Ana Paz', telefono: '11 2233-4455', visitas: 14, ausencias: 2, ultimaVisita: '2026-08-14', gastado: 182000.5 },
    { clave: 'mail:beto@example.com', nombre: '', telefono: null, visitas: 0, ausencias: 0, ultimaVisita: null, gastado: 0 },
    { clave: 'ficha-9', nombre: 'Zoe', telefono: null, visitas: 3, ausencias: 0, ultimaVisita: '2025-03-02', gastado: 30000 },
  ]

  it('trae visitas, última visita y lo gastado de siempre, no de la ventana', () => {
    // En la ventana Ana tiene un turno próximo y nada atendido: sin la API, su última visita sería "—".
    const ventana = [reserva('2026-12-10', 'CONFIRMADA')]
    expect(clientesDeReservas(ventana)[0]).toMatchObject({ visitas: 0, ultima: '—' })
    const [ana, beto, zoe] = clientesApi(ventana, api, '2026-12-05')
    expect(ana).toMatchObject({ id: 'tel:1122334455', visitas: 14, ultima: '14/08', gastado: 182000.5 })
    expect(beto).toMatchObject({ nombre: 'Sin nombre', telefono: 'Sin teléfono', ultima: '—' })
    // La de otro año, con el año.
    expect(zoe).toMatchObject({ visitas: 3, ultima: '02/03/25' })
  })

  it('quien reservó recién y la API todavía no contó, va igual; sin la API, los de la ventana', () => {
    const nueva = reserva('2026-12-06', 'CONFIRMADA', { clienteNombre: 'Carla', clienteTelefono: null, clienteEmail: 'Carla@Example.com' })
    const lista = clientesDeApi(api, clientesDeReservas([nueva]), '2026-12-05')
    expect(lista.map(c => c.nombre)).toEqual(['Ana Paz', 'Carla', 'Sin nombre', 'Zoe'])
    expect(lista.find(c => c.nombre === 'Carla')?.id).toBe('mail:carla@example.com')
    expect(clientesApi([nueva], null, '2026-12-05')).toEqual(clientesDeReservas([nueva]))
  })

  it('la clave es la misma que arma el panel con cada reserva', () => {
    expect(clienteKey(reserva('2026-12-01', 'COMPLETADA'))).toBe('tel:1122334455')
    expect(clienteKey(reserva('2026-12-01', 'COMPLETADA', { clienteTelefono: '123', clienteEmail: 'X@Y.com' }))).toBe('mail:x@y.com')
    expect(clienteKey(reserva('2026-12-01', 'COMPLETADA', { clienteId: 'ficha-1' }))).toBe('ficha-1')
  })
})

describe('el historial de un cliente', () => {
  it('lo atendido y las ausencias, de lo más nuevo a lo más viejo, con el día contado desde hoy', () => {
    const lista = historialDeApi([
      reserva('2026-12-10', 'CONFIRMADA'),
      reserva('2026-12-01', 'COMPLETADA'),
      reserva('2025-10-29', 'COMPLETADA'),
      reserva('2026-08-07', 'AUSENTE'),
      reserva('2026-11-20', 'CANCELADA'),
    ], '2026-12-05', 11 * 60)
    expect(lista.map(t => [t.dia, t.estado])).toEqual([[-4, 'completado'], [-120, 'ausente'], [-402, 'completado']])
  })
})

describe('fichas unidas', () => {
  const u = (a: string, nombre = 'Otra'): Unidos[string] => ({ a, nombre, telefono: null })
  const unidos: Unidos = { 'tel:111111': u('tel:222222'), 'mail:x@y.com': u('tel:111111'), 'tel:999999': u('tel:999999') }

  it('cada clave lleva a la que queda, aunque haya cadenas, y sin dar vueltas', () => {
    expect(principalDe(unidos, 'mail:x@y.com')).toBe('tel:222222')
    expect(principalDe(unidos, 'tel:222222')).toBe('tel:222222')
    expect(principalDe({ a: u('b'), b: u('a') }, 'a')).toMatch(/^[ab]$/)
    expect(unidasA(unidos, 'tel:222222').sort()).toEqual(['mail:x@y.com', 'tel:111111'])
  })

  it('en la lista de la API se suman y queda la última visita más nueva, con el nombre de la que queda', () => {
    const api: ClienteReservas[] = [
      { clave: 'tel:111111', nombre: 'Ana (otro cel)', telefono: '111111', visitas: 2, ausencias: 1, ultimaVisita: '2026-11-30', gastado: 20000.1 },
      { clave: 'tel:222222', nombre: 'Ana Paz', telefono: '222222', visitas: 5, ausencias: 0, ultimaVisita: '2026-10-01', gastado: 50000.2 },
      { clave: 'mail:x@y.com', nombre: 'ana', telefono: null, visitas: 1, ausencias: 2, ultimaVisita: null, gastado: 0 },
      { clave: 'ficha-b', nombre: 'Beto', telefono: null, visitas: 1, ausencias: 0, ultimaVisita: '2026-12-01', gastado: 1000 },
    ]
    expect(unirDeApi(api, unidos)).toEqual([
      { clave: 'tel:222222', nombre: 'Ana Paz', telefono: '222222', visitas: 8, ausencias: 3, ultimaVisita: '2026-11-30', gastado: 70000.3 },
      api[3],
    ])
    expect(clientesDeApi(api, [], '2026-12-05', unidos).map(c => [c.nombre, c.visitas, c.ultima])).toEqual([['Ana Paz', 8, '30/11'], ['Beto', 1, '01/12']])
  })

  it('con la ventana de la agenda también se juntan', () => {
    const lista = clientesDeReservas([
      reserva('2026-12-01', 'COMPLETADA', { clienteTelefono: '111111' }),
      reserva('2026-12-02', 'COMPLETADA', { clienteTelefono: '222222' }),
    ], unidos)
    expect(lista.map(c => [c.id, c.visitas])).toEqual([['tel:222222', 2]])
  })

  it('se guardan en `datos` y lo que no tiene forma de unión queda afuera', () => {
    const datos = conCambios({ turnos: { grilla: 15 } }, { turnos: { unidos } })
    expect(leerDatos(datos).turnos.unidos).toEqual({ 'tel:111111': u('tel:222222'), 'mail:x@y.com': u('tel:111111') })
    expect(leerDatos({ turnos: { unidos: { a: { a: 'b' }, c: 'd', e: { a: 'f', nombre: 'F', telefono: '1' } } } }).turnos.unidos).toEqual({ e: { a: 'f', nombre: 'F', telefono: '1' } })
    expect(leerDatos(datos).turnos.grilla).toBe(15)
  })
})
