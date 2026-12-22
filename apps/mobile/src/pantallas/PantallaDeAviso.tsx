import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { COLORES, CUBRE_TODO, TOQUE_MINIMO } from '../tema'

// ─── Cuando el panel no se puede abrir ──────────────────────────────────────
//
// Sin conexión, o la web contestó con un error. En un navegador eso es una
// página gris del sistema, en inglés; acá es una pantalla de la app que dice
// qué pasó y deja reintentar. Sin conexión además reintenta sola cuando
// vuelve internet (ver Armazon.tsx).
//
// "Lenta" no es una falla: la página todavía no contestó, y se la sigue
// esperando (por eso la ruedita). Si llega, esta pantalla se va sola.

export type Motivo = 'sin-conexion' | 'error' | 'lenta'

const TEXTOS: Record<Motivo, { titulo: string; cuerpo: string }> = {
  'sin-conexion': {
    titulo: 'Sin conexión',
    cuerpo: 'Revisá tu wifi o tus datos. Apenas vuelva internet seguimos solos.',
  },
  error: {
    titulo: 'No pudimos abrir Órbita',
    cuerpo: 'Puede ser algo momentáneo. Probá de nuevo en unos segundos.',
  },
  lenta: {
    titulo: 'Está tardando más de lo normal',
    cuerpo: 'Seguimos intentando. Si la señal está floja, puede demorar un poco más.',
  },
}

export function PantallaDeAviso({ motivo, alReintentar }: { motivo: Motivo; alReintentar: () => void }) {
  const margenes = useSafeAreaInsets()
  const { titulo, cuerpo } = TEXTOS[motivo]

  return (
    <View
      style={[estilos.fondo, { paddingTop: margenes.top + 24, paddingBottom: margenes.bottom + 24, paddingLeft: margenes.left + 28, paddingRight: margenes.right + 28 }]}
      accessibilityViewIsModal
    >
      <Image source={require('../../assets/logo.png')} style={estilos.logo} resizeMode="contain" accessibilityIgnoresInvertColors />
      {motivo === 'lenta' && <ActivityIndicator style={estilos.ruedita} color={COLORES.primario} accessibilityLabel="Cargando" />}
      <Text style={estilos.titulo} accessibilityRole="header" accessibilityLiveRegion="polite">{titulo}</Text>
      <Text style={estilos.cuerpo}>{cuerpo}</Text>
      <Pressable
        onPress={alReintentar}
        accessibilityRole="button"
        accessibilityLabel="Reintentar"
        android_ripple={{ color: COLORES.velo }}
        style={({ pressed }) => [estilos.boton, pressed && Platform.OS === 'ios' && estilos.botonApretado]}
      >
        <Text style={estilos.textoDelBoton}>Reintentar</Text>
      </Pressable>
    </View>
  )
}

const estilos = StyleSheet.create({
  fondo: {
    ...CUBRE_TODO,
    backgroundColor: COLORES.fondo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Apagado: acá el logo acompaña, no es lo que hay que mirar.
  logo: { width: 72, height: 72, opacity: 0.55, marginBottom: 28 },
  ruedita: { marginTop: -8, marginBottom: 20 },
  titulo: { color: COLORES.texto, fontSize: 22, fontWeight: '700', textAlign: 'center', letterSpacing: -0.3 },
  cuerpo: { color: COLORES.cuerpo, fontSize: 16, lineHeight: 24, textAlign: 'center', marginTop: 10, maxWidth: 340 },
  boton: {
    marginTop: 32,
    minHeight: TOQUE_MINIMO + 4,
    minWidth: 200,
    paddingHorizontal: 28,
    borderRadius: 12,
    backgroundColor: COLORES.primario,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  botonApretado: { opacity: 0.8 },
  textoDelBoton: { color: COLORES.sobrePrimario, fontSize: 16, fontWeight: '700' },
})
