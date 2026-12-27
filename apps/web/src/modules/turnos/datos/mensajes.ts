// Los mensajes por WhatsApp que el negocio le manda a un cliente desde su
// turno (tarea del 07/12): una plantilla por estado del turno, que el dueño
// edita en Recordatorios y mensajes y que se guarda en la config (datos.turnos,
// solo el panel). Desde el turno, el panel arma el texto con los datos de esa
// reserva y abre WhatsApp con el número del cliente.
//
// Así no salen solos: los manda el dueño con un toque, no pasan por Meta y
// andan con cualquier WhatsApp. Con WhatsApp Business conectado, los de
// después del turno (completado, ausente, cancelado) también pueden salir
// solos: el dueño manda el texto a revisión de Meta y lo prende
// (apps/api/src/whatsapp/mensajes-turnos.ts). Los de antes los cubre el
// recordatorio automático.
import type { EstadoTurno } from './index'

export type Plantilla = 'pendiente' | 'confirmado' | 'completado' | 'ausente' | 'cancelado'
export type Plantillas = Record<Plantilla, string>

export const PLANTILLAS: { id: Plantilla; titulo: string; ayuda: string }[] = [
  { id: 'pendiente', titulo: 'Pedir que confirme', ayuda: 'Para un turno sin confirmar.' },
  { id: 'confirmado', titulo: 'Recordatorio', ayuda: 'Para un turno confirmado: el que más ausencias evita.' },
  { id: 'completado', titulo: 'Gracias por venir', ayuda: 'Después del turno, con el link para reservar el próximo.' },
  { id: 'ausente', titulo: 'No vino', ayuda: 'Para ofrecerle otro horario.' },
  { id: 'cancelado', titulo: 'Turno cancelado', ayuda: 'Con el link para reservar otro.' },
]

/** Lo que se reemplaza en cada mensaje con los datos del turno. */
export const VARIABLES = ['nombre', 'servicio', 'cuando', 'negocio', 'link'] as const
export type Variable = typeof VARIABLES[number]

/** Los textos de fábrica. Todos los rubros de Turnos le dicen "turno" (vozDe): el texto va con su artículo. */
export function plantillasDeFabrica(): Plantillas {
  return {
    pendiente: `¡Hola {nombre}! Te escribimos de {negocio}. Tenés un turno de {servicio} {cuando}. ¿Nos confirmás que venís?`,
    confirmado: `¡Hola {nombre}! Te recordamos tu turno de {servicio} {cuando} en {negocio}. Si no podés venir, avisanos así le damos el lugar a otra persona.`,
    completado: `¡Hola {nombre}! Gracias por venir a {negocio}. Cuando quieras tu próximo turno, lo reservás acá: {link}`,
    ausente: `¡Hola {nombre}! Te esperábamos {cuando} para tu turno de {servicio}. ¿Querés que te busquemos otro horario?`,
    cancelado: `¡Hola {nombre}! Tu turno de {servicio} de {cuando} quedó cancelado. Si querés otro horario, lo reservás acá: {link}`,
  }
}

/** Los textos con los que abre la pantalla: los de fábrica, y encima los que guardó el dueño. */
export const textosAlAbrir = (guardados: Partial<Plantillas>): Plantillas => ({ ...plantillasDeFabrica(), ...guardados })

/** Qué plantilla corresponde a un turno: uno en curso usa la del confirmado. */
export const plantillaDe = (e: EstadoTurno): Plantilla => (e === 'en-curso' ? 'confirmado' : e)

/** El texto con cada {variable} reemplazada. Una que no se conoce queda como está. */
export const armarMensaje = (texto: string, valores: Partial<Record<Variable, string>>) =>
  texto.replace(/\{([a-z]+)\}/g, (todo, v: string) => valores[v as Variable] ?? todo)

/** Lo que el dueño guardó, validado: solo las plantillas que existen, con texto y hasta 600 caracteres. */
export function leerPlantillas(x: unknown): Partial<Plantillas> | undefined {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return undefined
  const out: Partial<Plantillas> = {}
  for (const { id } of PLANTILLAS) {
    const v = (x as Record<string, unknown>)[id]
    if (typeof v === 'string' && v.trim() && v.length <= 600) out[id] = v
  }
  return Object.keys(out).length ? out : undefined
}

/**
 * El número para WhatsApp (wa.me) de un teléfono de Argentina como lo carga
 * la gente: "11 5555-0101", "0376 154 123456" no, "+54 9 11 5555 0101".
 * Un celular va como 549 + código de área + número (10 cifras). Si no se
 * puede saber cuál es (le falta el código de área, trae el 15 en el medio, es
 * de otro país), null: es mejor que el dueño elija el contacto en WhatsApp a
 * escribirle a un número equivocado.
 */
export function numeroWhatsApp(telefono?: string | null): string | null {
  const d = (telefono ?? '').replace(/\D/g, '')
  if (d.length === 13 && d.startsWith('549')) return d
  if (d.length === 12 && d.startsWith('54') && d[2] !== '9') return `549${d.slice(2)}`
  const local = d.startsWith('0') ? d.slice(1) : d
  if (local.length === 10 && !local.startsWith('54')) return `549${local}`
  return null
}

/** El link que abre WhatsApp con el mensaje: al número del cliente o, si no se puede leer, para elegir el contacto. */
export function enlaceWhatsApp(telefono: string | null | undefined, texto: string): string {
  const numero = numeroWhatsApp(telefono)
  return `https://wa.me/${numero ?? ''}?text=${encodeURIComponent(texto)}`
}
