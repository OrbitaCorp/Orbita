// ─── Lo que la app hace cuando la página se lo pide ─────────────────────────
//
// Descargar, imprimir y compartir: tres cosas que en un navegador hace el
// navegador y acá las hace el teléfono. Todas terminan en un cuadro del
// sistema que la persona confirma o cierra; ninguna guarda ni manda nada sola.

import { Share } from 'react-native'
import { Directory, File, Paths } from 'expo-file-system'
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { nombreDeArchivo, tipoDeArchivo } from './archivos'

// Los archivos bajados van a una carpeta propia dentro de la caché de la app:
// el teléfono la puede vaciar cuando necesita espacio, y la app la vacía al
// arrancar (ver limpiarDescargas).
function carpetaDeDescargas(): Directory {
  const carpeta = new Directory(Paths.cache, 'descargas')
  carpeta.create({ intermediates: true, idempotent: true })
  return carpeta
}

/**
 * Escribe el archivo que armó la página y abre el menú de compartir del
 * teléfono: guardarlo en Archivos o Drive, abrirlo con otra app, mandarlo.
 */
export async function compartirArchivo(descarga: { nombre: string; mime: string; base64: string }): Promise<void> {
  const nombre = nombreDeArchivo(descarga.nombre, descarga.mime)
  const tipo = tipoDeArchivo(nombre, descarga.mime)

  const archivo = new File(carpetaDeDescargas(), nombre)
  archivo.create({ overwrite: true })
  await archivo.write(descarga.base64, { encoding: 'base64' })

  if (!(await Sharing.isAvailableAsync())) throw new Error('compartir-no-disponible')
  await Sharing.shareAsync(archivo.uri, { mimeType: tipo, dialogTitle: nombre })
}

/** Baja un archivo de una dirección (los que la web sirve como adjunto) y abre el menú de compartir. */
export async function bajarYCompartir(url: string): Promise<void> {
  const archivo = await File.downloadFileAsync(url, carpetaDeDescargas(), { idempotent: true })
  if (!(await Sharing.isAvailableAsync())) throw new Error('compartir-no-disponible')
  await Sharing.shareAsync(archivo.uri, { dialogTitle: archivo.name })
}

/** Borra lo que quedó de descargas anteriores. Si falla no importa: es caché. */
export function limpiarDescargas(): void {
  try {
    const carpeta = new Directory(Paths.cache, 'descargas')
    if (carpeta.exists) carpeta.delete()
  } catch {
    // Nada que hacer.
  }
}

/** Abre la impresión del teléfono con la página que mandó el panel (un comprobante, un listado). */
export async function imprimir(html: string): Promise<void> {
  if (!html) throw new Error('nada-para-imprimir')
  await Print.printAsync({ html })
}

/** El menú de compartir del teléfono, para texto y links. */
export async function compartirTexto(datos: { titulo: string; texto: string; url: string }): Promise<void> {
  // Android solo comparte `message`: el link va adentro del texto.
  const mensaje = [datos.texto, datos.url].filter(Boolean).join('\n')
  await Share.share({ title: datos.titulo || undefined, message: mensaje || datos.titulo })
}
