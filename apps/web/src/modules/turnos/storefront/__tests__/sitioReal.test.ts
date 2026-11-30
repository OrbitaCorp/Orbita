// El sitio público de un negocio real de Turnos: su identidad, dónde atiende, su día y sus links.
import { describe, expect, it } from 'vitest'
import { rubroPorKey } from '@/modules/turnos/datos'
import { sitioConReserva, sitioDelNegocio } from '@/lib/reservas/destinoPanel'
import { diaDeSemana, modalidadesDelNegocio, rubroDelSitio } from '../SitioReal'
import { rutaDelNegocio, rutaMiTurno } from '../piezas'

const negocio = (extra: Record<string, unknown> = {}) => ({
  id: 'b1', name: 'Barbería Ríos', subdomain: 'rios', mode: 'FULL', isActive: true, isPaused: false,
  industry: 'turnos', subrubros: ['barberia'], operatesPhysical: true, operatesOnline: false, direccion: 'San Martín 123, Puerto Iguazú', ...extra,
})

describe('sitio real de Turnos', () => {
  it('el negocio de Turnos muestra su sitio y tiene /reserva', () => {
    expect(sitioDelNegocio('turnos', ['barberia'])).toBe('turnos')
    expect(sitioConReserva('turnos', ['psico'])).toBe(true)
    // "turnos" escrito a mano en una tienda sigue siendo la tienda.
    expect(sitioDelNegocio('turnos', ['indumentaria'])).toBe('tienda')
  })

  it('arma la identidad con la marca de la tienda y la agenda de la API', () => {
    const base = rubroPorKey('barberia')
    const semana = base.horarios ?? []
    const r = rubroDelSitio(
      base,
      { business: negocio(), appearance: { storeName: ' Ríos Barber ', tagline: 'Cortes con turno', logoUrl: 'https://x/logo.png' } as never, contact: { whatsapp: '3757 000000' } as never },
      { slug: 'rios', semana, rubro: { ...base, sena: 30, servicios: [{ nombre: 'Corte', duracion: 30, precio: 12000 }] } },
    )
    expect(r.alta).toMatchObject({
      rubro: 'barberia', nombre: 'Ríos Barber', descripcion: 'Cortes con turno', telefono: '3757 000000', logo: 'https://x/logo.png',
      modalidades: ['local'], direccion: 'San Martín 123, Puerto Iguazú', sena: 30,
    })
    expect(r.servicios).toEqual([{ nombre: 'Corte', duracion: 30, precio: 12000 }])
    expect(r.sena).toBe(30)
  })

  it('el local se muestra solo con dirección; a domicilio si lo dijo', () => {
    expect(modalidadesDelNegocio(negocio({ operatesOnline: true }))).toEqual(['local', 'domicilio'])
    expect(modalidadesDelNegocio(negocio({ operatesPhysical: false, operatesOnline: true, direccion: null }))).toEqual(['domicilio'])
    expect(modalidadesDelNegocio(negocio({ direccion: null }))).toEqual(['local'])
  })

  it('el día de hoy va de lunes (0) a domingo (6)', () => {
    expect(diaDeSemana('2026-11-23')).toBe(0) // lunes
    expect(diaDeSemana('2026-11-28')).toBe(5) // sábado
    expect(diaDeSemana('2026-11-29')).toBe(6) // domingo
  })

  it('los links son los del subdominio, sin el rubro ni la forma de la demo', () => {
    const ruta = rutaDelNegocio('rios')
    expect(ruta('inicio', 'barberia', { forma: 'simple' })).toBe('/tienda/rios')
    expect(ruta('reserva', 'barberia', { forma: 'simple', servicio: 2 })).toBe('/tienda/rios/reserva?servicio=2')
    expect(ruta('mis-turnos', 'barberia')).toBe('/tienda/rios')
    expect(rutaMiTurno('rios', 'tok')).toBe('/tienda/rios/mi-turno/tok')
  })
})
