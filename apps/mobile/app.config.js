// Lo que la configuración de la app (app.json) no puede decir sola. Expo le
// pasa acá lo de app.json y usa lo que devuelve.
//
// 1. La cámara y la pantalla táctil son opcionales. Toda app declara por
//    defecto que necesita pantalla táctil, y una librería que sume el permiso
//    de cámara le dice a Google Play que la app NECESITA una cámara trasera con
//    autoenfoque: con eso no se la ofrece a tablets y Chromebooks que no las
//    tienen. La app usa la cámara solo para subir una foto o un video desde el
//    superadmin (sin cámara se elige de la galería) y el superadmin se maneja
//    igual con mouse y teclado.
//
//    El permiso de cámara, en cambio, está bloqueado en app.json a propósito:
//    con el permiso declarado y sin conceder, la vista web (react-native-webview)
//    saca la opción "Cámara" del selector de fotos, y nadie lo pide. Sin
//    declararlo, la foto la saca la app de cámara del teléfono y no hace falta
//    pedir nada. Si algún día la web usa la cámara en vivo (getUserMedia), hay
//    que declararlo y pedirlo antes de abrir el selector, o la opción vuelve a
//    desaparecer.
//
// 2. Tráfico sin cifrar, solo para probar. Android no deja que una app hable
//    por http salvo que lo declare. La app publicada va siempre por https y no
//    lo declara; se habilita únicamente cuando EXPO_PUBLIC_ORBITA_WEB es una
//    dirección http, que es el caso de probar contra la web de esta computadora
//    (ver .env.example y README, § Cómo se prueba). En iOS no hace falta nada:
//    la plantilla de Expo ya permite http hacia la red local y nada más.
//
// 3. Notificaciones (src/notificaciones). Lo que depende de dónde se compila:
//    - Firebase (Android): las notificaciones de Android viajan por Firebase
//      Cloud Messaging, que se configura con google-services.json. Se usa si
//      está en esta carpeta; sin él la app compila igual, pero en Android no
//      recibe notificaciones, y tampoco las ofrece: `extra.conFirebase` le
//      dice a la app si se compiló con el archivo (src/notificaciones/aviso.ts,
//      puedeRecibir). Hoy sale sin Firebase por decisión de Ale (23/12/2026):
//      README, § Notificaciones.
//    - APNs (iOS): el entorno de Apple es "production" en el build para las
//      tiendas y "development" en los demás.
//    - Sin el projectId de EAS (`eas init` lo escribe en app.json) la app no
//      puede pedir su token: el build para las tiendas no sale sin él.
//
// 4. El número de compilación de iOS cuando compila Codemagic (codemagic.yaml,
//    en la raíz del repositorio): lo pasa en ORBITA_BUILD_NUMBER y sube solo en
//    cada corrida. En EAS el número lo lleva EAS (appVersionSource: remote en
//    eas.json) y la variable no existe: no cambia nada.
const fs = require('fs')
const path = require('path')
const { withAndroidManifest } = require('expo/config-plugins')

const OPCIONALES = ['android.hardware.camera', 'android.hardware.camera.autofocus', 'android.hardware.touchscreen']

const webSinCifrar = /^http:\/\//i.test((process.env.EXPO_PUBLIC_ORBITA_WEB ?? '').trim())

function conManifiesto(config) {
  return withAndroidManifest(config, mod => {
    const manifiesto = mod.modResults.manifest

    const declaradas = (manifiesto['uses-feature'] ?? []).filter(f => !OPCIONALES.includes(f.$?.['android:name']))
    manifiesto['uses-feature'] = [
      ...declaradas,
      ...OPCIONALES.map(nombre => ({ $: { 'android:name': nombre, 'android:required': 'false' } })),
    ]

    const aplicacion = manifiesto.application?.[0]
    if (webSinCifrar && aplicacion) aplicacion.$['android:usesCleartextTraffic'] = 'true'
    return mod
  })
}

function conNotificaciones(config) {
  const perfil = process.env.EAS_BUILD_PROFILE
  const projectId = config.extra?.eas?.projectId
  if (perfil === 'production' && !projectId) {
    throw new Error('Falta el projectId de EAS: corré `eas init` en apps/mobile antes de compilar para las tiendas (README, § Notificaciones).')
  }

  // En EAS el archivo de Firebase puede llegar como variable de tipo archivo
  // (GOOGLE_SERVICES_JSON, con la ruta) en vez de estar en esta carpeta.
  const enLaCarpeta = fs.existsSync(path.join(__dirname, 'google-services.json')) ? './google-services.json' : null
  const firebase = process.env.GOOGLE_SERVICES_JSON || enLaCarpeta
  // Sin Firebase la app de Android sale igual, sin notificaciones (no las ofrece).
  // Que no pase sin que nadie lo vea: queda dicho en el registro del build.
  if (process.env.EAS_BUILD_PLATFORM === 'android' && !firebase) {
    console.warn('[Órbita] Sin google-services.json (Firebase): esta app de Android sale SIN notificaciones (README, § Notificaciones).')
  }
  const android = firebase ? { ...config.android, googleServicesFile: firebase } : config.android

  const plugins = (config.plugins ?? []).map(p =>
    Array.isArray(p) && p[0] === 'expo-notifications' ? [p[0], { ...p[1], mode: perfil === 'production' ? 'production' : 'development' }] : p,
  )
  return { ...config, android, plugins, extra: { ...config.extra, conFirebase: Boolean(firebase) } }
}

function conNumeroDeCompilacion(config) {
  const numero = (process.env.ORBITA_BUILD_NUMBER ?? '').trim()
  if (!/^\d+$/.test(numero)) return config
  return { ...config, ios: { ...config.ios, buildNumber: numero } }
}

module.exports = ({ config }) => conManifiesto(conNumeroDeCompilacion(conNotificaciones(config)))
