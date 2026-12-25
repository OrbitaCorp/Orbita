// La búsqueda por fechas de la portada: qué propiedades están libres entre la
// entrada y la salida, para cuántos, y cuánto sale. Puro: lo usa el buscador y
// las tarjetas, y se prueba solo. Los precios son los mismos de la reserva.
import type { ISO } from '@/lib/reservas/fechas'
import type { Rango } from '@/design-system/reservas/Calendario'
import { chocaRango, motivoNoReservable, nochesEntre, nochesMaximasDe, nochesOcupadas, precioEstadia, salidaMaxima } from '@/lib/reservas/estadia'
import { esMensual, rangosOcupados, type NegocioAlquiler, type Propiedad, type Reserva } from '../../datos'

export type Resultado =
  /** Sin fechas elegidas, o se alquila por mes (no se busca por noche). */
  | { estado: 'sin-buscar' }
  | { estado: 'libre'; noches: number; total: number }
  | { estado: 'no'; motivo: string }

export function resultadoDe(n: NegocioAlquiler, reservas: Reserva[], p: Propiedad, rango: Rango, huespedes: number): Resultado {
  if (esMensual(p) || !rango.entrada || !rango.salida) return { estado: 'sin-buscar' }
  if (huespedes > p.huespedes) return { estado: 'no', motivo: `Entran hasta ${p.huespedes}` }
  const ocupadas = rangosOcupados(n, reservas, p.id)
  if (chocaRango(rango.entrada, rango.salida, ocupadas)) return { estado: 'no', motivo: 'Ocupada en esas fechas' }
  const motivo = motivoNoReservable(rango.entrada, rango.salida, p.tarifa, ocupadas, nochesMaximasDe(p.tarifa))
  if (motivo) return { estado: 'no', motivo }
  return { estado: 'libre', noches: nochesEntre(rango.entrada, rango.salida), total: precioEstadia(rango.entrada, rango.salida, p.tarifa).total }
}

/** Primero lo que está libre; lo demás conserva el orden del dueño. */
export function ordenadas(lista: Propiedad[], de: (p: Propiedad) => Resultado): Propiedad[] {
  const peso = (p: Propiedad) => (de(p).estado === 'no' ? 1 : 0)
  return [...lista].sort((a, b) => peso(a) - peso(b))
}

/** Lo que el calendario necesita para una o varias propiedades: un día está tomado solo si lo está en todas. */
export function calendarioDe(n: NegocioAlquiler, reservas: Reserva[], lista: Propiedad[]) {
  const porNoche = lista.filter(p => !esMensual(p)).map(p => ({ p, ocupadas: rangosOcupados(n, reservas, p.id) }))
  const tomadas = porNoche.map(x => nochesOcupadas(x.ocupadas))
  return {
    ocupado: (f: ISO) => tomadas.length > 0 && tomadas.every(t => t.has(f)),
    /** La última salida posible desde esa entrada, en la que más noches deje. */
    salidaMaxima: (entrada: ISO): ISO | null => porNoche
      .map(x => salidaMaxima(entrada, x.ocupadas, nochesMaximasDe(x.p.tarifa)))
      .reduce<ISO | null>((max, s) => (s && (!max || s > max) ? s : max), null),
  }
}
