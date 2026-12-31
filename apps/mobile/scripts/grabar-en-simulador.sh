#!/usr/bin/env bash
# Abre la app, ya compilada para el simulador, en un iPhone simulado y graba cada apertura. Corre en una Mac: lo usa
# .github/workflows/app-en-un-iphone.yml.
#
#   scripts/grabar-en-simulador.sh <Orbita.app> <id del simulador> <carpeta donde dejar los videos>
set -euo pipefail

APP="$1"
ID="$2"
SALIDA="$3"
PAQUETE=site.orbita.app
mkdir -p "$SALIDA"

xcrun simctl bootstatus "$ID" -b
xcrun simctl install "$ID" "$APP"
# La imagen de arranque la arma iOS después de instalar, y en un simulador recién prendido no llega: se ve negro.
xcrun simctl launch "$ID" "$PAQUETE"
sleep 15
xcrun simctl shutdown "$ID"
xcrun simctl boot "$ID"
xcrun simctl bootstatus "$ID" -b

cerrar() { xcrun simctl terminate "$ID" "$PAQUETE" 2>/dev/null || true; }

# grabar <nombre> <light|dark>: abre la app desde cero, graba 12 segundos y deja una foto del final.
grabar() {
  cerrar
  xcrun simctl ui "$ID" appearance "$2"
  sleep 2
  xcrun simctl io "$ID" recordVideo --codec h264 --force "$SALIDA/$1.mp4" &
  local video=$!
  sleep 3
  xcrun simctl launch "$ID" "$PAQUETE"
  sleep 12
  xcrun simctl io "$ID" screenshot "$SALIDA/$1-final.png"
  kill -INT "$video"
  wait "$video" || true
}

# La primera apertura es más lenta que las demás: no se graba.
xcrun simctl launch "$ID" "$PAQUETE"
sleep 15

grabar claro light
grabar oscuro dark

# Con una sesión anotada de la vez anterior (src/bloqueo/guardado.ts) la app abre tapada, y el pedido del teléfono
# tiene que salir solo, cuando el arranque llega. Como acá no hay una sesión de verdad, si la página contesta antes la
# app se destapa y el pedido no sale: también está bien.
sesion() { cerrar; printf '{"cuenta":"equipo"}' > "$(xcrun simctl get_app_container "$ID" "$PAQUETE" data)/Documents/bloqueo.json"; }
# Una apertura antes de grabar prende en el simulador el servicio de Face ID; recién ahí se le carga una cara.
sesion
xcrun simctl launch "$ID" "$PAQUETE"
sleep 8
xcrun simctl spawn "$ID" notifyutil -s com.apple.BiometricKit.enrollmentChanged 1
xcrun simctl spawn "$ID" notifyutil -p com.apple.BiometricKit.enrollmentChanged
sesion
grabar con-bloqueo light

cerrar
# Si la app se cayó en alguna, iOS dejó el informe.
find "$HOME/Library/Logs/DiagnosticReports" -name "*rbita*" -newer "$APP" -exec cp {} "$SALIDA/" \; 2>/dev/null || true
ls -la "$SALIDA"
