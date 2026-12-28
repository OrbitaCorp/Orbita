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

// ─── La escena de las pantallas propias de la app ───
// La misma que la entrada de la web, dibujada: ahí son sombras de CSS y acá,
// donde no hay con qué hacerlas, una imagen de colores planos que pesa poco.
// Los colores y las medidas son los de apps/web/src/modules/superadmin/cielo.ts:
// si cambian allá, se cambian acá y se corre de nuevo.
const ANILLOS = ['#2F6BF0', '#1C50C9', '#143A94', '#0D2560', '#0A1839'] // del suelo hacia afuera
const BORDE = '#E3EEFF'

// Los anillos del horizonte, transparentes arriba (el cielo) y debajo de la curva
// (el planeta): así sirven sobre la hoja clara, la oscura y encima del panel.
// La imagen va de borde a borde; el satélite no va adentro porque se estiraría.
async function horizonte({ ancho, flecha, anillo, escala, archivo }) {
  const alto = anillo * 5.8 + flecha
  const suelo = anillo * 5.8
  const elipse = (mas, color) => `<ellipse cx="${ancho / 2}" cy="${suelo + flecha * 9.15}" rx="${ancho * 1.1 + mas}" ry="${flecha * 9.15 + mas}" fill="${color}"/>`
  const orbita = suelo - anillo * 4.85
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(ancho * escala)}" height="${Math.round(alto * escala)}" viewBox="0 0 ${ancho} ${alto}" preserveAspectRatio="none">
    <mask id="planeta"><rect width="${ancho}" height="${alto}" fill="#fff"/>${elipse(0, '#000')}</mask>
    <g mask="url(#planeta)">
      ${elipse(anillo * 5.8, ANILLOS[4])}${[4, 3, 2, 1].map(n => elipse(anillo * n, ANILLOS[n - 1])).join('')}${elipse(1.5, BORDE)}
      <path d="M0 ${orbita + flecha}A${ancho * 1.1} ${flecha * 9.15} 0 0 1 ${ancho} ${orbita + flecha}" fill="none" stroke="#BFDBFE" stroke-opacity="0.34" stroke-dasharray="4 7"/>
    </g></svg>`
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: true, quality: 100 }).toFile(path.join(SALIDA, archivo))
}

// La marca de apps/web/public/logo.svg, con los colores que lleva sobre el cielo.
const MARCA = `<circle cx="15" cy="15" r="13" fill="none" stroke="#3B82F6" stroke-width="3.2" stroke-dasharray="60 22" stroke-linecap="round"/>
  <circle cx="25.5" cy="7.5" r="4" fill="#93C5FD"/><circle cx="15" cy="15" r="4.5" fill="#fff"/>`

// El logo entero, igual al de la entrada (apps/web/src/pages/app/index.tsx). El nombre es Geist 800,
// la letra de la portada, en curvas: la app usa la letra del teléfono y no la tiene.
const NOMBRE = 'M394 16Q284 16 204 -29Q125 -74 83 -157Q41 -240 41 -354Q41 -468 83 -552Q125 -635 204 -680Q284 -726 394 -726Q505 -726 584 -680Q662 -635 704 -552Q747 -468 747 -354Q747 -240 704 -157Q662 -74 584 -29Q505 16 394 16ZM394 -126Q449 -126 488 -153Q526 -180 547 -231Q568 -282 568 -354Q568 -426 547 -478Q526 -529 487 -556Q448 -584 393 -584Q339 -584 300 -556Q261 -529 240 -478Q220 -426 220 -354Q220 -282 240 -231Q261 -180 300 -153Q339 -126 394 -126ZM315 -761 372 -915H535L445 -761ZM787 0V-538H952L958 -375L945 -377Q959 -463 992 -500Q1025 -538 1084 -538H1131V-399H1083Q1040 -399 1013 -389Q986 -379 972 -356Q959 -334 959 -295V0ZM1497 12Q1440 12 1400 -12Q1359 -35 1336 -78L1333 0H1167V-710H1339V-461Q1361 -500 1402 -525Q1442 -550 1497 -550Q1565 -550 1614 -515Q1664 -480 1692 -417Q1719 -354 1719 -269Q1719 -184 1692 -121Q1664 -58 1614 -23Q1565 12 1497 12ZM1443 -115Q1487 -115 1514 -156Q1542 -196 1542 -269Q1542 -343 1516 -383Q1489 -423 1444 -423Q1411 -423 1387 -405Q1363 -387 1351 -352Q1339 -318 1339 -269Q1339 -221 1351 -186Q1363 -152 1386 -134Q1410 -115 1443 -115ZM1762 0V-538H1934V0ZM1759 -598V-726H1937V-598ZM2224 0Q2137 0 2096 -40Q2056 -81 2056 -170V-664H2228V-192Q2228 -153 2244 -138Q2261 -124 2295 -124H2369V0ZM1967 -414V-538H2369V-414ZM2587 12Q2503 12 2449 -27Q2395 -66 2395 -135Q2395 -206 2441 -245Q2487 -284 2575 -302L2742 -336Q2742 -383 2721 -408Q2701 -432 2663 -432Q2625 -432 2603 -414Q2582 -395 2576 -361L2404 -367Q2420 -460 2487 -505Q2554 -550 2663 -550Q2789 -550 2851 -493Q2914 -436 2914 -323V-153Q2914 -128 2923 -120Q2931 -112 2946 -112H2959V0Q2951 3 2933 5Q2915 7 2898 7Q2867 7 2838 -4Q2809 -14 2790 -42Q2771 -69 2771 -121L2784 -108Q2774 -72 2749 -44Q2723 -17 2683 -2Q2643 12 2587 12ZM2632 -100Q2664 -100 2689 -113Q2714 -126 2728 -151Q2742 -176 2742 -213V-235L2638 -211Q2607 -204 2589 -190Q2572 -175 2572 -151Q2572 -127 2587 -114Q2602 -100 2632 -100Z'
function logoConNombre(ancho) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${Math.round((ancho * 965) / 3857)}" viewBox="0 -930 3857 965">
    <g transform="translate(-10 -740) scale(25.68)">${MARCA}</g><path transform="translate(898)" fill="#fff" d="${NOMBRE}"/></svg>`
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer()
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
  // Arranque en Android: la marca sola, con un margen (desde Android 12 el sistema recorta un círculo).
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${LADO}" height="${LADO}" viewBox="-3 -3 36 36">${MARCA}</svg>`))
    .png({ compressionLevel: 9 }).toFile(path.join(SALIDA, 'splash-icon.png'))
  // Arranque en iPhone: el logo con el nombre, ya donde lo deja la pantalla de carga. iOS centra
  // la imagen (440 × 440 puntos, acá al triple) y el logo va 163 puntos más arriba del centro.
  await sharp({ create: { width: 1320, height: 1320, channels: 4, background: transparente } })
    .composite([{ input: await logoConNombre(342 * 3), left: 147, top: Math.round(660 - 163 * 3 - (342 * 3 * 965) / 3857 / 2) }])
    .png({ compressionLevel: 9 }).toFile(path.join(SALIDA, 'arranque-ios.png'))
  // Las pantallas nativas (carga, bloqueo, avisos): el logo con el nombre y el horizonte, uno para
  // el teléfono y otro, más abierto, para la tablet.
  await sharp(await logoConNombre(1200)).toFile(path.join(SALIDA, 'logo-con-nombre.png'))
  await horizonte({ ancho: 390, flecha: 24, anillo: 18, escala: 3, archivo: 'horizonte.png' })
  await horizonte({ ancho: 1000, flecha: 40, anillo: 20, escala: 2, archivo: 'horizonte-ancho.png' })
  await sharp(LOGO).png({ compressionLevel: 9 }).toFile(path.join(SALIDA, 'logo.png'))
  console.log('listo')
})().catch(e => { console.error(e); process.exit(1) })
