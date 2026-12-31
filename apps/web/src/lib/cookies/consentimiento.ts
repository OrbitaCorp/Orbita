// Preferencias de cookies del visitante (banner de cookies de las tiendas y de
// orbita.site). Viven en el localStorage de cada sitio: cada tienda (subdominio
// o dominio propio) pregunta por su cuenta, como cualquier sitio distinto.
//
// Hay dos categorías:
//   - Necesarias: la sesión de quien inició sesión, el carrito, el tema y otras
//     preferencias del navegador. Siempre activas, no se pueden apagar.
//   - Estadísticas: el contador de visitas de la tienda (una marca en la
//     pestaña y un registro anónimo en el servidor: tienda, dominio, ruta y
//     hora; sin IP ni identificador). Solo en las tiendas.
//   - Publicidad: el píxel de Meta de orbita.site (lib/analytics/metaPixel.ts),
//     que mide qué trae cada anuncio, y el píxel propio de una tienda con Avanzado
//     (lib/analytics/pixelTienda.ts), y la conversión de Google Ads de un sitio de
//     Traslados (lib/analytics/googleAds.ts). El de Órbita nunca corre en las tiendas.
//     Se guarda aparte (`publicidad`) para no volver a preguntarle a todos los
//     visitantes de todas las tiendas: un consentimiento viejo sin el campo
//     sigue valiendo para las tiendas, y orbita.site vuelve a mostrar el aviso.
//
// Mientras el visitante no eligió, las dos están activas; si elige "Solo
// necesarias", esa visita y las siguientes de ese navegador ya no se cuentan.
//
// Subir VERSION cuando cambie qué se usa o para qué: obliga a volver a preguntar.

const CLAVE = 'orbita-cookies'
const VERSION = 1

export const EVENTO_CAMBIO = 'orbita:cookies-cambio'
export const EVENTO_ABRIR = 'orbita:cookies-abrir'

export type Consentimiento = { estadisticas: boolean; publicidad?: boolean; version: number; fecha: string }

export function leerConsentimiento(): Consentimiento | null {
  try {
    const crudo = localStorage.getItem(CLAVE)
    if (!crudo) return null
    const c = JSON.parse(crudo) as Partial<Consentimiento>
    if (c.version !== VERSION || typeof c.estadisticas !== 'boolean') return null
    const publicidad = typeof c.publicidad === 'boolean' ? { publicidad: c.publicidad } : {}
    return { estadisticas: c.estadisticas, ...publicidad, version: VERSION, fecha: c.fecha ?? '' }
  } catch {
    return null
  }
}

/**
 * `publicidad` solo lo pasa el aviso de orbita.site; si no viene, se conserva
 * lo que ya había elegido (el aviso de una tienda no lo pregunta).
 */
export function guardarConsentimiento(estadisticas: boolean, publicidad?: boolean): Consentimiento {
  const previa = publicidad === undefined ? leerConsentimiento()?.publicidad : publicidad
  const c: Consentimiento = {
    estadisticas,
    ...(previa === undefined ? {} : { publicidad: previa }),
    version: VERSION,
    fecha: new Date().toISOString(),
  }
  try {
    localStorage.setItem(CLAVE, JSON.stringify(c))
  } catch {
    // Sin almacenamiento (modo privado estricto): vale para esta pestaña, no se recuerda.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENTO_CAMBIO, { detail: c }))
  return c
}

/** ¿Se puede contar la visita? Sí, salvo que haya elegido "Solo necesarias". */
export function estadisticasPermitidas(): boolean {
  return leerConsentimiento()?.estadisticas ?? true
}

/** ¿Puede correr el píxel de Meta (el de orbita.site o el de la tienda)? Sí, salvo que haya elegido "Solo necesarias". */
export function publicidadPermitida(): boolean {
  return leerConsentimiento()?.publicidad ?? true
}

/** Vuelve a mostrar el banner (enlace "Preferencias de cookies" del pie). */
export function abrirPreferenciasDeCookies(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_ABRIR))
}
