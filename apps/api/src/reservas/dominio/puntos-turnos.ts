// Puntos y premios de Turnos: la otra forma de la tarjeta de fidelidad (avanzado-turnos.ts). En vez de un sello por
// turno, cada servicio da puntos y el negocio arma su lista de premios, cada uno con lo que cuesta en puntos.
//
//   suma      solo, al marcar el turno como atendido. La primera vez, además, los puntos de bienvenida.
//   canjea    el negocio, desde la ficha del cliente, cuando le entrega el premio.
//   vence     cada vez que suma, esos puntos valen 6 o 12 meses (o para siempre). La fecha queda en el renglón: si el
//             negocio cambia el plazo, vale para lo que se sume de ahí en adelante, no para lo que ya prometió.
//
// Lo de acá es puro: la configuración y las cuentas. Un renglón de `ReservaPuntos` por movimiento y el saldo sale de
// sumarlos (no hay un número guardado que se pueda desfasar). La base la toca reservas-puntos.service.ts.
import type { ReservaPuntosTipo } from '@prisma/client';
import { partesDe } from './servicios-juntos';
import { fechaYMinutos, instante, MINUTOS_DIA } from './tiempo';

export interface Premio {
  id: string;
  nombre: string;
  /** Lo que cuesta. */
  puntos: number;
}

export interface ConfigPuntos {
  /** Lo que da un turno si su servicio no tiene un número propio. */
  porTurno: number;
  /** El número propio de cada servicio, por id. 0 = no suma. */
  servicios: Record<string, number>;
  /** Los que se regalan la primera vez que la persona viene. 0 = ninguno. */
  bienvenida: number;
  /** A los cuántos meses vencen. 0 = no vencen. */
  venceMeses: 0 | 6 | 12;
  premios: Premio[];
}

export const PUNTOS_DE_FABRICA: ConfigPuntos = { porTurno: 100, servicios: {}, bienvenida: 0, venceMeses: 12, premios: [] };

export const LIMITES_PUNTOS = { porTurno: [0, 100_000], bienvenida: [0, 100_000], premio: [1, 1_000_000], ajuste: [1, 1_000_000], premios: 20, nombre: 60 } as const;

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const esEntero = (v: unknown, [min, max]: readonly [number, number]): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** La configuración guardada, validada campo por campo (es JSON libre): lo que falte o no tenga forma, de fábrica. */
export function leerPuntos(guardado: unknown): ConfigPuntos {
  const p = obj(guardado) ?? {};
  const d = PUNTOS_DE_FABRICA;
  const servicios: Record<string, number> = {};
  for (const [id, n] of Object.entries(obj(p.servicios) ?? {}).slice(0, 200)) if (esEntero(n, LIMITES_PUNTOS.porTurno)) servicios[id] = n;
  const premios: Premio[] = [];
  for (const x of Array.isArray(p.premios) ? p.premios : []) {
    const o = obj(x);
    const nombre = typeof o?.nombre === 'string' ? o.nombre.trim().slice(0, LIMITES_PUNTOS.nombre) : '';
    if (!o || typeof o.id !== 'string' || !o.id || !nombre || !esEntero(o.puntos, LIMITES_PUNTOS.premio) || premios.some((y) => y.id === o.id)) continue;
    premios.push({ id: o.id, nombre, puntos: o.puntos });
    if (premios.length === LIMITES_PUNTOS.premios) break;
  }
  return {
    porTurno: esEntero(p.porTurno, LIMITES_PUNTOS.porTurno) ? p.porTurno : d.porTurno,
    servicios,
    bienvenida: esEntero(p.bienvenida, LIMITES_PUNTOS.bienvenida) ? p.bienvenida : d.bienvenida,
    venceMeses: p.venceMeses === 0 || p.venceMeses === 6 || p.venceMeses === 12 ? p.venceMeses : d.venceMeses,
    premios,
  };
}

/** Lo que suma un turno de ese servicio. */
export const puntosDelServicio = (c: ConfigPuntos, servicioId: string | null): number => (servicioId !== null ? c.servicios[servicioId] : undefined) ?? c.porTurno;

/** Lo que suma un turno: lo de su servicio o, si se hicieron varios seguidos, lo de cada uno. */
export const puntosDelTurno = (c: ConfigPuntos, r: { servicioId: string | null; servicio?: unknown }): number =>
  partesDe(r.servicio)?.reduce((n, p) => n + puntosDelServicio(c, p.id), 0) ?? puntosDelServicio(c, r.servicioId);

/** Hasta cuándo valen los puntos que se suman ahora: el final del mismo día, tantos meses después. null = no vencen. */
export function venceEl(ahora: Date, meses: ConfigPuntos['venceMeses']): Date | null {
  if (!meses) return null;
  const [a, m, d] = fechaYMinutos(ahora).fecha.split('-').map(Number);
  // El 31 de agosto más seis meses es el último de febrero, no el 3 de marzo.
  const ultimo = new Date(Date.UTC(a, m - 1 + meses + 1, 0));
  const dia = String(Math.min(d, ultimo.getUTCDate())).padStart(2, '0');
  return instante(`${ultimo.toISOString().slice(0, 7)}-${dia}`, MINUTOS_DIA);
}

// ─── El saldo ────────────────────────────────────────────────────────────────

/** Lo que hace falta de cada movimiento. `puntos` lleva signo: lo que se usa va negativo. */
export interface MovimientoPuntos {
  id: string;
  tipo: ReservaPuntosTipo;
  puntos: number;
  venceEn: Date | null;
  avisadoEn: Date | null;
  createdAt: Date;
}

/** Puntos que todavía valen, de una misma suma. */
export interface Lote { id: string; puntos: number; venceEn: Date | null; avisadoEn: Date | null }

export interface Saldo {
  saldo: number;
  /** Lo que queda de cada suma, lo que vence antes primero. */
  lotes: Lote[];
  /** Los que se vencieron sin usar, y cuándo. */
  vencidos: { puntos: number; en: Date }[];
}

const antes = (a: Date | null, b: Date | null) => (a?.getTime() ?? Infinity) - (b?.getTime() ?? Infinity);

/**
 * El saldo de una persona a una fecha. Lo que se usa sale primero de lo que vence antes, así nadie pierde puntos que
 * podía haber gastado. Nunca da negativo: el canje se fija antes de restar, y un ajuste no resta más de lo que hay.
 */
export function saldoDe(movimientos: MovimientoPuntos[], ahora: Date): Saldo {
  const orden = [...movimientos].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || b.puntos - a.puntos);
  let lotes: Lote[] = [];
  const vencidos: Saldo['vencidos'] = [];
  const vencer = (hasta: Date) => {
    lotes = lotes.filter((l) => {
      if (!l.venceEn || l.venceEn > hasta) return true;
      vencidos.push({ puntos: l.puntos, en: l.venceEn });
      return false;
    });
  };
  for (const m of orden) {
    vencer(m.createdAt);
    if (m.puntos > 0) {
      lotes.push({ id: m.id, puntos: m.puntos, venceEn: m.venceEn, avisadoEn: m.avisadoEn });
      lotes.sort((a, b) => antes(a.venceEn, b.venceEn));
      continue;
    }
    let falta = -m.puntos;
    for (const l of lotes) {
      const saca = Math.min(l.puntos, falta);
      l.puntos -= saca;
      falta -= saca;
    }
    lotes = lotes.filter((l) => l.puntos > 0);
  }
  vencer(ahora);
  return { saldo: lotes.reduce((s, l) => s + l.puntos, 0), lotes, vencidos };
}

/** Los próximos en vencerse: cuántos y hasta cuándo valen (los de la misma fecha, juntos). null si ninguno vence. */
export function porVencer(s: Saldo): { puntos: number; en: Date } | null {
  const primero = s.lotes.find((l) => l.venceEn)?.venceEn;
  return primero ? { en: primero, puntos: s.lotes.filter((l) => l.venceEn?.getTime() === primero.getTime()).reduce((n, l) => n + l.puntos, 0) } : null;
}

/** El último día que valen, AAAA-MM-DD: `venceEn` es la medianoche en que termina ese día. */
export const ultimoDia = (venceEn: Date): string => fechaYMinutos(new Date(venceEn.getTime() - 60_000)).fecha;

// ─── El aviso ────────────────────────────────────────────────────────────────

/** Con cuánta anticipación se avisa que hay puntos por vencer, y cuánto se espera entre un aviso y otro a la misma persona. */
export const AVISO_DIAS = 30;
export const ENTRE_AVISOS_DIAS = 14;

/**
 * Los que se le avisan hoy: lo que vence en los próximos AVISO_DIAS y no se avisó. Quien viene todas las semanas suma
 * todas las semanas y también le vence todas las semanas: con un aviso reciente se espera, y el próximo los junta.
 */
export function paraAvisar(s: Saldo, movimientos: Pick<MovimientoPuntos, 'avisadoEn'>[], ahora: Date): Lote[] {
  const dia = 86_400_000;
  if (movimientos.some((m) => m.avisadoEn && ahora.getTime() - m.avisadoEn.getTime() < ENTRE_AVISOS_DIAS * dia)) return [];
  const lotes = s.lotes.filter((l) => l.venceEn && l.venceEn.getTime() - ahora.getTime() <= AVISO_DIAS * dia);
  return lotes.some((l) => !l.avisadoEn) ? lotes : [];
}

// ─── De quién son ────────────────────────────────────────────────────────────

/** `datos.turnos.unidos` de la config: las fichas que el negocio juntó porque son la misma persona. */
function unidosDe(datos: unknown): Record<string, string> {
  return Object.fromEntries(Object.entries(obj(obj(obj(datos)?.turnos)?.unidos) ?? {}).flatMap(([k, v]) => {
    const a = obj(v)?.a;
    return typeof a === 'string' && a ? [[k, a]] : [];
  }));
}

/**
 * Todas las fichas de la misma persona, la principal primero (como principalDe del panel, origen/mapear.ts). Los puntos
 * son de la persona: los de las fichas unidas se suman y se gastan juntos. Se dejan solo los id de ficha (una clave
 * `tel:…`, `mail:…` o `reserva:…` es de alguien sin ficha: no tiene puntos).
 */
export function fichasDeLaPersona(datos: unknown, clave: string): string[] {
  const unidos = unidosDe(datos);
  const principal = (k: string) => {
    for (let i = 0; i < 20 && unidos[k] && unidos[k] !== k; i++) k = unidos[k];
    return k;
  };
  const p = principal(clave);
  return [...new Set([p, clave, ...Object.keys(unidos).filter((k) => principal(k) === p)])].filter((k) => !/^(tel|mail|reserva|oculta):/.test(k));
}
