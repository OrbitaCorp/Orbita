// Lo que cobra Meta por los mensajes de WhatsApp de un negocio en Argentina, y las cuentas de la tabla "cuánto gasto por
// mes" (CostoWhatsapp.tsx). Son precios de Meta, en dólares y por mensaje entregado: Órbita no los cobra ni los toca.
//
// Al cambiar la tarifa (Meta puede hacerlo cada trimestre: 1 de enero, abril, julio y octubre) se cambian los números y
// VIGENTE_DESDE juntos. Las reglas (qué es gratis y qué no) son las de developers.facebook.com/docs/whatsapp/pricing.
//
//   recordatorio  categoría "utility": el recordatorio y los de después del turno ("Gracias por venir"…).
//   promocion     categoría "marketing": invita a volver a comprar, como "Te toca volver" (whatsapp/plantillas.ts, API).
//   gratis        las respuestas a quien escribió primero (categoría "service"), por número y por mes. Un recordatorio lo
//                 empieza el negocio con una plantilla: nunca entra ahí.
export const PRECIOS_META = { recordatorio: 0.026, promocion: 0.0618, respuestasGratis: 1000 } as const

/** Desde cuándo rigen esos precios (AAAA-MM-DD). */
export const VIGENTE_DESDE = '2026-10-01'

/** Los recordatorios por mes de la tabla. */
export const EJEMPLOS_POR_MES = [100, 300, 500, 1000] as const

/** Lo que cuestan N mensajes, al centavo. */
export const costoDe = (mensajes: number, porMensaje: number = PRECIOS_META.recordatorio): number => Math.round(mensajes * porMensaje * 100) / 100

/** Cuántos turnos por día son, atendiendo de lunes a sábado (26 días por mes): para ubicarse en la tabla. */
export const porDia = (porMes: number): number => Math.round(porMes / 26)

/** "US$ 2,60", "US$ 13": con centavos solo si los hay. */
export function dolares(n: number): string {
  return `US$ ${n.toLocaleString('es-AR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`
}

/** El precio de un mensaje, con todos sus decimales: "US$ 0,026". */
export const precioPorMensaje = (n: number): string => `US$ ${String(n).replace('.', ',')}`

/** "1/10/2026" */
export function fechaCorta(iso: string): string {
  const [a, m, d] = iso.split('-').map(Number)
  return `${d}/${m}/${a}`
}

export interface FilaCosto { mensajes: string; porDia: string; costo: string }

export const filasDeCosto = (): FilaCosto[] =>
  EJEMPLOS_POR_MES.map(n => ({ mensajes: n.toLocaleString('es-AR', { useGrouping: 'always' } as Intl.NumberFormatOptions), porDia: `unos ${porDia(n)} por día`, costo: dolares(costoDe(n)) }))
