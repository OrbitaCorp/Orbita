// Tres funciones del Avanzado de Turnos que el motor sí aplica (las demás del
// Avanzado siguen siendo una demo visual del panel):
//
//   fidelidad      la tarjeta de sellos virtual: cada turno atendido suma un
//                  sello y, al juntar los que pide el negocio, el siguiente
//                  turno sale gratis (o con descuento). "Tu 7.º corte es gratis".
//   ausencias      la regla para quien falta sin avisar: su próximo turno del
//                  sitio queda a confirmar por el negocio y con seña, y después
//                  de varias faltas ya no puede reservar solo.
//   mantenimiento  "te toca volver": cada servicio dice cada cuántos días
//                  conviene repetirlo (pestañas, uñas, un corte) y, pasado ese
//                  tiempo, al cliente le llega un WhatsApp para reservar.
//
// Dónde se guarda: en `ReservaConfig.datos.turnos.avanzado`, la parte privada
// de los datos de Turnos (la escribe el panel con conCambios, como el equipo y
// los mensajes). Sin migración: es lo propio de Turnos que el motor compartido
// no tiene como columnas.
//
// Lo de acá es puro (sin base): leer la configuración validando campo por
// campo (es JSON libre, puede venir de una versión vieja del panel) y las
// cuentas de la tarjeta y de las faltas sobre las reservas de una persona.
// La consulta y la escritura están en reservas-avanzado.service.ts.
import type { ReservaEstado } from '@prisma/client';

export interface Fidelidad {
  activa: boolean;
  /** Cada cuántos turnos uno es de premio: 7 = seis atendidos y el séptimo gratis. */
  cada: number;
  /** Descuento del turno de premio, en %: 100 = gratis. */
  premio: number;
  /** Los servicios que suman y se pueden canjear. null = todos. */
  servicios: string[] | null;
}

export interface Ausencias {
  activa: boolean;
  /** La seña que se le pide a quien faltó, en % del precio (si el negocio pide una mayor en general, vale esa). */
  senaPct: number;
  /** Con tantas faltas seguidas ya no reserva solo por el sitio: tiene que escribirle al negocio. 0 = nunca. */
  bloquearTras: number;
}

export interface Mantenimiento {
  activa: boolean;
  /** Cada cuántos días conviene volver, por id de servicio. El que no está no avisa. */
  dias: Record<string, number>;
}

export interface AvanzadoTurnos {
  fidelidad: Fidelidad;
  ausencias: Ausencias;
  mantenimiento: Mantenimiento;
}

export const FIDELIDAD_DE_FABRICA: Fidelidad = { activa: false, cada: 7, premio: 100, servicios: null };
export const AUSENCIAS_DE_FABRICA: Ausencias = { activa: false, senaPct: 50, bloquearTras: 3 };
export const MANTENIMIENTO_DE_FABRICA: Mantenimiento = { activa: false, dias: {} };

/** Límites de lo que se acepta (lo demás vuelve a lo de fábrica). */
export const LIMITES = { cada: [2, 30], premio: [1, 100], senaPct: [1, 100], bloquearTras: [0, 10], dias: [7, 365] } as const;

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const entero = (v: unknown, [min, max]: readonly [number, number], porDefecto: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : porDefecto;

/** La configuración guardada en `datos` (de la config de Turnos), con lo que falte o no tenga forma, de fábrica. */
export function leerAvanzado(datos: unknown): AvanzadoTurnos {
  const a = obj(obj(obj(datos)?.turnos)?.avanzado) ?? {};
  const f = obj(a.fidelidad) ?? {};
  const s = obj(a.ausencias) ?? {};
  const m = obj(a.mantenimiento) ?? {};
  const servicios = Array.isArray(f.servicios) ? f.servicios.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 200) : null;
  const dias: Record<string, number> = {};
  for (const [id, n] of Object.entries(obj(m.dias) ?? {})) {
    const d = entero(n, LIMITES.dias, 0);
    if (d) dias[id] = d;
  }
  return {
    fidelidad: {
      activa: f.activa === true,
      cada: entero(f.cada, LIMITES.cada, FIDELIDAD_DE_FABRICA.cada),
      premio: entero(f.premio, LIMITES.premio, FIDELIDAD_DE_FABRICA.premio),
      // Una lista vacía sería "ninguno suma": se toma como "todos", que es lo que se quiso decir.
      servicios: servicios && servicios.length ? servicios : null,
    },
    ausencias: {
      activa: s.activa === true,
      senaPct: entero(s.senaPct, LIMITES.senaPct, AUSENCIAS_DE_FABRICA.senaPct),
      bloquearTras: entero(s.bloquearTras, LIMITES.bloquearTras, AUSENCIAS_DE_FABRICA.bloquearTras),
    },
    mantenimiento: { activa: m.activa === true, dias },
  };
}

// ─── Las cuentas sobre las reservas de una persona ───────────────────────────

/** Lo que hace falta de cada reserva de la persona. */
export interface ReservaDeCliente {
  estado: ReservaEstado;
  servicioId: string | null;
  inicio: Date;
  datos: unknown;
}

/** Si la reserva fue un canje de la tarjeta (se marca al crearla, en `datos.fidelidad`). */
export const esCanje = (datos: unknown) => obj(obj(datos)?.fidelidad)?.canje === true;

const NO_CUENTAN: readonly ReservaEstado[] = ['CANCELADA', 'VENCIDA'];

export interface Tarjeta {
  /** Sellos juntados para el próximo premio (de 0 a cada − 1). */
  sellos: number;
  /** Los que hacen falta: cada − 1. */
  meta: number;
  /** El próximo turno que sume es el de premio. */
  premioListo: boolean;
}

/**
 * La tarjeta de la persona: cada turno atendido de un servicio que suma es un
 * sello, y cada canje (un turno de premio que no se canceló) se lleva los
 * sellos que costó. Un canje cancelado devuelve sus sellos: no se cuenta.
 */
export function tarjetaDe(f: Fidelidad, reservas: ReservaDeCliente[]): Tarjeta {
  const meta = f.cada - 1;
  const suma = (r: ReservaDeCliente) => f.servicios === null || (r.servicioId !== null && f.servicios.includes(r.servicioId));
  let sellos = 0;
  let canjes = 0;
  for (const r of reservas) {
    if (esCanje(r.datos)) { if (!NO_CUENTAN.includes(r.estado)) canjes++; continue; }
    if (r.estado === 'COMPLETADA' && suma(r)) sellos++;
  }
  const disponibles = Math.max(0, sellos - canjes * meta);
  return { sellos: Math.min(disponibles, meta), meta, premioListo: disponibles >= meta };
}

/** ¿Este servicio suma sellos (y se puede canjear)? */
export const sumaEnLaTarjeta = (f: Fidelidad, servicioId: string | null) => f.servicios === null || (servicioId !== null && f.servicios.includes(servicioId));

/**
 * Las faltas que la persona todavía "debe": los ausentes desde su último turno
 * atendido. Venir una vez y cumplir la pone al día.
 */
export function faltasPendientes(reservas: ReservaDeCliente[]): number {
  const ultimaAtendida = reservas.filter((r) => r.estado === 'COMPLETADA').reduce<number>((max, r) => Math.max(max, r.inicio.getTime()), -Infinity);
  return reservas.filter((r) => r.estado === 'AUSENTE' && r.inicio.getTime() > ultimaAtendida).length;
}

/** Cómo se dice el tiempo desde la última visita en el mensaje: en semanas si da justo, si no en días. */
export function tiempoDicho(dias: number): string {
  if (dias >= 60 && dias % 30 === 0) return `${dias / 30} meses`;
  if (dias % 7 === 0) return dias === 7 ? '1 semana' : `${dias / 7} semanas`;
  return `${dias} días`;
}
