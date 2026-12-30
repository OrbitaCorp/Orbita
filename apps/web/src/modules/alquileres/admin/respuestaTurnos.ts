// La respuesta a "¿tenés lugar?" de lo que se alquila por hora o por turno,
// lista para pegar en WhatsApp (los *asteriscos* allá son negrita). La de los
// alojamientos está en respuesta.ts.
//
// Se lee de un vistazo en el chat: los horarios corridos van juntos ("11:00 a
// 17:00", no seis horas sueltas), cada lugar en su párrafo con lo que es, y
// termina con una pregunta, así quien la recibe sabe qué contestar.
import { DIAS_SEMANA, diaSemana, duracionTxt, fechaLarga, hhmm, type ISO } from '@/lib/reservas/fechas'
import { pesos } from '@/lib/reservas/precio'

export interface LibreDeTurno {
  nombre: string
  /** Qué es: "Fútbol 5 · techada". Quien pregunta no sabe cuál es la Cancha 2. */
  detalle?: string
  horas: { inicio: number; fin?: number; precio?: number }[]
  desde?: number
  /** De un turno fijo: las fechas que no se puede, "el sáb 21 nov y el sáb 5 dic". */
  menos?: string
}
interface Opciones {
  /** Si preguntaron por una hora en particular: va cada lugar con su precio. Si no, los horarios de cada uno. */
  hora?: number
  /** Cuánto dura un turno. Con esto los horarios seguidos se juntan; sin esto (salones) cada bloque va aparte. */
  duracion?: number
  proximo?: ISO | null
  enlace?: string | null
  /** Preguntaron por un turno fijo: el día en plural ("sábados"). */
  fijo?: string
}

/** Los turnos que se tocan o se pisan, en un solo tramo: 11, 12 y 13 de una hora son "11:00 a 14:00". */
export function tramos(horas: { inicio: number }[], duracion: number): { inicio: number; fin: number }[] {
  const out: { inicio: number; fin: number }[] = []
  for (const { inicio } of [...horas].sort((a, b) => a.inicio - b.inicio)) {
    const u = out[out.length - 1]
    if (u && inicio <= u.fin) u.fin = Math.max(u.fin, inicio + duracion)
    else out.push({ inicio, fin: inicio + duracion })
  }
  return out
}

/** "De 11:00 a 17:00, de 18:00 a 19:00 y de 20:00 a 24:00". */
const enFrase = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}` : l[0] ?? '').replace(/^./, c => c.toUpperCase())

export function respuestaDeTurnos(dia: ISO, hoy: ISO, libres: LibreDeTurno[], o: Opciones = {}): string {
  const { hora, duracion, fijo } = o
  const fecha = fechaLarga(dia).toLowerCase()
  const cuando = fijo ? `todos los ${fijo}` : dia === hoy ? `hoy ${fecha}` : `el ${fecha}`
  const aLas = hora === undefined ? '' : duracion ? ` de ${hhmm(hora)} a ${hhmm(hora + duracion)}` : ` a las ${hhmm(hora)}`
  if (!libres.length) return `¡Hola! Para ${cuando}${aLas} no nos queda lugar.${o.proximo ? `\n\nLo más cerca que tenemos es el *${fechaLarga(o.proximo).toLowerCase()}*. ¿Te sirve?` : ''}`

  // Si a todos les faltan las mismas fechas (un feriado, un torneo), se dice una sola vez.
  const mismas = libres.length > 1 && !!libres[0].menos && libres.every(l => l.menos === libres[0].menos) ? libres[0].menos : ''
  const cadaVez = fijo ? ` cada ${DIAS_SEMANA[diaSemana(dia)].toLowerCase()}` : ''
  const lugar = (l: LibreDeTurno) => {
    const titulo = `*${l.nombre}*${l.detalle ? ` (${l.detalle})` : ''}`
    if (hora !== undefined) {
      const precio = l.horas.find(h => h.inicio === hora)?.precio
      return [titulo, precio ? `${pesos(precio)}${cadaVez}` : '', l.menos && !mismas ? `No se puede ${l.menos}` : ''].filter(Boolean).join('\n')
    }
    const lista = duracion ? tramos(l.horas, duracion) : l.horas
    const precios = l.horas.flatMap(h => (h.precio ? [h.precio] : []))
    const desde = l.desde ?? (precios.length ? Math.min(...precios) : undefined)
    const parejo = l.desde === undefined && precios.every(p => p === precios[0])
    return [titulo, enFrase(lista.map(h => (h.fin !== undefined ? `de ${hhmm(h.inicio)} a ${hhmm(h.fin)}` : `a las ${hhmm(h.inicio)}`))), desde ? `${parejo ? '' : 'Desde '}${pesos(desde)}${duracion ? ' el turno' : ''}${cadaVez}` : ''].filter(Boolean).join('\n')
  }
  const cual = libres.length > 1
  const pregunta = hora !== undefined ? (cual ? '¿Cuál te reservo?' : '¿Te lo reservo?') : `¿${cual ? 'Cuál querés y a' : 'A'} qué hora?`
  return [
    `¡Hola! Sí, hay lugar *${cuando}${aLas}*:`,
    ...libres.map(lugar),
    [mismas ? `Menos ${mismas}, que no se puede.` : '', hora === undefined && duracion ? `Cada turno dura ${duracionTxt(duracion)}.` : '', pregunta].filter(Boolean).join('\n'),
    o.enlace && !fijo ? `También podés reservar acá:\n${o.enlace}` : '',
  ].filter(Boolean).join('\n\n')
}
