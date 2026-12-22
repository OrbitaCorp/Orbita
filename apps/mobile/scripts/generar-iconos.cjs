// Genera los íconos y la imagen de arranque de la app a partir del logo oficial
// de Órbita (apps/web/public/icon-512.png) y del fondo del ícono oficial para
// iOS (apps/web/public/apple-touch-icon.png). Si el logo cambia, se corre de
// nuevo y se commitean los PNG de assets/:
//
//   cd apps/mobile && node scripts/generar-iconos.cjs
//
// Usa `sharp`, que ya está instalado en apps/web (hay que tener hecho su
// `pnpm install`). No es dependencia de la app: solo hace falta para esto.
const path = require('path')
const raiz = path.resolve(__dirname, '../../..')
const sharp = require(path.join(raiz, 'apps/web/node_modules/sharp'))
const LOGO = path.join(raiz, 'apps/web/public/icon-512.png')
const TOUCH = path.join(raiz, 'apps/web/public/apple-touch-icon.png')
const SALIDA = path.join(raiz, 'apps/mobile/assets')
const LADO = 1024

async function fondoOficial() {
  // El color de fondo del ícono oficial para iOS: el píxel de una esquina.
  const { data } = await sharp(TOUCH).extract({ left: 6, top: 6, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true })
  return { r: data[0], g: data[1], b: data[2] }
}

// El logo oficial, escalado para ocupar `proporcion` del lienzo cuadrado.
async function logoEscalado(proporcion) {
  const lado = Math.round(LADO * proporcion)
  return sharp(LOGO).resize(lado, lado, { kernel: 'lanczos3' }).png().toBuffer()
}

async function lienzo(fondo, proporcion, archivo, { aplanar = false } = {}) {
  const logo = await logoEscalado(proporcion)
  let img = sharp({ create: { width: LADO, height: LADO, channels: 4, background: fondo } }).composite([{ input: logo, gravity: 'centre' }])
  img = aplanar ? img.flatten({ background: fondo }).removeAlpha() : img
  await img.png({ compressionLevel: 9 }).toFile(path.join(SALIDA, archivo))
}

async function monocromo(proporcion, archivo, lienzoLado = LADO) {
  // Silueta blanca con la transparencia del logo: Android la tiñe con el color del tema.
  const lado = Math.round(lienzoLado * proporcion)
  const alfa = await sharp(LOGO).resize(lado, lado, { kernel: 'lanczos3' }).ensureAlpha().extractChannel('alpha').toBuffer()
  const silueta = await sharp({ create: { width: lado, height: lado, channels: 3, background: { r: 255, g: 255, b: 255 } } }).joinChannel(alfa).png().toBuffer()
  await sharp({ create: { width: lienzoLado, height: lienzoLado, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: silueta, gravity: 'centre' }]).png({ compressionLevel: 9 }).toFile(path.join(SALIDA, archivo))
}

;(async () => {
  const fondo = await fondoOficial()
  const transparente = { r: 0, g: 0, b: 0, alpha: 0 }
  console.log('fondo oficial', fondo)
  // iOS: cuadrado opaco (iOS redondea las esquinas solo y no acepta transparencia).
  await lienzo({ ...fondo, alpha: 1 }, 0.64, 'icon.png', { aplanar: true })
  // Android adaptable: el sistema recorta a círculo o cuadrado redondeado; lo
  // importante entra en el 66% del centro.
  await lienzo(transparente, 0.5, 'android-icon-foreground.png')
  await sharp({ create: { width: LADO, height: LADO, channels: 3, background: fondo } }).png({ compressionLevel: 9 }).toFile(path.join(SALIDA, 'android-icon-background.png'))
  await monocromo(0.5, 'android-icon-monochrome.png')
  // El ícono chico de las notificaciones en Android (barra de estado): silueta
  // blanca de 96×96, que el sistema tiñe. Lo usa el plugin de expo-notifications.
  await monocromo(0.86, 'notificacion.png', 96)
  // Arranque: el logo con un margen (Android 12+ lo recorta en círculo).
  await lienzo(transparente, 0.84, 'splash-icon.png')
  // El mismo logo para las pantallas nativas (carga, sin conexión).
  await sharp(LOGO).png({ compressionLevel: 9 }).toFile(path.join(SALIDA, 'logo.png'))
  console.log('listo')
})().catch(e => { console.error(e); process.exit(1) })
