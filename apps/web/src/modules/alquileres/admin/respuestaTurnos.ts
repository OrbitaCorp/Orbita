// La respuesta a "¿tenés lugar?" de lo que se alquila por hora o por turno,
// lista para pegar en WhatsApp. La de los alojamientos está en respuesta.ts.
import { fechaLarga, hhmm, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'

export interface LibreDeTurno { nombre: string; horas: { inicio: number; fin?: number; precio?: number }[]; desde?: number; /** De un turno fijo: las fechas que no se puede, "menos el sáb 5/12". */ menos?: string }

/** `hora`: si preguntaron por una en particular, va cada lugar con su precio. Si no, los horarios de cada uno. */
export function respuestaDeTurnos(dia: ISO, hoy: ISO, libres: LibreDeTurno[], o: { hora?: number; proximo?: ISO | null; enlace?: string | null; /** Preguntaron por un turno fijo: el día en plural ("sábados"). */ fijo?: string } = {}): string {
  const cuando = `${o.fijo ? `todos los ${o.fijo}` : dia === hoy ? 'hoy' : `el ${fechaLarga(dia).toLowerCase()}`}${o.hora !== undefined ? ` a las ${hhmm(o.hora)}` : ''}`
  if (!libres.length) return `¡Hola! Para ${cuando} no nos queda lugar.${o.proximo ? ` Lo más cercano que tenemos es el ${fechaLarga(o.proximo).toLowerCase()}.` : ''}`
  const linea = (l: LibreDeTurno) => {
    if (o.hora !== undefined) { const p = l.horas.find(h => h.inicio === o.hora)?.precio; return `• ${l.nombre}${p ? `: ${pesos(p)}${o.fijo ? ' cada vez' : ''}` : ''}${l.menos ? ` (${l.menos})` : ''}` }
    const horas = l.horas.map(h => (h.fin !== undefined ? `${hhmm(h.inicio)} a ${hhmm(h.fin)}` : hhmm(h.inicio))).join(', ')
    return `• ${l.nombre}: ${horas}${l.desde ? ` (desde ${pesos(l.desde)})` : ''}`
  }
  return [`¡Hola! Sí, tenemos lugar ${cuando}:`, '', ...libres.map(linea), ...(o.enlace ? ['', `Reservá acá: ${o.enlace}`] : [])].join('\n')
}
