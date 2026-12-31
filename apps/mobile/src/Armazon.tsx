import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Alert, Animated, AppState, BackHandler, Keyboard, KeyboardAvoidingView, Linking, Platform, StyleSheet, View } from 'react-native'
import Constants from 'expo-constants'
import { useLinkingURL } from 'expo-linking'
import { useNetworkState } from 'expo-network'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import * as WebBrowser from 'expo-web-browser'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { WebView } from 'react-native-webview'
import type {
  FileDownloadEvent,
  ShouldStartLoadRequest,
  WebViewErrorEvent,
  WebViewHttpErrorEvent,
  WebViewMessageEvent,
  WebViewNavigation,
  WebViewOpenWindowEvent,
} from 'react-native-webview/lib/WebViewTypes'
import { alFondo, guardarCookies } from '../modules/orbita-nativo'
import { leerCuenta } from './bloqueo/guardado'
import { useBloqueo } from './bloqueo/useBloqueo'
import { ENTORNO } from './config/entorno'
import { clasificar, esDelEquipo, esDeOrbita, esLaEntrada, type Accion } from './navegacion/clasificar'
import { sinPasarPorLaEntrada, urlDeEnlace } from './navegacion/enlaces'
import type { EstadoDelTelefono } from './notificaciones/aviso'
import { borrarLasNotificaciones, urlDeArranque } from './notificaciones/telefono'
import { useTelefono } from './notificaciones/useTelefono'
import { Arranque } from './pantallas/Arranque'
import { InvitacionANotificaciones } from './pantallas/InvitacionANotificaciones'
import { PantallaDeAviso } from './pantallas/PantallaDeAviso'
import { PantallaDeBloqueo } from './pantallas/PantallaDeBloqueo'
import { PantallaDeCarga } from './pantallas/PantallaDeCarga'
import { bajarYCompartir, compartirArchivo, compartirTexto, imprimir } from './puente/acciones'
import { armarGuion, AVISAR_REANUDAR, avisarALaPagina, PEDIR_ATRAS, reemplazarPagina } from './puente/guion'
import { leerMensaje } from './puente/mensajes'
import { COLORES, CUBRE_TODO, esOscuro } from './tema'
import { useUltimo } from './useUltimo'

// ─── El armazón de la app ───────────────────────────────────────────────────
//
// La app de Órbita es del equipo (quienes administran la plataforma) y es una
// sola pantalla: el superadmin de la web, adentro de una vista web, con lo que
// un navegador no da alrededor. Este componente es todo eso:
//
//   - Si la última vez había una sesión del equipo, abre el superadmin directo.
//     Si no (o si esa sesión ya no está), la entrada de la app (orbita.site/app):
//     email y contraseña. La cuenta de un negocio no entra: se lo dice la web
//     (apps/web/src/pages/app/index.tsx).
//   - Decide qué se abre adentro y qué no (navegacion/clasificar.ts): adentro,
//     solo el superadmin.
//   - Tiene sus propias pantallas para cargar, para cuando no hay conexión y
//     para cuando la web falla. Y un arranque animado (pantallas/Arranque.tsx),
//     una sola vez al abrirse, encima de todas.
//   - Pinta la barra de estado y el borde de abajo del color de la página.
//   - Hace andar lo que una vista web no hace sola: descargas, impresión,
//     compartir, el botón atrás de Android, el teclado (puente/).
//   - Las notificaciones del equipo (notificaciones/): invita a activarlas, le
//     cuenta a la página cómo están y, al tocar una, abre su pantalla del superadmin.
//   - El bloqueo (bloqueo/): con la sesión abierta, tapa todo hasta que el
//     teléfono confirma que lo tiene su dueño (huella, cara o clave).
//
// La sesión es la de la web: una cookie que guarda la vista web. La app no
// guarda contraseñas ni tokens.

const VERSION = Constants.expoConfig?.version ?? '1.0.0'
const PLATAFORMA = Platform.OS === 'ios' ? 'ios' : 'android'
// Así se presenta la app ante la web: apps/web/src/lib/app/enApp.ts lo busca en el User-Agent.
const MARCA = `OrbitaApp/${VERSION} (${PLATAFORMA})`
const GUION = armarGuion({ version: VERSION, plataforma: PLATAFORMA })

// Lo máximo que se deja puesta la pantalla de carga. Pasado esto, si la página
// ya dio señales de vida, se la muestra como esté: mejor a medio cargar que un
// logo eterno. Si todavía no llegó nada, no hay qué mostrar (sería una pantalla
// vacía): se avisa que está tardando y se ofrece reintentar, sin cortar la carga.
const TOPE_DE_CARGA_MS = 15_000
// Lo que se espera a que la página conteste al botón atrás antes de resolverlo
// sin ella. Una página que responde contesta en menos de 50 ms; ocupada (el
// carrusel de Novedades animándose en un teléfono lento) puede tardar más, y si
// la app no espera hace las dos cosas: la página cierra el cuadro y la app se va
// al fondo (visto en el emulador el 07/12 con 400 ms). Solo una página trabada
// llega a esperar esto entero.
const ESPERA_DE_ATRAS_MS = 1200
const FUNDIDO_MS = 220

// Lo que cada sistema entiende de la vista web, por separado. No es prolijidad:
// la librería le pasa a Android todo lo que recibe, también lo que es solo de
// iOS, y Android cierra la app si un valor no es del tipo que espera (pasó con
// `decelerationRate="normal"`: en iOS es un texto, en Android un número). Lo
// que es de un solo sistema va en su lista y al otro no le llega.
//
// Como una app y no como una página: sin rebote al llegar al borde, sin vista
// previa al mantener apretado un link, sin teléfonos convertidos en links.
const SOLO_IOS = {
  bounces: false,
  decelerationRate: 'normal',
  allowsLinkPreview: false,
  dataDetectorTypes: 'none',
  // La app ya deja libres la barra de estado y el borde de abajo.
  contentInsetAdjustmentBehavior: 'never',
  automaticallyAdjustContentInsets: false,
  // Las imágenes y los videos que se suben desde el superadmin: cámara y galería sin preguntar dos veces.
  mediaCapturePermissionGrantType: 'grantIfSameHostElsePrompt',
  keyboardDisplayRequiresUserAction: false,
} as const

const SOLO_ANDROID = {
  overScrollMode: 'never',
  downloadingMessage: 'Descargando el archivo…',
  lackPermissionToDownloadMessage: 'No se pudo descargar: falta el permiso para guardar archivos.',
} as const

const DEL_SISTEMA = Platform.OS === 'ios' ? SOLO_IOS : SOLO_ANDROID

type Fase = 'cargando' | 'lista' | 'sin-conexion' | 'error'

interface Bordes {
  arriba: string
  abajo: string
}

const BORDES_INICIALES: Bordes = { arriba: COLORES.fondo, abajo: COLORES.fondo }

const esWeb = (url: string) => /^https?:\/\//i.test(url)

// Con qué arranca la app. `entrada` es la puerta (/app), con la pantalla de la
// notificación si se abrió tocando una. `pagina` es lo que se carga: si la última
// vez había una sesión del equipo, el superadmin directo, sin pasar por la
// entrada. Se averigua una sola vez: la notificación que la abrió se atiende una vez.
let arranque: { entrada: string; pagina: string; haciaLaEntrada: boolean } | undefined
function alArrancar() {
  if (!arranque) {
    const entrada = urlDeArranque() ?? ENTORNO.urlDeEntrada
    const pagina = leerCuenta() === 'equipo' ? sinPasarPorLaEntrada(entrada, ENTORNO.reglas) : entrada
    arranque = { entrada, pagina, haciaLaEntrada: esLaEntrada(pagina, ENTORNO.reglas) }
  }
  return arranque
}
const hayAviso = (fase: Fase) => fase === 'sin-conexion' || fase === 'error'

export function Armazon() {
  const margenes = useSafeAreaInsets()
  const red = useNetworkState()
  const enlace = useLinkingURL()
  // `WebView<object>`: los tipos de la librería declaran las props como `WebViewProps & P`
  // con P sin definir por defecto, y TypeScript reduce eso a `never`. Con `object` quedan bien.
  const vista = useRef<WebView<object>>(null)

  const reglas = ENTORNO.reglas
  const urlDeEntrada = ENTORNO.urlDeEntrada

  // A dónde se manda la vista. Cambiar `intento` la arma de nuevo desde cero.
  const [destino, setDestino] = useState(() => alArrancar().pagina)
  const [intento, setIntento] = useState(0)
  const [fase, setFase] = useState<Fase>('cargando')
  const [bordes, setBordes] = useState<Bordes>(BORDES_INICIALES)
  const [enLaEntrada, setEnLaEntrada] = useState(() => alArrancar().haciaLaEntrada)
  const [cargaALaVista, setCargaALaVista] = useState(true)
  // Si lo que tapa la carga es la entrada: el horizonte queda donde lo tiene su formulario.
  const [cargaHaciaLaEntrada, setCargaHaciaLaEntrada] = useState(() => alArrancar().haciaLaEntrada)

  const sinInternet = red.isConnected === false || red.isInternetReachable === false

  const reglasRef = useUltimo(reglas)
  const urlDeEntradaRef = useUltimo(urlDeEntrada)
  const faseRef = useUltimo(fase)
  const enLaEntradaRef = useUltimo(enLaEntrada)
  const sinInternetRef = useUltimo(sinInternet)
  const urlActual = useRef(alArrancar().pagina)
  // La entrada que se salteó: si la sesión ya no estaba, se vuelve a ella con la pantalla pedida.
  const entradaSalteada = useRef<string | null>(alArrancar().entrada)
  const puedeVolver = useRef(false)
  // Lo que se sabe de la entrada de la app en esta carga: si la página ya se ve
  // (lo avisa el guion) y si va a mostrar el formulario (lo avisa la propia página).
  const entrada = useRef({ lista: false, conFormulario: false })

  // ── El arranque animado ──────────────────────────────────────────────────
  // Va una vez por apertura, encima de todo, y al terminar deja lo que haya debajo. Mientras tanto la
  // página ya se está cargando.
  const [animacion, setAnimacion] = useState<'en-viaje' | 'llego' | 'termino'>('en-viaje')
  const alLlegarElArranque = useCallback(() => setAnimacion(a => (a === 'en-viaje' ? 'llego' : a)), [])
  const alTerminarElArranque = useCallback(() => setAnimacion('termino'), [])

  // ── El bloqueo del teléfono ──────────────────────────────────────────────
  const pedirSalir = useCallback(() => {
    vista.current?.injectJavaScript(avisarALaPagina({ tipo: 'salir' }))
  }, [])
  const bloqueo = useBloqueo({ pedirSalir, arrancando: animacion === 'en-viaje' })
  const { anotarCuenta, anotarSinSesion } = bloqueo
  const trabadaRef = useUltimo(bloqueo.trabada)
  // Al trabarse con un campo de la página abierto, el teclado no queda encima de la pantalla de bloqueo.
  useEffect(() => {
    if (bloqueo.trabada) Keyboard.dismiss()
  }, [bloqueo.trabada])

  // ── Pantalla de carga ────────────────────────────────────────────────────

  const opacidadDeCarga = useRef(new Animated.Value(1)).current
  const sinMovimiento = useRef(false)
  // Si la página de esta carga ya mandó algún mensaje: prueba de que llegó y se está armando.
  const hablo = useRef(false)
  // La carga pasó el tope sin que llegara nada: se avisa encima, y se sigue esperando.
  const [lenta, setLenta] = useState(false)
  const lentaRef = useUltimo(lenta)

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(v => { sinMovimiento.current = v }).catch(() => {})
  }, [])

  const mostrarCarga = useCallback((haciaLaEntrada: boolean) => {
    opacidadDeCarga.setValue(1)
    setCargaHaciaLaEntrada(haciaLaEntrada)
    hablo.current = false
    setLenta(false)
    setCargaALaVista(true)
    setFase('cargando')
  }, [opacidadDeCarga])

  const revelar = useCallback(() => {
    setFase(actual => (actual === 'cargando' ? 'lista' : actual))
  }, [])

  // Al quedar lista, la carga se funde; con un aviso encima, se saca sin más.
  useEffect(() => {
    if (fase === 'cargando') return
    if (fase !== 'lista' || sinMovimiento.current || lentaRef.current) {
      setCargaALaVista(false)
      return
    }
    const fundido = Animated.timing(opacidadDeCarga, { toValue: 0, duration: FUNDIDO_MS, useNativeDriver: true })
    fundido.start(({ finished }) => { if (finished) setCargaALaVista(false) })
    return () => fundido.stop()
  }, [fase, lentaRef, opacidadDeCarga])

  useEffect(() => {
    if (fase !== 'cargando') return
    const tope = setTimeout(() => {
      if (hablo.current) revelar()
      else setLenta(true)
    }, TOPE_DE_CARGA_MS)
    return () => clearTimeout(tope)
  }, [fase, intento, destino, revelar])

  // ── Ir y volver ──────────────────────────────────────────────────────────

  // La última página que falló y cuántas veces seguidas. Si falla dos veces,
  // reintentar ya no insiste con ella: vuelve a la entrada, que con sesión
  // lleva al inicio del superadmin. Sin esto, una pantalla rota dejaba a la persona
  // encerrada en "Reintentar".
  const falla = useRef({ url: '', veces: 0 })
  const anotarFalla = useCallback(() => {
    const url = urlActual.current
    falla.current = { url, veces: falla.current.url === url ? falla.current.veces + 1 : 1 }
  }, [])

  const reintentar = useCallback(() => {
    const ultima = urlActual.current
    const sirve = esWeb(ultima) && clasificar(ultima, reglasRef.current) === 'vista'
    const insistio = falla.current.url === ultima && falla.current.veces >= 2
    entrada.current = { lista: false, conFormulario: false }
    const url = sirve && !insistio ? ultima : urlDeEntradaRef.current
    setDestino(url)
    mostrarCarga(esLaEntrada(url, reglasRef.current))
    setIntento(n => n + 1)
  }, [mostrarCarga, reglasRef, urlDeEntradaRef])

  // Con un aviso puesto (sin conexión, o una falla que pudo ser de la red),
  // cuando vuelve internet se reintenta solo.
  const estabaSinInternet = useRef(false)
  useEffect(() => {
    const volvio = estabaSinInternet.current && !sinInternet
    estabaSinInternet.current = sinInternet
    if (volvio && hayAviso(faseRef.current)) reintentar()
  }, [sinInternet, faseRef, reintentar])

  const irALaEntrada = useCallback(() => {
    const url = entradaSalteada.current ?? urlDeEntradaRef.current
    entradaSalteada.current = null
    // Con `replace`: la página que se deja (que ya no corresponde) no queda en el historial.
    vista.current?.injectJavaScript(reemplazarPagina(url))
  }, [urlDeEntradaRef])

  const avisarReanudar = useCallback(() => {
    vista.current?.injectJavaScript(AVISAR_REANUDAR)
  }, [])

  // El mismo link puede llegar dos veces seguidas (por la navegación y por la ventana nueva).
  const ultimoAbierto = useRef({ url: '', cuando: 0 })
  const repetido = useCallback((url: string) => {
    const ahora = Date.now()
    const es = ultimoAbierto.current.url === url && ahora - ultimoAbierto.current.cuando < 1200
    ultimoAbierto.current = { url, cuando: ahora }
    return es
  }, [])

  const abrirEnNavegador = useCallback(async (url: string) => {
    try {
      await WebBrowser.openBrowserAsync(url, {
        toolbarColor: COLORES.fondo,
        controlsColor: COLORES.sobreFondo,
        dismissButtonStyle: 'close',
        showTitle: true,
      })
    } catch {
      // Sin navegador que se pueda embeber (o con otro ya abierto): que lo resuelva el teléfono.
      await Linking.openURL(url).catch(() => {})
    }
    // En iOS el navegador es una hoja de la misma app: al cerrarla hay que avisarle a la
    // página. En Android la app pasa a segundo plano y vuelve: lo avisa AppState, más abajo.
    if (Platform.OS === 'ios') avisarReanudar()
  }, [avisarReanudar])

  const ejecutar = useCallback((accion: Accion, url: string) => {
    switch (accion) {
      case 'entrada':
        irALaEntrada()
        break
      case 'navegador':
        if (!repetido(url)) void abrirEnNavegador(url)
        break
      case 'sistema':
        if (!repetido(url)) Linking.openURL(url).catch(() => { if (esWeb(url)) void abrirEnNavegador(url) })
        break
      default:
        break
    }
  }, [abrirEnNavegador, irALaEntrada, repetido])

  // Cada vez que la vista está por cambiar de página. Tiene que contestar ya:
  // el teléfono espera la respuesta para seguir.
  const alNavegar = useCallback((pedido: ShouldStartLoadRequest): boolean => {
    // iOS también pregunta por los marcos de adentro de la página: esos siguen.
    if (Platform.OS === 'ios' && pedido.isTopFrame === false) return true
    const accion = clasificar(pedido.url, reglasRef.current)
    if (accion === 'vista') return true
    ejecutar(accion, pedido.url)
    return false
  }, [ejecutar, reglasRef])

  // window.open y los links que piden pestaña nueva: acá no hay pestañas.
  const alAbrirVentana = useCallback((e: WebViewOpenWindowEvent) => {
    const url = e.nativeEvent.targetUrl
    const accion = clasificar(url, reglasRef.current)
    if (accion !== 'vista') {
      ejecutar(accion, url)
    } else if (esWeb(url)) {
      vista.current?.injectJavaScript(`window.location.assign(${JSON.stringify(url)}); true;`)
    }
  }, [ejecutar, reglasRef])

  const alCambiarEstado = useCallback((nav: WebViewNavigation) => {
    puedeVolver.current = nav.canGoBack
    if (!esWeb(nav.url)) return
    urlActual.current = nav.url
    setEnLaEntrada(esLaEntrada(nav.url, reglasRef.current))
    // El superadmin es del equipo de Órbita aunque la página todavía no lo haya dicho.
    if (esDelEquipo(nav.url, reglasRef.current)) anotarCuenta('equipo', false)
  }, [anotarCuenta, reglasRef])

  // ── Notificaciones ───────────────────────────────────────────────────────

  // Tocaron una notificación: su pantalla. Con el superadmin abierto, directo, y es
  // una navegación más: atrás vuelve a donde estaba. Si no, pasando por la entrada,
  // que sin sesión pide la contraseña y después va. La carga de la app tapa los
  // saltos, y el bloqueo del teléfono se pide igual antes de mostrar nada.
  const abrirDeUnaNotificacion = useCallback((url: string) => {
    entrada.current = { lista: false, conFormulario: false }
    entradaSalteada.current = url
    const pagina = esDelEquipo(urlActual.current, reglasRef.current) ? sinPasarPorLaEntrada(url, reglasRef.current) : url
    const haciaLaEntrada = esLaEntrada(pagina, reglasRef.current)
    if (faseRef.current === 'lista') {
      mostrarCarga(haciaLaEntrada)
      vista.current?.injectJavaScript(`window.location.assign(${JSON.stringify(pagina)}); true;`)
      return
    }
    setDestino(pagina)
    mostrarCarga(haciaLaEntrada)
    setIntento(n => n + 1)
  }, [faseRef, mostrarCarga, reglasRef])

  // Cómo están las notificaciones, a la página (apps/web/src/lib/app/telefono.ts).
  // Solo a una de Órbita: lleva el token del teléfono.
  const contarALaPagina = useCallback((estado: EstadoDelTelefono) => {
    if (!esDeOrbita(urlActual.current, reglasRef.current)) return
    vista.current?.injectJavaScript(avisarALaPagina({ tipo: 'notificaciones', estado }))
  }, [reglasRef])

  const telefono = useTelefono({ alTocar: abrirDeUnaNotificacion, contar: contarALaPagina })
  const { atender: atenderNotificaciones, enElPanel, conCuadro, aceptar: aceptarInvitacion, rechazar: rechazarInvitacion } = telefono
  // Bloqueada no se invita: primero el teléfono confirma quién es.
  const invitando = telefono.invitando && fase === 'lista' && !bloqueo.trabada
  const invitandoRef = useUltimo(invitando)

  // ── Botón atrás de Android ───────────────────────────────────────────────
  // Primero se le pregunta a la página (si tiene un cuadro abierto, lo cierra).
  // Si no lo resuelve, se vuelve una pantalla; si no hay a dónde volver, o se
  // está en la entrada, se sale de la app.

  const esperaDeAtras = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Sin a dónde volver, la app se va al fondo sin cerrarse, como hace Android con
  // cualquier app desde la versión 12: al volver sigue donde estaba, sin recargar
  // el panel (modules/orbita-nativo). Si no se puede (Expo Go), se cierra.
  const volverOSalir = useCallback(() => {
    if (puedeVolver.current && !enLaEntradaRef.current) {
      vista.current?.goBack()
      return
    }
    void alFondo().then(pudo => { if (!pudo) BackHandler.exitApp() })
  }, [enLaEntradaRef])

  const resolverAtras = useCallback((resuelto: boolean) => {
    if (!esperaDeAtras.current) return // contestó tarde: ya se resolvió sin ella
    clearTimeout(esperaDeAtras.current)
    esperaDeAtras.current = null
    if (!resuelto) volverOSalir()
  }, [volverOSalir])

  useEffect(() => {
    if (Platform.OS !== 'android') return
    const suscripcion = BackHandler.addEventListener('hardwareBackPress', () => {
      // Bloqueada no hay nada a lo que volver: atrás la manda al fondo, sin tocar la página de abajo.
      if (trabadaRef.current) {
        void alFondo().then(pudo => { if (!pudo) BackHandler.exitApp() })
        return true
      }
      // Con la invitación a las notificaciones encima, atrás es "Ahora no".
      if (invitandoRef.current) {
        rechazarInvitacion()
        return true
      }
      if (faseRef.current !== 'lista') return false
      if (esperaDeAtras.current) return true
      esperaDeAtras.current = setTimeout(() => {
        esperaDeAtras.current = null
        volverOSalir()
      }, ESPERA_DE_ATRAS_MS)
      vista.current?.injectJavaScript(PEDIR_ATRAS)
      return true
    })
    return () => suscripcion.remove()
  }, [faseRef, invitandoRef, rechazarInvitacion, trabadaRef, volverOSalir])

  // ── Lo que dice la página ────────────────────────────────────────────────

  const alRecibirMensaje = useCallback((e: WebViewMessageEvent) => {
    // Solo se escucha a páginas de Órbita.
    if (!esDeOrbita(e.nativeEvent.url, reglasRef.current)) return
    const mensaje = leerMensaje(e.nativeEvent.data)
    if (!mensaje) return
    hablo.current = true

    switch (mensaje.tipo) {
      case 'tema':
        setBordes(antes => ({ arriba: mensaje.arriba ?? antes.arriba, abajo: mensaje.abajo ?? antes.abajo }))
        conCuadro(mensaje.cuadro)
        break
      case 'entrada':
        setEnLaEntrada(true)
        enElPanel(false)
        entrada.current.conFormulario = mensaje.estado === 'formulario'
        if (mensaje.estado === 'formulario') {
          // No hay sesión: tampoco hay nada que tapar con el bloqueo.
          anotarSinSesion()
          // Lo que hubiera antes del login ya no se puede ver: se borra el historial
          // (Android) y las notificaciones de la cuenta que salió.
          vista.current?.clearHistory?.()
          puedeVolver.current = false
          borrarLasNotificaciones()
          if (entrada.current.lista) revelar()
        } else if (faseRef.current === 'lista') {
          // Recién entró con su email y contraseña: la carga de la app tapa el
          // salto al superadmin, como cuando se abre con la sesión ya hecha. Si no, se
          // ven las pantallas de carga de la web, claras, después del login oscuro.
          entrada.current = { lista: false, conFormulario: false }
          mostrarCarga(false)
        }
        break
      case 'lista': {
        if (esDelEquipo(mensaje.url, reglasRef.current)) anotarCuenta('equipo', false)
        falla.current = { url: '', veces: 0 }
        if (!esLaEntrada(mensaje.url, reglasRef.current)) {
          entrada.current = { lista: false, conFormulario: false }
          entradaSalteada.current = null
          revelar()
          // La invitación a las notificaciones sale con el superadmin a la vista.
          enElPanel(esDelEquipo(mensaje.url, reglasRef.current))
          break
        }
        // La entrada se muestra solo si va a pedir email y contraseña. Si
        // encontró una sesión y se está yendo al superadmin, la carga sigue puesta
        // hasta que el superadmin se vea: una sola carga, no tres pantallas seguidas.
        entrada.current.lista = true
        if (entrada.current.conFormulario) revelar()
        break
      }
      case 'ruta': {
        // El superadmin cambió de pantalla sin cargar una página: se le aplican las mismas reglas.
        if (!esWeb(mensaje.url)) break
        urlActual.current = mensaje.url
        setEnLaEntrada(esLaEntrada(mensaje.url, reglasRef.current))
        enElPanel(esDelEquipo(mensaje.url, reglasRef.current))
        if (esDelEquipo(mensaje.url, reglasRef.current)) anotarCuenta('equipo', false)
        if (clasificar(mensaje.url, reglasRef.current) === 'entrada') irALaEntrada()
        break
      }
      case 'cuenta':
        // "Recién entró con su contraseña" solo vale dicho por la entrada de la app, que es donde se entra.
        anotarCuenta(mensaje.de, mensaje.recien && esLaEntrada(urlActual.current, reglasRef.current))
        break
      case 'descarga':
        compartirArchivo(mensaje).catch(() => Alert.alert('No se pudo descargar', 'Probá de nuevo.'))
        break
      case 'descarga-fallida':
        Alert.alert(
          'No se pudo descargar',
          mensaje.motivo === 'grande' ? 'El archivo es demasiado grande para bajarlo desde la app.' : 'Probá de nuevo.',
        )
        break
      case 'imprimir':
        imprimir(mensaje.html).catch(() => {})
        break
      case 'compartir':
        compartirTexto(mensaje).catch(() => {})
        break
      case 'atras':
        resolverAtras(mensaje.resuelto)
        break
      case 'sesion':
        // Hay una cookie de sesión nueva: a disco ya (Android), sin esperar a que la app pase a segundo plano.
        guardarCookies()
        break
      case 'falla':
        // La página llegó sin sus scripts o sus estilos: no se va a arreglar sola.
        // Se la trata como una carga que falló: aviso, y reintento solo al volver internet.
        anotarFalla()
        setFase(sinInternetRef.current || mensaje.sinRed ? 'sin-conexion' : 'error')
        break
      case 'notificaciones':
        atenderNotificaciones(mensaje.accion)
        break
    }
  }, [anotarCuenta, anotarFalla, anotarSinSesion, atenderNotificaciones, conCuadro, enElPanel, faseRef, irALaEntrada, mostrarCarga, reglasRef, resolverAtras, revelar, sinInternetRef])

  // ── Cuando algo falla ────────────────────────────────────────────────────

  const alFallarLaCarga = useCallback((e: WebViewErrorEvent) => {
    const { code, description } = e.nativeEvent
    // Una navegación que cortó la propia app (iOS lo informa como error) no es una falla.
    if (code === -999 || code === 102) return
    // Con esto la librería no muestra su pantalla de error (en inglés): va la de la app.
    e.preventDefault()
    const deRed = code === -1009 || /INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|ADDRESS_UNREACHABLE|NETWORK_CHANGED/i.test(description ?? '')
    anotarFalla()
    setFase(sinInternetRef.current || deRed ? 'sin-conexion' : 'error')
  }, [anotarFalla, sinInternetRef])

  const alErrorHttp = useCallback((e: WebViewHttpErrorEvent) => {
    const { statusCode, url } = e.nativeEvent
    // Un error del servidor, o una web que no tiene la entrada de la app (no hay otra
    // puerta: el login común es el de los clientes y acá no se muestra).
    if (statusCode >= 500 || (statusCode === 404 && esLaEntrada(url, reglasRef.current))) {
      anotarFalla()
      setFase('error')
    }
  }, [anotarFalla, reglasRef])

  // El teléfono mató el proceso de la vista web (poca memoria): se arma de nuevo donde estaba.
  const alMorirLaVista = useCallback(() => {
    reintentar()
  }, [reintentar])

  // iOS: un archivo que la web sirve como adjunto.
  const alBajarArchivo = useCallback((e: FileDownloadEvent) => {
    bajarYCompartir(e.nativeEvent.downloadUrl).catch(() => Alert.alert('No se pudo descargar', 'Probá de nuevo.'))
  }, [])

  // ── La app va y vuelve ───────────────────────────────────────────────────

  useEffect(() => {
    let anterior = AppState.currentState
    const suscripcion = AppState.addEventListener('change', estado => {
      // Al salir, las cookies a disco (Android): ver modules/orbita-nativo.
      if (estado !== 'active') guardarCookies()
      if (estado === 'active' && anterior !== 'active') {
        // Volvió con un aviso puesto: se prueba de nuevo sin que tenga que tocar nada.
        if (hayAviso(faseRef.current)) reintentar()
        else avisarReanudar()
      }
      anterior = estado
    })
    return () => suscripcion.remove()
  }, [avisarReanudar, faseRef, reintentar])

  // Un link de afuera que abre la app en una pantalla del superadmin (navegacion/enlaces.ts).
  useEffect(() => {
    const url = urlDeEnlace(enlace, reglasRef.current, ENTORNO.sinCifrar)
    if (!url) return
    // Con el superadmin a la vista se navega desde la página (queda en el historial,
    // se puede volver). Si la app recién arranca, es lo primero que carga.
    if (faseRef.current === 'lista') vista.current?.injectJavaScript(`window.location.assign(${JSON.stringify(url)}); true;`)
    else setDestino(url)
  }, [enlace, faseRef, reglasRef])

  // ── Dibujo ───────────────────────────────────────────────────────────────

  const origen = useMemo(() => ({ uri: destino }), [destino])
  const conPagina = fase === 'lista'
  const arriba = conPagina ? bordes.arriba : COLORES.fondo
  const abajo = conPagina ? bordes.abajo : COLORES.fondo

  return (
    <View style={[estilos.raiz, { backgroundColor: abajo }]}>
      {/* Con la invitación encima, la página queda oscurecida: íconos claros. */}
      <StatusBar style={animacion !== 'termino' || invitando || bloqueo.trabada || esOscuro(arriba) ? 'light' : 'dark'} animated />
      <View style={{ height: margenes.top, backgroundColor: arriba }} />

      {/* En Android la ventana no se achica cuando sale el teclado (la app va de
          borde a borde): se achica la vista, y la página acomoda el campo. En iOS
          la vista web ya lo resuelve sola. */}
      <KeyboardAvoidingView style={estilos.cuerpo} behavior="padding" enabled={Platform.OS === 'android'}>
        {/* Bloqueada, la página tampoco existe para un lector de pantalla. */}
        <View
          style={[estilos.cuerpo, { paddingLeft: margenes.left, paddingRight: margenes.right, backgroundColor: arriba }]}
          importantForAccessibility={bloqueo.trabada ? 'no-hide-descendants' : 'auto'}
          accessibilityElementsHidden={bloqueo.trabada}
        >
          <WebView<object>
            key={intento}
            ref={vista}
            source={origen}
            style={[estilos.vista, { backgroundColor: arriba }]}
            // Todos los esquemas pasan por alNavegar (tel:, mailto:, whatsapp:…): decide la app.
            originWhitelist={['*']}
            applicationNameForUserAgent={MARCA}
            // El guion va dos veces a propósito: al empezar (para llegar antes que la página)
            // y al terminar de cargar (en Android el primer intento puede no prender). No se duplica.
            injectedJavaScriptBeforeContentLoaded={GUION}
            injectedJavaScript={GUION}
            onMessage={alRecibirMensaje}
            onShouldStartLoadWithRequest={alNavegar}
            onOpenWindow={alAbrirVentana}
            onNavigationStateChange={alCambiarEstado}
            onError={alFallarLaCarga}
            onHttpError={alErrorHttp}
            onRenderProcessGone={alMorirLaVista}
            onContentProcessDidTerminate={alMorirLaVista}
            onFileDownload={alBajarArchivo}
            renderError={sinPantallaDeError}
            {...DEL_SISTEMA}
            // El gesto de deslizar para volver (iOS no tiene botón atrás). En la entrada no:
            // no hay nada a lo que volver.
            {...(Platform.OS === 'ios' ? { allowsBackForwardNavigationGestures: !enLaEntrada } : null)}
            // Los videos se reproducen en la página, no a pantalla completa.
            allowsInlineMediaPlayback
            webviewDebuggingEnabled={__DEV__ || ENTORNO.depurable}
          />
        </View>
      </KeyboardAvoidingView>

      <View style={{ height: margenes.bottom, backgroundColor: abajo }} />

      {invitando && <InvitacionANotificaciones alAceptar={aceptarInvitacion} alRechazar={rechazarInvitacion} />}

      {cargaALaVista && (
        // `needsOffscreenAlphaCompositing`: que se funda como una sola imagen. Sin eso, en Android el fondo oscuro se
        // trasluce a través de la hoja y, por un instante, se ve gris.
        <Animated.View style={[estilos.tapa, { opacity: opacidadDeCarga, pointerEvents: fase === 'cargando' ? 'auto' : 'none' }]} needsOffscreenAlphaCompositing>
          <PantallaDeCarga haciaLaEntrada={cargaHaciaLaEntrada} />
        </Animated.View>
      )}
      {(fase === 'sin-conexion' || fase === 'error') && <PantallaDeAviso motivo={fase} alReintentar={reintentar} />}
      {fase === 'cargando' && lenta && <PantallaDeAviso motivo="lenta" alReintentar={reintentar} />}

      {/* Encima de todo, también de la carga y de los avisos: con una sesión del equipo, primero el teléfono. */}
      {bloqueo.trabada && (
        <PantallaDeBloqueo
          metodo={bloqueo.metodo}
          comprobando={bloqueo.comprobando}
          conBotones={bloqueo.conBotones}
          noSalio={bloqueo.noSalio}
          agotado={bloqueo.agotado}
          salida={bloqueo.salida}
          alDesbloquear={bloqueo.desbloquear}
          alSalir={bloqueo.salir}
        />
      )}

      {animacion !== 'termino' && (
        <Arranque haciaLaEntrada={alArrancar().haciaLaEntrada} alAparecer={quitarArranque} alLlegar={alLlegarElArranque} alTerminar={alTerminarElArranque} />
      )}
    </View>
  )
}

// La imagen de arranque del teléfono se saca cuando el arranque animado ya está
// en la pantalla: empieza igual (el cielo y el planeta del logo en el medio), así
// que no se nota el cambio.
function quitarArranque() {
  SplashScreen.hide()
}

function sinPantallaDeError() {
  return <View style={estilos.tapa} />
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  cuerpo: { flex: 1 },
  vista: { flex: 1 },
  tapa: { ...CUBRE_TODO, backgroundColor: COLORES.fondo },
})
