import { describe, expect, it } from 'vitest'
import { RUBROS_TURNOS } from '@/modules/turnos/datos'
import { RUBROS_POR_FAMILIA, TAMANOS, erroresDeTurnos, finDeCortesia, hastaSugerido, type FormTurnos } from './negocioTurnos'

const HOY = new Date('2027-01-15T12:00:00-03:00')
const OK: FormTurnos = {
  nombre: 'Barbería Sur', subdominio: 'barberia-sur', rubro: 'barberia', plan: 'equipo', duenoNombre: 'Ana Ríos',
  duenoEmail: 'ana@ejemplo.com', contrasena: 'una-clave-larga', hasta: '2027-04-15', motivo: 'Piloto',
}

describe('crear un negocio de Turnos desde Superadmin', () => {
  it('ofrece todos los rubros de Turnos, una sola vez cada uno', () => {
    const keys = RUBROS_POR_FAMILIA.flatMap(g => g.rubros.map(r => r.key))
    expect([...keys].sort()).toEqual(RUBROS_TURNOS.map(r => r.key).sort())
  })

  it('ofrece los tres tamaños en cualquier rubro', () => {
    for (const r of RUBROS_TURNOS) expect(TAMANOS(r.key).map(t => t.plan)).toEqual(['independiente', 'equipo', 'centro'])
    expect(TAMANOS('barberia')[0].label).toMatch(/^Independiente: ./)
  })

  it('la cortesía propone tres meses y termina al final de ese día en Argentina', () => {
    expect(hastaSugerido(HOY)).toBe('2027-04-15')
    expect(finDeCortesia('2027-04-15')).toBe('2027-04-16T02:59:59.000Z')
  })

  it('un formulario completo no tiene errores; el rubro de Alquileres no vale', () => {
    expect(erroresDeTurnos(OK, HOY)).toEqual({})
    expect(erroresDeTurnos({ ...OK, rubro: 'canchas' }, HOY)).toEqual({ rubro: 'Elegí el rubro.' })
  })

  it('marca la fecha pasada, el motivo vacío y los datos del dueño que faltan', () => {
    expect(Object.keys(erroresDeTurnos({ ...OK, hasta: '2027-01-14', motivo: ' ', duenoEmail: 'x' }, HOY)).sort()).toEqual(['duenoEmail', 'hasta', 'motivo'])
    expect(erroresDeTurnos({ ...OK, hasta: '2027-01-15' }, HOY)).toEqual({})
  })
})
