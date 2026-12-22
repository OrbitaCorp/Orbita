// ─── Partir una URL en sus partes, sin depender de nadie ────────────────────
//
// Las reglas de navegación (clasificar.ts) deciden a dónde va cada link que
// toca la persona, así que tienen que leer bien el host: un error acá es
// mostrar adentro de la app, con apariencia de Órbita, una página de otro.
// Se hace a mano y no con `new URL()` para que el resultado sea el mismo en el
// teléfono y en las pruebas, y para dejar escrito qué se rechaza.

export interface PartesDeUrl {
  /** En minúsculas y sin los dos puntos: "https", "tel", "blob". */
  esquema: string
  /** Solo para las que tienen autoridad (http, https…). En minúsculas, sin puerto ni usuario. */
  host: string
  /** "" si no trae. */
  puerto: string
  /** Siempre empieza con "/" en las que tienen autoridad; "/" si no trae. */
  ruta: string
  /** Con el "?" incluido, o "". */
  consulta: string
}

const FORMA = /^([a-zA-Z][a-zA-Z0-9+.-]*):(\/\/([^/?#]*))?([^?#]*)(\?[^#]*)?(#.*)?$/

export function partirUrl(url: string | null | undefined): PartesDeUrl | null {
  if (typeof url !== 'string') return null
  const limpia = url.trim()
  // Un salto de línea o un tabulador en medio no es una URL que haya que seguir.
  if (!limpia || /[\s\u0000-\u001f]/.test(limpia)) return null

  const m = FORMA.exec(limpia)
  if (!m) return null

  const esquema = m[1].toLowerCase()
  const tieneAutoridad = m[2] !== undefined
  const autoridad = m[3] ?? ''
  const ruta = m[4] ?? ''
  const consulta = m[5] ?? ''

  if (!tieneAutoridad) return { esquema, host: '', puerto: '', ruta, consulta }

  // "https://orbita.site@otro.com/": lo que manda es lo que sigue al último
  // arroba. Una barra invertida en la autoridad la leen distinto los
  // navegadores y las librerías: no se adivina, se rechaza.
  if (autoridad.includes('\\')) return null
  const sinUsuario = autoridad.slice(autoridad.lastIndexOf('@') + 1)
  const corte = sinUsuario.lastIndexOf(':')
  const conPuerto = corte > -1 && /^\d*$/.test(sinUsuario.slice(corte + 1))
  const host = (conPuerto ? sinUsuario.slice(0, corte) : sinUsuario).toLowerCase()
  const puerto = conPuerto ? sinUsuario.slice(corte + 1) : ''

  if (!host || !/^[a-z0-9.-]+$/.test(host)) return null

  return { esquema, host, puerto, ruta: ruta || '/', consulta }
}

/** El origen (esquema + host + puerto) de una URL con autoridad, o null. */
export function origenDe(url: string): string | null {
  const p = partirUrl(url)
  if (!p || !p.host) return null
  return `${p.esquema}://${p.host}${p.puerto ? `:${p.puerto}` : ''}`
}

/** "/admin" cubre "/admin" y "/admin/lo-que-sea", pero no "/administracion". */
export function esRutaDe(ruta: string, base: string): boolean {
  return ruta === base || ruta.startsWith(`${base}/`)
}
