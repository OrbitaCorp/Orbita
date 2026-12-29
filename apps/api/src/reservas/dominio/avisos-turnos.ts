// Qué correos manda Órbita en Turnos y cuáles apagó el negocio (panel → Recordatorios y mensajes → Qué avisa Órbita).
// Se guarda en `datos.turnos.avisos` de la config, que arma el panel. La misma lista, con sus textos, está en
// apps/web/src/modules/turnos/datos/avisos.ts: si cambia acá, cambia allá (lo cuida su test).
//
// Los que no están en la lista salen siempre, porque quien reservó los necesita: reservó, quedó por confirmar, se
// confirmó, cambió de horario, se canceló, le tocó un lugar de la lista de espera, pagó la seña o le falta pagarla, y
// si nadie se lo confirmó. El recordatorio tiene su propio ajuste (ReservaConfig.recordatorioCanal).

/** Cada aviso con lo que vale mientras el negocio no lo tocó. */
export const AVISOS_TURNOS = {
  /** Al cliente, al día siguiente: gracias por venir, con el link para volver a reservar. */
  clienteGracias: true,
  /** Al cliente que no vino, al día siguiente. Apagado: es una conversación que muchos prefieren tener ellos. */
  clienteNoVino: false,
  /** Al dueño, lo que necesita que haga algo: un turno por confirmar (y si sigue así), uno que se cancela o cambia. */
  duenoTurnos: true,
  /** Al dueño: los turnos que entran ya confirmados y las señas que se pagan. Aparte: con muchos por día, cansa. */
  duenoConfirmados: true,
  /** Al dueño, a la mañana: los turnos de hoy. */
  duenoDia: true,
  /** Al dueño, los lunes: cómo fue la semana. */
  duenoSemana: true,
  /** A cada persona del equipo: los turnos nuevos, cancelados o cambiados de SU agenda. */
  equipoTurnos: true,
  /** A cada persona del equipo, a la mañana: sus turnos de hoy. */
  equipoDia: true,
  /** A cada persona del equipo: un pago o un adelanto que le registraron. */
  equipoPagos: true,
  /** A cada persona del equipo, los lunes: su semana. */
  equipoSemana: true,
} as const;
export type AvisoTurnos = keyof typeof AVISOS_TURNOS;

const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});

export function avisosDe(datos: unknown): Record<AvisoTurnos, boolean> {
  const guardado = { ...obj(obj(obj(datos).turnos).avisos) };
  // Hasta el 29/12 los dos del dueño eran uno solo: quien ya lo había apagado no empieza a recibir los confirmados.
  if (guardado.duenoTurnos === false) guardado.duenoConfirmados ??= false;
  return Object.fromEntries(Object.entries(AVISOS_TURNOS).map(([id, def]) => [id, typeof guardado[id] === 'boolean' ? guardado[id] : def])) as Record<AvisoTurnos, boolean>;
}

export interface PagoAlEquipo { id: string; personaId: string; monto: number; hasta: string; adelantos: number }

function pagosDe(datos: unknown): PagoAlEquipo[] {
  const lista = obj(obj(datos).turnos).pagosEquipo;
  return (Array.isArray(lista) ? lista : []).map(obj).flatMap((p) =>
    typeof p.id === 'string' && typeof p.personaId === 'string' && typeof p.monto === 'number' && Number.isFinite(p.monto) && typeof p.hasta === 'string'
      ? [{ id: p.id, personaId: p.personaId, monto: p.monto, hasta: p.hasta, adelantos: Array.isArray(p.adelantos) ? p.adelantos.length : 0 }] : []);
}

/** Los pagos que se registraron en este guardado: el panel manda `datos` entero, así que se compara con lo que había. */
export function pagosNuevos(antes: unknown, despues: unknown): PagoAlEquipo[] {
  const habia = new Set(pagosDe(antes).map((p) => p.id));
  return pagosDe(despues).filter((p) => !habia.has(p.id));
}

/** Si esa persona alquila su lugar: lo que se registra es un pago de ella al negocio, no al revés. */
export function alquila(datos: unknown, personaId: string): boolean {
  const personas = obj(obj(obj(datos).turnos).equipo).personas;
  const p = (Array.isArray(personas) ? personas : []).map(obj).find((x) => x.id === personaId);
  return obj(p?.pago).forma === 'alquiler';
}
