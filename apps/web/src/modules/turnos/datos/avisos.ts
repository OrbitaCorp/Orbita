// Los correos que manda Órbita en Turnos y se pueden apagar (Recordatorios y mensajes).
// La API los aplica: apps/api/src/reservas/dominio/avisos-turnos.ts tiene la misma lista con los mismos valores de
// fábrica (lo cuida __tests__/avisos.test.ts). Se guardan en `datos.turnos.avisos` de la config.

export type AvisoTurnos =
  | 'clienteGracias' | 'clienteNoVino'
  | 'duenoTurnos' | 'duenoConfirmados' | 'duenoDia' | 'duenoSemana'
  | 'equipoTurnos' | 'equipoDia' | 'equipoPagos' | 'equipoSemana'
export type AvisosGuardados = Partial<Record<AvisoTurnos, boolean>>

export const AVISOS_DE_FABRICA: Record<AvisoTurnos, boolean> = {
  clienteGracias: true, clienteNoVino: false,
  duenoTurnos: true, duenoConfirmados: true, duenoDia: true, duenoSemana: true,
  equipoTurnos: true, equipoDia: true, equipoPagos: true, equipoSemana: true,
}

interface Voz { turno: string; turnos: string; cliente: string; clientes: string }
export interface GrupoDeAvisos { id: 'cliente' | 'dueno' | 'equipo'; titulo: string; siempre?: string; avisos: { id: AvisoTurnos; titulo: string; ayuda: string }[] }

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Los avisos agrupados por quién los recibe. Sin equipo (una sola persona), ese grupo no va. */
export function gruposDeAvisos(voz: Voz, conEquipo: boolean): GrupoDeAvisos[] {
  return [
    {
      id: 'cliente', titulo: `Correos a tus ${voz.clientes}`,
      siempre: 'Los de la reserva salen siempre: confirmación, cambio de horario, cancelación y seña. También si nadie lo confirmó y falta poco.',
      avisos: [
        { id: 'clienteGracias', titulo: 'Gracias por venir, al otro día', ayuda: `Al día siguiente, con el link para sacar otro ${voz.turno}.` },
        { id: 'clienteNoVino', titulo: 'Te esperábamos, si faltó', ayuda: 'Al día siguiente, a quien marcaste como ausente.' },
      ],
    },
    {
      id: 'dueno', titulo: 'Te avisamos a vos, por correo',
      avisos: [
        { id: 'duenoTurnos', titulo: 'Por confirmar, cancelados y cambiados', ayuda: `Lo que necesita que hagas algo. Si un ${voz.turno} sigue sin confirmar, te lo recordamos.` },
        { id: 'duenoConfirmados', titulo: `${cap(voz.turnos)} ya confirmados`, ayuda: 'Los que entran confirmados y las señas que te pagan.' },
        { id: 'duenoDia', titulo: `Los ${voz.turnos} de hoy, a las 7`, ayuda: `A las 7 de la mañana, si hay ${voz.turnos}.` },
        { id: 'duenoSemana', titulo: 'Tu semana, los lunes', ayuda: 'Los lunes, el resumen de la semana anterior.' },
      ],
    },
    ...(conEquipo ? [{
      id: 'equipo' as const, titulo: 'Y a tu equipo',
      siempre: 'A cada uno, solo lo suyo.',
      avisos: [
        { id: 'equipoTurnos' as const, titulo: `${cap(voz.turnos)} en su agenda`, ayuda: 'Los que entran, se cancelan o cambian.' },
        { id: 'equipoDia' as const, titulo: `Sus ${voz.turnos} de hoy, a las 7`, ayuda: 'A las 7 de la mañana, si tiene.' },
        { id: 'equipoPagos' as const, titulo: 'Pagos y adelantos', ayuda: 'Cuando le registrás un pago o un adelanto en Ganancias.' },
        { id: 'equipoSemana' as const, titulo: 'Su semana, los lunes', ayuda: 'Los lunes, el resumen de la semana anterior.' },
      ],
    }] : []),
  ]
}

/** Lo guardado que sirve: lo que no es un sí o un no de esta lista queda afuera. */
export function leerAvisos(x: unknown): AvisosGuardados | undefined {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return undefined
  const a = Object.fromEntries(Object.entries(x).filter(([k, v]) => k in AVISOS_DE_FABRICA && typeof v === 'boolean')) as AvisosGuardados
  // Hasta el 29/12 los dos del dueño eran uno solo: quien ya lo había apagado sigue sin recibir los confirmados (igual en la API).
  if (a.duenoTurnos === false) a.duenoConfirmados ??= false
  return a
}

/** Lo que se guarda al tocar uno. Los dos del dueño van siempre escritos: apagar uno no apaga el otro. */
export function conAviso(avisos: AvisosGuardados, id: AvisoTurnos, on: boolean): AvisosGuardados {
  const { duenoTurnos = true, duenoConfirmados = true } = avisos
  return { ...avisos, duenoTurnos, duenoConfirmados, [id]: on }
}
