// El panel como app en el celular: que desde la barra y "Más" se llegue a todo, en los 23 rubros y para cada rol.
import { describe, expect, it } from 'vitest'
import { RUBROS_TURNOS } from '../../datos'
import { REGLAS_SECCIONES, seccionesVisibles, type Vista } from '../secciones'
import { altasDe, conBarra, pestanaActiva, pestanasDe, SECCION_DE_ALTA, volverA } from '../appMovil'

const TODAS = REGLAS_SECCIONES.map(r => r.id)
const TODO_SI = { cliente: true, servicio: true, gasto: true, persona: true, espacio: true }
/** Alguien que atiende: su agenda, sus clientes y sus ganancias. */
const BARBERO: Vista[] = ['resumen', 'agenda', 'clientes', 'ganancias']

describe('la barra de abajo del panel de Turnos', () => {
  it('el dueño ve lo mismo en los 23 rubros: Resumen, Agenda, la gente y Más', () => {
    for (const r of RUBROS_TURNOS) expect(pestanasDe(seccionesVisibles(r.modo, () => 'todo')), r.key).toEqual(['resumen', 'agenda', 'clientes', 'mas'])
  })

  it('sin permiso para ver clientes, ese lugar lo ocupa lo que sí ve; Más está siempre', () => {
    expect(pestanasDe(['resumen', 'agenda', 'ganancias'])).toEqual(['resumen', 'agenda', 'ganancias', 'mas'])
    expect(pestanasDe(['resumen'])).toEqual(['resumen', 'mas'])
  })

  it('cada sección marca su pestaña; lo que no está en la barra cuelga de Más', () => {
    for (const v of TODAS) expect(pestanaActiva(v, TODAS), v).toBe(['resumen', 'agenda', 'clientes'].includes(v) ? v : 'mas')
    expect(pestanaActiva('mas', TODAS)).toBe('mas')
  })

  it('de toda pantalla sin barra se puede volver', () => {
    for (const visibles of [TODAS, BARBERO]) {
      for (const v of visibles) if (!conBarra(v)) expect(volverA(v, visibles), v).toBe('mas')
    }
    expect(conBarra('avanzado', true)).toBe(false)
    expect(volverA('avanzado', TODAS, true)).toBe('avanzado')
    expect(volverA('avanzado', TODAS)).toBe('mas')
    for (const v of pestanasDe(TODAS)) { expect(volverA(v, TODAS), v).toBeNull(); expect(conBarra(v), v).toBe(true) }
  })
})

describe('el "+" de la barra', () => {
  it('ofrece solo lo que está en una sección que ve', () => {
    expect(altasDe(TODAS, TODO_SI)).toEqual(['cliente', 'servicio', 'gasto', 'persona', 'espacio'])
    expect(altasDe(BARBERO, TODO_SI)).toEqual(['cliente', 'gasto'])
    for (const a of altasDe(BARBERO, TODO_SI)) expect(BARBERO).toContain(SECCION_DE_ALTA[a])
  })

  it('no ofrece lo que el rol o el plan no permiten', () => {
    expect(altasDe(TODAS, { ...TODO_SI, persona: false, espacio: false })).toEqual(['cliente', 'servicio', 'gasto'])
  })
})
