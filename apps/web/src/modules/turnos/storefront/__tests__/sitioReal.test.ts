// El sitio público de un negocio real de Turnos: su identidad, dónde atiende, su día y sus links.
import { describe, expect, it } from 'vitest'
import { RUBROS_TURNOS, rubroPorKey } from '@/modules/turnos/datos'
import { sitioConReserva, sitioDelNegocio } from '@/lib/reservas/destinoPanel'
import { diaDeSemana, modalidadesDelNegocio, rubroDelSitio } from '../SitioReal'
import { inicialesDe, rutaDelNegocio, rutaMiTurno } from '../piezas'
import { DATOS_VACIOS, notasParaElNegocio } from '../reserva/PasoDatos'
import { temaDe } from '../tema'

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

  it('en ningún rubro completa con los datos de ejemplo lo que el negocio no cargó', () => {
    const semana = rubroPorKey('barberia').horarios ?? []
    for (const base of RUBROS_TURNOS) {
      const ejemplo = temaDe(base)
      const pelado = { business: negocio({ name: 'Mi Negocio', direccion: null }), appearance: null, contact: null }
      for (const b of [pelado.business, { ...pelado.business, operatesPhysical: false, operatesOnline: true }]) {
        const t = temaDe(rubroDelSitio(base, { ...pelado, business: b }, { slug: 'mio', semana, rubro: { ...base, servicios: [] } }))
        expect([base.key, t.telefono, t.direccion, t.barrio, t.zonas, t.instagram, t.logo]).toEqual([base.key, '', '', '', '', '', null])
        expect(t.nombre).toBe('Mi Negocio')
        expect(t.tagline).not.toBe(ejemplo.tagline)
      }
    }
  })

  it('sin servicios cargados no ofrece los típicos del rubro', () => {
    const base = rubroPorKey('barberia')
    const r = rubroDelSitio(base, { business: negocio(), appearance: null, contact: null }, { slug: 'rios', semana: [], rubro: { ...base, servicios: [] } })
    expect(r.servicios).toEqual([])
    expect(r.alta?.servicios).toEqual([])
  })

  it('la dirección de un turno a domicilio le llega al negocio, en las notas', () => {
    const datos = { ...DATOS_VACIOS, domicilio: ' Thames 1820, 3 B ', nota: ' Tengo perro ' }
    expect(notasParaElNegocio(datos, true)).toBe('A domicilio: Thames 1820, 3 B · Tengo perro')
    expect(notasParaElNegocio({ ...datos, nota: '' }, true)).toBe('A domicilio: Thames 1820, 3 B')
    // En el local, lo que haya quedado escrito en la dirección no viaja.
    expect(notasParaElNegocio(datos, false)).toBe('Tengo perro')
    expect(notasParaElNegocio(DATOS_VACIOS, false)).toBeUndefined()
  })

  it('quien atiende se muestra con sus iniciales, no con la foto de un modelo', () => {
    expect(inicialesDe('Martín Ríos')).toBe('MR')
    expect(inicialesDe('Cabina')).toBe('C')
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
    expect(ruta('mis-turnos', 'barberia', { forma: 'simple' })).toBe('/tienda/rios/mis-turnos')
    expect(rutaMiTurno('rios', 'tok')).toBe('/tienda/rios/mi-turno/tok')
  })
})
