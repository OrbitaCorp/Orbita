// El precio por horario de una cancha (Alquileres): un descuento en las horas
// que cuesta llenar o un recargo en las de más demanda. Es el mismo cálculo
// que muestra el sitio (apps/web/src/lib/reservas/precio.ts,
// precioTurnosSeguidos), portado tal cual: el número que ve quien reserva y el
// que cobra el servidor tienen que ser el mismo, redondeo incluido.
//
// Las reglas las carga el dueño en su panel ("Precios por horario") y se
// copian a `datos.reglasPrecio` de cada cancha. Van con los días como los
// guarda el panel: 0 = lunes … 6 = domingo (el motor usa 0 = domingo).
//
// Solo cuenta en un recurso CANCHA (reservas.service.ts, resolverPedido). Sin
// reglas, el motor cobra como siempre: precio × turnos.
import { diaDeSemana } from './tiempo';

export interface ReglaDePrecio {
  /** Días a los que aplica, 0 = lunes. Vacío = todos. */
  dias: number[];
  /** Minutos desde las 00:00. La franja es [desde, hasta). */
  desde: number;
  hasta: number;
  /** Porcentaje sobre el precio: −15 es un descuento, 20 un recargo. */
  ajuste: number;
}

/** Cuántas reglas se leen como mucho de una cancha. */
const MAXIMO_DE_REGLAS = 50;

const esEntero = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

function esRegla(v: unknown): v is ReglaDePrecio {
  if (!v || typeof v !== 'object') return false;
  const r = v as Record<string, unknown>;
  return Array.isArray(r.dias) && r.dias.every((d) => esEntero(d, 0, 6))
    && esEntero(r.desde, 0, 1439) && esEntero(r.hasta, 1, 1440) && (r.desde as number) < (r.hasta as number)
    && typeof r.ajuste === 'number' && Number.isFinite(r.ajuste) && r.ajuste > -100 && r.ajuste <= 500;
}

/** Las reglas de `datos` de una cancha, leídas con cuidado: lo que no tenga la forma se descarta. */
export function reglasDePrecio(datos: unknown): ReglaDePrecio[] {
  const lista = datos && typeof datos === 'object' ? (datos as Record<string, unknown>).reglasPrecio : undefined;
  if (!Array.isArray(lista)) return [];
  return lista.filter(esRegla).slice(0, MAXIMO_DE_REGLAS).map((r) => ({ dias: [...r.dias], desde: r.desde, hasta: r.hasta, ajuste: r.ajuste }));
}

/** El día del motor (0 = domingo) como lo guarda el panel (0 = lunes). */
export const diaLunesCero = (diaDomingoCero: number) => (diaDomingoCero + 6) % 7;

/** A los cien pesos más cercanos, como el sitio: los precios de vidriera no llevan monedas. */
export const redondearCien = (n: number) => Math.round(n / 100) * 100;

/** Un monto con un porcentaje encima, sin perder centavos: 45.000 × 1,15 en coma flotante da 51.749,99… */
export const conAjuste = (monto: number, pct: number) => (monto * (100 + pct)) / 100;

/** El ajuste (en %) que aplica a un horario, o 0. Si varias franjas aplican, manda la primera. */
export function ajusteDe(dia: number, inicio: number, reglas: ReglaDePrecio[]): number {
  const r = reglas.find((x) => (x.dias.length === 0 || x.dias.includes(dia)) && inicio >= x.desde && inicio < x.hasta);
  return r?.ajuste ?? 0;
}

/** La tarifa por hora por la duración, con el ajuste de la franja en que arranca. */
export function precioPorHora(tarifaHora: number, duracionMin: number, dia: number, inicio: number, reglas: ReglaDePrecio[] = []) {
  const base = redondearCien((tarifaHora * duracionMin) / 60);
  const ajuste = ajusteDe(dia, inicio, reglas);
  return { base, ajuste, final: redondearCien(conAjuste(base, ajuste)) };
}

export interface TramoDePrecio { inicio: number; fin: number; ajuste: number; base: number; final: number }

/**
 * Varios turnos seguidos: cada uno con el ajuste de SU franja. Los seguidos con
 * el mismo ajuste se juntan en un tramo, y se redondea una vez por tramo.
 */
export function precioTurnosSeguidos(tarifaHora: number, duracionTurno: number, turnos: number, dia: number, inicio: number, reglas: ReglaDePrecio[] = []) {
  const tramos: TramoDePrecio[] = [];
  for (let i = 0; i < Math.max(0, turnos); i++) {
    const desde = inicio + i * duracionTurno;
    const ajuste = ajusteDe(dia, desde, reglas);
    const ultimo = tramos[tramos.length - 1];
    if (ultimo && ultimo.ajuste === ajuste) ultimo.fin = desde + duracionTurno;
    else tramos.push({ inicio: desde, fin: desde + duracionTurno, ajuste, base: 0, final: 0 });
  }
  for (const t of tramos) {
    const p = precioPorHora(tarifaHora, t.fin - t.inicio, dia, t.inicio, reglas);
    t.base = p.base;
    t.final = p.final;
  }
  return { base: tramos.reduce((s, t) => s + t.base, 0), final: tramos.reduce((s, t) => s + t.final, 0), tramos };
}

/**
 * Lo que vale reservar `turnos` turnos seguidos de una cancha con reglas, sin
 * los extras; null si no tiene reglas (el motor cobra como siempre). La tarifa
 * por hora sale del precio del turno con la misma cuenta que el sitio
 * (apps/web/src/modules/alquileres/datos/origen/mapear.ts, unidadDeApi).
 */
export function precioConReglas(precioTurno: number, duracionTurno: number, turnos: number, fecha: string, inicioMinutos: number, reglas: ReglaDePrecio[]): number | null {
  if (reglas.length === 0 || duracionTurno <= 0) return null;
  const tarifaHora = Math.round((precioTurno * 60) / duracionTurno);
  return precioTurnosSeguidos(tarifaHora, duracionTurno, turnos, diaLunesCero(diaDeSemana(fecha)), inicioMinutos, reglas).final;
}
