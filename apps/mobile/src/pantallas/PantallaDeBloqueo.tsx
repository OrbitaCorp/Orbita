import { Linking, Platform, StyleSheet, Text, View } from 'react-native'
import { textosDe, type Metodo } from '../bloqueo/metodo'
import type { Salida } from '../bloqueo/useBloqueo'
import { Boton, Escena, estilos as comunes, useHoja } from './Marca'

// ─── La app, bloqueada ──────────────────────────────────────────────────────
//
// Tapa todo mientras el teléfono no confirma que lo tiene su dueño: es lo que
// ve el equipo de Órbita cada vez que abre la app, en lugar del email, la
// contraseña y el código que llega por mail (bloqueo/regla.ts). El pedido de
// huella, cara o clave es el del sistema y sale solo: mientras tanto se ve lo
// mismo que en la carga, así que quien lo pasa no toca nada ni ve otra pantalla.
//
// Las demás formas son para cuando con eso no alcanza:
//   - lo canceló o falló: el botón para volver a pedirlo, con el nombre de lo
//     que tiene ("Entrar con Face ID"), y la salida para quien no puede pasarlo;
//   - la salida: se cierra la sesión y queda el formulario. En un iPhone, a eso
//     se llega también cuando Face ID no lo reconoció en sus dos intentos;
//   - no tiene bloqueo de pantalla: se explica y se ofrece activarlo o entrar
//     con la contraseña (sin bloqueo no hay con qué cuidar la sesión).

const PLATAFORMA = Platform.OS === 'ios' ? 'ios' : 'android'

interface Props {
  metodo: Metodo | null
  comprobando: boolean
  conBotones: boolean
  noSalio: boolean
  agotado: boolean
  salida: Salida
  alDesbloquear: () => void
  alSalir: () => void
}

function abrirLosAjustes() {
  // Android tiene una pantalla de seguridad a la que se puede ir derecho; iOS no deja abrir la de Face ID.
  if (Platform.OS === 'android') Linking.sendIntent('android.settings.SECURITY_SETTINGS').catch(() => { void Linking.openSettings().catch(() => {}) })
}

export function PantallaDeBloqueo({ metodo, comprobando, conBotones, noSalio, agotado, salida, alDesbloquear, alSalir }: Props) {
  const hoja = useHoja()
  const sinBloqueo = metodo?.nivel === 'ninguno'

  const error = salida === 'no-se-pudo'
    ? 'No pudimos cerrar la sesión. Revisá tu conexión y probá de nuevo.'
    : noSalio ? 'No pudimos comprobar que sos vos. Probá de nuevo.' : null

  if (salida === 'saliendo') {
    return (
      <Escena esperando="Cerrando la sesión" accessibilityViewIsModal>
        <Text style={[comunes.titulo, { color: hoja.titulo }]} accessibilityRole="header" accessibilityLiveRegion="polite">
          {agotado ? 'No pudimos reconocerte' : 'Un momento'}
        </Text>
        <Text style={[comunes.cuerpo, { color: hoja.cuerpo }]}>Vas a entrar con tu email y tu contraseña.</Text>
      </Escena>
    )
  }
  if (metodo === null || (!sinBloqueo && !conBotones)) return <Escena esperando="Comprobando que sos vos" accessibilityViewIsModal />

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
          Platform.OS === 'android' && <Boton texto="Abrir los ajustes" alTocar={abrirLosAjustes} />
        ) : (
          <Boton texto={comprobando ? 'Esperando…' : textosDe(metodo, PLATAFORMA).boton} alTocar={alDesbloquear} apagado={comprobando} />
        )}
        <Boton secundario texto="Entrar con email y contraseña" alTocar={alSalir} />
      </View>
    </Escena>
  )
}

const estilos = StyleSheet.create({
  error: { fontSize: 15, lineHeight: 21, marginTop: 14 },
  botones: { marginTop: 24 },
})
