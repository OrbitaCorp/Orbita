// ─── Lo que la página le dice a la app ──────────────────────────────────────
//
// Los mensajes salen de dos lados: del guion que la app inyecta (guion.ts) y
// de la propia web cuando sabe que está dentro de la app
// (apps/web/src/lib/app/puente.ts). Llegan como texto y acá se validan uno
// por uno: lo que no tiene la forma esperada se descarta. Un mensaje nunca
// hace nada que la persona no confirme después (compartir e imprimir abren un
// cuadro del teléfono), pero igual no se confía en lo que viene de una página.
//
// Un `tipo` desconocido se ignora sin error: una web más nueva que la app
// instalada puede mandar avisos que esta versión todavía no conoce.

export type MensajeDeLaPagina =
  // Colores del borde de arriba y de abajo de la página, para pintar los márgenes de la app.
  // `cuadro`: hay un cuadro de la página abierto (role="dialog" y compañía).
  | { tipo: 'tema'; arriba: string | null; abajo: string | null; cuadro: boolean }
  // La página terminó de cargar y ya no tiene su pantalla de carga encima.
  | { tipo: 'lista'; url: string }
  // El panel cambió de pantalla sin recargar.
  | { tipo: 'ruta'; url: string }
  // La entrada de la app (/app) muestra el formulario, o encontró sesión y se va al panel.
  | { tipo: 'entrada'; estado: 'formulario' | 'redirigiendo' }
  | { tipo: 'descarga'; nombre: string; mime: string; base64: string }
  | { tipo: 'descarga-fallida'; nombre: string; motivo: 'grande' | 'lectura' }
  | { tipo: 'imprimir'; html: string; titulo: string }
  | { tipo: 'compartir'; titulo: string; texto: string; url: string }
  // Respuesta al botón atrás de Android: si la página lo resolvió (cerró un diálogo) o no.
  | { tipo: 'atras'; resuelto: boolean }
  // La página entró, renovó la sesión o salió: hay una cookie nueva para guardar en disco.
  | { tipo: 'sesion' }
  // La página llegó a medias: el documento sí, pero no sus propios scripts o estilos.
  // `sinRed`: el navegador ya sabía que no había conexión.
  | { tipo: 'falla'; url: string; sinRed: boolean }
  // Las notificaciones del teléfono (apps/web/src/lib/app/telefono.ts): contar cómo
  // están, pedir el permiso del sistema, o abrir los ajustes si se apagaron ahí.
  | { tipo: 'notificaciones'; accion: 'estado' | 'pedir' | 'ajustes' }
  // De quién es la sesión que hay en la página (apps/web/src/lib/app/cuenta.tsx): del equipo de
  // Órbita o de un negocio. `recien`: acaba de entrar con su contraseña. Con eso la app decide si
  // pide la huella (bloqueo/regla.ts). Que no hay sesión lo dice la entrada, con `formulario`.
  | { tipo: 'cuenta'; de: 'equipo' | 'negocio'; recien: boolean }

export const VERSION_DEL_PUENTE = 1

// Un archivo de 25 MB en base64 ocupa un tercio más; el HTML de una pantalla, mucho menos.
const TOPE_BASE64 = 36 * 1024 * 1024
const TOPE_HTML = 8 * 1024 * 1024
const TOPE_TEXTO = 4000
const TOPE_URL = 4000

const COLOR = /^#[0-9a-f]{6}$/i
const MIME = /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/i

function texto(v: unknown, tope: number): string | null {
  return typeof v === 'string' && v.length <= tope ? v : null
}

function color(v: unknown): string | null {
  return typeof v === 'string' && COLOR.test(v) ? v.toLowerCase() : null
}

export function leerMensaje(datos: unknown): MensajeDeLaPagina | null {
  if (typeof datos !== 'string' || datos.length === 0) return null

  let m: Record<string, unknown>
  try {
    const crudo: unknown = JSON.parse(datos)
    if (typeof crudo !== 'object' || crudo === null || Array.isArray(crudo)) return null
    m = crudo as Record<string, unknown>
  } catch {
    return null
  }
  if (m.orbita !== VERSION_DEL_PUENTE) return null

  switch (m.tipo) {
    case 'tema': {
      const arriba = color(m.arriba)
      const abajo = color(m.abajo)
      return arriba || abajo ? { tipo: 'tema', arriba, abajo, cuadro: m.cuadro === true } : null
    }
    case 'lista':
    case 'ruta': {
      const url = texto(m.url, TOPE_URL)
      return url ? { tipo: m.tipo, url } : null
    }
    case 'entrada':
      return m.estado === 'formulario' || m.estado === 'redirigiendo' ? { tipo: 'entrada', estado: m.estado } : null
    case 'descarga': {
      const nombre = texto(m.nombre, 300)
      const base64 = texto(m.base64, TOPE_BASE64)
      const mime = texto(m.mime, 200) ?? ''
      if (!nombre || !base64) return null
      return { tipo: 'descarga', nombre, mime: MIME.test(mime.split(';')[0].trim()) ? mime.split(';')[0].trim().toLowerCase() : '', base64 }
    }
    case 'descarga-fallida':
      return { tipo: 'descarga-fallida', nombre: texto(m.nombre, 300) ?? '', motivo: m.motivo === 'grande' ? 'grande' : 'lectura' }
    case 'imprimir': {
      const html = texto(m.html, TOPE_HTML)
      return html === null ? null : { tipo: 'imprimir', html, titulo: texto(m.titulo, 300) ?? '' }
    }
    case 'compartir': {
      const titulo = texto(m.titulo, 300) ?? ''
      const cuerpo = texto(m.texto, TOPE_TEXTO) ?? ''
      const url = texto(m.url, TOPE_URL) ?? ''
      return cuerpo || url || titulo ? { tipo: 'compartir', titulo, texto: cuerpo, url } : null
    }
    case 'atras':
      return { tipo: 'atras', resuelto: m.resuelto === true }
    case 'sesion':
      return { tipo: 'sesion' }
    case 'falla': {
      const url = texto(m.url, TOPE_URL)
      return url ? { tipo: 'falla', url, sinRed: m.sinRed === true } : null
    }
    case 'notificaciones':
      return m.accion === 'estado' || m.accion === 'pedir' || m.accion === 'ajustes' ? { tipo: 'notificaciones', accion: m.accion } : null
    case 'cuenta':
      // `recien` solo si viene escrito tal cual: ante la duda, la app pide la huella.
      return m.de === 'equipo' || m.de === 'negocio' ? { tipo: 'cuenta', de: m.de, recien: m.recien === true } : null
    default:
      return null
  }
}
