// 28 a 32. Los resúmenes a hora fija (../avisos-del-equipo.ts). Lógica pura: cuándo sale cada uno, de qué días habla y qué
// dice. Los números los junta resumenes.service.ts, con las mismas cuentas que muestra el superadmin.
//
// Sin nada para contar, el texto es null y no sale.

import { diaYHoraArgentina, fechaArgentina, inicioDeDiaArgentina, inicioDeMesArgentina } from '../../common/utils/hora-argentina';
import type { ModuloNegocio } from '../../platform/modulos-negocio';
import { lunesDe } from '../../weekly-reports/weekly-reports.service';
import type { EventoDelEquipo } from '../avisos-del-equipo';
import { cuantos, DIA, enLista, plata } from './textos';

interface Horario {
  evento: EventoDelEquipo;
  /** Hora argentina. Si a esa hora la API estaba caída, sale apenas vuelve; pasado `hasta`, ya no sirve y no sale. */
  desde: string;
  hasta: string;
  /** Qué días. `dia`: 0 = domingo. `fecha`: 'AAAA-MM-DD'. */
  toca: (hoy: { dia: number; fecha: string }) => boolean;
}

const LUNES = 1;
const siempre = () => true;
const losLunes: Horario['toca'] = ({ dia }) => dia === LUNES;

export const RESUMENES = {
  pendientes: { evento: 'resumen_pendientes', desde: '09:00', hasta: '12:00', toca: siempre },
  dia: { evento: 'resumen_del_dia', desde: '21:00', hasta: '24:00', toca: siempre },
  semana: { evento: 'resumen_semanal', desde: '09:00', hasta: '18:00', toca: losLunes },
  orbi: { evento: 'resumen_orbi', desde: '09:00', hasta: '18:00', toca: losLunes },
  mes: { evento: 'resumen_mensual', desde: '09:00', hasta: '18:00', toca: ({ fecha }) => fecha.endsWith('-01') },
} as const satisfies Record<string, Horario>;

export type Resumen = keyof typeof RESUMENES;

export function resumenesQueTocan(ahora: Date): Resumen[] {
  const { dia, hhmm } = diaYHoraArgentina(ahora);
  const hoy = { dia, fecha: fechaArgentina(ahora) };
  return (Object.keys(RESUMENES) as Resumen[]).filter((cual) => {
    const { desde, hasta, toca }: Horario = RESUMENES[cual];
    return hhmm >= desde && hhmm < hasta && toca(hoy);
  });
}

// ─── De qué días habla ──────────────────────────────────────────────────────

/** `hasta` no está incluido. */
export interface Rango {
  desde: Date;
  hasta: Date;
}

export function hoyEntero(ahora: Date): Rango {
  const desde = inicioDeDiaArgentina(fechaArgentina(ahora));
  return { desde, hasta: new Date(desde.getTime() + DIA) };
}

/** La semana que terminó el domingo y la de antes, de lunes a domingo. */
export function lasDosSemanas(ahora: Date): { semana: Rango; anterior: Rango } {
  const lunes = inicioDeDiaArgentina(lunesDe(ahora));
  const antes = (semanas: number) => new Date(lunes.getTime() - semanas * 7 * DIA);
  return { semana: { desde: antes(1), hasta: lunes }, anterior: { desde: antes(2), hasta: antes(1) } };
}

export const elMesPasado = (ahora: Date): Rango => ({ desde: inicioDeMesArgentina(ahora, -1), hasta: inicioDeMesArgentina(ahora) });

// ─── Qué dice ───────────────────────────────────────────────────────────────

export interface Texto {
  titulo: string;
  cuerpo: string;
}

/** «3 charlas, 2 consultas y 1 prueba»: sin lo que está en cero. */
const lasQueHay = (partes: readonly [n: number, uno: string, varios: string][]) =>
  enLista(partes.filter(([n]) => n > 0).map(([n, uno, varios]) => cuantos(n, uno, varios)));

/** 28. */
export function textoDePendientes(d: { charlas: number; consultas: number; vencidos: number; pruebas: number }): Texto | null {
  const total = d.charlas + d.consultas + d.vencidos + d.pruebas;
  if (total === 0) return null;
  const lista = lasQueHay([
    [d.charlas, 'conversación', 'conversaciones'],
    [d.consultas, 'consulta de soporte', 'consultas de soporte'],
    [d.vencidos, 'pago vencido', 'pagos vencidos'],
    [d.pruebas, 'prueba por vencer', 'pruebas por vencer'],
  ]);
  return { titulo: `Pendientes de hoy: ${total.toLocaleString('es-AR')}`, cuerpo: `${lista}.` };
}

/** 29. */
export function textoDelDia(d: { nuevos: number; pagos: number; cobrado: number; consultas: number }): Texto | null {
  const lista = lasQueHay([
    [d.nuevos, 'negocio nuevo', 'negocios nuevos'],
    [d.pagos, `pago por ${plata(d.cobrado)}`, `pagos por ${plata(d.cobrado)}`],
    [d.consultas, 'conversación derivada al equipo', 'conversaciones derivadas al equipo'],
  ]);
  return lista ? { titulo: 'Resumen del día', cuerpo: `${lista}.` } : null;
}

export interface NumerosDeLaSemana {
  nuevos: number;
  bajas: number;
  cobrado: number;
}

/** 30. `vinieronPor`: de dónde vino cada cliente nuevo («la web», «WhatsApp»), uno por cliente. null: no se sabe. */
export function textoDeLaSemana(semana: NumerosDeLaSemana, anterior: NumerosDeLaSemana, vinieronPor: readonly (string | null)[]): Texto | null {
  if (![semana, anterior].some((s) => s.nuevos || s.bajas || s.cobrado)) return null;
  const nuevos = semana.nuevos ? cuantos(semana.nuevos, 'negocio nuevo', 'negocios nuevos') : 'Ningún negocio nuevo';
  const cobrado = semana.cobrado
    ? `Ingresos: ${plata(semana.cobrado)}, ${comparado(semana.cobrado, anterior.cobrado, plata)}.`
    : anterior.cobrado
      ? `Sin ingresos; la semana anterior, ${plata(anterior.cobrado)}.`
      : '';
  const partes = [
    `${nuevos}, ${comparado(semana.nuevos, anterior.nuevos, String)}.`,
    semana.bajas ? `${cuantos(semana.bajas, 'baja', 'bajas')}.` : '',
    cobrado,
    deDondeVinieron(vinieronPor),
  ];
  return { titulo: 'Resumen de la semana', cuerpo: partes.filter(Boolean).join(' ') };
}

/** «2 más que la anterior», «$20.000 menos que la anterior», «igual que la anterior». */
function comparado(ahora: number, antes: number, decir: (n: number) => string): string {
  if (ahora === antes) return 'igual que la anterior';
  return `${decir(Math.abs(ahora - antes))} ${ahora > antes ? 'más' : 'menos'} que la anterior`;
}

const ORIGENES_A_LA_VISTA = 3;

function deDondeVinieron(vinieronPor: readonly (string | null)[]): string {
  const veces = new Map<string, number>();
  for (const por of vinieronPor) if (por) veces.set(por, (veces.get(por) ?? 0) + 1);
  const origenes = [...veces].sort((a, b) => b[1] - a[1]).slice(0, ORIGENES_A_LA_VISTA);
  if (origenes.length === 0) return '';
  const resto = vinieronPor.length - origenes.reduce((n, [, v]) => n + v, 0);
  if (origenes.length === 1 && resto === 0) return `${vinieronPor.length === 1 ? 'Llegó' : 'Llegaron'} por ${origenes[0][0]}.`;
  const lista = origenes.map(([por, v]) => `${v} por ${por}`);
  return `Llegaron ${enLista(resto ? [...lista, `${resto} por otra vía`] : lista)}.`;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MODULO: Readonly<Record<ModuloNegocio, string>> = { TIENDA: 'Tienda', TURNOS: 'Turnos', ALQUILERES: 'Alquileres', GIMNASIO: 'Gimnasio', POS: 'POS' };

/** 31. `mes`: 'AAAA-MM'. `gastado`: en dólares, como en Costos; null si ese mes no tiene ninguno cargado. Metas no hay: el sistema no las guarda. */
export function textoDelMes(mes: string, d: { cobrado: number; gastado: number | null; activos: readonly { modulo: ModuloNegocio; cuantos: number }[] }): Texto | null {
  const activos = d.activos.filter((a) => a.cuantos > 0).map((a) => `${a.cuantos} de ${MODULO[a.modulo]}`);
  if (!d.cobrado && !d.gastado && activos.length === 0) return null;
  const partes = [
    d.cobrado ? `Ingresos: ${plata(d.cobrado)}.` : 'Sin ingresos.',
    d.gastado === null ? '' : `Gastos: US$ ${Math.round(d.gastado).toLocaleString('es-AR')}.`,
    activos.length ? `Clientes activos: ${enLista(activos)}.` : '',
  ];
  return { titulo: `Resumen de ${MESES[Number(mes.slice(5)) - 1]}`, cuerpo: partes.filter(Boolean).join(' ') };
}

/** 32. `noSupo`: de las que nos pasó, en cuántas fue porque no supo qué contestar. */
export function textoDeOrbi(d: { resolvio: number; nosPaso: number; noSupo: number }): Texto | null {
  if (!d.resolvio && !d.nosPaso) return null;
  const cuerpo = d.resolvio
    ? `Resolvió ${cuantos(d.resolvio, 'conversación', 'conversaciones')} y ${d.nosPaso ? `derivó ${d.nosPaso.toLocaleString('es-AR')} al equipo` : 'no derivó ninguna'}.`
    : `Derivó ${cuantos(d.nosPaso, 'conversación', 'conversaciones')} al equipo y no resolvió ninguna.`;
  return { titulo: 'Resumen semanal de Orbi', cuerpo: `${cuerpo}${d.noSupo ? ` En ${d.noSupo.toLocaleString('es-AR')} no supo qué responder.` : ''}` };
}
