import { StyleSheet, Text } from 'react-native'
import { Boton, Escena, estilos as comunes, useHoja } from './Marca'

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
  const hoja = useHoja()
  const { titulo, cuerpo } = TEXTOS[motivo]

  return (
    <Escena esperando={motivo === 'lenta' ? 'Cargando' : undefined} accessibilityViewIsModal>
      <Text style={[comunes.titulo, { color: hoja.titulo }]} accessibilityRole="header" accessibilityLiveRegion="polite">{titulo}</Text>
      <Text style={[comunes.cuerpo, estilos.cuerpo, { color: hoja.cuerpo }]}>{cuerpo}</Text>
      <Boton texto="Reintentar" alTocar={alReintentar} />
    </Escena>
  )
}

const estilos = StyleSheet.create({
  cuerpo: { marginBottom: 24 },
})
