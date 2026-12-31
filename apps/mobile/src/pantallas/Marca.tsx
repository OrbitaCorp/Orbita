import type { ReactNode } from 'react'
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StyleSheet, Text, useColorScheme, View, type ViewProps } from 'react-native'
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context'
import { AIRE_DE_LA_HOJA, escenaDe } from '../arranque/medidas'
import { COLORES, CUBRE_TODO, HOJA, TOQUE_MINIMO, type Hoja } from '../tema'

// ─── Lo que comparten las pantallas propias de la app ───────────────────────
//
// Es una sola escena, la misma de la entrada de la web y de Resumen: el cielo
// con el logo, los anillos de la atmósfera y el planeta, que es la hoja donde se
// lee y se toca. La carga, el bloqueo y los avisos son momentos de esa escena:
// el logo y el horizonte quedan en su lugar, salvo que el texto pida más alto.
//
// Todo quieto: nada decorativo se anima sin parar en la app (CLAUDE.md, § App de iOS y
// Android). Lo único que se mueve es el arranque (Arranque.tsx), una sola vez al abrir, y
// termina en esta escena: por eso las medidas de la hoja salen de arranque/medidas.ts.

/** La hoja clara u oscura, según cómo esté el teléfono. */
export function useHoja(): Hoja {
  const hoja = useColorScheme() === 'dark' ? HOJA.oscura : HOJA.clara
  return useMedidas().ancho > 768 ? { ...hoja, fondo: hoja.fondoAncho } : hoja
}

function useMedidas(haciaLaEntrada = false) {
  const { width: ancho, height: alto } = useSafeAreaFrame()
  const { top: margenDeArriba, bottom: margenDeAbajo } = useSafeAreaInsets()
  return { ancho, ...escenaDe({ ancho, alto, margenDeArriba, margenDeAbajo }, haciaLaEntrada) }
}

/** `haciaLaEntrada`: lo que viene después es el formulario de la web, y el horizonte queda donde lo tiene él. */
interface PropsDeLaEscena { haciaLaEntrada?: boolean }

/** Los anillos y la curva del planeta: una imagen, porque acá no hay con qué dibujar elipses. El satélite va aparte para que no se estire con ella. */
function Horizonte({ haciaLaEntrada }: PropsDeLaEscena) {
  const hoja = useHoja()
  const { ancho, forma, flecha, anillo } = useMedidas(haciaLaEntrada)
  const alto = anillo * 5.8 + flecha
  return (
    <View style={[estilos.horizonte, { height: alto }]}>
      <View style={[estilos.suelo, { height: flecha + 1, backgroundColor: hoja.fondo }]} />
      <Image
        source={forma === 'telefono' ? require('../../assets/horizonte.png') : require('../../assets/horizonte-ancho.png')}
        style={[estilos.anillos, { width: ancho + 2, height: alto }]}
        resizeMode="stretch"
        fadeDuration={0}
        accessibilityIgnoresInvertColors
      />
      <View style={[estilos.satelite, { top: anillo * 0.95 }]} />
    </View>
  )
}

/** El planeta con sus anillos: la hoja donde se lee y se toca. Si no entra (la letra grande del teléfono), se desplaza. */
export function Planeta({ altoMinimo, haciaLaEntrada, children }: PropsDeLaEscena & { altoMinimo?: number; children?: ReactNode }) {
  const margenes = useSafeAreaInsets()
  const hoja = useHoja()
  const { forma } = useMedidas()
  return (
    <>
      <Horizonte haciaLaEntrada={haciaLaEntrada} />
      <ScrollView
        style={[estilos.hoja, { backgroundColor: hoja.fondo }]}
        contentContainerStyle={{ paddingTop: AIRE_DE_LA_HOJA.arriba, paddingBottom: margenes.bottom + AIRE_DE_LA_HOJA.abajo, paddingLeft: margenes.left + 24, paddingRight: margenes.right + 24 }}
        alwaysBounceVertical={false}
      >
        <View style={[estilos.contenido, { maxWidth: forma === 'acostado' ? 560 : 400, minHeight: altoMinimo }]}>{children}</View>
      </ScrollView>
    </>
  )
}

/** La escena entera. `esperando` suma la ruedita debajo del logo, y es lo que dice un lector de pantalla. */
export function Escena({ esperando, haciaLaEntrada, children, ...accesibilidad }: ViewProps & PropsDeLaEscena & { esperando?: string }) {
  const margenes = useSafeAreaInsets()
  const { ancho, forma, altoDelTexto } = useMedidas(haciaLaEntrada)
  const logo = forma === 'acostado' ? 132 : Math.min(ancho - 48, 400)
  return (
    <View style={estilos.fondo} {...accesibilidad}>
      <View style={[estilos.cielo, { paddingTop: margenes.top }]}>
        <View style={estilos.encoge}>
          <Image source={require('../../assets/logo-con-nombre.png')} style={[estilos.encoge, { width: logo, height: logo * ALTO_DEL_LOGO }]} resizeMode="contain" fadeDuration={0} accessibilityIgnoresInvertColors />
          {esperando && <ActivityIndicator style={forma === 'acostado' ? estilos.rueditaAlLado : estilos.ruedita} color={COLORES.sobreFondo} accessibilityLabel={esperando} />}
        </View>
      </View>
      <Planeta altoMinimo={altoDelTexto} haciaLaEntrada={haciaLaEntrada}>{children}</Planeta>
    </View>
  )
}

interface PropsDelBoton { texto: string; alTocar: () => void; apagado?: boolean; ocupado?: boolean; secundario?: boolean }

export function Boton({ texto, alTocar, apagado = false, ocupado = false, secundario = false }: PropsDelBoton) {
  const hoja = useHoja()
  const color = secundario ? (apagado ? hoja.tenue : hoja.primario) : apagado ? hoja.tenue : hoja.sobrePrimario
  return (
    <Pressable
      onPress={alTocar}
      disabled={apagado}
      accessibilityRole="button"
      accessibilityState={{ disabled: apagado, busy: ocupado }}
      android_ripple={{ color: secundario ? hoja.velo : hoja.veloPrimario }}
      style={({ pressed }) => [
        estilos.boton,
        secundario ? estilos.secundario : { backgroundColor: apagado ? hoja.apagado : hoja.primario },
        pressed && Platform.OS === 'ios' && estilos.apretado,
      ]}
    >
      <Text style={[estilos.textoDelBoton, secundario && estilos.textoSecundario, { color }]}>{texto}</Text>
    </Pressable>
  )
}

// assets/logo-con-nombre.png, de 1200 × 300.
const ALTO_DEL_LOGO = 300 / 1200

export const estilos = StyleSheet.create({
  fondo: { ...CUBRE_TODO, backgroundColor: COLORES.fondo },
  // El cielo ocupa lo que deja la hoja, con el logo en el medio; si queda poco, el logo se achica.
  cielo: { flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  encoge: { flexShrink: 1, minHeight: 0 },
  ruedita: { position: 'absolute', top: '100%', alignSelf: 'center', marginTop: 28 },
  rueditaAlLado: { position: 'absolute', left: '100%', top: 0, bottom: 0, marginLeft: 20 },
  // Un punto metido abajo de la hoja, y el dibujo un punto afuera de cada lado: así
  // en pantallas de densidad fraccionaria no queda a la vista un hilo del cielo.
  horizonte: { marginBottom: -1, overflow: 'hidden', pointerEvents: 'none' },
  suelo: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  anillos: { position: 'absolute', top: 0, left: -1 },
  satelite: { position: 'absolute', left: '41%', width: 8, height: 8, marginTop: -4, marginLeft: -4, borderRadius: 4, backgroundColor: COLORES.sobreFondo },
  hoja: { flexGrow: 0, flexShrink: 1 },
  // En una tablet los textos y los botones no se estiran de punta a punta.
  contenido: { width: '100%', alignSelf: 'center' },
  titulo: { fontSize: 26, lineHeight: 31, fontWeight: '800', letterSpacing: -0.8 },
  cuerpo: { fontSize: 16, lineHeight: 23, marginTop: 6 },
  boton: {
    minHeight: TOQUE_MINIMO + 4,
    paddingHorizontal: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  secundario: { marginTop: 6, minHeight: TOQUE_MINIMO },
  apretado: { opacity: 0.75 },
  textoDelBoton: { fontSize: 16, fontWeight: '600' },
  textoSecundario: { fontWeight: '500' },
})
