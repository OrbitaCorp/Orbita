// Los correos que manda Órbita en Turnos y se pueden apagar (Recordatorios y mensajes → Qué avisa Órbita).
// La API los aplica: apps/api/src/reservas/dominio/avisos-turnos.ts tiene la misma lista con los mismos valores de
// fábrica (lo cuida __tests__/avisos.test.ts). Se guardan en `datos.turnos.avisos` de la config.

export type AvisoTurnos =
  | 'clienteGracias' | 'clienteNoVino'
  | 'duenoTurnos' | 'duenoDia' | 'duenoSemana'
  | 'equipoTurnos' | 'equipoDia' | 'equipoPagos' | 'equipoSemana'
export type AvisosGuardados = Partial<Record<AvisoTurnos, boolean>>

export const AVISOS_DE_FABRICA: Record<AvisoTurnos, boolean> = {
  clienteGracias: true, clienteNoVino: false,
  duenoTurnos: true, duenoDia: true, duenoSemana: true,
  equipoTurnos: true, equipoDia: true, equipoPagos: true, equipoSemana: true,
}

interface Voz { turno: string; turnos: string; cliente: string; clientes: string }
export interface GrupoDeAvisos { id: 'cliente' | 'dueno' | 'equipo'; titulo: string; siempre?: string; avisos: { id: AvisoTurnos; titulo: string; ayuda: string }[] }

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Los avisos agrupados por quién los recibe. Sin equipo (una sola persona), ese grupo no va. */
export function gruposDeAvisos(voz: Voz, conEquipo: boolean): GrupoDeAvisos[] {
  return [
    {
      id: 'cliente', titulo: `A tus ${voz.clientes}`,
      siempre: 'Siempre les llega un correo cuando reservan, cuando confirmás, cuando cambia el horario, cuando se cancela y cuando pagan la seña con Mercado Pago.',
      avisos: [
        { id: 'clienteGracias', titulo: 'Gracias por venir', ayuda: `Al día siguiente, con el link para sacar otro ${voz.turno}.` },
        { id: 'clienteNoVino', titulo: 'Te esperábamos', ayuda: 'Al día siguiente, a quien marcaste como ausente.' },
      ],
    },
    {
      id: 'dueno', titulo: 'A vos',
      avisos: [
        { id: 'duenoTurnos', titulo: `Cada ${voz.turno} que entra`, ayuda: 'Cuando alguien reserva, cancela o cambia el horario por su cuenta, y cuando paga una seña.' },
        { id: 'duenoDia', titulo: `Los ${voz.turnos} de hoy`, ayuda: `A las 7 de la mañana, si hay ${voz.turnos}.` },
        { id: 'duenoSemana', titulo: 'Tu semana', ayuda: 'Los lunes: cuántos atendiste, cuánto facturaste, quiénes faltaron y cómo le fue a cada persona.' },
      ],
    },
    ...(conEquipo ? [{
      id: 'equipo' as const, titulo: 'A tu equipo',
      siempre: 'Le llega a cada persona que ya entró con su cuenta, y solo lo suyo.',
      avisos: [
        { id: 'equipoTurnos' as const, titulo: `${cap(voz.turnos)} en su agenda`, ayuda: 'Los que entran, se cancelan o cambian, también si los cargás vos.' },
        { id: 'equipoDia' as const, titulo: `Sus ${voz.turnos} de hoy`, ayuda: 'A las 7 de la mañana, si tiene.' },
        { id: 'equipoPagos' as const, titulo: 'Pagos y adelantos', ayuda: 'Cuando le registrás un pago o un adelanto en Ganancias.' },
        { id: 'equipoSemana' as const, titulo: 'Su semana', ayuda: 'Los lunes: cuántos atendió y, si puede ver sus ganancias, cuánto facturó.' },
      ],
    }] : []),
  ]
}

/** Lo guardado que sirve: lo que no es un sí o un no de esta lista queda afuera. */
export function leerAvisos(x: unknown): AvisosGuardados | undefined {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return undefined
  return Object.fromEntries(Object.entries(x).filter(([k, v]) => k in AVISOS_DE_FABRICA && typeof v === 'boolean')) as AvisosGuardados
}
