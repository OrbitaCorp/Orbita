// ─── El bloqueo de la app, andando en el teléfono ───────────────────────────
//
// Junta la regla (regla.ts) con lo que solo existe en un teléfono: el pedido de
// huella, cara o clave del sistema (expo-local-authentication), ir y volver del
// segundo plano, y el archivo donde queda anotado que la sesión era del equipo.
//
// La app no guarda contraseñas ni tokens y no decide quién es nadie: la sesión
// sigue siendo la de la web. Esto solo tapa la vista web hasta que el teléfono
// confirma que lo tiene su dueño.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, AppState, Platform } from 'react-native'
import * as LocalAuthentication from 'expo-local-authentication'
import { guardarCuenta, leerCuenta } from './guardado'
import { avisoDePrimeraVez, metodoDe, type Metodo, type Plataforma } from './metodo'
import { convienePreguntarSola, siguiente, SIN_NADA, trabada, type Cuenta, type Estado, type Suceso } from './regla'

const PLATAFORMA: Plataforma = Platform.OS === 'ios' ? 'ios' : 'android'
// Lo que se espera a que la web cierre la sesión antes de avisar que no se pudo.
const ESPERA_DE_SALIDA_MS = 8000

// La persona cerró el pedido, o lo cerró el sistema (entró una llamada): no es una falla.
const CANCELADO = new Set<string>(['user_cancel', 'system_cancel', 'app_cancel', 'user_fallback'])
// El teléfono dejó de tener con qué desbloquear: hay que mirar de nuevo qué tiene.
const SIN_BLOQUEO = new Set<string>(['not_enrolled', 'passcode_not_set', 'not_available'])

export type Salida = 'no' | 'saliendo' | 'no-se-pudo'

export interface Bloqueo {
  /** La app está tapada hasta que pase la prueba del teléfono. */
  trabada: boolean
  /** Con qué se desbloquea este teléfono. null mientras se averigua. */
  metodo: Metodo | null
  /** El pedido del sistema está a la vista. */
  comprobando: boolean
  /** El último pedido falló (no cuenta si lo cancelaron). */
  noSalio: boolean
  salida: Salida
  desbloquear: () => void
  /** Cerrar la sesión para entrar con email y contraseña: la salida cuando no se puede pasar la prueba. */
  salir: () => void
  /** La página dijo de quién es la sesión. `recien`: acaba de entrar con su contraseña. */
  anotarCuenta: (de: Cuenta, recien: boolean) => void
  /** La entrada de la app muestra el formulario: no hay sesión. */
  anotarSinSesion: () => void
}

async function averiguarMetodo(): Promise<Metodo> {
  try {
    const [nivel, tipos] = await Promise.all([
      LocalAuthentication.getEnrolledLevelAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ])
    return metodoDe(nivel, tipos)
  } catch {
    // Sin poder preguntarle al teléfono no hay con qué cuidar la sesión: se trata como sin bloqueo.
    return metodoDe(0, [])
  }
}

/**
 * `activo`: en falso la app no se traba nunca. Es el caso de la web publicada
 * que todavía no tiene la entrada de la app (/app): no avisa de quién es la
 * sesión ni sabe cerrarla cuando se lo piden, y trabar así dejaría encerrada a
 * la persona.
 * `pedirSalir`: le pide a la página que cierre la sesión (Armazon.tsx).
 */
export function useBloqueo({ activo, pedirSalir }: { activo: boolean; pedirSalir: () => void }): Bloqueo {
  const [guardada] = useState(leerCuenta)
  const [estado, setEstado] = useState<Estado>(() => siguiente(SIN_NADA, { tipo: 'arranque', guardada }))
  const [metodo, setMetodo] = useState<Metodo | null>(null)
  const [comprobando, setComprobando] = useState(false)
  const [noSalio, setNoSalio] = useState(false)
  const [salida, setSalida] = useState<Salida>('no')
  // Sube cada vez que la app vuelve del segundo plano: para volver a mostrar el pedido sola.
  const [vueltas, setVueltas] = useState(0)

  const anotar = useCallback((s: Suceso) => setEstado(e => siguiente(e, s)), [])

  // ── Lo que se recuerda para la próxima apertura ──────────────────────────
  const anotada = useRef<Cuenta | null>(guardada)
  useEffect(() => {
    const paraGuardar = estado.cuenta === 'equipo' ? 'equipo' : null
    if (anotada.current === paraGuardar) return
    anotada.current = paraGuardar
    guardarCuenta(paraGuardar)
  }, [estado.cuenta])

  // ── Con qué se desbloquea, e ir y volver ─────────────────────────────────
  useEffect(() => {
    let vivo = true
    const mirar = () => { void averiguarMetodo().then(m => { if (vivo) setMetodo(m) }) }
    mirar()

    let afueraDesde: number | null = AppState.currentState === 'background' ? Date.now() : null
    const suscripcion = AppState.addEventListener('change', nuevo => {
      // 'inactive' (iOS: el propio pedido de Face ID, el centro de control) no es haberse ido.
      if (nuevo === 'background') {
        afueraDesde ??= Date.now()
        return
      }
      if (nuevo !== 'active') return
      // Pudo haber cargado una huella o sacado el patrón en los ajustes.
      mirar()
      if (afueraDesde === null) return
      const segundosAfuera = (Date.now() - afueraDesde) / 1000
      afueraDesde = null
      anotar({ tipo: 'volvio', segundosAfuera })
      setVueltas(n => n + 1)
    })
    return () => {
      vivo = false
      suscripcion.remove()
    }
  }, [anotar])

  // ── El pedido del teléfono ───────────────────────────────────────────────
  const enCurso = useRef(false)
  const finDelUltimo = useRef(0)

  const desbloquear = useCallback(() => {
    if (enCurso.current) return
    enCurso.current = true
    setComprobando(true)
    setNoSalio(false)
    void (async () => {
      try {
        // Sin `disableDeviceFallback`: si la huella o la cara no andan, el sistema ofrece el patrón o el PIN.
        const r = await LocalAuthentication.authenticateAsync({
          promptMessage: 'Entrá a Órbita',
          cancelLabel: 'Cancelar',
          disableDeviceFallback: false,
          requireConfirmation: false,
        })
        if (r.success) anotar({ tipo: 'desbloqueo' })
        else if (SIN_BLOQUEO.has(r.error)) setMetodo(await averiguarMetodo())
        else if (!CANCELADO.has(r.error)) setNoSalio(true)
      } catch {
        setNoSalio(true)
      } finally {
        enCurso.current = false
        finDelUltimo.current = Date.now()
        setComprobando(false)
      }
    })()
  }, [anotar])

  const estaTrabada = activo && trabada(estado)
  const puede = metodo !== null && metodo.nivel !== 'ninguno'

  // Al trabarse, y al volver del segundo plano estando trabada, el pedido sale solo.
  useEffect(() => {
    if (AppState.currentState !== 'active') return
    if (convienePreguntarSola({ trabada: estaTrabada, puede, enCurso: enCurso.current, milisegundosDesdeElUltimo: Date.now() - finDelUltimo.current })) desbloquear()
  }, [estaTrabada, puede, vueltas, desbloquear])

  // Dejó de hacer falta con el pedido a la vista (la sesión se había vencido): se saca. iOS no deja.
  useEffect(() => {
    if (!estaTrabada && enCurso.current && Platform.OS === 'android') LocalAuthentication.cancelAuthenticate().catch(() => {})
  }, [estaTrabada])

  // ── Lo que dice la página ────────────────────────────────────────────────
  const anotarCuenta = useCallback((de: Cuenta, recien: boolean) => {
    anotar({ tipo: 'cuenta', de, recien })
    if (!activo || !recien || de !== 'equipo') return
    // Recién entró con su contraseña: se le cuenta cómo va a entrar la próxima vez.
    void averiguarMetodo().then(m => {
      const { titulo, cuerpo } = avisoDePrimeraVez(m, PLATAFORMA)
      Alert.alert(titulo, cuerpo, [{ text: 'Entendido' }])
    })
  }, [activo, anotar])

  const esperaDeSalida = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (esperaDeSalida.current) clearTimeout(esperaDeSalida.current) }, [])

  const anotarSinSesion = useCallback(() => {
    if (esperaDeSalida.current) clearTimeout(esperaDeSalida.current)
    esperaDeSalida.current = null
    setSalida('no')
    setNoSalio(false)
    anotar({ tipo: 'sin-sesion' })
  }, [anotar])

  const salir = useCallback(() => {
    setSalida('saliendo')
    pedirSalir()
    if (esperaDeSalida.current) clearTimeout(esperaDeSalida.current)
    // Si la página no contesta (sin conexión, o no terminó de cargar), se avisa y se puede probar de nuevo.
    esperaDeSalida.current = setTimeout(() => setSalida(s => (s === 'saliendo' ? 'no-se-pudo' : s)), ESPERA_DE_SALIDA_MS)
  }, [pedirSalir])

  return useMemo(
    () => ({ trabada: estaTrabada, metodo, comprobando, noSalio, salida, desbloquear, salir, anotarCuenta, anotarSinSesion }),
    [estaTrabada, metodo, comprobando, noSalio, salida, desbloquear, salir, anotarCuenta, anotarSinSesion],
  )
}
