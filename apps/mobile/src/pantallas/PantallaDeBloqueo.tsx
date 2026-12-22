import { ActivityIndicator, Image, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { textosDe, type Metodo } from '../bloqueo/metodo'
import type { Salida } from '../bloqueo/useBloqueo'
import { COLORES, CUBRE_TODO, TOQUE_MINIMO } from '../tema'

// ─── La app, bloqueada ──────────────────────────────────────────────────────
//
// Tapa todo mientras el teléfono no confirma que lo tiene su dueño: es lo que
// ve el equipo de Órbita cada vez que abre la app, en lugar del email, la
// contraseña y el código que llega por mail (bloqueo/regla.ts). El pedido de
// huella, cara o clave es el del sistema y sale solo; esta pantalla queda
// detrás, con el botón para volver a pedirlo y la salida para quien no puede
// pasarlo: cerrar la sesión y entrar con su contraseña.
//
// Tres formas, según el teléfono:
//   - todavía no se sabe qué tiene: la ruedita;
//   - no tiene bloqueo de pantalla: se explica y se ofrece activarlo o entrar
//     con la contraseña (sin bloqueo no hay con qué cuidar la sesión);
//   - tiene: el botón nombra lo que tiene ("Entrar con Face ID").

const PLATAFORMA = Platform.OS === 'ios' ? 'ios' : 'android'

interface Props {
  metodo: Metodo | null
  comprobando: boolean
  noSalio: boolean
  salida: Salida
  alDesbloquear: () => void
  alSalir: () => void
}

function abrirLosAjustes() {
  // Android tiene una pantalla de seguridad a la que se puede ir derecho; iOS no deja abrir la de Face ID.
  if (Platform.OS === 'android') Linking.sendIntent('android.settings.SECURITY_SETTINGS').catch(() => { void Linking.openSettings().catch(() => {}) })
}

export function PantallaDeBloqueo({ metodo, comprobando, noSalio, salida, alDesbloquear, alSalir }: Props) {
  const margenes = useSafeAreaInsets()
  const sinBloqueo = metodo?.nivel === 'ninguno'
  const saliendo = salida === 'saliendo'

  const error = salida === 'no-se-pudo'
    ? 'No pudimos cerrar la sesión. Revisá tu conexión y probá de nuevo.'
    : noSalio ? 'No pudimos comprobar que sos vos. Probá de nuevo.' : null

  return (
    <View
      style={[estilos.fondo, { paddingTop: margenes.top + 24, paddingBottom: margenes.bottom + 24, paddingLeft: margenes.left + 28, paddingRight: margenes.right + 28 }]}
      accessibilityViewIsModal
    >
      <Image source={require('../../assets/logo.png')} style={estilos.logo} resizeMode="contain" accessibilityIgnoresInvertColors />

      {metodo === null ? (
        <ActivityIndicator color={COLORES.primario} accessibilityLabel="Un momento" />
      ) : (
        <>
          <Text style={estilos.titulo} accessibilityRole="header">
            {sinBloqueo ? 'Este teléfono no tiene bloqueo de pantalla' : 'Órbita está bloqueada'}
          </Text>
          <Text style={estilos.cuerpo}>
            {sinBloqueo
              ? `Para entrar sin escribir tu contraseña, activá la huella, el reconocimiento de cara, un patrón o un PIN en los ajustes ${Platform.OS === 'ios' ? 'del dispositivo (Face ID y código)' : 'del teléfono'}.`
              : `Usá ${textosDe(metodo, PLATAFORMA).nombre} para entrar.`}
          </Text>

          {error && <Text style={estilos.error} accessibilityLiveRegion="polite" accessibilityRole="alert">{error}</Text>}

          {sinBloqueo ? (
            Platform.OS === 'android' && <Boton texto="Abrir los ajustes" alTocar={abrirLosAjustes} apagado={saliendo} />
          ) : (
            <Boton texto={comprobando ? 'Esperando…' : textosDe(metodo, PLATAFORMA).boton} alTocar={alDesbloquear} apagado={comprobando || saliendo} />
          )}

          <Pressable
            onPress={alSalir}
            disabled={saliendo}
            accessibilityRole="button"
            accessibilityState={{ disabled: saliendo, busy: saliendo }}
            android_ripple={{ color: COLORES.velo }}
            style={({ pressed }) => [estilos.secundario, pressed && Platform.OS === 'ios' && estilos.apretado]}
          >
            <Text style={estilos.textoSecundario}>{saliendo ? 'Cerrando sesión…' : 'Entrar con email y contraseña'}</Text>
          </Pressable>
        </>
      )}
    </View>
  )
}

function Boton({ texto, alTocar, apagado }: { texto: string; alTocar: () => void; apagado: boolean }) {
  return (
    <Pressable
      onPress={alTocar}
      disabled={apagado}
      accessibilityRole="button"
      accessibilityState={{ disabled: apagado }}
      android_ripple={{ color: COLORES.velo }}
      style={({ pressed }) => [estilos.boton, apagado && estilos.botonApagado, pressed && Platform.OS === 'ios' && estilos.apretado]}
    >
      <Text style={[estilos.textoDelBoton, apagado && estilos.textoApagado]}>{texto}</Text>
    </Pressable>
  )
}

const estilos = StyleSheet.create({
  fondo: {
    ...CUBRE_TODO,
    backgroundColor: COLORES.fondo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: 84, height: 84, marginBottom: 28 },
  titulo: { color: COLORES.texto, fontSize: 22, fontWeight: '700', textAlign: 'center', letterSpacing: -0.3, maxWidth: 340 },
  cuerpo: { color: COLORES.cuerpo, fontSize: 16, lineHeight: 24, textAlign: 'center', marginTop: 10, maxWidth: 340 },
  error: { color: '#FCA5A5', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 18, maxWidth: 340 },
  boton: {
    marginTop: 28,
    minHeight: TOQUE_MINIMO + 4,
    minWidth: 240,
    paddingHorizontal: 28,
    borderRadius: 12,
    backgroundColor: COLORES.primario,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  botonApagado: { backgroundColor: COLORES.superficie },
  apretado: { opacity: 0.8 },
  textoDelBoton: { color: COLORES.sobrePrimario, fontSize: 16, fontWeight: '700' },
  textoApagado: { color: COLORES.tenue },
  secundario: {
    marginTop: 14,
    minHeight: TOQUE_MINIMO,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  textoSecundario: { color: COLORES.cuerpo, fontSize: 15, fontWeight: '500' },
})
