// Elige en qué iPhone simulado se abre la app: de los que trae la Mac, un modelo común (ni Pro Max ni mini) con el iOS
// más nuevo. Lee la lista de `xcrun simctl list devices available -j` y escribe el id.
//
//   xcrun simctl list devices available -j | node scripts/elegir-simulador.cjs
let texto = ''
process.stdin.on('data', d => { texto += d }).on('end', () => {
  const { devices } = JSON.parse(texto)
  // "com.apple.CoreSimulator.SimRuntime.iOS-26-2" → [26, 2]
  const version = runtime => (/iOS-(\d+)-(\d+)/.exec(runtime) ?? []).slice(1).map(Number)
  const puntaje = nombre => (/^iPhone \d+$/.test(nombre) ? 2 : /^iPhone \d+ Pro$/.test(nombre) ? 1 : 0)
  const iphones = Object.entries(devices)
    .filter(([runtime]) => runtime.includes('iOS'))
    .flatMap(([runtime, lista]) => lista.filter(d => d.name.startsWith('iPhone')).map(d => ({ ...d, ios: version(runtime) })))
    .sort((a, b) => b.ios[0] - a.ios[0] || b.ios[1] - a.ios[1] || puntaje(b.name) - puntaje(a.name) || b.name.localeCompare(a.name, 'en', { numeric: true }))
  if (!iphones.length) { console.error('No hay ningún iPhone simulado disponible.'); process.exit(1) }
  console.error(`${iphones[0].name}, iOS ${iphones[0].ios.join('.')}`)
  console.log(iphones[0].udid)
})
