// Lo de todos los días en un alojamiento: Hoy, la lista, cambiar una reserva, cobrar y contestar por WhatsApp.
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { NEGOCIOS_DEMO, pagadoDe, type NegocioAlquiler, type Propiedad, type Reserva } from '../../datos'
import { pasosDeCambio, pedidoDeReserva } from '../../datos/origen/escribir'
import { cambioPorPago, motivoDeNoMover } from '../CambiosReserva'
import { diaDe, ocupadasEstaNoche } from '../diaDeHoy'
import { reservasDe } from '../ListaReservas'
import { respuestaWhatsApp } from '../respuesta'
import { Detalle } from '../Reservas'

vi.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: () => Promise.resolve(true) }) }))

const HOY = '2027-01-10'
const r = (id: string, entrada: string, salida: string, c: Partial<Reserva> = {}): Reserva => ({
  id, unidadId: 'a', clienteId: id, estado: 'confirmada', creada: '2026-12-01', entrada, salida, extras: [], total: 100000, sena: 30000, senaPagada: true, saldoPagado: false, pagado: 30000, ...c,
})
const prop = (id: string, c: Partial<Propiedad> = {}): Propiedad => ({ ...NEGOCIOS_DEMO.estadia.propiedades[0], id, nombre: `Cabaña ${id}`, modalidad: 'noche', tarifa: { precioNoche: 50000, temporadas: [], finDeSemanaPct: 0, limpieza: 0, minNoches: 2 }, ...c })
const negocio: NegocioAlquiler = { ...NEGOCIOS_DEMO.estadia, propiedades: [prop('a'), prop('b')], bloqueos: [] }

describe('Hoy', () => {
  const lista = [
    r('sale', '2027-01-07', HOY), r('llega', HOY, '2027-01-12'), r('esta', '2027-01-08', '2027-01-13', { unidadId: 'b' }),
    r('pend', '2027-01-20', '2027-01-22', { estado: 'pendiente', senaPagada: false, pagado: 0, seLibera: '2027-01-12T00:00:00Z' }),
    r('debe', '2027-01-01', '2027-01-03'), r('nada', '2027-01-01', '2027-01-03', { pagado: 100000, saldoPagado: true }),
    r('cancel', HOY, '2027-01-12', { estado: 'cancelada' }), r('pronto', '2027-01-14', '2027-01-30'),
  ]
  const d = diaDe(lista, HOY)
  const ids = (x: Reserva[]) => x.map(y => y.id)
  it('separa quién llega, quién se va y quién está, sin las canceladas', () => {
    expect(ids(d.llegan)).toEqual(['llega'])
    expect(ids(d.seVan)).toEqual(['sale'])
    expect(ids(d.estan)).toEqual(['esta'])
    expect([...d.recambios]).toEqual(['a'])
  })
  it('para resolver: las señas que faltan y lo que quedó debiendo quien ya se fue', () => {
    expect(ids(d.senas)).toEqual(['pend'])
    expect(ids(d.deudas)).toEqual(['debe'])
  })
  it('los seis días que siguen, en orden', () => {
    expect(d.proximos.map(x => `${x.fecha} ${x.llega ? 'llega' : 'va'} ${x.r.id}`)).toEqual(['2027-01-12 va llega', '2027-01-13 va esta', '2027-01-14 llega pronto'])
  })
  it('las ocupadas de esta noche cuentan lo de Airbnb, pero no un cierre', () => {
    const b = (externoTipo?: 'CERRADO') => ({ id: 'x', unidadId: 'b', desde: HOY, hasta: '2027-01-11', motivo: '', origen: 'ical' as const, ...(externoTipo ? { externoTipo } : {}) })
    expect(ocupadasEstaNoche({ ...negocio, bloqueos: [b()] }, [lista[1]], HOY)).toBe(2)
    expect(ocupadasEstaNoche({ ...negocio, bloqueos: [b('CERRADO')] }, [lista[1]], HOY)).toBe(1)
  })
})

describe('la lista', () => {
  it('próximas de la más cercana a la más lejana; canceladas aparte', () => {
    const l = [r('2', '2027-02-01', '2027-02-03'), r('1', '2027-01-12', '2027-01-14'), r('v', '2026-12-01', '2026-12-03'), r('x', '2027-01-15', '2027-01-18', { estado: 'cancelada' })]
    expect(reservasDe('proximas', l, HOY).map(x => x.id)).toEqual(['1', '2'])
    expect(reservasDe('pasadas', l, HOY).map(x => x.id)).toEqual(['v'])
    expect(reservasDe('canceladas', l, HOY).map(x => x.id)).toEqual(['x'])
  })
})

describe('cobrar', () => {
  const pend = r('p', '2027-02-01', '2027-02-03', { estado: 'pendiente', senaPagada: false, pagado: 0 })
  it('la seña entera confirma; una parte se anota y sigue pendiente; más de la seña también confirma', () => {
    expect(cambioPorPago(pend, 30000, 'EFECTIVO')).toMatchObject({ estado: 'confirmada', pagado: 30000, senaPagada: true, saldoPagado: false })
    expect(cambioPorPago(pend, 10000, 'EFECTIVO').estado).toBeUndefined()
    expect(cambioPorPago(pend, 100000, 'EFECTIVO')).toMatchObject({ estado: 'confirmada', saldoPagado: true })
  })
  it('a la API le llega ese monto y ese medio', () => {
    const api = { estado: 'PENDIENTE' as const, precio: 100000, sena: 30000, pagado: 0 }
    expect(pasosDeCambio(api, cambioPorPago(pend, 45000, 'TRANSFERENCIA'))).toEqual([{ tipo: 'pago', monto: 45000, metodo: 'TRANSFERENCIA' }, { tipo: 'confirmar' }])
    expect(pasosDeCambio(api, cambioPorPago(pend, 5000, 'EFECTIVO'))).toEqual([{ tipo: 'pago', monto: 5000, metodo: 'EFECTIVO' }])
  })
  it('lo pagado sale de la API o, en la demo, de la seña y el saldo', () => {
    expect(pagadoDe({ total: 100, sena: 30, senaPagada: true, saldoPagado: false })).toBe(30)
    expect(pagadoDe({ total: 100, sena: 30, senaPagada: true, saldoPagado: true })).toBe(100)
    expect(pagadoDe({ total: 100, sena: 30, senaPagada: false, saldoPagado: false, pagado: 10 })).toBe(10)
  })
})

describe('cambiar una reserva', () => {
  const una = r('una', '2027-02-01', '2027-02-04')
  const otra = r('otra', '2027-02-06', '2027-02-08')
  const a = (entrada: string, salida: string, unidadId = 'a') => motivoDeNoMover(negocio, [una, otra], una, { unidadId, entrada, salida }, HOY)
  it('no choca consigo misma, sí con otra, y respeta el mínimo', () => {
    expect(a('2027-02-02', '2027-02-06')).toBeNull()
    expect(a('2027-02-02', '2027-02-07')).toMatch(/reservada del/)
    expect(a('2027-02-02', '2027-02-07', 'b')).toBeNull()
    expect(a('2027-02-02', '2027-02-03')).toMatch(/mínima/)
    expect(a('2027-02-04', '2027-02-02')).toMatch(/después/)
  })
  it('una que ya empezó se puede alargar, pero no llevarla al pasado', () => {
    const enCurso = r('c', '2027-01-08', '2027-01-11')
    expect(motivoDeNoMover(negocio, [enCurso], enCurso, { unidadId: 'a', entrada: '2027-01-08', salida: '2027-01-14' }, HOY)).toBeNull()
    expect(motivoDeNoMover(negocio, [enCurso], enCurso, { unidadId: 'a', entrada: '2027-01-07', salida: '2027-01-14' }, HOY)).toMatch(/ya pasó/)
  })
  it('a la API viaja el precio solo si lo puso el dueño', () => {
    const api = { estado: 'CONFIRMADA' as const, precio: 100000, sena: 30000, pagado: 30000 }
    const c = { unidadId: 'b', entrada: '2027-02-02', salida: '2027-02-05', total: 140000 }
    expect(pasosDeCambio(api, c)).toEqual([{ tipo: 'mover', cambio: { fecha: '2027-02-02', fechaHasta: '2027-02-05', recursoId: 'b' } }])
    expect(pasosDeCambio(api, { ...c, precioAcordado: true })).toEqual([{ tipo: 'mover', cambio: { fecha: '2027-02-02', fechaHasta: '2027-02-05', recursoId: 'b', precio: 140000 } }])
    const cliente = { id: 'k', nombre: 'Ana', telefono: '' }
    expect(pedidoDeReserva(una, cliente)).not.toHaveProperty('precio')
    expect(pedidoDeReserva({ ...una, precioAcordado: true, total: 80000 }, cliente)).toMatchObject({ precio: 80000 })
  })
  it('la ficha ofrece cambiarla si está viva; una cancelada dice lo que había pagado', () => {
    const ficha = (x: Reserva) => renderToStaticMarkup(<Detalle negocio={negocio} reservas={[x]} reserva={x} onCerrar={() => {}} onCambiar={() => Promise.resolve(null)} />)
    expect(ficha(una)).toContain('Cambiar fechas o precio</button>')
    const cancelada = ficha({ ...una, estado: 'cancelada' })
    expect(cancelada).toContain('Había pagado')
    expect(cancelada).not.toContain('Cambiar fechas o precio</button>')
    expect(cancelada).not.toContain('Falta cobrar')
  })
})

describe('la respuesta de WhatsApp', () => {
  const q = { entrada: '2027-01-10', salida: '2027-01-13', personas: 4 }
  it('con lugar: el total de cada una, la seña y el enlace', () => {
    expect(respuestaWhatsApp(q, { libres: [{ nombre: 'Cabaña del Monte', total: 413200 }], senaPct: 30, enlace: 'https://x.orbita.site' })).toBe(
      '¡Hola! Sí, tenemos lugar del 10 al 13 de enero (3 noches) para 4 personas:\n\n• Cabaña del Monte: $413.200 en total\n\nSe reserva con una seña del 30%.\nFotos y reserva: https://x.orbita.site')
  })
  it('sin lugar: lo dice y ofrece la fecha más cercana', () => {
    expect(respuestaWhatsApp(q, { libres: [], otra: { nombre: 'Cabaña b', entrada: '2027-01-15', salida: '2027-01-18' } })).toBe(
      '¡Hola! Del 10 al 13 de enero (3 noches) para 4 personas no nos queda lugar. Si podés mover la fecha, Cabaña b está libre del 15 al 18 de enero.')
  })
})
