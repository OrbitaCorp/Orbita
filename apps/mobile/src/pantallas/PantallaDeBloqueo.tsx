import { Linking, Platform, StyleSheet, Text, View } from 'react-native'
import { textosDe, type Metodo } from '../bloqueo/metodo'
import type { Salida } from '../bloqueo/useBloqueo'
import { Boton, Escena, estilos as comunes, useHoja } from './Marca'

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
  const hoja = useHoja()
  const sinBloqueo = metodo?.nivel === 'ninguno'
  const saliendo = salida === 'saliendo'

  const error = salida === 'no-se-pudo'
    ? 'No pudimos cerrar la sesión. Revisá tu conexión y probá de nuevo.'
    : noSalio ? 'No pudimos comprobar que sos vos. Probá de nuevo.' : null

  if (metodo === null) return <Escena esperando="Un momento" accessibilityViewIsModal />

  return (
    <Escena accessibilityViewIsModal>
      <Text style={[comunes.titulo, { color: hoja.titulo }]} accessibilityRole="header">
        {sinBloqueo ? 'Este teléfono no tiene bloqueo de pantalla' : 'Órbita está bloqueada'}
      </Text>
      <Text style={[comunes.cuerpo, { color: hoja.cuerpo }]}>
        {sinBloqueo
          ? `Para entrar sin escribir tu contraseña, activá la huella, el reconocimiento de cara, un patrón o un PIN en los ajustes ${Platform.OS === 'ios' ? 'del dispositivo (Face ID y código)' : 'del teléfono'}.`
          : `Usá ${textosDe(metodo, PLATAFORMA).nombre} para entrar.`}
      </Text>

      {error && <Text style={[estilos.error, { color: hoja.error }]} accessibilityLiveRegion="polite" accessibilityRole="alert">{error}</Text>}

      <View style={estilos.botones}>
        {sinBloqueo ? (
          Platform.OS === 'android' && <Boton texto="Abrir los ajustes" alTocar={abrirLosAjustes} apagado={saliendo} />
        ) : (
          <Boton texto={comprobando ? 'Esperando…' : textosDe(metodo, PLATAFORMA).boton} alTocar={alDesbloquear} apagado={comprobando || saliendo} />
        )}
        <Boton secundario texto={saliendo ? 'Cerrando sesión…' : 'Entrar con email y contraseña'} alTocar={alSalir} apagado={saliendo} ocupado={saliendo} />
      </View>
    </Escena>
  )
}

const estilos = StyleSheet.create({
  error: { fontSize: 15, lineHeight: 21, marginTop: 14 },
  botones: { marginTop: 24 },
})
