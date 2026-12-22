import { describe, expect, it } from 'vitest'
import { convienePreguntarSola, GRACIA_SEGUNDOS, PAUSA_ENTRE_PEDIDOS_MS, siguiente, SIN_NADA, trabada, type Estado, type Suceso } from '../regla'

const pasar = (sucesos: Suceso[], desde: Estado = SIN_NADA) => sucesos.reduce(siguiente, desde)

const arranque = (guardada: 'equipo' | 'negocio' | null): Suceso => ({ tipo: 'arranque', guardada })
const equipo = (recien = false): Suceso => ({ tipo: 'cuenta', de: 'equipo', recien })
const negocio = (recien = false): Suceso => ({ tipo: 'cuenta', de: 'negocio', recien })
const volvio = (segundosAfuera: number): Suceso => ({ tipo: 'volvio', segundosAfuera })

describe('al abrir la app', () => {
  it('si la vez anterior había una sesión del equipo, arranca trabada: antes de que cargue nada', () => {
    expect(trabada(pasar([arranque('equipo')]))).toBe(true)
  })

  it('sin nada guardado, o con el panel de un negocio, no', () => {
    expect(trabada(pasar([arranque(null)]))).toBe(false)
    expect(trabada(pasar([arranque('negocio')]))).toBe(false)
  })

  it('aunque no hubiera nada guardado, se traba apenas la página dice que la sesión es del equipo', () => {
    expect(trabada(pasar([arranque(null), equipo()]))).toBe(true)
  })

  it('pasada la prueba del teléfono, se destraba y sigue así mientras se usa', () => {
    const e = pasar([arranque('equipo'), equipo(), { tipo: 'desbloqueo' }, equipo(), equipo()])
    expect(trabada(e)).toBe(false)
  })
})

describe('entrar con la contraseña', () => {
  it('quien acaba de entrar con su contraseña no tiene que pasar además la prueba del teléfono', () => {
    expect(trabada(pasar([arranque(null), { tipo: 'sin-sesion' }, equipo(true)]))).toBe(false)
  })

  it('haber visto el formulario no alcanza: si la sesión aparece sin que entrara, se traba', () => {
    // La entrada mostró el formulario por un corte de internet y después encontró la sesión que ya había.
    expect(trabada(pasar([arranque('equipo'), { tipo: 'sin-sesion' }, equipo(false)]))).toBe(true)
  })

  it('con el formulario a la vista no hay nada que tapar', () => {
    const e = pasar([arranque('equipo'), { tipo: 'sin-sesion' }])
    expect(trabada(e)).toBe(false)
    expect(e.cuenta).toBeNull()
  })

  it('cerrar sesión borra también lo demostrado: quien entre después empieza de cero', () => {
    const e = pasar([arranque('equipo'), { tipo: 'desbloqueo' }, { tipo: 'sin-sesion' }, equipo(false)])
    expect(trabada(e)).toBe(true)
  })
})

describe('el panel de un negocio', () => {
  it('no se traba nunca', () => {
    expect(trabada(pasar([arranque(null), negocio()]))).toBe(false)
    expect(trabada(pasar([arranque(null), negocio(), volvio(3600)]))).toBe(false)
  })
})

describe('ir y volver', () => {
  const adentro = pasar([arranque('equipo'), { tipo: 'desbloqueo' }])

  it('un rato corto afuera no vuelve a pedir la prueba', () => {
    expect(trabada(siguiente(adentro, volvio(5)))).toBe(false)
    expect(trabada(siguiente(adentro, volvio(GRACIA_SEGUNDOS - 1)))).toBe(false)
  })

  it('pasado el minuto, sí', () => {
    expect(trabada(siguiente(adentro, volvio(GRACIA_SEGUNDOS)))).toBe(true)
    expect(trabada(siguiente(adentro, volvio(86_400)))).toBe(true)
  })

  it('un reloj corrido para atrás no sirve para saltearla', () => {
    expect(trabada(siguiente(adentro, volvio(-500)))).toBe(true)
    expect(trabada(siguiente(adentro, volvio(Number.NaN)))).toBe(true)
  })

  it('lo demostrado antes de irse no vale para una sesión del equipo que aparece después', () => {
    // Estaba mirando el panel de un negocio, se fue un rato largo y al volver la sesión es del equipo.
    const e = pasar([arranque(null), negocio(true), volvio(600), equipo()])
    expect(trabada(e)).toBe(true)
  })
})

describe('no redibuja de más', () => {
  it('un suceso que no cambia nada devuelve el mismo estado', () => {
    const e = pasar([arranque('equipo'), { tipo: 'desbloqueo' }])
    expect(siguiente(e, equipo())).toBe(e)
    expect(siguiente(e, { tipo: 'desbloqueo' })).toBe(e)
    expect(siguiente(e, volvio(1))).toBe(e)
    expect(siguiente(SIN_NADA, { tipo: 'sin-sesion' })).toBe(SIN_NADA)
  })
})

describe('convienePreguntarSola()', () => {
  const base = { trabada: true, puede: true, enCurso: false, milisegundosDesdeElUltimo: 60_000 }

  it('trabada, con cómo desbloquear y sin un pedido reciente: sí', () => {
    expect(convienePreguntarSola(base)).toBe(true)
  })

  it('no con un pedido a la vista, ni pegado al anterior (el de iOS saca a la app de primer plano)', () => {
    expect(convienePreguntarSola({ ...base, enCurso: true })).toBe(false)
    expect(convienePreguntarSola({ ...base, milisegundosDesdeElUltimo: PAUSA_ENTRE_PEDIDOS_MS - 1 })).toBe(false)
  })

  it('no si no está trabada, ni si el teléfono no tiene con qué', () => {
    expect(convienePreguntarSola({ ...base, trabada: false })).toBe(false)
    expect(convienePreguntarSola({ ...base, puede: false })).toBe(false)
  })
})
