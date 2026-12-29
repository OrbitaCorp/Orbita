import { describe, expect, it } from 'vitest'
import { avisoDePrimeraVez, metodoDe, soloBiometria, textosDe } from '../metodo'

// Los números son los que devuelve expo-local-authentication:
// nivel 0 nada, 1 patrón/PIN, 2 biometría débil, 3 biometría fuerte; tipo 1 huella, 2 cara, 3 iris.

describe('metodoDe()', () => {
  it('sin bloqueo de pantalla', () => {
    expect(metodoDe(0, [])).toEqual({ nivel: 'ninguno', rasgos: [] })
    // Tiene lector de huella pero no cargó ninguna ni puso un patrón.
    expect(metodoDe(0, [1])).toEqual({ nivel: 'ninguno', rasgos: ['huella'] })
  })

  it('solo patrón, PIN o contraseña', () => {
    expect(metodoDe(1, [1]).nivel).toBe('clave')
    expect(metodoDe(1, []).nivel).toBe('clave')
  })

  it('con huella o cara cargadas, débil o fuerte', () => {
    expect(metodoDe(2, [2])).toEqual({ nivel: 'biometria', rasgos: ['cara'] })
    expect(metodoDe(3, [1, 2])).toEqual({ nivel: 'biometria', rasgos: ['huella', 'cara'] })
  })

  it('un tipo que no se conoce se ignora, y los repetidos van una vez', () => {
    expect(metodoDe(3, [1, 1, 9]).rasgos).toEqual(['huella'])
  })
})

describe('soloBiometria(): cuándo no se ofrece la clave del teléfono', () => {
  it('en un iPhone con Face ID o Touch ID', () => {
    expect(soloBiometria(metodoDe(3, [2]), 'ios')).toBe(true)
    expect(soloBiometria(metodoDe(3, [1]), 'ios')).toBe(true)
  })

  it('no si el iPhone solo tiene código, o iOS frenó Face ID por demasiados intentos (el nivel baja a clave)', () => {
    expect(soloBiometria(metodoDe(1, [2]), 'ios')).toBe(false)
    expect(soloBiometria(metodoDe(1, []), 'ios')).toBe(false)
  })

  it('en Android nunca, ni antes de saber qué tiene el teléfono', () => {
    expect(soloBiometria(metodoDe(3, [1, 2]), 'android')).toBe(false)
    expect(soloBiometria(null, 'ios')).toBe(false)
  })
})

describe('textosDe(): cómo se nombra en cada teléfono', () => {
  it('iPhone con Face ID, iPhone o iPad con Touch ID', () => {
    expect(textosDe(metodoDe(3, [2]), 'ios')).toEqual({ nombre: 'Face ID', boton: 'Entrar con Face ID' })
    expect(textosDe(metodoDe(3, [1]), 'ios')).toEqual({ nombre: 'Touch ID', boton: 'Entrar con Touch ID' })
  })

  it('Android con huella, con cara, o con las dos', () => {
    expect(textosDe(metodoDe(3, [1]), 'android').nombre).toBe('tu huella')
    expect(textosDe(metodoDe(2, [2]), 'android').nombre).toBe('tu cara')
    expect(textosDe(metodoDe(3, [1, 2]), 'android')).toEqual({ nombre: 'tu huella o tu cara', boton: 'Entrar con huella o cara' })
    expect(textosDe(metodoDe(3, [3]), 'android').nombre).toBe('tu iris')
  })

  it('solo patrón, PIN o contraseña: se nombra la clave del teléfono', () => {
    expect(textosDe(metodoDe(1, [1]), 'android')).toEqual({ nombre: 'el patrón, el PIN o la contraseña de tu teléfono', boton: 'Desbloquear' })
    expect(textosDe(metodoDe(1, []), 'ios').nombre).toBe('el código de tu dispositivo')
  })

  it('biometría cargada en un teléfono que no dice con qué lector: no inventa uno', () => {
    expect(textosDe(metodoDe(3, []), 'android')).toEqual({ nombre: 'el bloqueo de tu teléfono', boton: 'Desbloquear' })
    expect(textosDe(metodoDe(3, []), 'ios').boton).toBe('Desbloquear')
  })
})

describe('avisoDePrimeraVez()', () => {
  it('con bloqueo: cuenta con qué va a entrar la próxima vez', () => {
    const aviso = avisoDePrimeraVez(metodoDe(3, [1]), 'android')
    expect(aviso.titulo).toBe('La próxima vez entrás sin contraseña')
    expect(aviso.cuerpo).toContain('tu huella')
  })

  it('sin bloqueo de pantalla: avisa que se le va a volver a pedir todo', () => {
    const aviso = avisoDePrimeraVez(metodoDe(0, []), 'android')
    expect(aviso.titulo).toContain('no tiene bloqueo')
    expect(aviso.cuerpo).toContain('cada vez que la abras')
  })
})
