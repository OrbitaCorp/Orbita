// Lo que necesita la pantalla de Google Ads del panel: plata y los límites de los textos (los mismos de apps/api/src/google-ads/anuncio.ts).
/** En false no se ofrece en el menú ni en los planes: falta que Google habilite a Órbita (apps/api/DEPLOYMENT.md § Google Ads). */
export const GOOGLE_ADS_ABIERTO: boolean = false

/** Google exige mostrársela a los anunciantes: qué esperar cuando otra empresa te ayuda con tus anuncios. */
export const GUIA_DE_GOOGLE = 'https://support.google.com/adspolicy/answer/9457109?hl=es-419'

export const MAX_TITULO = 30
export const MAX_DESCRIPCION = 90
/** Los que se ven juntos en el anuncio. Google los va probando y se queda con los que más funcionan. */
export const TITULOS = { min: 3, max: 15 }
export const DESCRIPCIONES = { min: 2, max: 4 }
export const PALABRAS = { max: 20 }
/** «Toda Argentina» en Google Ads. */
export const ARGENTINA = { id: '2032', nombre: 'Toda Argentina' }

export function plata(monto: number, moneda: string): string {
  try {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: moneda, maximumFractionDigits: Number.isInteger(monto) || monto >= 100 ? 0 : 2 }).format(monto)
  } catch {
    return `${moneda} ${Math.round(monto).toLocaleString('es-AR')}`
  }
}

/** Google puede pasarse un día, pero en el mes no cobra más que esto. */
export const topeDelMes = (porDia: number) => Math.round(porDia * 30.4)

/** «5.000», «5000» y «$ 5.000,50» son lo que parecen en Argentina. null = no es un monto. */
export function leerMonto(texto: string): number | null {
  const limpio = texto.replace(/[$\s]/g, '')
  const n = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(limpio) || limpio.includes(',') ? limpio.replace(/\./g, '').replace(',', '.') : limpio
  return /^\d+(\.\d{1,2})?$/.test(n) && Number(n) >= 1 ? Number(n) : null
}
