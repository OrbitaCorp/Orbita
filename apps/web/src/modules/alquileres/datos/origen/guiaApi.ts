// La guía de la unidad que reservó, con el token del enlace personal (el mismo
// de "Mi reserva"): GET /storefront/:slug/alquileres/guia/:token. Sin sesión.
// La API decide qué se ve y cuándo: el wifi y cómo entrar no viajan hasta que
// toca. Si algo falla devuelve null: la página de la reserva sigue igual.
import type { GuiaVisible } from '../../storefront/GuiaDelHuesped'

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1'

const texto = (v: unknown): string => (typeof v === 'string' ? v : '')
const textoONada = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)

/** Lo que contestó la API, cuidando que tenga la forma esperada. */
export function leerGuia(cuerpo: unknown): GuiaVisible | null {
  const g = (cuerpo as { guia?: unknown } | null)?.guia
  if (!g || typeof g !== 'object') return null
  const x = g as Record<string, unknown>
  return {
    llegada: texto(x.llegada), normas: texto(x.normas), contacto: texto(x.contacto), recomendaciones: texto(x.recomendaciones),
    wifi: textoONada(x.wifi), claveWifi: textoONada(x.claveWifi), acceso: textoONada(x.acceso),
    faltaPara: x.faltaPara === 'pago' || x.faltaPara === 'fecha' ? x.faltaPara : null,
  }
}

export async function guiaDeMiReserva(slug: string, token: string): Promise<GuiaVisible | null> {
  try {
    const res = await fetch(`${API_BASE}/storefront/${encodeURIComponent(slug)}/alquileres/guia/${encodeURIComponent(token)}`)
    return res.ok ? leerGuia(await res.json()) : null
  } catch {
    return null
  }
}
