// Lo que el celular de la persona se acuerda entre una visita y otra al QR del mostrador: quién es (la sesión firmada
// que da la API) y los pedidos que dejó esperando, por si cierra la página antes de que le contesten. Queda en su
// navegador y por negocio. Sin almacenamiento (modo privado) anda igual, solo que hay que volver a decir quién es.

export interface Memoria {
  sesion?: string
  /** El token de cada pedido en curso. */
  entrar?: string
  canje?: string
  llegada?: string
  membresia?: string
}

const CLAVES = ['sesion', 'entrar', 'canje', 'llegada', 'membresia'] as const
const clave = (slug: string) => `orbita:mostrador:${slug}`

export function leerMemoria(slug: string): Memoria {
  try {
    const x: unknown = JSON.parse(window.localStorage.getItem(clave(slug)) ?? '{}')
    if (!x || typeof x !== 'object') return {}
    const m: Memoria = {}
    for (const k of CLAVES) {
      const v = (x as Record<string, unknown>)[k]
      if (typeof v === 'string' && v) m[k] = v
    }
    return m
  } catch {
    return {}
  }
}

export function guardarMemoria(slug: string, m: Memoria): void {
  try {
    window.localStorage.setItem(clave(slug), JSON.stringify(m))
  } catch { /* sin lugar o en modo privado: se sigue sin memoria */ }
}
