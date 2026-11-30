// A dónde volver después de ingresar o crear la cuenta (`?returnTo=`): solo a
// una ruta de este mismo sitio. Cualquier otra cosa vale como si no viniera, y
// quien la usa cae en su destino de siempre (la portada).
//
// Se lee con `new URL`, que entiende la dirección igual que el navegador: saca
// los tabs y los saltos de línea, toma "\" como "/" y resuelve los "." y "..".
// Por eso se mira el resultado y no solo el texto que llegó, y se devuelve ese
// mismo resultado.

const BASE = 'https://sitio.invalid'

export function rutaInterna(valor: unknown): string {
  if (typeof valor !== 'string' || !valor.startsWith('/')) return ''
  try {
    const url = new URL(valor, BASE)
    // Una ruta que empieza con "//" es la dirección de otro sitio, aunque recién se forme al resolver los puntos.
    if (url.origin !== BASE || url.username || url.password || url.pathname.startsWith('//')) return ''
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return ''
  }
}
