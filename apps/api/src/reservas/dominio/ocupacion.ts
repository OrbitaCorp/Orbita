// Cuánto tiempo está abierto un recurso entre dos días: es contra lo que se
// mide su ocupación (el resumen del panel). Lo bloqueado (un feriado, unas
// vacaciones, un rato que se cerró) no es tiempo para ofrecer, así que se
// descuenta: un feriado no baja la ocupación de la semana.
import { aperturaDelDia, type HorarioSemanal } from './horario';
import { diasEntre, restar, sumarDias, tramoEnElDia, type Tramo } from './tiempo';

/** Los tipos que se reservan por tiempo. Una clase se mide por lugares y un alojamiento por noches. */
const POR_TIEMPO: ReadonlySet<string> = new Set(['PROFESIONAL', 'ESPACIO', 'CANCHA', 'SALON']);

export const seMidePorTiempo = (tipo: string): boolean => POR_TIEMPO.has(tipo);

/** Minutos abiertos entre `desde` y `hasta` (los dos incluidos), sin lo bloqueado. `bloqueos`: los de ese recurso y los de todo el negocio. */
export function minutosAbiertos(horario: HorarioSemanal | null, desde: string, hasta: string, bloqueos: { inicio: Date; fin: Date }[]): number {
  let total = 0;
  for (let i = 0; i <= diasEntre(desde, hasta); i++) {
    const fecha = sumarDias(desde, i);
    const apertura = aperturaDelDia(horario, fecha);
    if (apertura.length === 0) continue;
    const tapados = bloqueos.map((b) => tramoEnElDia(b.inicio, b.fin, fecha)).filter((t): t is Tramo => t !== null);
    for (const tramo of apertura) for (const [a, b] of restar(tramo, tapados)) total += b - a;
  }
  return total;
}
