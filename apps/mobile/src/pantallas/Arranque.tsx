import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native'
import { SafeAreaListener, useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context'
import { medidasDelArranque, type MedidasDelArranque } from '../arranque/medidas'
import { ARCO, DURACION, lineaDeTiempo, MOMENTOS, type Tabla } from '../arranque/tiempos'
import { ALCANCE_DE_LOS_ANILLOS, ANILLOS, BORDE_DEL_PLANETA, COLORES, CUBRE_TODO, LOGO } from '../tema'
import { useUltimo } from '../useUltimo'
import { useHoja } from './Marca'

// ─── El arranque de la app ──────────────────────────────────────────────────
//
// Lo primero que se ve al abrir Órbita, una sola vez por apertura y encima de
// todo lo demás. Sigue a la imagen de arranque del teléfono (app.json →
// expo-splash-screen), que es el cielo con el planeta del logo en el medio:
// acá el planeta ya está en ese mismo lugar, así que no se nota el cambio.
//
//   1. El satélite sale del planeta y da una vuelta dejando la órbita dibujada:
//      queda armado el logo.
//   2. Nos acercamos: el planeta crece hasta volverse el suelo de la pantalla, y
//      la órbita crece con él hasta salir de cuadro.
//   3. Todo se desvanece sobre lo que haya debajo, que es esa misma escena (la
//      carga o el bloqueo, pantallas/Marca.tsx) o ya el panel.
//
// Dura dos segundos y termina sola: no es de las animaciones que la app tiene
// prohibidas (las que no paran nunca y gastan batería). Mientras tanto la app ya
// está cargando el panel. Los tiempos y las medidas están en arranque/, con sus
// pruebas.
//
// Para que salga pareja y nítida:
//   - Todo cuelga de un solo reloj que corre en el teléfono, no en JavaScript
//     (`useNativeDriver`), y lo único que cambia es posición, giro, tamaño y
//     opacidad.
//   - Son todas figuras rellenas, sin imágenes y SIN BORDES (`borderWidth`). El
//     teléfono las dibuja al tamaño al que se ven, también cuando el aro del logo
//     ocupa media pantalla. Con borde, en cambio, un iPhone arma cada círculo como
//     una imagen de su tamaño entero, y los de acá son enormes: serían cientos de
//     megas al abrir (RCTViewComponentView.mm, `useCoreAnimationBorderRendering`).
//
// Con «reducir movimiento» activado en el teléfono no se muestra. Un toque la
// saltea.

interface Props {
  /** No hay sesión: lo que viene es el formulario de la entrada, y el planeta termina donde lo tiene él. */
  haciaLaEntrada: boolean
  /** Ya está en la pantalla: se puede sacar la imagen de arranque del teléfono, que es igual. */
  alAparecer: () => void
  /** El planeta ya está en su lugar: se puede mostrar algo encima, como el pedido de huella o cara del sistema. */
  alLlegar: () => void
  /** Terminó de desvanecerse: se puede sacar. */
  alTerminar: () => void
}

const FUNDIDO_AL_SALTEAR_MS = 160
// Si por lo que sea el teléfono no avisa que ya la puso en la pantalla, a este rato se empieza igual.
const ESPERA_PARA_EMPEZAR_MS = 1000
// Y si no avisa que terminó, a este rato de más se saca igual: esta pantalla tapa toda la app.
const MARGEN_MS = 1500

export function Arranque({ haciaLaEntrada, alAparecer, alLlegar, alTerminar }: Props) {
  const { width: ancho, height: alto } = useSafeAreaFrame()
  const { top: margenDeArriba, bottom: margenDeAbajo } = useSafeAreaInsets()
  const suelo = useHoja().fondo
  const m = useMemo(
    () => medidasDelArranque({ ancho, alto, margenDeArriba, margenDeAbajo }, haciaLaEntrada),
    [ancho, alto, margenDeArriba, margenDeAbajo, haciaLaEntrada],
  )

  const reloj = useRef(new Animated.Value(0)).current
  const alSaltear = useRef(new Animated.Value(1)).current

  const llego = useRef(false)
  const termino = useRef(false)
  const alAparecerRef = useUltimo(alAparecer)
  const alLlegarRef = useUltimo(alLlegar)
  const alTerminarRef = useUltimo(alTerminar)
  const llegar = useCallback(() => {
    if (llego.current) return
    llego.current = true
    alLlegarRef.current()
  }, [alLlegarRef])
  const terminar = useCallback(() => {
    if (termino.current) return
    termino.current = true
    llegar()
    alTerminarRef.current()
  }, [alTerminarRef, llegar])

  // Cuándo empezar lo dice el teléfono, con un aviso que sale de la vista ya puesta en la pantalla (SafeAreaListener,
  // más abajo). `onLayout` no sirve: avisa cuando están hechas las cuentas, y en un iPhone eso puede ser un cuarto de
  // segundo antes de que se vea. La imagen de arranque se iba, y por un instante no había planeta.
  const [aLaVista, setALaVista] = useState(false)
  const aparecer = useCallback(() => setALaVista(true), [])
  useEffect(() => {
    const espera = setTimeout(aparecer, ESPERA_PARA_EMPEZAR_MS)
    return () => clearTimeout(espera)
  }, [aparecer])

  useEffect(() => {
    if (!aLaVista) return
    alAparecerRef.current()
    let vivo = true
    let animacion: Animated.CompositeAnimation | undefined
    let aviso: ReturnType<typeof setTimeout> | undefined
    const tope = setTimeout(terminar, DURACION + MARGEN_MS)
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then(sinMovimiento => {
        if (!vivo) return
        if (sinMovimiento) return terminar()
        animacion = Animated.timing(reloj, { toValue: DURACION, duration: DURACION, easing: Easing.linear, useNativeDriver: true, isInteraction: false })
        animacion.start(({ finished }) => { if (finished) terminar() })
        aviso = setTimeout(llegar, MOMENTOS.llegada)
      })
    return () => {
      vivo = false
      animacion?.stop()
      clearTimeout(aviso)
      clearTimeout(tope)
    }
  }, [aLaVista, alAparecerRef, llegar, reloj, terminar])

  const saltear = useCallback(() => {
    llegar()
    Animated.timing(alSaltear, { toValue: 0, duration: FUNDIDO_AL_SALTEAR_MS, easing: Easing.out(Easing.quad), useNativeDriver: true, isInteraction: false }).start(terminar)
  }, [alSaltear, llegar, terminar])

  return (
    <View
      style={estilos.todo}
      // Mientras dura, lo de abajo no se toca: todavía no se ve. Un toque la saltea.
      onStartShouldSetResponder={siempre}
      onResponderRelease={saltear}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <SafeAreaListener style={estilos.todo} onChange={aparecer}>
        <Animated.View style={[estilos.todo, { opacity: alSaltear }]} needsOffscreenAlphaCompositing>
          <DibujoDelArranque m={m} reloj={reloj} suelo={suelo} />
        </Animated.View>
      </SafeAreaListener>
    </View>
  )
}

const siempre = () => true

const numero = (reloj: Animated.Value, { entrada, salida }: Tabla) =>
  reloj.interpolate({ inputRange: entrada, outputRange: salida, extrapolate: 'clamp' })
const grados = (reloj: Animated.Value, { entrada, salida }: Tabla) =>
  reloj.interpolate({ inputRange: entrada, outputRange: salida.map(g => `${g}deg`), extrapolate: 'clamp' })

// La órbita del viaje se arma a este múltiplo del logo y arranca achicada. El teléfono acomoda cada
// pieza a píxeles enteros: armada al tamaño del logo, al agrandarla se agrandaría también ese redondeo.
const AMPLIADA = 4

/**
 * El dibujo entero, para unas medidas y un reloj: lo que cambia sale de las tablas de
 * arranque/tiempos.ts. Va por capas, de atrás para adelante: el cielo, la órbita que crece, el velo
 * que la apaga, el planeta y el logo que se arma. Lo que tapa va del color del cielo, que es lo
 * único que hay detrás.
 */
export function DibujoDelArranque({ m, reloj, suelo }: { m: MedidasDelArranque; reloj: Animated.Value; suelo: string }) {
  const a = useMemo(() => {
    const t = lineaDeTiempo(m)
    return {
      todo: numero(reloj, t.todo),
      logo: numero(reloj, t.logoOpacidad),
      trazo: grados(reloj, t.trazo),
      trazoVisible: numero(reloj, t.trazoOpacidad),
      tapaDeArriba: numero(reloj, t.tapaDeArriba),
      mitadDeAbajo: numero(reloj, t.mitadDeAbajo),
      sateliteGiro: grados(reloj, t.sateliteGiro),
      sateliteX: numero(reloj, t.sateliteX),
      sateliteY: numero(reloj, t.sateliteY),
      sateliteEscala: numero(reloj, t.sateliteEscala),
      sateliteVisible: numero(reloj, t.sateliteOpacidad),
      planetaVisible: numero(reloj, t.planetaOpacidad),
      planetaBaja: numero(reloj, t.planetaBaja),
      planetaEscala: numero(reloj, t.planetaEscala),
      brillo: numero(reloj, t.brillo),
      atmosfera: numero(reloj, t.atmosfera),
      orbitaVisible: numero(reloj, t.orbitaOpacidad),
      orbitaBaja: numero(reloj, t.orbitaBaja),
      orbitaEscala: numero(reloj, { entrada: t.orbitaEscala.entrada, salida: t.orbitaEscala.salida.map(escala => escala / AMPLIADA) }),
      velo: numero(reloj, t.velo),
    }
  }, [m, reloj])

  const { ancho, alto, logo, radio, anillo } = m
  const atmosfera = anillo * ALCANCE_DE_LOS_ANILLOS[ALCANCE_DE_LOS_ANILLOS.length - 1]
  const centro = radio + atmosfera

  return (
    // Al final se desvanece todo junto, como una sola imagen (en Android, sin esto, cada pieza se
    // transparentaría por separado y se verían unas a través de otras).
    <Animated.View style={[estilos.cielo, { opacity: a.todo }]} needsOffscreenAlphaCompositing>
      {/* La órbita del logo, que crece junto con el planeta, siempre a su alrededor, hasta salir de la pantalla. */}
      <Animated.View
        style={[cuadrado(ancho / 2, alto / 2, logo * AMPLIADA), { opacity: a.orbitaVisible, transform: [{ translateY: a.orbitaBaja }, { scale: a.orbitaEscala }] }]}
      >
        <OrbitaEntera lado={logo * AMPLIADA} />
      </Animated.View>
      <Animated.View style={[estilos.velo, { opacity: a.velo }]} />

      {/* El planeta y su atmósfera. Arranca del tamaño del planeta del logo y crece hasta su lugar. */}
      <Animated.View
        style={[cuadrado(ancho / 2, m.horizonte + radio, centro * 2), { opacity: a.planetaVisible, transform: [{ translateY: a.planetaBaja }, { scale: a.planetaEscala }] }]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: a.atmosfera }]}>
          {/* Del anillo más lejano al más cercano: cada uno tapa el medio del anterior. */}
          {ANILLOS.map((color, i) => <View key={color} style={circulo(centro, centro, radio + anillo * ALCANCE_DE_LOS_ANILLOS[i], color)} />).reverse()}
          <View style={circulo(centro, centro, radio + BORDE_DEL_PLANETA.ancho, BORDE_DEL_PLANETA.color)} />
        </Animated.View>
        <View style={circulo(centro, centro, radio, suelo)} />
        <Animated.View style={[circulo(centro, centro, radio, LOGO.planeta), { opacity: a.brillo }]} />
      </Animated.View>

      {/* El logo que se arma en el medio: la órbita que se va dibujando, el satélite que despega y el planeta. */}
      <Animated.View style={[cuadrado(ancho / 2, alto / 2, logo), { opacity: a.logo }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: a.trazoVisible }]}>
          <OrbitaQueSeDibuja lado={logo} trazo={a.trazo} tapaDeArriba={a.tapaDeArriba} mitadDeAbajo={a.mitadDeAbajo} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: a.sateliteGiro }] }]}>
          <Animated.View
            style={[satelite(logo), { opacity: a.sateliteVisible, transform: [{ translateX: a.sateliteX }, { translateY: a.sateliteY }, { scale: a.sateliteEscala }] }]}
          />
        </Animated.View>
        <View style={circulo(logo / 2, logo / 2, m.punto / 2, LOGO.planeta)} />
      </Animated.View>
    </Animated.View>
  )
}

/** Una caja cuadrada, centrada en un punto. */
const cuadrado = (x: number, y: number, lado: number) => ({ position: 'absolute', left: x - lado / 2, top: y - lado / 2, width: lado, height: lado }) as const

/** Un círculo relleno, centrado en un punto. */
const circulo = (x: number, y: number, radio: number, color: string) =>
  ({ ...cuadrado(x, y, radio * 2), borderRadius: radio, backgroundColor: color }) as const

// ─── El logo, por piezas ────────────────────────────────────────────────────
// Las medidas son las de apps/web/public/logo.svg, que mide 30 de lado: el aro, radio 13 y trazo de
// 3,2 con los extremos redondos; el satélite, radio 4 en (25,5; 7,5).

const satelite = (lado: number) => circulo((lado * 25.5) / 30, (lado * 7.5) / 30, (lado * 4) / 30, LOGO.satelite)

/** El aro cerrado: un círculo del color del trazo y otro adentro, del color del cielo. */
function Aro({ lado }: { lado: number }) {
  return (
    <>
      <View style={circulo(lado / 2, lado / 2, (lado * 14.6) / 30, LOGO.aro)} />
      <View style={circulo(lado / 2, lado / 2, (lado * 11.4) / 30, COLORES.fondo)} />
    </>
  )
}

/** Un extremo del trazo, a las 3: donde empieza. Girado, es donde termina. */
function Extremo({ lado }: { lado: number }) {
  return <View style={circulo((lado * 28) / 30, lado / 2, (lado * 1.6) / 30, LOGO.aro)} />
}

const mitadDeAbajo = (lado: number) => ({ position: 'absolute', left: 0, top: lado / 2, width: lado, height: lado / 2 }) as const

type Numero = Animated.AnimatedInterpolation<number>

/** El trazo que va dejando el satélite. Por qué está hecho así: arranque/tiempos.ts, `trazo`. */
function OrbitaQueSeDibuja({ lado, trazo, tapaDeArriba, mitadDeAbajo: abajo }: { lado: number; trazo: Animated.AnimatedInterpolation<string>; tapaDeArriba: Numero; mitadDeAbajo: Numero }) {
  const girado = { transform: [{ rotate: trazo }] }
  return (
    <>
      <Aro lado={lado} />
      <Animated.View style={[StyleSheet.absoluteFill, girado]}>
        <View style={[mitadDeAbajo(lado), estilos.tapa]} />
      </Animated.View>
      {/* Medio punto de más, para que entre las dos tapas no asome un hilo del aro. */}
      <Animated.View style={[estilos.tapa, { position: 'absolute', left: 0, top: 0, width: lado, height: lado / 2 + 0.5, opacity: tapaDeArriba }]} />
      <Animated.View style={[mitadDeAbajo(lado), estilos.recorta, { opacity: abajo }]}>
        <View style={cuadrado(lado / 2, 0, lado)}>
          <Aro lado={lado} />
        </View>
      </Animated.View>
      <Extremo lado={lado} />
      <Animated.View style={[StyleSheet.absoluteFill, girado]}>
        <Extremo lado={lado} />
      </Animated.View>
    </>
  )
}

/** La órbita ya dibujada, con su satélite. */
function OrbitaEntera({ lado }: { lado: number }) {
  // Lo que falta para cerrar la vuelta es el cuarto de arriba a la derecha y un poco más: se tapa
  // ese cuarto, y otro igual girado hasta donde termina el trazo.
  const cuarto = <View style={[estilos.tapa, { position: 'absolute', left: lado / 2, top: 0, width: lado / 2, height: lado / 2 }]} />
  return (
    <>
      <Aro lado={lado} />
      {cuarto}
      <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${ARCO - 270}deg` }] }]}>{cuarto}</View>
      <Extremo lado={lado} />
      <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${ARCO}deg` }] }]}>
        <Extremo lado={lado} />
      </View>
      <View style={satelite(lado)} />
    </>
  )
}

const estilos = StyleSheet.create({
  todo: { ...CUBRE_TODO },
  // Recorta lo que se sale: agrandados, el planeta y la órbita son mucho más grandes que la pantalla.
  cielo: { ...CUBRE_TODO, backgroundColor: COLORES.fondo, overflow: 'hidden' },
  velo: { ...CUBRE_TODO, backgroundColor: COLORES.fondo },
  tapa: { backgroundColor: COLORES.fondo },
  recorta: { overflow: 'hidden' },
})
