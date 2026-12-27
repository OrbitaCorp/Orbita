// El módulo «Faltas» de Alquileres: quien reserva y no aparece junta faltas y, con las que puso de tope el negocio, ya
// no puede reservar solo por el sitio. También frena a quien el negocio bloqueó a mano. Es opcional: apagado, nada cambia.
//
// La regla vive en `ReservaConfig.datos.alquileres` (`modulos.faltas` y `faltas`), que el sitio no ve. La misma cuenta la
// hace el panel en apps/web/src/modules/alquileres/datos/fidelidad.ts: si cambia una, cambia la otra.
//
// Puro: sin base y sin reloj.

export interface ReglaDeFaltas {
  /** Con cuántas faltas ya no reserva por el sitio. 0 = nunca. */
  tope: number;
  /** Cuántos meses pesa una falta. */
  meses: number;
}
export const FALTAS_DE_FABRICA: ReglaDeFaltas = { tope: 3, meses: 6 };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const entero = (v: unknown, min: number, max: number, si: number) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : si);

/** La regla del negocio, o null si no tiene el módulo prendido. */
export function reglaDeFaltas(datosConfig: unknown): ReglaDeFaltas | null {
  const a = obj(obj(datosConfig).alquileres);
  if (obj(a.modulos).faltas !== true) return null;
  const f = obj(a.faltas);
  return { tope: entero(f.tope, 0, 20, FALTAS_DE_FABRICA.tope), meses: entero(f.meses, 1, 24, FALTAS_DE_FABRICA.meses) };
}

/** Los últimos diez números: "3757 55-0101" y "+54 9 3757 550101" son el mismo. null si es muy corto para comparar. */
export function telefonoComparable(t: string | null | undefined): string | null {
  const n = (t ?? '').replace(/\D/g, '');
  return n.length >= 8 ? n.slice(-10) : null;
}

export interface Persona { clienteId?: string | null; telefono?: string | null; email?: string | null }

/** Si dos reservas son de la misma persona: la misma ficha, el mismo teléfono o el mismo email. */
export function esLaMisma(a: Persona, b: Persona): boolean {
  if (a.clienteId && a.clienteId === b.clienteId) return true;
  const tel = telefonoComparable(a.telefono);
  if (tel && tel === telefonoComparable(b.telefono)) return true;
  const mail = a.email?.trim().toLowerCase();
  return !!mail && mail === b.email?.trim().toLowerCase();
}

export interface Ausencia extends Persona { id: string }
/** Lo que el negocio anotó de una persona (registro `ficha`). */
export interface FichaDeFaltas extends Persona { bloqueado: boolean; perdonadas: string[] }

export function leerFicha(datos: unknown): FichaDeFaltas {
  const d = obj(datos);
  return {
    clienteId: typeof d.clienteId === 'string' ? d.clienteId : null, telefono: typeof d.telefono === 'string' ? d.telefono : null,
    bloqueado: d.bloqueado === true, perdonadas: Array.isArray(d.perdonadas) ? d.perdonadas.filter((x): x is string => typeof x === 'string') : [],
  };
}

/** Si esa persona no puede reservar por el sitio. `ausencias`: las que todavía pesan (dentro de los meses de la regla). */
export function estaFrenada(regla: ReglaDeFaltas, quien: Persona, ausencias: Ausencia[], fichas: FichaDeFaltas[]): boolean {
  const suyas = fichas.filter((f) => esLaMisma(f, quien));
  if (suyas.some((f) => f.bloqueado)) return true;
  if (regla.tope === 0) return false;
  const perdonadas = new Set(suyas.flatMap((f) => f.perdonadas));
  return ausencias.filter((a) => esLaMisma(a, quien) && !perdonadas.has(a.id)).length >= regla.tope;
}
