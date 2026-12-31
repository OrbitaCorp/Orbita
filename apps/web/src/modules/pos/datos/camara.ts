// Leer códigos de barras con la cámara. Se decodifica en el mismo teléfono (zxing, compilado a WebAssembly): la imagen no sale de
// ahí. No se usa el lector propio del navegador porque el iPhone no lo tiene: así se comporta igual en todos.
import type { ReaderOptions } from 'zxing-wasm/reader'

/** Los de los envases y los que imprime Órbita (Code 128). Sin QR: en un envase suele ser publicidad. */
const OPCIONES: ReaderOptions = { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE', 'Code128', 'Code39', 'ITF'], tryHarder: true, tryRotate: true, tryInvert: false, maxNumberOfSymbols: 1 }

export type Decodificar = (cuadro: ImageData) => Promise<string | null>
let listo: Promise<Decodificar> | null = null
/** Baja el decodificador la primera vez (un mega). Después queda guardado en el dispositivo y anda sin internet. */
export function prepararLector(): Promise<Decodificar> {
  listo ??= (async () => {
    const { prepareZXingModule, readBarcodes } = await import('zxing-wasm/reader')
    const archivo = new URL('zxing-wasm/reader/zxing_reader.wasm', import.meta.url).href
    await prepareZXingModule({ overrides: { locateFile: (ruta: string, base: string) => (ruta.endsWith('.wasm') ? archivo : base + ruta) }, fireImmediately: true })
    return async (cuadro: ImageData) => (await readBarcodes(cuadro, OPCIONES)).find(r => r.isValid)?.text.trim() || null
  })().catch(e => { listo = null; throw e })
  return listo
}

/** Cuánto tiene que dejar de verse un código para volver a contarlo. */
export const SIN_VERSE = 1_200
/**
 * La cámara ve el mismo código muchas veces por segundo. Cuenta una sola: cuando lo leyó igual dos veces seguidas (una lectura
 * suelta puede salir mal), y no lo repite hasta que se fue de la vista. Para sumar otro igual, se aleja y se vuelve a mostrar.
 * `yaLeido`: el último que se contó antes de volver a prender la cámara, que puede seguir adelante.
 */
export function unaVez(yaLeido: string | null = null, desde = 0): (codigo: string | null, ahora: number) => string | null {
  let anterior: string | null = null
  let contado: { codigo: string; visto: number } | null = yaLeido ? { codigo: yaLeido, visto: desde } : null
  return (codigo, ahora) => {
    if (contado && ahora - contado.visto >= SIN_VERSE) contado = null
    const seguro = codigo !== null && codigo === anterior
    anterior = codigo
    if (!codigo) return null
    if (contado?.codigo === codigo) { contado.visto = ahora; return null }
    if (!seguro) return null
    contado = { codigo, visto: ahora }
    return codigo
  }
}

/** Qué decir cuando la cámara no prende. */
export function porQueNo(e: unknown): string {
  switch ((e as { name?: string } | null)?.name) {
    case 'NotAllowedError': case 'SecurityError': return 'No hay permiso para usar la cámara. Dáselo a esta página en los ajustes del navegador y probá de nuevo.'
    case 'NotFoundError': case 'OverconstrainedError': return 'Este dispositivo no tiene una cámara para usar.'
    case 'NotReadableError': case 'AbortError': return 'La cámara está ocupada. Cerrá la otra aplicación que la esté usando y probá de nuevo.'
    case 'SinCamara': case 'NotSupportedError': return 'Este navegador no deja usar la cámara. Probá con Chrome o con Safari.'
    default: return 'No pudimos preparar el lector. La primera vez necesita internet: revisá la conexión y probá de nuevo.'
  }
}
