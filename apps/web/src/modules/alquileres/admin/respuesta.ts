// La respuesta a "¿tenés lugar?", lista para pegar en WhatsApp: qué hay libre
// esas noches, cuánto sale en total y dónde se reserva.
import { nochesEntre } from '@/lib/reservas/estadia'
import { rangoTxt, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'
import { cuenta, nochesTxt } from '../datos'

export interface Pregunta { entrada: ISO; salida: ISO; personas: number }

export function respuestaWhatsApp(q: Pregunta, o: { libres: { nombre: string; total: number }[]; senaPct?: number; enlace?: string | null; otra?: { nombre: string; entrada: ISO; salida: ISO } | null }): string {
  const fechas = `del ${rangoTxt(q.entrada, q.salida)} (${nochesTxt(nochesEntre(q.entrada, q.salida))}) para ${cuenta(q.personas, 'persona', 'personas')}`
  if (!o.libres.length) {
    return `¡Hola! ${fechas.charAt(0).toUpperCase()}${fechas.slice(1)} no nos queda lugar.` + (o.otra ? ` Si podés mover la fecha, ${o.otra.nombre} está libre del ${rangoTxt(o.otra.entrada, o.otra.salida)}.` : '')
  }
  return [
    `¡Hola! Sí, tenemos lugar ${fechas}:`,
    '',
    ...o.libres.map(l => `• ${l.nombre}: ${pesos(l.total)} en total`),
    '',
    [o.senaPct ? `Se reserva con una seña del ${o.senaPct}%.` : '', o.enlace ? `Fotos y reserva: ${o.enlace}` : ''].filter(Boolean).join('\n'),
  ].join('\n').trim()
}
