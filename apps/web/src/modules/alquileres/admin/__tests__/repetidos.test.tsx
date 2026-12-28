import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { diaSemana, sumarDias } from '@/lib/reservas/fechas'
import { CLIENTES, HOY, NEGOCIOS_DEMO, type NegocioAlquiler, type Reserva } from '../../datos'
import { conContratos, ocupaElContrato } from '../../datos/contratos'
import { fechasDeSerie, type Registro } from '../../datos/registros'
import { armarSerie, libreEnFechas } from '../../datos/series'
import Disponibilidad from '../Disponibilidad'
import { diaDe } from '../diaDeHoy'
import { llavesDe } from '../llaves'
import { NuevaCancha, diasPlural, finDeMes } from '../NuevaCancha'
import { choqueDelMes } from '../NuevoPorMes'
import { AccesosDeReserva } from '../modulos/accesos'
import { respuestaDeTurnos } from '../respuestaTurnos'

vi.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: () => Promise.resolve(true) }) }))
const d = (n: number) => sumarDias(HOY, n)
const nada = async () => null
const est: NegocioAlquiler = { ...NEGOCIOS_DEMO.estadia, bloqueos: [], calendariosExternos: [] }
const can: NegocioAlquiler = { ...NEGOCIOS_DEMO.cancha, bloqueos: [] }
const U = est.propiedades[0].id
const contrato = (o: Record<string, unknown> = {}) => ({ id: 'c1', tipo: 'contrato', estado: 'vigente', recursoId: U, version: 1, datos: { inquilino: 'Brenda Ojeda', telefono: '', inicio: d(-40), diaPago: 10, precios: [{ desde: '2026-10', monto: 1000 }], cadaMeses: 0, indice: '', deposito: 0, pagos: [], ...o } }) as unknown as Registro
const estadia = (entrada: string, salida: string): Reserva => ({ id: 'r1', unidadId: U, clienteId: 'k1', estado: 'confirmada', creada: HOY, entrada, salida, extras: [], total: 1, sena: 0, senaPagada: false, saldoPagado: false })

describe('lo alquilado por mes ocupa el calendario', () => {
  it('hasta que se fue, hasta el fin, o por años si no tiene fin', () => {
    expect(ocupaElContrato({ inicio: d(-40), fin: d(60), terminadoEl: d(-2) }, HOY)).toEqual({ desde: d(-40), hasta: d(-2) })
    expect(ocupaElContrato({ inicio: d(-40), fin: d(60) }, HOY)?.hasta).toBe(d(60))
    expect(ocupaElContrato({ inicio: d(-40) }, HOY)!.hasta > d(3000)).toBe(true)
    expect(ocupaElContrato({ inicio: d(5), terminadoEl: d(5) }, HOY)).toBeNull()
  })
  it('reemplaza el bloqueo que dejó el servidor en vez de duplicarlo, y respeta los otros', () => {
    const n = conContratos({ ...est, bloqueos: [{ id: 'c1', unidadId: U, desde: d(-40), hasta: d(9), motivo: 'x', origen: 'dueno' }, { id: 'b', unidadId: U, desde: d(1), hasta: d(2), motivo: 'Pintura', origen: 'dueno' }] }, [contrato()], HOY)
    expect(n.bloqueos.map(b => [b.id, b.inquilino])).toEqual([['b', undefined], ['c1', 'Brenda Ojeda']])
    expect(conContratos(est, null, HOY)).toBe(est)
  })
  it('en Hoy la llave está afuera con su nombre', () => {
    const l = llavesDe(conContratos(est, [contrato()], HOY), diaDe([], HOY), [contrato()], HOY).find(x => x.p.id === U)
    expect(l).toMatchObject({ estado: 'afuera', inquilino: 'Brenda Ojeda' })
  })
  it('no deja alquilar por mes encima de una reserva, y sin fin mira todo lo que viene', () => {
    expect(choqueDelMes(est, [estadia(d(100), d(103))], U, HOY, 3)).toBeNull()
    expect(choqueDelMes(est, [estadia(d(100), d(103))], U, HOY, 0)).toMatchObject({ tipo: 'reserva', id: 'r1' })
  })
})

describe('el turno fijo', () => {
  it('dice el día en plural y el fin de mes', () => {
    expect([diasPlural(0), diasPlural(5), diasPlural(6)]).toEqual(['lunes', 'sábados', 'domingos'])
    expect([finDeMes('2026-11-14'), finDeMes('2026-12-03'), finDeMes('2028-02-01')]).toEqual(['2026-11-30', '2026-12-31', '2028-02-29'])
  })
  it('lo que se muestra libre es lo mismo que después se agenda', () => {
    const s = { recursoId: can.unidades[0].id, clienteNombre: 'x', telefono: '', dia: diaSemana(HOY), inicio: 1200, fin: 1200 + can.duracionMin, desde: d(7) }
    const ocupada: Reserva = { ...estadia('', ''), entrada: undefined, salida: undefined, unidadId: s.recursoId, fecha: d(14), inicio: 1200, fin: s.fin }
    const l = libreEnFechas(can, [ocupada], s.recursoId, fechasDeSerie(s, HOY), s.inicio, s.fin)
    const a = armarSerie(can, [ocupada], s, 'k1', HOY, 'z')
    expect(l.tomadas).toEqual([d(14)])
    expect(a.reservas.map(r => r.fecha)).toEqual(l.libres)
  })
  it('se ofrece sólo si se puede guardar', () => {
    const dib = (crearSerie?: () => Promise<null>) => renderToStaticMarkup(<AccesosDeReserva.Provider value={{ accesos: [], onIr: () => {}, crearSerie }}><NuevaCancha negocio={can} reservas={[]} clientes={CLIENTES} pre={{}} onCerrar={() => {}} onReservar={nada} /><Disponibilidad negocio={can} reservas={[]} clientes={CLIENTES} onReservar={nada} onCambiar={nada} onCargar={() => {}} /></AccesosDeReserva.Provider>)
    expect(dib(nada).match(/Todos los (<!-- -->)?sábados/g)).toHaveLength(2)
    expect(dib()).not.toContain('Todos los')
  })
  it('el mensaje dice que es todas las semanas y el precio de cada vez', () => {
    const t = respuestaDeTurnos(HOY, HOY, [{ nombre: 'Cancha 1', horas: [{ inicio: 1200, precio: 1000 }] }], { hora: 1200, fijo: 'sábados' })
    expect(t).toContain('todos los sábados')
    expect(t).toContain('cada sábado')
  })
})
