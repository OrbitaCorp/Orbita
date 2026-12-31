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
import { avisoDePrimeraVez, metodoDe, soloBiometria, type Metodo, type Plataforma } from './metodo'
import { alMoverse, convienePreguntarSola, despuesDe, siguiente, SIN_NADA, sinIntentos, trabada, type Cuenta, type Estado, type Suceso } from './regla'
import { useUltimo } from '../useUltimo'

const PLATAFORMA: Plataforma = Platform.OS === 'ios' ? 'ios' : 'android'
// Lo que se espera a que la web cierre la sesión antes de avisar que no se pudo.
const ESPERA_DE_SALIDA_MS = 8000
// Cuántas veces más se le pide, si la página dice que la sesión sigue ahí.
const INSISTENCIAS = 3
// Lo que se espera antes de repetir un pedido que cerró el teléfono.
const ESPERA_PARA_REPETIR_MS = 500
// El pedido sale solo, así que los botones no se muestran de entrada. Por las dudas, a este rato aparecen igual.
const ESPERA_DE_LOS_BOTONES_MS = 6000

export type Salida = 'no' | 'saliendo' | 'no-se-pudo'

export interface Bloqueo {
  /** La app está tapada hasta que pase la prueba del teléfono. */
  trabada: boolean
  /** Con qué se desbloquea este teléfono. null mientras se averigua. */
  metodo: Metodo | null
  /** El pedido del sistema está a la vista. */
  comprobando: boolean
  /** Con el pedido solo no alcanzó: hay que mostrar los botones. */
  conBotones: boolean
  /** El último pedido falló (no cuenta si lo cancelaron). */
  noSalio: boolean
  /** Se le acabaron los intentos: por eso se cierra la sesión. */
  agotado: boolean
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

interface Opciones {
  /** Le pide a la página que cierre la sesión (Armazon.tsx). */
  pedirSalir: () => void
  /** El arranque animado todavía está en camino: tapa todo, así que el pedido espera a que llegue. */
  arrancando: boolean
}

export function useBloqueo({ pedirSalir, arrancando }: Opciones): Bloqueo {
  const [guardada] = useState(leerCuenta)
  const [estado, setEstado] = useState<Estado>(() => siguiente(SIN_NADA, { tipo: 'arranque', guardada }))
  const [metodo, setMetodo] = useState<Metodo | null>(null)
  const [comprobando, setComprobando] = useState(false)
  const [conBotones, setConBotones] = useState(false)
  const [noSalio, setNoSalio] = useState(false)
  const [agotado, setAgotado] = useState(false)
  const [salida, setSalida] = useState<Salida>('no')
  // Sube cada vez que la app queda en primer plano: para volver a mostrar el pedido sola.
  const [llegadas, setLlegadas] = useState(0)

  const anotar = useCallback((s: Suceso) => setEstado(e => siguiente(e, s)), [])
  const metodoRef = useUltimo(metodo)
  const salidaRef = useUltimo(salida)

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
      const m = alMoverse(nuevo, afueraDesde, Date.now())
      afueraDesde = m.afueraDesde
      if (!m.llego) return
      // Pudo haber cargado una huella o sacado el patrón en los ajustes.
      mirar()
      if (m.segundosAfuera !== null) anotar({ tipo: 'volvio', segundosAfuera: m.segundosAfuera })
      setLlegadas(n => n + 1)
    })
    return () => {
      vivo = false
      suscripcion.remove()
    }
  }, [anotar])

  // ── Entrar con el email ──────────────────────────────────────────────────
  const esperaDeSalida = useRef<ReturnType<typeof setTimeout> | null>(null)
  const insistencias = useRef(0)
  useEffect(() => () => { if (esperaDeSalida.current) clearTimeout(esperaDeSalida.current) }, [])

  const pedirYEsperar = useCallback(() => {
    pedirSalir()
    if (esperaDeSalida.current) clearTimeout(esperaDeSalida.current)
    // Si la página no contesta (sin conexión, o no terminó de cargar), se avisa y se puede probar de nuevo.
    esperaDeSalida.current = setTimeout(() => setSalida(s => (s === 'saliendo' ? 'no-se-pudo' : s)), ESPERA_DE_SALIDA_MS)
  }, [pedirSalir])

  const salir = useCallback(() => {
    insistencias.current = 0
    setSalida('saliendo')
    pedirYEsperar()
  }, [pedirYEsperar])

  // ── El pedido del teléfono ───────────────────────────────────────────────
  const enCurso = useRef(false)
  const finDelUltimo = useRef(0)
  const repeticiones = useRef(0)

  const desbloquear = useCallback(() => {
    if (enCurso.current) return
    enCurso.current = true
    setComprobando(true)
    setNoSalio(false)
    void (async () => {
      const sola = soloBiometria(metodoRef.current, PLATAFORMA)
      let error = 'unknown'
      try {
        const r = await LocalAuthentication.authenticateAsync({
          promptMessage: 'Entrá a Órbita',
          cancelLabel: 'Cancelar',
          // En un iPhone con Face ID, después de los intentos el sistema ofrece este botón en vez del código.
          disableDeviceFallback: sola,
          ...(sola ? { fallbackLabel: 'Usar email y contraseña' } : {}),
          requireConfirmation: false,
        })
        error = r.success ? '' : r.error
      } catch {
        // Queda 'unknown': se avisa que no salió.
      }
      enCurso.current = false
      finDelUltimo.current = Date.now()
      setComprobando(false)
      if (!error) {
        repeticiones.current = 0
        setConBotones(false)
        // Pudo haber quedado un «no se pudo cerrar la sesión» de antes: ya no viene al caso.
        setSalida('no')
        setAgotado(false)
        anotar({ tipo: 'desbloqueo' })
        return
      }
      const despues = despuesDe(error, { soloBiometria: sola, repeticiones: repeticiones.current })
      if (despues === 'repetir') {
        repeticiones.current++
        finDelUltimo.current = 0
        setTimeout(() => setLlegadas(n => n + 1), ESPERA_PARA_REPETIR_MS)
        return
      }
      repeticiones.current = 0
      setConBotones(true)
      if (despues === 'mirar') setMetodo(await averiguarMetodo())
      if (despues === 'avisar') setNoSalio(true)
      if (despues === 'email') {
        setAgotado(sinIntentos(error))
        salir()
      }
    })()
  }, [anotar, metodoRef, salir])

  const estaTrabada = trabada(estado)
  const puede = metodo !== null && metodo.nivel !== 'ninguno'

  // Al trabarse, y cada vez que la app queda en primer plano estando trabada, el pedido sale solo.
  // Al abrir la app, apenas llega el arranque animado.
  useEffect(() => {
    const conviene = convienePreguntarSola({
      trabada: estaTrabada, puede, arrancando, enPrimerPlano: AppState.currentState === 'active', enCurso: enCurso.current,
      saliendo: salidaRef.current === 'saliendo', milisegundosDesdeElUltimo: Date.now() - finDelUltimo.current,
    })
    if (conviene) desbloquear()
  }, [estaTrabada, puede, arrancando, llegadas, desbloquear, salidaRef])

  useEffect(() => {
    if (!estaTrabada || arrancando) return
    const espera = setTimeout(() => setConBotones(true), ESPERA_DE_LOS_BOTONES_MS)
    return () => clearTimeout(espera)
  }, [estaTrabada, arrancando])

  // Dejó de hacer falta con el pedido a la vista (la sesión se había vencido): se saca. iOS no deja.
  useEffect(() => {
    if (!estaTrabada && enCurso.current && Platform.OS === 'android') LocalAuthentication.cancelAuthenticate().catch(() => {})
  }, [estaTrabada])

  // ── Lo que dice la página ────────────────────────────────────────────────
  const anotarCuenta = useCallback((de: Cuenta, recien: boolean) => {
    anotar({ tipo: 'cuenta', de, recien })
    // Se le pidió cerrar la sesión cuando todavía estaba cargando y no escuchaba: ahora sí.
    if (salidaRef.current === 'saliendo' && insistencias.current < INSISTENCIAS) {
      insistencias.current++
      pedirYEsperar()
    }
    if (!recien) return
    // Recién entró con su contraseña: se le cuenta cómo va a entrar la próxima vez.
    void averiguarMetodo().then(m => {
      const { titulo, cuerpo } = avisoDePrimeraVez(m, PLATAFORMA)
      Alert.alert(titulo, cuerpo, [{ text: 'Entendido' }])
    })
  }, [anotar, pedirYEsperar, salidaRef])

  const anotarSinSesion = useCallback(() => {
    if (esperaDeSalida.current) clearTimeout(esperaDeSalida.current)
    esperaDeSalida.current = null
    setSalida('no')
    setAgotado(false)
    setNoSalio(false)
    setConBotones(false)
    anotar({ tipo: 'sin-sesion' })
  }, [anotar])

  return useMemo(
    () => ({ trabada: estaTrabada, metodo, comprobando, conBotones, noSalio, agotado, salida, desbloquear, salir, anotarCuenta, anotarSinSesion }),
    [estaTrabada, metodo, comprobando, conBotones, noSalio, agotado, salida, desbloquear, salir, anotarCuenta, anotarSinSesion],
  )
}
