#!/usr/bin/env bash
# Simula tocar una notificación que mostró Firebase con la app en el fondo o
# cerrada: abre la app con el mismo intent que arma Firebase para la suya
# (README, § Probar las notificaciones). Solo para probar en un emulador.
#
#   bash scripts/tocar-aviso-de-firebase.sh <ruta> <negocio> [canal] [título]
#   bash scripts/tocar-aviso-de-firebase.sh "/admin/ventas/pedidos" mitienda pedidos
#
# <ruta> es la pantalla del panel a abrir y <negocio> el subdominio: lo mismo
# que manda la API en los datos del aviso (apps/api/src/notificaciones-app/avisos.ts).
# Con la app cerrada prueba el arranque desde un aviso; con la app abierta, el
# cambio de pantalla. Hace falta `adb` en el PATH y un solo dispositivo conectado.
set -euo pipefail

ruta="${1:?Falta la ruta del panel, por ejemplo /admin/ventas/pedidos}"
negocio="${2:?Falta el subdominio del negocio}"
canal="${3:-avisos}"
titulo="${4:-Aviso de prueba}"
ahora="$(date +%s)000"

# Va en un archivo: las comillas del JSON no sobreviven a `adb shell` en una
# línea. Con nombre relativo, para que Git Bash en Windows no le cambie la ruta.
guion="orbita-aviso.tmp.sh"
trap 'rm -f "$guion"' EXIT
cat > "$guion" <<SH
am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER \\
  -n site.orbita.app/.MainActivity -f 0x04000000 \\
  --es google.message_id '0:${ahora}%prueba' --el google.sent_time ${ahora} --es from '000000000000' \\
  --es title '${titulo}' --es message 'Texto de la notificación' \\
  --es body '{"ir":"${ruta}","negocio":"${negocio}","evento":"prueba"}' \\
  --es channelId '${canal}' --es experienceId '@orbita/orbita' --es scopeKey '@orbita/orbita'
SH
MSYS_NO_PATHCONV=1 adb push "$guion" /data/local/tmp/orbita-aviso.sh > /dev/null
MSYS_NO_PATHCONV=1 adb shell sh /data/local/tmp/orbita-aviso.sh
