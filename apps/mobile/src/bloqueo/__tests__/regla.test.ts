import { describe, expect, it } from 'vitest'
import { alMoverse, convienePreguntarSola, despuesDe, GRACIA_SEGUNDOS, PAUSA_ENTRE_PEDIDOS_MS, REPETICIONES, siguiente, SIN_NADA, sinIntentos, trabada, type Estado, type Suceso } from '../regla'

const pasar = (sucesos: Suceso[], desde: Estado = SIN_NADA) => sucesos.reduce(siguiente, desde)

const arranque = (guardada: 'equipo' | null): Suceso => ({ tipo: 'arranque', guardada })
const equipo = (recien = false): Suceso => ({ tipo: 'cuenta', de: 'equipo', recien })
const sinSesion: Suceso = { tipo: 'sin-sesion' }
const volvio = (segundosAfuera: number): Suceso => ({ tipo: 'volvio', segundosAfuera })

describe('al abrir la app', () => {
  it('si la vez anterior había una sesión del equipo, arranca trabada: antes de que cargue nada', () => {
    expect(trabada(pasar([arranque('equipo')]))).toBe(true)
  })

  it('sin nada guardado no: todavía no se sabe si hay una sesión', () => {
    expect(trabada(pasar([arranque(null)]))).toBe(false)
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

describe('sin sesión', () => {
  it('no hay nada que tapar: la entrada muestra el formulario y la app no se traba', () => {
    expect(trabada(pasar([arranque('equipo'), sinSesion]))).toBe(false)
    expect(trabada(pasar([arranque(null), sinSesion, volvio(3600)]))).toBe(false)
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

  it('lo demostrado antes de irse no vale para la sesión que aparece después de un rato largo', () => {
    // Entró con su contraseña, se fue un rato largo y al volver la página dice que la sesión sigue ahí.
    const e = pasar([arranque(null), equipo(true), volvio(600), equipo()])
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
  const base = { trabada: true, puede: true, arrancando: false, enPrimerPlano: true, enCurso: false, saliendo: false, milisegundosDesdeElUltimo: 60_000 }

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

  it('no encima del arranque animado: sale cuando termina', () => {
    expect(convienePreguntarSola({ ...base, arrancando: true })).toBe(false)
  })

  it('no hasta que la app esté en primer plano, ni mientras se cierra la sesión para entrar con el email', () => {
    expect(convienePreguntarSola({ ...base, enPrimerPlano: false })).toBe(false)
    expect(convienePreguntarSola({ ...base, saliendo: true })).toBe(false)
  })
})

describe('alMoverse(): cuándo fijarse si hay que mostrar el pedido', () => {
  // Los estados que informa el teléfono, uno atrás del otro. Devuelve, por cada uno, si hay que fijarse.
  const recorrer = (estados: string[]) => {
    let afueraDesde: number | null = null
    return estados.map((e, i) => {
      const m = alMoverse(e, afueraDesde, i * 1000)
      afueraDesde = m.afueraDesde
      return m.llego
    })
  }

  it('al abrir la app en un iPhone, que arranca «inactive» y queda «active» sin pasar por el segundo plano', () => {
    expect(recorrer(['active'])).toEqual([true])
    expect(recorrer(['inactive', 'active'])).toEqual([false, true])
  })

  it('al volver del segundo plano, con cuánto estuvo afuera', () => {
    const seFue = alMoverse('background', null, 10_000)
    expect(seFue).toEqual({ afueraDesde: 10_000, segundosAfuera: null, llego: false })
    // iOS pasa por 'inactive' en los dos sentidos: no reinicia la cuenta.
    expect(alMoverse('inactive', seFue.afueraDesde, 80_000)).toEqual({ afueraDesde: 10_000, segundosAfuera: null, llego: false })
    expect(alMoverse('background', seFue.afueraDesde, 80_000).afueraDesde).toBe(10_000)
    expect(alMoverse('active', seFue.afueraDesde, 85_000)).toEqual({ afueraDesde: null, segundosAfuera: 75, llego: true })
  })

  it('el centro de control, o el propio pedido de Face ID, no cuentan como haberse ido', () => {
    expect(alMoverse('active', null, 5000).segundosAfuera).toBeNull()
  })
})

describe('despuesDe(): qué hacer cuando el pedido termina sin desbloquear', () => {
  const iphone = { soloBiometria: true, repeticiones: 0 }
  const conClave = { soloBiometria: false, repeticiones: 0 }

  it('en un iPhone, sin más intentos se entra con el email', () => {
    expect(despuesDe('authentication_failed', iphone)).toBe('email')
    expect(despuesDe('lockout', iphone)).toBe('email')
    // El botón «Usar email y contraseña», que el iPhone ofrece después de los intentos.
    expect(despuesDe('user_fallback', iphone)).toBe('email')
    expect([sinIntentos('authentication_failed'), sinIntentos('lockout'), sinIntentos('user_fallback')]).toEqual([true, true, false])
  })

  it('donde el teléfono pide además su clave, una falla se avisa y no cierra la sesión', () => {
    expect(despuesDe('authentication_failed', conClave)).toBe('avisar')
    expect(despuesDe('lockout', conClave)).toBe('avisar')
    expect(despuesDe('user_fallback', conClave)).toBe('botones')
  })

  it('cancelarlo no cierra la sesión: quedan los botones', () => {
    expect(despuesDe('user_cancel', iphone)).toBe('botones')
    expect(despuesDe('user_cancel', conClave)).toBe('botones')
  })

  it('si lo cerró el teléfono y no la persona, se vuelve a mostrar, pero no para siempre', () => {
    for (const error of ['system_cancel', 'app_cancel', 'unknown: -1004, User interaction required.']) {
      expect(despuesDe(error, iphone), error).toBe('repetir')
      expect(despuesDe(error, { ...iphone, repeticiones: REPETICIONES }), error).toBe('botones')
    }
  })

  it('si el teléfono se quedó sin con qué, se mira de nuevo; cualquier otra falla se avisa', () => {
    for (const error of ['not_enrolled', 'passcode_not_set', 'not_available']) expect(despuesDe(error, iphone), error).toBe('mirar')
    for (const error of ['unknown', 'unknown: -9, otra cosa', 'timeout', 'invalid_context']) expect(despuesDe(error, iphone), error).toBe('avisar')
  })
})
