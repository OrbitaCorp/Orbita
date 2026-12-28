import { Escena } from './Marca'

// ─── La pantalla de carga de la app ─────────────────────────────────────────
//
// Sigue a la imagen de arranque del teléfono (app.json → expo-splash-screen),
// con el mismo color de fondo. En iPhone el logo ya está en su lugar desde el
// arranque; en Android el sistema solo deja un ícono en el centro, y al irse se
// desvanece sobre esta. Se queda puesta hasta que el panel se ve de verdad (ver
// Armazon.tsx).

export function PantallaDeCarga() {
  return <Escena esperando="Cargando Órbita" accessible accessibilityRole="progressbar" accessibilityLabel="Cargando Órbita" />
}
