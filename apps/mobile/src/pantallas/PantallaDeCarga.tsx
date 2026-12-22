import { ActivityIndicator, Image, StyleSheet, View } from 'react-native'
import { COLORES, CUBRE_TODO } from '../tema'

// ─── La pantalla de carga de la app ─────────────────────────────────────────
//
// Es la continuación de la imagen de arranque del teléfono (app.json →
// expo-splash-screen): mismo fondo y el logo en el mismo lugar y tamaño, así
// que no se nota cuándo termina una y empieza la otra. Se queda puesta hasta
// que el panel se ve de verdad (ver Armazon.tsx).
//
// El indicador va posicionado aparte para no mover el logo del centro.

// El logo ocupa el 84% del lienzo de la imagen de arranque, que se dibuja a 168
// de ancho (scripts/generar-iconos.cjs y app.json). Si cambia uno, cambia el otro.
export const LADO_DEL_LOGO = Math.round(168 * 0.84)

export function PantallaDeCarga() {
  return (
    <View style={estilos.fondo} accessible accessibilityRole="progressbar" accessibilityLabel="Cargando Órbita">
      <Image source={require('../../assets/logo.png')} style={estilos.logo} resizeMode="contain" accessibilityIgnoresInvertColors />
      <ActivityIndicator style={estilos.indicador} color={COLORES.primario} />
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
  logo: { width: LADO_DEL_LOGO, height: LADO_DEL_LOGO },
  indicador: { position: 'absolute', top: '50%', marginTop: LADO_DEL_LOGO / 2 + 36 },
})
