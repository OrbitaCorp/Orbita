import { useEffect, useRef } from 'react'
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from 'react-native'
import { CUBRE_TODO } from '../tema'
import { Boton, estilos as comunes, Planeta, useHoja } from './Marca'

// ─── La invitación a activar las notificaciones ─────────────────────────────
//
// Aparece una sola vez, encima del superadmin, la primera vez que se lo ve
// (ver notificaciones/useTelefono.ts). Antes de gastar el pedido del
// sistema (que se puede mostrar una vez, dos en Android) dice para qué son, y
// deja contestar "Ahora no" sin quemarlo. "Activar" muestra el pedido del sistema.
//
// Es el planeta que sube desde abajo, encima del panel. El botón atrás de
// Android y tocar afuera son "Ahora no" (lo resuelve Armazon.tsx).

export function InvitacionANotificaciones({ alAceptar, alRechazar }: { alAceptar: () => void; alRechazar: () => void }) {
  const hoja = useHoja()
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
        style={[estilos.planeta, { opacity: aparicion, transform: [{ translateY: subida }] }]}
      >
        <Planeta>
          <Text style={[comunes.titulo, { color: hoja.titulo }]} accessibilityRole="header">Enterate al instante</Text>
          <Text style={[comunes.cuerpo, { color: hoja.cuerpo }]}>
            Te avisamos cuando entra una consulta de soporte, cuando se crea un negocio o cuando hay algo para revisar, aunque no tengas la app abierta.
          </Text>
          <Text style={[estilos.nota, { color: hoja.tenue }]}>Solo avisos de la plataforma, para el equipo.</Text>
          <Boton texto="Activar notificaciones" alTocar={alAceptar} />
          <Boton secundario texto="Ahora no" alTocar={alRechazar} />
        </Planeta>
      </Animated.View>
    </View>
  )
}

const estilos = StyleSheet.create({
  capa: { ...CUBRE_TODO, justifyContent: 'flex-end' },
  velo: { ...CUBRE_TODO, backgroundColor: 'rgba(5,10,24,0.62)' },
  // Tocar los anillos es tocar afuera.
  planeta: { width: '100%', maxHeight: '100%', pointerEvents: 'box-none' },
  nota: { fontSize: 14, lineHeight: 20, marginTop: 10, marginBottom: 22 },
})
