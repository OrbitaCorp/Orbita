// ─── Las notificaciones del equipo: lo que habla con el teléfono ────────────
//
// Permiso, canales de Android, token de Expo y qué notificación se tocó. La
// lógica que no necesita un teléfono está en aviso.ts; el uso, en useTelefono.ts.
//
// Para que haya notificaciones de verdad hacen falta tres cosas que no son
// código (README, § Notificaciones): el proyecto de EAS (`eas init`, que deja
// su projectId en app.json), Firebase para Android (google-services.json y la
// clave de FCM cargada en EAS) y la cuenta paga de Apple para iOS. Sin el
// projectId, o en Android sin Firebase, la app no ofrece activarlas: no
// tendría a dónde mandarlas (puedeRecibir, en aviso.ts).

import Constants from 'expo-constants'
import { File, Paths } from 'expo-file-system'
import * as Notifications from 'expo-notifications'
import { Linking, Platform } from 'react-native'
import { ENTORNO } from '../config/entorno'
import {
  CANALES, SIN_NOTIFICACIONES, SIN_RECHAZOS, TOKEN_DE_EXPO, avisosDePrueba, leerRecuerdo, permisoDe, puedeRecibir, urlDeLaNotificacion,
  type AvisoDePrueba, type EstadoDelTelefono, type Recuerdo,
} from './aviso'

// Lo que app.json y app.config.js dejan en `extra`: el proyecto de EAS y si se compiló con Firebase.
type ConfigDeLaApp = { eas?: { projectId?: unknown }; conFirebase?: unknown }
const extra = Constants.expoConfig?.extra as ConfigDeLaApp | undefined
const idDelProyecto = extra?.eas?.projectId ?? Constants.easConfig?.projectId
const PROJECT_ID = typeof idDelProyecto === 'string' && idDelProyecto.length > 0 ? idDelProyecto : null

/** El servidor que hace de Expo al probar en una computadora, o null (siempre, contra la web de verdad). */
export const PRUEBA = ENTORNO.pushDePrueba

/** Si esta app puede recibir notificaciones. */
export const DISPONIBLE = puedeRecibir({
  prueba: PRUEBA !== null,
  proyecto: PROJECT_ID !== null,
  plataforma: Platform.OS,
  firebase: extra?.conFirebase === true,
})

// ── Al arrancar ─────────────────────────────────────────────────────────────

let configurado = false

/**
 * Lo que tiene que estar antes de que llegue la primera notificación: qué hacer
 * con una que llega con la app abierta, y los canales de Android. Crear los
 * canales no pide el permiso (la app apunta a Android 13 o más: el pedido lo
 * hace ella, cuando la persona acepta la invitación).
 */
export function configurar(): void {
  if (configurado) return
  configurado = true
  // Con la app abierta también se ve arriba: es una consulta nueva, no un mensaje de la página.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  })
  if (Platform.OS !== 'android') return
  for (const canal of CANALES) {
    Notifications.setNotificationChannelAsync(canal.id, {
      name: canal.nombre,
      description: canal.descripcion,
      importance: Notifications.AndroidImportance.HIGH,
      enableVibrate: true,
      vibrationPattern: [0, 220, 120, 220],
      enableLights: true,
      lightColor: '#3B82F6',
      showBadge: true,
      ...(canal.privado ? { lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE } : {}),
    }).catch(() => null)
  }
}

// ── Permiso y token ─────────────────────────────────────────────────────────

let tokenEnMemoria: string | null = null

async function tokenDePrueba(): Promise<string> {
  // Siempre el mismo en este teléfono, para que la API no junte uno nuevo en cada arranque.
  const archivo = new File(Paths.document, 'push-de-prueba.txt')
  if (archivo.exists) {
    const guardado = (await archivo.text()).trim()
    if (TOKEN_DE_EXPO.test(guardado)) return guardado
  }
  const nuevo = `ExponentPushToken[prueba-${Math.random().toString(36).slice(2, 12)}]`
  archivo.create({ overwrite: true })
  await archivo.write(nuevo)
  return nuevo
}

async function obtenerToken(): Promise<string | null> {
  if (tokenEnMemoria) return tokenEnMemoria
  try {
    const token = PRUEBA ? await tokenDePrueba() : PROJECT_ID ? (await Notifications.getExpoPushTokenAsync({ projectId: PROJECT_ID })).data : null
    tokenEnMemoria = token && TOKEN_DE_EXPO.test(token) ? token : null
  } catch {
    // Sin internet, o un teléfono sin los servicios de Google: se vuelve a intentar la próxima vez que se pida.
    tokenEnMemoria = null
  }
  return tokenEnMemoria
}

/** El token cambió (lo avisa el sistema): el próximo pedido lo trae de nuevo. */
export function olvidarToken(): void {
  tokenEnMemoria = null
}

export async function leerEstado(): Promise<EstadoDelTelefono> {
  if (!DISPONIBLE) return SIN_NOTIFICACIONES
  try {
    const { permiso, puedePreguntar } = permisoDe(await Notifications.getPermissionsAsync())
    const token = permiso === 'concedido' ? await obtenerToken() : null
    return { disponible: true, permiso, puedePreguntar, token }
  } catch {
    return SIN_NOTIFICACIONES
  }
}

/** El pedido del sistema ("¿Permitir que Órbita te envíe notificaciones?"). */
export async function pedirPermiso(): Promise<EstadoDelTelefono> {
  if (!DISPONIBLE) return SIN_NOTIFICACIONES
  try {
    await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } })
  } catch {
    // Si el pedido falla, el estado que sigue lo dice.
  }
  return leerEstado()
}

/** Los ajustes de la app en el teléfono, para prenderlas si se apagaron ahí. */
export function abrirAjustes(): void {
  Linking.openSettings().catch(() => {})
}

// ── Al tocar una notificación ───────────────────────────────────────────────

// La misma notificación puede llegar dos veces: al arrancar la app (la que la
// abrió) y por el aviso de "tocaron una". Se atiende una sola vez.
const atendidas = new Set<string>()

/** La página que abre una notificación tocada, o null. Cada notificación, una vez. */
export function urlDeLaRespuesta(respuesta: Notifications.NotificationResponse | null | undefined): string | null {
  if (!respuesta || respuesta.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return null
  const id = respuesta.notification.request.identifier
  if (atendidas.has(id)) return null
  atendidas.add(id)
  return urlDeLaNotificacion(respuesta.notification.request.content.data, ENTORNO.urlDeEntrada)
}

/** Si la app se abrió tocando una notificación, la página que hay que abrir primero. */
export function urlDeArranque(): string | null {
  try {
    const url = urlDeLaRespuesta(Notifications.getLastNotificationResponse())
    Notifications.clearLastNotificationResponse()
    return url
  } catch {
    return null
  }
}

// ── Sin sesión ──────────────────────────────────────────────────────────────

/**
 * Sin sesión, las notificaciones que quedaron en el teléfono son de una cuenta
 * que ya no está: consultas y nombres de negocios que quien entre después no
 * tiene por qué ver. Se borran (solo las de Órbita: el sistema no deja tocar
 * las de otras apps).
 */
export function borrarLasNotificaciones(): void {
  if (!DISPONIBLE) return
  Notifications.dismissAllNotificationsAsync().catch(() => {})
}

// ── La invitación: lo que la persona ya contestó ────────────────────────────

const archivoDelRecuerdo = () => new File(Paths.document, 'notificaciones.json')

export function leerRecuerdoGuardado(): Recuerdo {
  try {
    const archivo = archivoDelRecuerdo()
    return archivo.exists ? leerRecuerdo(archivo.textSync()) : SIN_RECHAZOS
  } catch {
    return SIN_RECHAZOS
  }
}

export async function guardarRecuerdo(recuerdo: Recuerdo): Promise<void> {
  try {
    const archivo = archivoDelRecuerdo()
    archivo.create({ overwrite: true })
    await archivo.write(JSON.stringify(recuerdo))
  } catch {
    // Si no se guarda, a lo sumo se la vuelve a invitar antes de tiempo.
  }
}

// ── Prueba en una computadora ───────────────────────────────────────────────

/** Los avisos que la API le mandó a este teléfono por el servidor de prueba (ver aviso.ts). */
export async function traerAvisosDePrueba(token: string): Promise<AvisoDePrueba[]> {
  if (!PRUEBA) return []
  try {
    const res = await fetch(`${PRUEBA}/prueba/pendientes?token=${encodeURIComponent(token)}`)
    return res.ok ? avisosDePrueba(await res.json()) : []
  } catch {
    return []
  }
}

/** Lo muestra como lo mostraría el teléfono al llegar de Expo: mismo título, texto, datos y canal. */
export async function mostrarAvisoDePrueba(aviso: AvisoDePrueba): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: { title: aviso.titulo, body: aviso.cuerpo, data: aviso.datos, sound: 'default' },
    trigger: Platform.OS === 'android' ? { channelId: aviso.canal } : null,
  })
}
