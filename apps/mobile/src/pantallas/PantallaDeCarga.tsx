import { Escena } from './Marca'

// ─── La pantalla de carga de la app ─────────────────────────────────────────
//
// Es lo que queda cuando termina el arranque animado (Arranque.tsx), que se
// desvanece justo encima: el planeta y los anillos están en el mismo lugar. Se
// queda puesta hasta que el panel se ve de verdad (ver Armazon.tsx).

export function PantallaDeCarga({ haciaLaEntrada }: { haciaLaEntrada: boolean }) {
  return <Escena haciaLaEntrada={haciaLaEntrada} esperando="Cargando Órbita" accessible accessibilityRole="progressbar" accessibilityLabel="Cargando Órbita" />
}
