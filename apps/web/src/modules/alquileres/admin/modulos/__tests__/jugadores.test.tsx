import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CLIENTES, HOY, type Reserva } from '../../../datos'
import { negocioDeEjemplo, registrosDeEjemplo, reservasDeEjemplo } from '../../../datos/ejemplos'
import { infoDeModulo } from '../../../datos/modulos'
import type { Registro } from '../../../datos/registros'
import Jugadores, { quePuede, cobrarParte, cuentasDe, dividirEntre, leerNombres, motivoDeNoCobrar, repartir, resumenDeFaltan } from '../Jugadores'

const suma = (l: number[]) => l.reduce((a, b) => a + b, 0)
const j = (id: string, monto: number, pagado = false) => ({ id, nombre: id, monto, pagado })
const r: Reserva = { id: 'r1', unidadId: 'u1', clienteId: 'k1', estado: 'confirmada', creada: HOY, fecha: HOY, inicio: 1200, fin: 1260, extras: [], total: 45000, sena: 0, senaPagada: false, saldoPagado: false, pagado: 9000 }
const reg = (lista: ReturnType<typeof j>[]): Registro<'jugadores'> => ({ id: 'g1', tipo: 'jugadores', estado: 'abierto', reservaId: 'r1', datos: { jugadores: lista }, version: 1, creado: '' })

describe('dividir', () => {
  it('suma exacto siempre, en cientos si las partes son grandes', () => {
    for (const total of [0, 1, 999, 34000, 45000, 45250, 100001]) for (const n of [1, 3, 7, 10, 14]) expect(suma(repartir(total, n))).toBe(total)
    expect(repartir(34000, 10)).toEqual(Array(10).fill(3400))
    expect(repartir(10000, 3)).toEqual([3400, 3300, 3300])
    expect(repartir(100, 3)).toEqual([34, 33, 33])
    expect(repartir(100, 0)).toEqual([])
  })
  it('a los que pagaron no los toca', () => {
    const c = cuentasDe(r, [j('a', 9000, true), j('b', 0), j('c', 0)])
    expect(dividirEntre([j('a', 9000, true), j('b', 0), j('c', 0)], c.porDividir).map(x => x.monto)).toEqual([9000, 18000, 18000])
  })
})

describe('las cuentas', () => {
  it('lo pagado que no es de nadie se ve aparte', () => {
    expect(cuentasDe(r, [j('a', 4000, true), j('b', 5000)])).toEqual({ pagado: 9000, marcado: 4000, saldo: 36000, sinAsignar: 5000, falta: 5000, porDividir: 41000 })
  })
  it('no se cobra más que lo que falta de la reserva', () => {
    expect(motivoDeNoCobrar(j('a', 5000), 5000)).toBeNull()
    expect(motivoDeNoCobrar(j('a', 5001), 5000)).toMatch(/más de lo que falta/)
    expect(motivoDeNoCobrar(j('a', 100), 0)).toMatch(/pagada entera/)
    expect(motivoDeNoCobrar(j('a', 0), 5000)).toMatch(/su parte/)
    expect(motivoDeNoCobrar(j('a', 100, true), 5000)).toBe('Ya pagó.')
  })
})

describe('cobrar una parte', () => {
  const registro = reg([j('a', 4500), j('b', 4500)])
  const base = { reserva: r, registro, jugador: registro.datos.jugadores[0], metodo: 'EFECTIVO' as const }
  it('primero el pago en la reserva y después la marca', async () => {
    const orden: string[] = []
    const onCambiarReserva = vi.fn(async () => { orden.push('pago'); return null })
    const cambiar = vi.fn(async () => { orden.push('marca'); return null })
    expect(await cobrarParte({ ...base, yaCobrado: false, onCambiarReserva, cambiar })).toEqual({ motivo: null, cobrado: true })
    expect(orden).toEqual(['pago', 'marca'])
    expect(onCambiarReserva).toHaveBeenCalledWith('r1', expect.objectContaining({ pago: { monto: 4500, metodo: 'EFECTIVO' }, pagado: 13500 }))
    expect(cambiar).toHaveBeenCalledWith(registro, { datos: { jugadores: [{ ...j('a', 4500, true), metodo: 'EFECTIVO' }, j('b', 4500)] } }, expect.any(String))
  })
  it('si el pago falla no se marca', async () => {
    const cambiar = vi.fn(async () => null)
    expect(await cobrarParte({ ...base, yaCobrado: false, onCambiarReserva: async () => 'Sin internet.', cambiar })).toEqual({ motivo: 'Sin internet.', cobrado: false })
    expect(cambiar).not.toHaveBeenCalled()
  })
  it('si falla la marca lo dice, y el reintento no cobra otra vez', async () => {
    const onCambiarReserva = vi.fn(async () => null)
    const x = await cobrarParte({ ...base, yaCobrado: false, onCambiarReserva, cambiar: async () => 'Se cortó.' })
    expect(x.cobrado).toBe(true)
    expect(x.motivo).toMatch(/ya quedó anotado.*no se cobra otra vez/)
    // Ya pagada entera por ese pago: el reintento igual tiene que poder marcar.
    expect(await cobrarParte({ ...base, reserva: { ...r, pagado: 45000 }, yaCobrado: true, onCambiarReserva, cambiar: async () => null })).toEqual({ motivo: null, cobrado: true })
    expect(onCambiarReserva).toHaveBeenCalledTimes(1)
  })
  it('no manda un pago que pasa del saldo', async () => {
    const onCambiarReserva = vi.fn(async () => null)
    expect((await cobrarParte({ ...base, reserva: { ...r, pagado: 44000 }, yaCobrado: false, onCambiarReserva, cambiar: async () => null })).cobrado).toBe(false)
    expect(onCambiarReserva).not.toHaveBeenCalled()
  })
})

it('los nombres, por renglón o por coma', () => {
  expect(leerNombres('Ana, Beto\n\n Caro ;')).toEqual(['Ana', 'Beto', 'Caro'])
})

it('el resumen dice quién falta, cuánto y el alias', () => {
  const n = negocioDeEjemplo('canchas')
  const t = resumenDeFaltan(n, r, [j('Ana', 9000, true), j('Beto', 4500), j('Caro', 0)])
  expect(t).toContain('Faltan pagar:\n- Beto: $4.500\n- Caro: a definir\nEn total: $4.500')
  expect(t).toContain('Alias: lacancha.mp')
  expect(t).not.toContain('Ana')
  expect(resumenDeFaltan(n, r, [j('Ana', 9000, true)])).toContain('pagaron todos')
})

describe('la pantalla', () => {
  const nada = () => Promise.resolve(null)
  const ver = (reservas: Reserva[], registros: Registro[], reservaInicial?: string) => renderToStaticMarkup(<Jugadores negocio={negocioDeEjemplo('canchas')} reservas={reservas} clientes={CLIENTES} real={false} modulo={infoDeModulo('canchas', 'jugadores')} registros={registros} reservaInicial={reservaInicial} crear={nada} cambiar={nada} borrar={nada} crearSerie={nada} terminarSerie={nada} onCambiarReserva={nada} onVerReserva={() => {}} />)
  it('abre con los jugadores del ejemplo', () => {
    const registros = registrosDeEjemplo('canchas')
    const de = registros.find(x => x.tipo === 'jugadores')?.reservaId
    expect(ver(reservasDeEjemplo('canchas'), registros, de)).toContain('Mariano')
  })
  it('un pagado no se edita ni se quita; la seña suelta deja marcar sin cobrar; con el pago a medio anotar, solo marcarlo', () => {
    const c = cuentasDe(r, [j('Ana', 4000, true), j('Beto', 5000)])
    expect(quePuede(j('Ana', 4000, true), c, false)).toEqual([])
    expect(quePuede(j('Beto', 5000), c, false)).toEqual(expect.arrayContaining(['yaPago', 'editar', 'quitar']))
    expect(quePuede(j('Beto', 5000), c, true)).toEqual(['cobrar'])
    const html = ver([r], [reg([j('Ana', 4000, true), j('Beto', 5000)]) as unknown as Registro], 'r1')
    expect(html).toContain('Ana: pagó')
    expect(html).toContain('Beto: falta $5.000')
  })
})
