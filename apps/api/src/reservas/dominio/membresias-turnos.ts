// Membresías por mes de Turnos (Avanzado → Membresías): la persona paga una vez por mes y los turnos que entran en su
// plan le salen incluidos.
//
//   el plan    lo arma el negocio: precio, qué incluye y cuántas veces por mes (0 = las que quiera), qué días y horas
//              vale, con quién, si lo que no usó pasa al mes siguiente y qué descuento tiene en lo demás.
//   el mes     corre desde el día que pagó, no desde el 1: quien paga el 12 tiene hasta el 11.
//   el pago    lo anota el negocio (efectivo, transferencia, lo que hayan arreglado) o entra por Mercado Pago si lo usa.
//   el uso     sale de los turnos: cada uno cubierto lleva su marca en `Reserva.datos.membresia`. Al cancelarlo deja de
//              contar, así que la vez vuelve sola. No hay un contador guardado que se pueda desfasar.
//
// Lo de acá es puro. La base la toca reservas-membresias.service.ts. El panel lee la misma configuración en
// apps/web/src/modules/turnos/datos/membresias.ts: si cambia acá, cambia allá.
import type { TurnosMembresiaEstado } from '@prisma/client';
import { diaDeSemana, diasEntre, esFecha, sumarDias } from './tiempo';

/** "4 cortes por mes": de qué servicios (vacío = cualquiera) y cuántas veces (0 = las que quiera). */
export interface Renglon { id: string; servicios: string[]; cantidad: number }

export interface PlanMembresia {
  id: string;
  nombre: string;
  precio: number;
  incluye: Renglon[];
  /** Qué días de la semana vale (0 = domingo). null = todos. */
  dias: number[] | null;
  /** Entre qué horas tiene que empezar el turno, en minutos. null = todo el día. */
  desde: number | null;
  hasta: number | null;
  /** Con quiénes vale. null = con todos. */
  recursos: string[] | null;
  /** Lo que no usó en el mes pasa al siguiente (uno solo: no se junta de por vida). */
  seJuntan: boolean;
  /** Descuento en % en lo que el plan no cubre. */
  descuento: number;
  /** Lo que además da y no pasa por la agenda ("10% en productos", "un café"). */
  beneficios: string;
  /** Uno apagado no se ofrece más; quien ya lo tiene lo sigue usando. */
  activo: boolean;
}

export interface ConfigMembresias {
  activa: boolean;
  planes: PlanMembresia[];
  /** Días después del vencimiento en los que todavía le vale, para darle tiempo a pagar. */
  gracia: number;
  /** Cuántos días antes se avisa que está por vencer. */
  avisoDias: number;
  /** Se muestran en el sitio, con "Quiero esta". */
  enElSitio: boolean;
  /** Cómo se paga, en palabras del negocio ("Alias: …, a nombre de …"). Se le muestra a quien la pide. */
  comoPagar: string;
  /** Si tiene Mercado Pago conectado, ofrecer también pagarla ahí. Nunca es obligatorio. */
  online: boolean;
  /** Lo que cuenta para la comisión de quien atiende un turno cubierto: el precio de lista, o nada. */
  comision: 'lista' | 'nada';
}

export const MEMBRESIAS_DE_FABRICA: ConfigMembresias = { activa: false, planes: [], gracia: 3, avisoDias: 3, enElSitio: true, comoPagar: '', online: true, comision: 'lista' };

export const LIMITES_MEMBRESIAS = {
  planes: 12, renglones: 8, cantidad: [0, 99], precio: [0, 10_000_000], descuento: [0, 100], gracia: [0, 15], avisoDias: [1, 15], meses: [1, 12], nombre: 60, beneficios: 200, comoPagar: 200,
} as const;

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const entero = (v: unknown, [min, max]: readonly [number, number], def: number) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : def);
const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const ids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 60))].slice(0, 200) : []);

/** Un plan guardado, validado campo por campo. null si le falta lo que lo hace un plan (id, nombre o algo incluido). */
export function leerPlan(x: unknown): PlanMembresia | null {
  const p = obj(x);
  const nombre = texto(p?.nombre, LIMITES_MEMBRESIAS.nombre);
  if (!p || typeof p.id !== 'string' || !p.id || p.id.length > 60 || !nombre) return null;
  const incluye: Renglon[] = [];
  for (const r of Array.isArray(p.incluye) ? p.incluye : []) {
    const o = obj(r);
    if (!o || typeof o.id !== 'string' || !o.id || o.id.length > 60 || incluye.some((y) => y.id === o.id)) continue;
    incluye.push({ id: o.id, servicios: ids(o.servicios), cantidad: entero(o.cantidad, LIMITES_MEMBRESIAS.cantidad, 1) });
    if (incluye.length === LIMITES_MEMBRESIAS.renglones) break;
  }
  const descuento = entero(p.descuento, LIMITES_MEMBRESIAS.descuento, 0);
  if (!incluye.length && !descuento) return null;
  const dias = Array.isArray(p.dias) ? [...new Set(p.dias.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
  const desde = entero(p.desde, [0, 1439], -1);
  const hasta = entero(p.hasta, [1, 1440], -1);
  const conHora = desde >= 0 && hasta > desde;
  const recursos = ids(p.recursos);
  return {
    id: p.id, nombre,
    precio: typeof p.precio === 'number' && Number.isFinite(p.precio) && p.precio >= 0 && p.precio <= LIMITES_MEMBRESIAS.precio[1] ? Math.round(p.precio * 100) / 100 : 0,
    incluye,
    dias: dias.length && dias.length < 7 ? dias : null,
    desde: conHora ? desde : null, hasta: conHora ? hasta : null,
    recursos: recursos.length ? recursos : null,
    seJuntan: p.seJuntan === true,
    descuento,
    beneficios: texto(p.beneficios, LIMITES_MEMBRESIAS.beneficios),
    activo: p.activo !== false,
  };
}

/** La configuración guardada (`datos.turnos.avanzado.membresias`): lo que falte o no tenga forma, de fábrica. */
export function leerMembresias(guardado: unknown): ConfigMembresias {
  const m = obj(guardado) ?? {};
  const d = MEMBRESIAS_DE_FABRICA;
  const planes: PlanMembresia[] = [];
  for (const x of Array.isArray(m.planes) ? m.planes : []) {
    const p = leerPlan(x);
    if (p && !planes.some((y) => y.id === p.id)) planes.push(p);
    if (planes.length === LIMITES_MEMBRESIAS.planes) break;
  }
  return {
    activa: m.activa === true, planes,
    gracia: entero(m.gracia, LIMITES_MEMBRESIAS.gracia, d.gracia),
    avisoDias: entero(m.avisoDias, LIMITES_MEMBRESIAS.avisoDias, d.avisoDias),
    enElSitio: m.enElSitio !== false,
    comoPagar: texto(m.comoPagar, LIMITES_MEMBRESIAS.comoPagar),
    online: m.online !== false,
    comision: m.comision === 'nada' ? 'nada' : 'lista',
  };
}

export const membresiasDe = (datos: unknown): ConfigMembresias => leerMembresias(obj(obj(obj(datos)?.turnos)?.avanzado)?.membresias);

// ─── El tiempo ───────────────────────────────────────────────────────────────

/** El mismo día, tantos meses después. El 31 de enero más un mes es el último de febrero. */
export function sumarMeses(fecha: string, meses: number): string {
  const [a, m, d] = fecha.split('-').map(Number);
  const ultimo = new Date(Date.UTC(a, m - 1 + meses + 1, 0));
  return `${ultimo.toISOString().slice(0, 7)}-${String(Math.min(d, ultimo.getUTCDate())).padStart(2, '0')}`;
}

/** En qué mes de la membresía cae un día: 0 es el primero. */
export function mesDe(desde: string, fecha: string): number {
  let k = Math.max(0, Math.floor(diasEntre(desde, fecha) / 31));
  while (sumarMeses(desde, k + 1) <= fecha) k++;
  return k;
}

/** Lo que hace falta de una membresía guardada para las cuentas. */
export interface Vigencia {
  estado: TurnosMembresiaEstado;
  desde: string | null;
  meses: number;
  hasta: string | null;
  tanda: number;
}

export type Situacion = 'SIN_PAGAR' | 'AL_DIA' | 'POR_VENCER' | 'EN_GRACIA' | 'VENCIDA' | 'PAUSADA' | 'CANCELADA';

export function situacionDe(m: Vigencia, hoy: string, c: Pick<ConfigMembresias, 'gracia' | 'avisoDias'>): Situacion {
  if (m.estado !== 'ACTIVA') return m.estado;
  if (!m.hasta) return 'SIN_PAGAR';
  if (hoy > m.hasta) return hoy <= sumarDias(m.hasta, c.gracia) ? 'EN_GRACIA' : 'VENCIDA';
  return diasEntre(hoy, m.hasta) <= c.avisoDias ? 'POR_VENCER' : 'AL_DIA';
}

/**
 * Cómo queda con un pago. Si sigue al día (o en los días de gracia) el mes nuevo se pega al anterior, así pagar antes o
 * un poco tarde no le corre la fecha. Si ya venció, o si cambia de plan, arranca de nuevo el día que pagó.
 */
export function conPago(m: Vigencia, x: { fecha: string; meses: number; cambiaDePlan: boolean }, gracia: number): { desde: string; meses: number; hasta: string; tanda: number; cubreDesde: string } {
  if (m.desde && m.hasta && !x.cambiaDePlan && x.fecha <= sumarDias(m.hasta, gracia)) {
    const meses = m.meses + x.meses;
    return { desde: m.desde, meses, hasta: sumarDias(sumarMeses(m.desde, meses), -1), tanda: m.tanda, cubreDesde: sumarDias(m.hasta, 1) };
  }
  return { desde: x.fecha, meses: x.meses, hasta: sumarDias(sumarMeses(x.fecha, x.meses), -1), tanda: m.hasta ? m.tanda + 1 : m.tanda, cubreDesde: x.fecha };
}

/** Al retomarla, lo que le quedaba se corre los días que estuvo en pausa. */
export function alRetomar(m: { desde: string; hasta: string }, pausadaEl: string, hoy: string): { desde: string; hasta: string } {
  const dias = Math.max(0, diasEntre(pausadaEl, hoy));
  return { desde: sumarDias(m.desde, dias), hasta: sumarDias(m.hasta, dias) };
}

// ─── Lo que usó ──────────────────────────────────────────────────────────────

/** La marca de un turno que tocó la membresía (`Reserva.datos.membresia`). */
export interface Marca {
  id: string;
  /** "tanda.mes": en qué mes de la membresía cuenta. Solo si está incluido. */
  periodo?: string;
  renglon?: string;
  /** Si no lo cubría pero tenía descuento. */
  descuento?: number;
  /** Lo que valía sin la membresía, para volver atrás si deja de cubrirlo. */
  precioLista: number;
  senaLista: number;
  /** Sobre cuánto se calcula la comisión de quien atiende. */
  comision?: number;
}

export function marcaDe(datos: unknown): Marca | null {
  const m = obj(obj(datos)?.membresia);
  if (!m || typeof m.id !== 'string' || typeof m.precioLista !== 'number') return null;
  return { ...(m as unknown as Marca), senaLista: typeof m.senaLista === 'number' ? m.senaLista : 0 };
}
export const esIncluida = (datos: unknown): boolean => !!marcaDe(datos)?.renglon;

/** Cuántas veces usó cada renglón en cada mes. La clave la arma `claveDeUso`. */
export type Usos = ReadonlyMap<string, number>;
const claveDeUso = (periodo: string, renglon: string) => `${periodo}|${renglon}`;

export function contarUsos(marcas: Marca[]): Usos {
  const usos = new Map<string, number>();
  for (const m of marcas) {
    if (!m.periodo || !m.renglon) continue;
    const k = claveDeUso(m.periodo, m.renglon);
    usos.set(k, (usos.get(k) ?? 0) + 1);
  }
  return usos;
}

/** Cuántas veces tiene un renglón en ese mes (con lo que le quedó del anterior, si se juntan) y cuántas usó. */
export function cuenta(plan: Pick<PlanMembresia, 'seJuntan'>, r: Renglon, tanda: number, mes: number, usos: Usos): { total: number; usados: number; quedan: number | null } {
  const usadosEn = (k: number) => usos.get(claveDeUso(`${tanda}.${k}`, r.id)) ?? 0;
  if (r.cantidad === 0) return { total: 0, usados: usadosEn(mes), quedan: null };
  let sobra = 0;
  if (plan.seJuntan) for (let k = 0; k < mes; k++) sobra = Math.min(r.cantidad, Math.max(0, r.cantidad + sobra - usadosEn(k)));
  const total = r.cantidad + sobra;
  const usados = usadosEn(mes);
  return { total, usados, quedan: Math.max(0, total - usados) };
}

// ─── Un turno ────────────────────────────────────────────────────────────────

export interface TurnoAMirar { fecha: string; minutos: number; servicioId: string | null; recursoId: string }

/** Si ese día, a esa hora y con esa persona el plan vale. */
export const valeEn = (p: PlanMembresia, t: TurnoAMirar): boolean =>
  (!p.dias || p.dias.includes(diaDeSemana(t.fecha))) && (p.desde === null || p.hasta === null || (t.minutos >= p.desde && t.minutos < p.hasta)) && (!p.recursos || p.recursos.includes(t.recursoId));

export type Cobertura = { tipo: 'incluido'; renglon: string; periodo: string; /** Después de este. null = las que quiera. */ quedan: number | null } | { tipo: 'descuento'; pct: number };

/** Qué hace la membresía con un turno: lo cubre, le da descuento, o nada (null). `usos` va sin ese turno. */
export function cobertura(m: Vigencia, plan: PlanMembresia, t: TurnoAMirar, usos: Usos, gracia: number): Cobertura | null {
  if (m.estado !== 'ACTIVA' || !m.desde || !m.hasta || t.fecha < m.desde || t.fecha > sumarDias(m.hasta, gracia)) return null;
  const mes = mesDe(m.desde, t.fecha);
  if (valeEn(plan, t)) {
    // Primero el renglón más justo: con "2 cortes" y "1 de lo que quieras", el corte gasta los cortes.
    const sirven = plan.incluye
      .filter((r) => !r.servicios.length || (t.servicioId !== null && r.servicios.includes(t.servicioId)))
      .sort((a, b) => (a.servicios.length || Infinity) - (b.servicios.length || Infinity) || 0);
    for (const r of sirven) {
      const { quedan } = cuenta(plan, r, m.tanda, mes, usos);
      if (quedan === null || quedan > 0) return { tipo: 'incluido', renglon: r.id, periodo: `${m.tanda}.${mes}`, quedan: quedan === null ? null : quedan - 1 };
    }
  }
  return plan.descuento > 0 ? { tipo: 'descuento', pct: plan.descuento } : null;
}

/** El precio, la seña y la marca de un turno según lo que hace la membresía. */
export function aplicarCobertura(c: Cobertura, membresiaId: string, x: { precio: number; sena: number }, comision: ConfigMembresias['comision']): { precio: number; sena: number; marca: Marca } {
  const base = { id: membresiaId, precioLista: x.precio, senaLista: x.sena };
  if (c.tipo === 'incluido') return { precio: 0, sena: 0, marca: { ...base, periodo: c.periodo, renglon: c.renglon, comision: comision === 'lista' ? x.precio : 0 } };
  const precio = Math.round((x.precio * (100 - c.pct)) / 100);
  return { precio, sena: x.precio > 0 ? Math.min(precio, Math.round((x.sena * precio) / x.precio)) : 0, marca: { ...base, descuento: c.pct } };
}

// ─── Lo que se muestra ───────────────────────────────────────────────────────

export interface UsoDelMes { renglon: string; servicios: string[]; /** Los que tiene este mes. 0 = los que quiera. */ total: number; usados: number; quedan: number | null }

/** Cómo viene este mes, renglón por renglón, y hasta cuándo se cuenta. null si todavía no pagó o ya venció. */
export function usoDelMes(m: Vigencia & { pausadaEl?: string | null }, plan: PlanMembresia, usos: Usos, hoy: string, gracia: number): { hasta: string; renglones: UsoDelMes[] } | null {
  if (m.estado === 'CANCELADA' || !m.desde || !m.hasta || !esFecha(hoy)) return null;
  const dia = m.estado === 'PAUSADA' && m.pausadaEl ? m.pausadaEl : hoy;
  if (dia > sumarDias(m.hasta, gracia)) return null;
  const mes = mesDe(m.desde, dia < m.desde ? m.desde : dia);
  return {
    hasta: sumarDias(sumarMeses(m.desde, mes + 1), -1),
    renglones: plan.incluye.map((r) => ({ renglon: r.id, servicios: r.servicios, ...cuenta(plan, r, m.tanda, mes, usos) })),
  };
}
