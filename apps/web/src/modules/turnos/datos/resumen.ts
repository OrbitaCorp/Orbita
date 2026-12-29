// Los indicadores del Resumen: hoy, la semana y la ocupación, por agenda. En un
// negocio real salen de la API (GET /reservas/resumen); en la demo, de los
// mismos turnos que muestra la agenda. La cuenta es la misma en los dos casos:
//
//   turnos     todos menos los cancelados (los vencidos no son turnos)
//   ausentes   los que no vinieron
//   ingresos   lo que valen los turnos, sin las ausencias: "si vienen todos"
//   minutos    el tiempo tomado (una ausencia también ocupó su lugar)
//   abiertos   el tiempo de atención, sin feriados, vacaciones ni bloqueos
//
// Van separados por agenda y se suman al mostrarlos: quien entra con un rol que
// solo ve lo suyo ve los números de su agenda.
import type { Estado, Resumen } from '@/lib/reservasApi/tipos'
import { minutosAbiertos, type Tramo } from '@/modules/turnos/horario'
import { lunesDe, type TurnoAgenda } from './agenda'

export interface Indicadores { turnos: number; ausentes: number; ingresos: number; minutos: number; abiertos: number }
/** Los indicadores de cada agenda (la clave es el id del recurso). */
export type PorAgenda = Record<string, Indicadores>
export type Periodo = 'hoy' | 'mismoDiaPasado' | 'semana' | 'semanaPasada'
export type Resumenes = Record<Periodo, PorAgenda>

const EN_CERO: Indicadores = { turnos: 0, ausentes: 0, ingresos: 0, minutos: 0, abiertos: 0 }
/** Sumar plata con centavos deja restos (0,1 + 0,2): se redondea al centavo, como la API. */
const alCentavo = (i: Indicadores): Indicadores => ({ ...i, ingresos: Math.round(i.ingresos * 100) / 100 })
const PERIODOS: readonly Periodo[] = ['hoy', 'mismoDiaPasado', 'semana', 'semanaPasada']

/** Cada período en días contados desde hoy, los dos incluidos. La semana va de lunes a domingo. */
export function diasDe(p: Periodo): [number, number] {
  const lunes = lunesDe(0)
  switch (p) {
    case 'hoy': return [0, 0]
    case 'mismoDiaPasado': return [-7, -7]
    case 'semana': return [lunes, lunes + 6]
    case 'semanaPasada': return [lunes - 7, lunes - 1]
  }
}

/** Los indicadores que ya calculó la API. */
export function indicadoresDeApi(r: Resumen): PorAgenda {
  // La web sale unos minutos antes que la API: una anterior no manda lo de cada agenda.
  if (!r.porRecurso) throw new Error('Los indicadores se están actualizando. Probá de nuevo en unos minutos.')
  const out: PorAgenda = {}
  for (const { recursoId, minutosAbiertos: abiertos, porEstado } of r.porRecurso) {
    const i: Indicadores = { ...EN_CERO, abiertos: abiertos ?? 0 }
    for (const [estado, e] of Object.entries(porEstado) as [Estado, { cantidad: number; minutos: number; precio: number }][]) {
      if (estado === 'CANCELADA' || estado === 'VENCIDA') continue
      i.turnos += e.cantidad
      i.minutos += e.minutos
      if (estado === 'AUSENTE') i.ausentes += e.cantidad
      else i.ingresos += e.precio
    }
    out[recursoId] = alCentavo(i)
  }
  return out
}

/** La agenda de la que salen los indicadores en la demo, y contra la que se comparan los de la API. */
export interface AgendaLocal {
  agendas: string[]
  turnosDelDia: (dia: number) => TurnoAgenda[]
  jornada: (recursoId: string, dia: number) => Tramo[]
}

/** Los mismos indicadores, calculados con los turnos que muestra la agenda. */
export function indicadoresDeAgenda({ agendas, turnosDelDia, jornada }: AgendaLocal, [desde, hasta]: [number, number]): PorAgenda {
  const out: PorAgenda = Object.fromEntries(agendas.map(id => [id, { ...EN_CERO }]))
  for (let dia = desde; dia <= hasta; dia++) {
    for (const id of agendas) out[id].abiertos += minutosAbiertos(jornada(id, dia))
    for (const t of turnosDelDia(dia)) {
      const i = out[t.recursoId]
      if (!i || t.estado === 'cancelado') continue
      i.turnos++
      i.minutos += t.duracion
      if (t.estado === 'ausente') i.ausentes++
      else i.ingresos += t.precio
    }
  }
  return Object.fromEntries(Object.entries(out).map(([id, i]) => [id, alCentavo(i)]))
}

/** Los cuatro períodos de la demo, de una. */
export const resumenesDeAgenda = (agenda: AgendaLocal) =>
  Object.fromEntries(PERIODOS.map(p => [p, indicadoresDeAgenda(agenda, diasDe(p))])) as Resumenes

/** Los cuatro períodos de la API. Si uno falla, fallan todos: media pantalla con números y media sin ellos confunde. */
export async function pedirResumenes(pedir: (desde: number, hasta: number) => Promise<PorAgenda>): Promise<Resumenes> {
  const todos = await Promise.all(PERIODOS.map(async p => [p, await pedir(...diasDe(p))] as const))
  return Object.fromEntries(todos) as Resumenes
}

/** Los indicadores de varias agendas juntas. Una que no figura cuenta como cero. */
export function sumar(porAgenda: PorAgenda, agendas: string[]): Indicadores {
  const total = { ...EN_CERO }
  for (const id of agendas) {
    const i = porAgenda[id]
    if (!i) continue
    for (const k of Object.keys(total) as (keyof Indicadores)[]) total[k] += i[k]
  }
  return alCentavo(total)
}

/** Qué parte del tiempo de atención está tomada (0 a 1). Sin tiempo de atención, 0. */
export const ocupacion = (i: Indicadores) => (i.abiertos > 0 ? Math.min(1, i.minutos / i.abiertos) : 0)

/**
 * Si los turnos que tiene el panel son los que contó la API, hoy y en la
 * semana. Si no (entró una reserva desde el sitio, alguien cambió algo desde
 * otra computadora), el panel vuelve a traer la agenda. El tiempo abierto no
 * se compara: no depende de los turnos.
 */
export const mismosTurnos = (api: Resumenes, agenda: AgendaLocal): boolean =>
  (['hoy', 'semana'] as const).every(p => mismosEntre(api[p], agenda, diasDe(p)))

/** Lo mismo, para los días que se le pidan (la Agenda abierta mira todo lo que viene). */
export function mismosEntre(api: PorAgenda, agenda: AgendaLocal, dias: [number, number]): boolean {
  const local = indicadoresDeAgenda(agenda, dias)
  return agenda.agendas.every(id => {
    const a = api[id] ?? EN_CERO
    const b = local[id]
    return a.turnos === b.turnos && a.ausentes === b.ausentes && a.minutos === b.minutos && a.ingresos === b.ingresos
  })
}

// ─── Ganancias ───────────────────────────────────────────────────────────────
//
// Con la API, lo que se atendió y lo que se cobró en el período también sale de /reservas/resumen:
//
//   atendidos  los turnos COMPLETADA
//   facturado  lo que valen esos turnos
//   cobrado    lo que se registró como pagado en los turnos del período (señas y pagos), en
//              cualquier estado: la seña de una ausencia o de una cancelación también entró.
//              La API no devuelve plata: lo registrado no baja.

export interface Cobros { atendidos: number; facturado: number; cobrado: number }
export type CobrosPorAgenda = Record<string, Cobros>

const SIN_COBROS: Cobros = { atendidos: 0, facturado: 0, cobrado: 0 }
const centavos = (n: number) => Math.round(n * 100) / 100

/** Lo atendido y lo cobrado de cada agenda, de lo que mandó la API. */
export function cobrosDeApi(r: Resumen): CobrosPorAgenda {
  if (!r.porRecurso) throw new Error('Los indicadores se están actualizando. Probá de nuevo en unos minutos.')
  const out: CobrosPorAgenda = {}
  for (const { recursoId, porEstado } of r.porRecurso) {
    const c = { ...SIN_COBROS }
    for (const [estado, e] of Object.entries(porEstado) as [Estado, { cantidad: number; precio: number; pagado: number }][]) {
      c.cobrado += e.pagado
      if (estado === 'COMPLETADA') { c.atendidos += e.cantidad; c.facturado += e.precio }
    }
    out[recursoId] = { ...c, facturado: centavos(c.facturado), cobrado: centavos(c.cobrado) }
  }
  return out
}

/** Lo de todas las agendas juntas. */
export function sumarCobros(porAgenda: CobrosPorAgenda): Cobros {
  const t = { ...SIN_COBROS }
  for (const c of Object.values(porAgenda)) { t.atendidos += c.atendidos; t.facturado += c.facturado; t.cobrado += c.cobrado }
  return { ...t, facturado: centavos(t.facturado), cobrado: centavos(t.cobrado) }
}
