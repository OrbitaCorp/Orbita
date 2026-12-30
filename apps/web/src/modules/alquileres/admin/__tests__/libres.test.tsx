import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { sumarDias } from '@/lib/reservas/fechas'
import { CLIENTES, HOY, NEGOCIOS_DEMO, type NegocioAlquiler, type Propiedad, type Reserva } from '../../datos'
import { reservasDeEjemplo, negocioDeEjemplo } from '../../datos/ejemplos'
import Disponibilidad, { primeraNocheLibre } from '../Disponibilidad'
import { respuestaDeTurnos, tramos } from '../respuestaTurnos'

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
  const turnos = (...l: [number, number][]) => l.map(([inicio, precio]) => ({ inicio, precio }))
  const una = { nombre: 'Cancha 1', detalle: 'Fútbol 5', horas: turnos([660, 45000], [720, 45000], [1200, 52000]) }
  const otra = { nombre: 'Tenis', horas: turnos([1200, 30000]) }
  it('junta los horarios corridos, también si los turnos se pisan', () => {
    expect(tramos(turnos([720, 1], [660, 1], [1200, 1]), 60)).toEqual([{ inicio: 660, fin: 780 }, { inicio: 1200, fin: 1260 }])
    expect(tramos(turnos([600, 1], [630, 1]), 90)).toEqual([{ inicio: 600, fin: 720 }])
  })
  it('sin hora: cada lugar en su párrafo, con los tramos y el precio', () => {
    expect(respuestaDeTurnos(HOY, HOY, [una, otra], { duracion: 60, enlace: 'https://x.site' })).toBe(
      '¡Hola! Sí, hay lugar *hoy sábado 14 de noviembre*:\n\n*Cancha 1* (Fútbol 5)\nDe 11:00 a 13:00 y de 20:00 a 21:00\nDesde $45.000 el turno\n\n*Tenis*\nDe 20:00 a 21:00\n$30.000 el turno\n\nCada turno dura 1 h.\n¿Cuál querés y a qué hora?\n\nTambién podés reservar acá:\nhttps://x.site')
  })
  it('con hora: el precio de esa hora y una pregunta para cerrar', () => {
    expect(respuestaDeTurnos(HOY, HOY, [una], { hora: 1200, duracion: 60 })).toBe('¡Hola! Sí, hay lugar *hoy sábado 14 de noviembre de 20:00 a 21:00*:\n\n*Cancha 1* (Fútbol 5)\n$52.000\n\n¿Te lo reservo?')
  })
  it('turno fijo: las fechas que faltan se dicen una vez si son las mismas en todos', () => {
    const f = (a: string, b: string) => respuestaDeTurnos(HOY, HOY, [{ ...una, menos: a }, { ...otra, menos: b }], { hora: 1200, duracion: 60, fijo: 'sábados', enlace: 'https://x.site' })
    expect(f('el 21', 'el 21').match(/el 21/g)).toHaveLength(1)
    expect(f('el 21', 'el 28')).toContain('$52.000 cada sábado\nNo se puede el 21')
    expect(f('el 21', 'el 21')).not.toContain('https')
  })
  it('un salón muestra cada bloque entero; sin lugar, la fecha más cercana', () => {
    expect(respuestaDeTurnos('2026-11-20', HOY, [{ nombre: 'Salón', horas: [{ inicio: 840, fin: 1080 }], desde: 280000 }])).toContain('*Salón*\nDe 14:00 a 18:00\nDesde $280.000')
    expect(respuestaDeTurnos(HOY, HOY, [], { proximo: '2026-11-20' })).toContain('Lo más cerca que tenemos es el *viernes 20 de noviembre*')
  })
})
