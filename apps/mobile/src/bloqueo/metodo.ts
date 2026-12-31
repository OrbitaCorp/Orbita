// ─── Con qué se desbloquea cada teléfono ────────────────────────────────────
//
// No todos tienen lo mismo: un iPhone tiene Face ID o Touch ID, un Android
// huella, cara o las dos, y hay quien solo usa un patrón o un PIN. La app pide
// "lo que desbloquea este teléfono" y el sistema muestra lo que la persona tenga
// configurado. Si la huella o la cara no andan, en Android el respaldo es la
// clave del teléfono; en un iPhone, el email y la contraseña (soloBiometria).
//
// Los números son los de expo-local-authentication (SecurityLevel y
// AuthenticationType), que llegan tal cual del sistema. Lógica pura, con sus
// casos en __tests__/metodo.test.ts.

export type Nivel = 'ninguno' | 'clave' | 'biometria'
export type Rasgo = 'huella' | 'cara' | 'iris'

export interface Metodo {
  /** ninguno: el teléfono no tiene bloqueo de pantalla. clave: solo patrón, PIN o contraseña. biometria: huella o cara cargadas. */
  nivel: Nivel
  /** Los lectores que trae el teléfono. Solo importan con `biometria`. */
  rasgos: readonly Rasgo[]
}

// SecurityLevel: NONE = 0, SECRET = 1, BIOMETRIC_WEAK = 2, BIOMETRIC_STRONG = 3.
// AuthenticationType: FINGERPRINT = 1, FACIAL_RECOGNITION = 2, IRIS = 3.
const RASGO_DE: Record<number, Rasgo> = { 1: 'huella', 2: 'cara', 3: 'iris' }

export function metodoDe(nivelDelSistema: number, tipos: readonly number[]): Metodo {
  const rasgos = [...new Set(tipos.map(t => RASGO_DE[t]).filter((r): r is Rasgo => r !== undefined))]
  if (nivelDelSistema >= 2) return { nivel: 'biometria', rasgos }
  if (nivelDelSistema === 1) return { nivel: 'clave', rasgos }
  return { nivel: 'ninguno', rasgos }
}

export type Plataforma = 'ios' | 'android'

/**
 * En un iPhone con Face ID (o Touch ID) se pide solo eso, sin ofrecer el código
 * del teléfono: el iPhone deja intentar dos veces y después se entra con el email
 * (pedido de Ale, 28/12/2026). Si no hay una cara cargada, o iOS la frenó por
 * demasiados intentos, el nivel es `clave` y se pide el código, que es también lo
 * que la vuelve a habilitar.
 */
export const soloBiometria = (m: Metodo | null, plataforma: Plataforma): boolean => plataforma === 'ios' && m?.nivel === 'biometria'

export interface Textos {
  /** Cómo se llama, para una frase: "Entrás con tu huella". */
  nombre: string
  /** El botón de la pantalla de bloqueo. */
  boton: string
}

const CLAVE: Record<Plataforma, string> = {
  ios: 'el código de tu dispositivo',
  android: 'el patrón, el PIN o la contraseña de tu teléfono',
}

/** El nombre de lo que desbloquea este teléfono. Con `ninguno` no hay nada que nombrar. */
export function textosDe(m: Metodo, plataforma: Plataforma): Textos {
  if (m.nivel !== 'biometria') return { nombre: CLAVE[plataforma], boton: 'Desbloquear' }

  const cara = m.rasgos.includes('cara')
  const huella = m.rasgos.includes('huella')
  if (plataforma === 'ios') {
    // Un iPhone o un iPad trae una de las dos, nunca las dos.
    if (cara) return { nombre: 'Face ID', boton: 'Entrar con Face ID' }
    if (huella) return { nombre: 'Touch ID', boton: 'Entrar con Touch ID' }
    return { nombre: CLAVE.ios, boton: 'Desbloquear' }
  }
  // En Android no se sabe cuál de las que trae el teléfono cargó la persona: se nombran las que hay.
  if (huella && cara) return { nombre: 'tu huella o tu cara', boton: 'Entrar con huella o cara' }
  if (huella) return { nombre: 'tu huella', boton: 'Entrar con mi huella' }
  if (cara) return { nombre: 'tu cara', boton: 'Entrar con mi cara' }
  if (m.rasgos.includes('iris')) return { nombre: 'tu iris', boton: 'Entrar con mi iris' }
  return { nombre: 'el bloqueo de tu teléfono', boton: 'Desbloquear' }
}

/**
 * Lo que se le dice al equipo apenas entra con su contraseña en un teléfono:
 * cómo va a entrar la próxima vez. Sin bloqueo de pantalla no hay con qué
 * cuidar la sesión, así que se le va a volver a pedir todo.
 */
export function avisoDePrimeraVez(m: Metodo, plataforma: Plataforma): { titulo: string; cuerpo: string } {
  if (m.nivel === 'ninguno') {
    return {
      titulo: 'Este teléfono no tiene bloqueo de pantalla',
      cuerpo: 'Sin huella, reconocimiento de cara, patrón ni PIN, Órbita te va a pedir el email, la contraseña y el código cada vez que la abras. Activá uno en los ajustes del teléfono y la próxima vez entrás con eso.',
    }
  }
  return {
    titulo: 'La próxima vez entrás sin contraseña',
    cuerpo: `Cuando abras Órbita te vamos a pedir ${textosDe(m, plataforma).nombre}, en vez del email, la contraseña y el código que llega por mail.`,
  }
}
