import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { sumarDias } from '@/lib/reservas/fechas'
import { CLIENTES, HOY, NEGOCIOS_DEMO, type NegocioAlquiler, type Propiedad, type Reserva } from '../../datos'
import { reservasDeEjemplo, negocioDeEjemplo } from '../../datos/ejemplos'
import Disponibilidad, { primeraNocheLibre } from '../Disponibilidad'
import { respuestaDeTurnos } from '../respuestaTurnos'

vi.mock('next/router', () => ({ useRouter: () => ({ query: {}, push: () => Promise.resolve(true) }) }))
const d = (n: number) => sumarDias(HOY, n)
const prop = (id: string, c: Partial<Propiedad> = {}): Propiedad => ({ ...NEGOCIOS_DEMO.estadia.propiedades[0], id, nombre: `Cabaña ${id}`, modalidad: 'noche', huespedes: 4, tarifa: { precioNoche: 50000, temporadas: [], finDeSemanaPct: 0, limpieza: 0, minNoches: 1 }, ...c })
const neg = (...propiedades: Propiedad[]): NegocioAlquiler => ({ ...NEGOCIOS_DEMO.estadia, propiedades, bloqueos: [], calendariosExternos: [] })
const r = (unidadId: string, entrada: string, salida: string): Reserva => ({ id: `r${unidadId}`, unidadId, clienteId: 'k1', estado: 'confirmada', creada: HOY, entrada, salida, extras: [], total: 1, sena: 0, senaPagada: false, saldoPagado: false })
const nada = async () => null
const dibujar = (n: NegocioAlquiler, rs: Reserva[]) => renderToStaticMarkup(<Disponibilidad negocio={n} reservas={rs} clientes={CLIENTES} onReservar={nada} onCambiar={nada} onCargar={() => {}} />)

describe('el cartel de un alojamiento', () => {
  it('hay lugar: las libres de la más barata, y abajo quién tiene la otra', () => {
    const h = dibujar(neg(prop('a', { tarifa: { ...prop('a').tarifa, precioNoche: 90000 } }), prop('b'), prop('c')), [r('c', d(-1), d(4))])
    expect(h).toContain('Hay lugar')
    expect(h.indexOf('$50.000')).toBeLessThan(h.indexOf('$90.000'))
    expect(h).toContain('Sofía Ramírez, hasta el')
  })
  it('completo: ofrece la fecha más cercana, y el mensaje la dice', () => {
    const h = dibujar(neg(prop('a')), [r('a', HOY, d(3))])
    expect(h).toContain('Completo')
    expect(h).toContain('Lo más cerca que hay:')
    expect(h).toContain('no nos queda lugar. Si podés mover la fecha, Cabaña a está libre')
  })
  it('lo libre que pide más noches no figura como completo: arranca en ese mínimo', () => {
    expect(dibujar(neg(prop('a', { tarifa: { ...prop('a').tarifa, minNoches: 3 } })), [])).toContain('Hay lugar')
  })
  it('con diez libres muestra seis y el resto a un toque; el mensaje las lleva todas', () => {
    const h = dibujar(neg(...Array.from({ length: 10 }, (_, i) => prop(`n${i}`))), [])
    expect(h.match(/aria-label="Reservar /g)).toHaveLength(6)
    expect(h).toContain('Ver las 10')
    expect(h).toContain('• Cabaña n9')
  })
  it('la primera noche libre busca un hueco del largo pedido', () => {
    const o = [{ entrada: HOY, salida: d(2) }, { entrada: d(3), salida: d(5) }]
    expect(primeraNocheLibre(HOY, 1, o)).toBe(d(2))
    expect(primeraNocheLibre(HOY, 2, o)).toBe(d(5))
  })
})

describe('los demás', () => {
  it('ningún subrubro rompe la pantalla, y siempre hay algo para mandar', () => {
    for (const rubro of ['canchas', 'boxes', 'cowork', 'salon-cumples', 'quincho', 'cabana', 'hostel', 'camping']) {
      const h = dibujar(negocioDeEjemplo(rubro), reservasDeEjemplo(rubro))
      expect(h, rubro).toMatch(/Hay lugar|Completo|Cerrado/)
      expect(h, rubro).toContain('https://wa.me/?text=')
    }
  })
  it('por mes, sin nada por noche, dice desde cuándo se libera', () => {
    expect(dibujar(negocioDeEjemplo('depto-mes'), [])).toContain('libre desde hoy')
  })
})

describe('la respuesta por turno', () => {
  const libres = [{ nombre: 'Cancha 1', horas: [{ inicio: 1200, precio: 50000 }, { inicio: 1260, precio: 52000 }] }]
  it('todos los horarios, o el precio de la hora que preguntaron', () => {
    expect(respuestaDeTurnos(HOY, HOY, libres)).toBe('¡Hola! Sí, tenemos lugar hoy:\n\n• Cancha 1: 20:00, 21:00')
    expect(respuestaDeTurnos(HOY, HOY, libres, { hora: 1260, enlace: 'https://x.site' })).toBe('¡Hola! Sí, tenemos lugar hoy a las 21:00:\n\n• Cancha 1: $52.000\n\nReservá acá: https://x.site')
    expect(respuestaDeTurnos('2026-11-20', HOY, [{ nombre: 'Salón', horas: [{ inicio: 840, fin: 1080 }], desde: 280000 }])).toContain('• Salón: 14:00 a 18:00 (desde $280.000)')
    expect(respuestaDeTurnos(HOY, HOY, [], { proximo: '2026-11-20' })).toBe('¡Hola! Para hoy no nos queda lugar. Lo más cercano que tenemos es el viernes 20 de noviembre.')
  })
})
