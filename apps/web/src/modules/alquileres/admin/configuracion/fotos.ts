// Lo puro de subir una foto de una cancha o de una propiedad en el panel real:
// qué se puede mandar. La subida es la misma que usa Apariencia en Tienda
// (POST /business/storefront-config/upload-image): el servidor la pasa a webp
// y la guarda en el almacenamiento de Órbita. La pantalla está en SubirFoto.tsx.

/** El mismo tope que el servidor (MAX_IMAGEN_BYTES en apps/api/src/common/utils/subida-imagen.ts). */
export const MAXIMO_BYTES_FOTO = 10 * 1024 * 1024

/** Por qué no se puede subir ese archivo, o null si se puede. */
export function motivoFotoInvalida(archivo: { size: number; type: string }): string | null {
  if (!archivo.type.startsWith('image/')) return 'Elegí una imagen (JPG, PNG o WebP).'
  if (archivo.size > MAXIMO_BYTES_FOTO) return 'La foto pesa más de 10 MB. Probá con una más chica.'
  return null
}

/** Una cancha o una propiedad sin foto propia: el sitio no muestra ninguna imagen (ni una rota). */
export const sinFoto = (url: string | undefined | null) => !url?.trim()
