// Cuenta los toques en Llamar y WhatsApp del sitio de Traslados. Un solo oyente por página: cualquier botón que abra el
// teléfono o un chat con el negocio cuenta, también los que se agreguen después.
import { useEffect } from 'react'
import { EVENTO_CAMBIO, estadisticasPermitidas } from '@/lib/cookies/consentimiento'
import { avisarConversion, configurarGoogleAds, type ConversionGoogle } from '@/lib/analytics/googleAds'
import { esPreview } from '@/lib/storefront/previewBridge'
import { registrarContacto, type CanalContacto } from '@/lib/storefront/api'

const EVENTO_CONTACTO = 'orbita:contacto'
const DE_ANUNCIO = 'orbita_anuncio'

/** El botón que abre ese enlace, o null si no es para contactar al negocio (compartir por WhatsApp no lo es). */
export function canalDe(href: string | null | undefined): CanalContacto | null {
  if (!href) return null
  if (/^tel:\+?\d/i.test(href)) return 'llamar'
  return /^https:\/\/wa\.me\/\d/i.test(href) ? 'whatsapp' : null
}

/** Google le agrega uno de estos a la dirección cuando la persona viene de un anuncio. */
export const vieneDeAnuncio = (busqueda: string) => {
  const p = new URLSearchParams(busqueda)
  return ['gclid', 'gbraid', 'wbraid'].some((k) => !!p.get(k))
}

function leer(clave: string): boolean {
  try { return !!sessionStorage.getItem(clave) } catch { return false }
}
function anotar(clave: string): void {
  try { sessionStorage.setItem(clave, '1') } catch { /* sin sessionStorage: se cuenta igual */ }
}

function contar(slug: string, canal: CanalContacto, lugar: string): void {
  try {
    avisarConversion()
    if (!estadisticasPermitidas()) return
    // Una vez por visita, botón y lugar: tocar tres veces seguidas es una sola persona.
    const clave = `orbita_ct_${slug}_${canal}_${lugar}`
    if (leer(clave)) return
    anotar(clave)
    registrarContacto(slug, { canal, lugar, deAnuncio: vieneDeAnuncio(window.location.search) || leer(DE_ANUNCIO) })
  } catch {
    // Contar no puede romper el botón.
  }
}

/** Para lo que abre WhatsApp sin ser un enlace (los formularios de cotización). */
export function avisarContacto(canal: CanalContacto, lugar?: string): void {
  window.dispatchEvent(new CustomEvent(EVENTO_CONTACTO, { detail: { canal, lugar } }))
}

/**
 * Lo llama cada página real del sitio; la muestra y la vista previa del panel no, así que ahí no se cuenta nada.
 * `lugar`: «inicio», «blog» o el id del destino. Un botón dentro de un elemento con `data-destino` cuenta para ese destino.
 */
export function useMedirContactos({ slug, lugar, google, apagado = false }: { slug: string; lugar: string | null; google?: ConversionGoogle | null; apagado?: boolean }) {
  const { conversionId, label } = google ?? {}
  useEffect(() => {
    if (!slug || !lugar || apagado || esPreview()) return
    configurarGoogleAds(conversionId && label ? { conversionId, label } : null)
    const recordarAnuncio = () => { if (estadisticasPermitidas() && vieneDeAnuncio(window.location.search)) anotar(DE_ANUNCIO) }
    const alTocar = (e: MouseEvent) => {
      const enlace = e.target instanceof Element ? e.target.closest('a[href]') : null
      const canal = canalDe(enlace?.getAttribute('href'))
      if (canal) contar(slug, canal, enlace!.closest('[data-destino]')?.getAttribute('data-destino') || lugar)
    }
    const alAvisar = (e: Event) => {
      const { canal, lugar: otro } = (e as CustomEvent<{ canal: CanalContacto; lugar?: string }>).detail
      contar(slug, canal, otro || lugar)
    }
    recordarAnuncio()
    // En captura: las tarjetas frenan el toque para no abrir el destino, y así igual se cuenta.
    document.addEventListener('click', alTocar, true)
    window.addEventListener(EVENTO_CONTACTO, alAvisar)
    window.addEventListener(EVENTO_CAMBIO, recordarAnuncio)
    return () => {
      document.removeEventListener('click', alTocar, true)
      window.removeEventListener(EVENTO_CONTACTO, alAvisar)
      window.removeEventListener(EVENTO_CAMBIO, recordarAnuncio)
    }
  }, [slug, lugar, conversionId, label, apagado])
}

/** La comparación con los 30 días anteriores, en palabras. null si antes no había nada con qué comparar. */
export function compararContactos(ahora: number, antes: number): string | null {
  if (antes === 0) return null
  if (ahora === antes) return 'Igual que en los 30 días anteriores'
  return `${Math.abs(ahora - antes).toLocaleString('es-AR')} ${ahora > antes ? 'más' : 'menos'} que en los 30 días anteriores`
}
