// Dónde cae un turno que se arrastra en la agenda y qué horario se toca al
// apretar un hueco. Sin pantalla: lo que se ve lo arma admin/Agenda.tsx y los
// dedos y el mouse los sigue admin/useArrastre.ts.
//
// Las reglas son las de "Mover" en el detalle del turno (horariosLibres): solo
// donde entra entero, dentro de lo que atiende esa agenda, sin pisar a otro y
// sin ir para atrás en el tiempo. La API las vuelve a revisar al guardar.
import { horariosLibres, SLOT, type TurnoAgenda } from './agenda'
import type { Tramo } from '../horario'

/** Adónde iría el turno si se lo suelta. `libre: false` = ahí no entra. */
export interface Destino { dia: number; recursoId: string; inicio: number; libre: boolean }

/** Lo que hace falta saber de un día para ver si el turno entra. */
export interface DiaDestino { dia: number; recursoId: string; turnos: TurnoAgenda[]; tramos: Tramo[] }

/** Un turno que ya terminó (atendido, ausente o cancelado) no se mueve: lo mismo que en su detalle. */
export const sePuedeMover = (t: TurnoAgenda) => t.estado !== 'cancelado' && t.estado !== 'completado' && t.estado !== 'ausente'

export const mismoLugar = (t: TurnoAgenda, d: Destino) => d.dia === (t.dia ?? 0) && d.recursoId === t.recursoId && d.inicio === t.inicio

const elMasCerca = (libres: number[], minuto: number) =>
  libres.reduce<number | null>((mejor, m) => (mejor === null || Math.abs(m - minuto) < Math.abs(mejor - minuto) ? m : mejor), null)

/** En la grilla: el horario libre que está bajo la mano (a no más de un cuarto de hora). */
export function dondeCae(t: TurnoAgenda, { dia, recursoId, turnos, tramos }: DiaDestino, minuto: number): Destino {
  // Su propio lugar vale siempre, aunque ya haya pasado la hora o no caiga en la media hora.
  if (dia === (t.dia ?? 0) && recursoId === t.recursoId && Math.abs(minuto - t.inicio) <= SLOT / 2) return { dia, recursoId, inicio: t.inicio, libre: true }
  const cerca = elMasCerca(horariosLibres(turnos, tramos, recursoId, t.duracion, dia, t.id), minuto)
  if (cerca !== null && Math.abs(cerca - minuto) <= SLOT / 2) return { dia, recursoId, inicio: cerca, libre: true }
  return { dia, recursoId, inicio: Math.round(minuto / SLOT) * SLOT, libre: false }
}

/** En el mes se elige solo el día: va a la misma hora y, si está ocupada, a la libre más cercana. */
export function dondeCaeEnElDia(t: TurnoAgenda, { dia, recursoId, turnos, tramos }: DiaDestino): Destino {
  if (dia === (t.dia ?? 0)) return { dia, recursoId, inicio: t.inicio, libre: true }
  const cerca = elMasCerca(horariosLibres(turnos, tramos, recursoId, t.duracion, dia, t.id), t.inicio)
  return { dia, recursoId, inicio: cerca ?? t.inicio, libre: cerca !== null }
}

/** El horario libre que se toca en la grilla: el de esa media hora o, si está ocupada, el que empieza enseguida. */
export function huecoEn({ dia, recursoId, turnos, tramos }: DiaDestino, minuto: number): number | null {
  // Con un cuarto de hora alcanza para ofrecerlo: "Nuevo turno" elige el servicio que entra.
  const libres = horariosLibres(turnos, tramos, recursoId, SLOT / 2, dia)
  return libres.find(m => m <= minuto && minuto < m + SLOT) ?? libres.find(m => m > minuto && m - minuto < SLOT) ?? null
}
