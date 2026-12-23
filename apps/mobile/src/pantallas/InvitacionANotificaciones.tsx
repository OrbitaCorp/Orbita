import { useEffect, useRef } from 'react'
import { AccessibilityInfo, Animated, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { COLORES, CUBRE_TODO, TOQUE_MINIMO } from '../tema'

// ─── La invitación a activar las notificaciones ─────────────────────────────
//
// Aparece una sola vez, encima del superadmin, la primera vez que se lo ve
// (ver notificaciones/useTelefono.ts). Antes de gastar el pedido del
// sistema (que se puede mostrar una vez, dos en Android) dice para qué son, y
// deja contestar "Ahora no" sin quemarlo. "Activar" muestra el pedido del sistema.
//
// Es una hoja que sube desde abajo, como las del teléfono. El botón atrás de
// Android y tocar afuera son "Ahora no" (lo resuelve Armazon.tsx).

export function InvitacionANotificaciones({ alAceptar, alRechazar }: { alAceptar: () => void; alRechazar: () => void }) {
  const margenes = useSafeAreaInsets()
  const aparicion = useRef(new Animated.Value(0)).current

  useEffect(() => {
    let cancelado = false
    AccessibilityInfo.isReduceMotionEnabled()
      .then(sinMovimiento => {
        if (cancelado) return
        if (sinMovimiento) aparicion.setValue(1)
        else Animated.timing(aparicion, { toValue: 1, duration: 260, useNativeDriver: true }).start()
      })
      .catch(() => aparicion.setValue(1))
    return () => { cancelado = true }
  }, [aparicion])

  const subida = aparicion.interpolate({ inputRange: [0, 1], outputRange: [48, 0] })

  return (
    <View style={estilos.capa}>
      {/* Tocar afuera es "Ahora no". Para un lector de pantalla no es un botón más: ya está "Ahora no". */}
      <Animated.View style={[estilos.velo, { opacity: aparicion }]} importantForAccessibility="no-hide-descendants">
        <Pressable style={StyleSheet.absoluteFill} onPress={alRechazar} accessible={false} />
      </Animated.View>

      <Animated.View
        accessibilityViewIsModal
        role="dialog"
        aria-label="Activar las notificaciones"
        style={[
          estilos.hoja,
          { paddingBottom: margenes.bottom + 18, paddingLeft: margenes.left + 24, paddingRight: margenes.right + 24, opacity: aparicion, transform: [{ translateY: subida }] },
        ]}
      >
        <View style={estilos.agarre} />
        <View style={estilos.icono}>
          <Image source={require('../../assets/logo.png')} style={estilos.logo} resizeMode="contain" accessibilityIgnoresInvertColors />
        </View>
        <Text style={estilos.titulo} accessibilityRole="header">Enterate al instante</Text>
        <Text style={estilos.cuerpo}>
          Te avisamos cuando entra una consulta de soporte, cuando se crea un negocio o cuando hay algo para revisar, aunque no tengas la app abierta.
        </Text>

        <Pressable
          onPress={alAceptar}
          accessibilityRole="button"
          android_ripple={{ color: COLORES.velo }}
          style={({ pressed }) => [estilos.boton, estilos.primario, pressed && Platform.OS === 'ios' && estilos.apretado]}
        >
          <Text style={estilos.textoPrimario}>Activar notificaciones</Text>
        </Pressable>
        <Pressable
          onPress={alRechazar}
          accessibilityRole="button"
          android_ripple={{ color: COLORES.velo }}
          style={({ pressed }) => [estilos.boton, estilos.secundario, pressed && Platform.OS === 'ios' && estilos.apretado]}
        >
          <Text style={estilos.textoSecundario}>Ahora no</Text>
        </Pressable>

        <Text style={estilos.nota}>Solo avisos de la plataforma, para el equipo.</Text>
      </Animated.View>
    </View>
  )
}

const estilos = StyleSheet.create({
  capa: { ...CUBRE_TODO, justifyContent: 'flex-end' },
  velo: { ...CUBRE_TODO, backgroundColor: 'rgba(0,0,0,0.6)' },
  hoja: {
    width: '100%',
    // En una tablet no se estira de punta a punta: queda como una hoja del teléfono.
    maxWidth: 560,
    alignSelf: 'center',
    backgroundColor: COLORES.superficie,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    borderColor: COLORES.borde,
    paddingTop: 10,
    alignItems: 'center',
  },
  agarre: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(147,197,253,0.28)', marginBottom: 22 },
  icono: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(96,165,250,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(96,165,250,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  logo: { width: 40, height: 40 },
  titulo: { color: COLORES.texto, fontSize: 21, fontWeight: '700', textAlign: 'center', letterSpacing: -0.3 },
  cuerpo: { color: COLORES.cuerpo, fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: 8, marginBottom: 24, maxWidth: 420 },
  boton: {
    alignSelf: 'stretch',
    minHeight: TOQUE_MINIMO + 4,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    overflow: 'hidden',
  },
  primario: { backgroundColor: COLORES.primario },
  secundario: { marginTop: 8 },
  apretado: { opacity: 0.8 },
  textoPrimario: { color: COLORES.sobrePrimario, fontSize: 16, fontWeight: '700' },
  textoSecundario: { color: COLORES.texto, fontSize: 16, fontWeight: '600' },
  nota: { color: COLORES.tenue, fontSize: 13, lineHeight: 18, textAlign: 'center', marginTop: 12 },
})
