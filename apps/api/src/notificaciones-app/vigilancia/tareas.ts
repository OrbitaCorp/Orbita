// 24. Falló una tarea automática (../avisos-del-equipo.ts). Lógica pura: lo que se lee y se anota está en vigilancia.service.ts.
//
// Son dos casos:
//   - Un trabajo de Cloud Scheduler terminó con error, quedó a medias o no corrió. Está en cron_runs (CronRunsService).
//   - Un paso de una corrida no salió. No la corta (InternalCronController lo anota y sigue con lo demás), así que hay que
//     recordarlo aparte: tabla avisos_equipo_estado, una fila por grupo.

import { createHash } from 'crypto';
import { diaYHoraArgentina, fechaArgentina, inicioDeDiaArgentina } from '../../common/utils/hora-argentina';
import { CronRunsService } from '../../internal-cron/cron-runs.service';
import { lunesDe } from '../../weekly-reports/weekly-reports.service';
import { cuantos, DIA, duracion, enLista, HORA, MINUTO, type AvisoConClave } from './textos';

const LARGO_DEL_ERROR = 80;

/** Con qué falló, en una línea. Va entre « » como todo lo que no escribimos nosotros. */
function conQueFallo(error: string | null | undefined): string {
  // Prisma pone la explicación en el último renglón.
  const renglon = (error ?? '').split('\n').map((r) => r.trim()).filter(Boolean).pop()?.replace(/[«»]/g, '') ?? '';
  return renglon && `Error: «${renglon.length > LARGO_DEL_ERROR ? `${renglon.slice(0, LARGO_DEL_ERROR).trimEnd()}…` : renglon}»`;
}

const enUnTexto = (partes: (string | undefined)[]) => partes.filter(Boolean).join(' ');

// ─── La corrida entera ──────────────────────────────────────────────────────

/** Si Cloud Scheduler la va a reintentar, lo hace antes de esto. */
const ESPERA_DEL_REINTENTO = 10 * MINUTO;
/** Sin terminar después de esto, la instancia se apagó en el medio (lo mismo que CronRunsService). */
const COLGADA = 30 * MINUTO;

export type Trabajo = 'nightly-subscriptions-maintenance' | 'resumen-diario' | 'reporte-semanal';

export interface CorridaEsperada {
  job: Trabajo;
  runKey: string;
  /** Desde cuándo es la ventana de esa corrida. */
  inicio: Date;
  /** Si a esta hora no hay fila, no corrió. Con horas de margen: si alguien le cambia el horario en la consola, no avisa de más. */
  limite: Date;
}

export interface Corrida {
  startedAt: Date;
  finishedAt: Date | null;
  ok: boolean | null;
  detalle: string | null;
}

/** Las corridas que hoy tendrían que estar hechas, o que ya se sabe si fallaron. */
export function corridasParaMirar(ahora: Date): CorridaEsperada[] {
  const dia = (fecha: string, mas: number) => fechaArgentina(new Date(inicioDeDiaArgentina(fecha).getTime() + mas * DIA));
  const aLas6 = (fecha: string) => new Date(inicioDeDiaArgentina(fecha).getTime() + 6 * HORA);
  const hoy = fechaArgentina(ahora);
  const ayer = dia(hoy, -1);
  const lunes = lunesDe(ahora);
  return [
    { job: 'nightly-subscriptions-maintenance', runKey: hoy, inicio: inicioDeDiaArgentina(hoy), limite: aLas6(hoy) },
    { job: 'resumen-diario', runKey: ayer, inicio: inicioDeDiaArgentina(ayer), limite: aLas6(hoy) },
    { job: 'resumen-diario', runKey: hoy, inicio: inicioDeDiaArgentina(hoy), limite: aLas6(dia(hoy, 1)) },
    {
      job: 'reporte-semanal',
      // La clave de la semana sale de la fecha en UTC: se arma con la hora a la que corre, no con la de ahora.
      runKey: CronRunsService.claveDeLaSemana(new Date(`${lunes}T09:00:00Z`)),
      inicio: inicioDeDiaArgentina(lunes),
      limite: aLas6(dia(lunes, 1)),
    },
  ];
}

export type ComoFallo = 'con error' | 'a medias' | 'no corrió';

/** Qué le pasó a esa corrida, o null si está bien o todavía hay que esperar. Lo de antes de `desde` no cuenta. */
export function comoFallo(esperada: CorridaEsperada, corrida: Corrida | undefined, ahora: Date, desde: Date): ComoFallo | null {
  if (!corrida) return ahora >= esperada.limite && esperada.limite >= desde ? 'no corrió' : null;
  if (corrida.ok || corrida.startedAt < desde) return null;
  const pasaron = ahora.getTime() - (corrida.finishedAt ?? corrida.startedAt).getTime();
  if (corrida.finishedAt) return pasaron >= ESPERA_DEL_REINTENTO ? 'con error' : null;
  return pasaron >= COLGADA ? 'a medias' : null;
}

const COMO_SE_DICE: Readonly<Record<ComoFallo, string>> = { 'con error': 'Falló', 'a medias': 'Quedó incompleto', 'no corrió': 'No se ejecutó' };

const noLesLlego = (n: number) => (n === 0 ? 'Todos lo recibieron igual.' : `${cuantos(n, 'negocio no lo recibió', 'negocios no lo recibieron')}.`);

const TRABAJOS: Readonly<Record<Trabajo, { nombre: string; afecta: (n: number) => string }>> = {
  'nightly-subscriptions-maintenance': {
    nombre: 'el control de los cobros',
    afecta: (n) =>
      n === 0 ? 'No había suscripciones vencidas.' : `${cuantos(n, 'suscripción vencida puede', 'suscripciones vencidas pueden')} haber quedado sin revisar.`,
  },
  'resumen-diario': {
    nombre: 'el resumen del día de los negocios',
    afecta: noLesLlego,
  },
  'reporte-semanal': {
    nombre: 'el aviso del reporte semanal',
    afecta: noLesLlego,
  },
};

export const claveDeLaCorrida = ({ job, runKey }: Pick<CorridaEsperada, 'job' | 'runKey'>) => `tarea:${job}:${runKey}`;

/** `afectados`: null si no se pudo contar. */
export function avisoDeCorrida(esperada: CorridaEsperada, como: ComoFallo, detalle: string | null, afectados: number | null): AvisoConClave {
  const { nombre, afecta } = TRABAJOS[esperada.job];
  return {
    evento: 'tarea_fallida',
    titulo: `${COMO_SE_DICE[como]} ${nombre}`,
    cuerpo: enUnTexto([afectados === null ? undefined : afecta(afectados), conQueFallo(detalle)]) || 'El detalle está en el registro de la API.',
    asunto: `tarea:${esperada.job}`,
    unaVez: claveDeLaCorrida(esperada),
  };
}

// ─── Un paso adentro de una corrida ──────────────────────────────────────────

/** Los pasos que InternalCronController deja seguir si uno falla, con el nombre que tienen en el log. */
export const PASOS = {
  // Cada 5 minutos.
  'Publicaciones de Instagram': { nombre: 'las publicaciones programadas de Instagram', afecta: 'Frena también los recordatorios, los dominios y los calendarios.' },
  'Moderación de comentarios de Instagram': { nombre: 'la moderación de comentarios de Instagram' },
  'Reservas retenidas vencidas': { nombre: 'el vencimiento de las reservas sin confirmar' },
  'Habilitación de ARCA': { nombre: 'la habilitación automática de facturas', afecta: 'Quien espera facturar no queda habilitado solo.' },
  'Cierre de lote de Payway': { nombre: 'el cierre de los posnet de Payway', afecta: 'A los comercios no se les acredita lo que cobraron con tarjeta.' },
  'Reservas sin seña': { nombre: 'el control de las reservas sin seña', afecta: 'No se liberan las que no pagaron.' },
  'Esperas de horarios pasados': { nombre: 'la limpieza de las listas de espera' },
  'Verificación automática de dominios': { nombre: 'la verificación de dominios', afecta: 'Los dominios nuevos no se activan solos.' },
  'Calendarios externos de reservas': { nombre: 'los calendarios de Airbnb', afecta: 'Se pueden reservar fechas que ya están ocupadas.' },
  'Recordatorios de reservas': { nombre: 'los recordatorios de reservas por correo', afecta: 'Los clientes no los reciben.' },
  'Recordatorios por WhatsApp': { nombre: 'los recordatorios de reservas por WhatsApp', afecta: 'Los clientes no los reciben.' },
  '"Te toca volver"': { nombre: 'los avisos de Te toca volver' },
  'Mensajes de turnos por WhatsApp': { nombre: 'los mensajes de turnos por WhatsApp' },
  'turnos-del-dia': { nombre: 'los correos con los turnos del día' },
  'turnos-semana': { nombre: 'los correos con los turnos de la semana' },
  'turnos-despues': { nombre: 'los correos de después del turno' },
  'turnos-puntos': { nombre: 'los avisos de puntos por vencer' },
  'turnos-membresias': { nombre: 'los avisos de membresías por vencer' },
  'pos-manana': { nombre: 'los correos de la mañana del punto de venta' },
  'turnos-mostrador': { nombre: 'la limpieza de los pedidos del mostrador' },
  'Turnos pendientes': { nombre: 'los avisos de turnos sin confirmar y señas sin pagar' },
  'Retomar charlas de WhatsApp': { nombre: 'el seguimiento de las conversaciones de WhatsApp' },
  'Primeros pasos por WhatsApp': { nombre: 'los primeros pasos por WhatsApp' },
  'Muestras por WhatsApp': { nombre: 'las muestras por WhatsApp' },
  'Plantilla del reporte semanal': { nombre: 'la plantilla del reporte semanal' },
  'Plantillas de pedido nuevo': { nombre: 'las plantillas de pedido nuevo' },
  'Plantillas de seguimiento': { nombre: 'las plantillas de Seguimiento' },
  'Aviso de pago por WhatsApp': { nombre: 'los avisos de pago por WhatsApp', afecta: 'A quien se le vence el plan no le llega el link para pagar.' },
  'Aviso de pruebas vencidas por WhatsApp': { nombre: 'los avisos de prueba vencida', afecta: 'Quien terminó la prueba no recibe cómo pagar.' },
  'Captación por WhatsApp': { nombre: 'la captación por WhatsApp' },
  'Aviso a los dueños por WhatsApp': { nombre: 'el aviso a los dueños por WhatsApp' },
  // A la medianoche.
  'Links de activación pendientes': { nombre: 'los links de pago pendientes', afecta: 'Alguien que ya pagó puede seguir sin su plan.' },
  'Descuentos de activación': { nombre: 'los descuentos de activación', afecta: 'Puede haber cobros que sigan con descuento.' },
  'Retención de logs': { nombre: 'la limpieza de registros viejos' },
  'Vencimiento de dominios': { nombre: 'los avisos de dominios por vencer', afecta: 'Los dueños no los recibieron.' },
  'Recordatorios de verificación de email': { nombre: 'los recordatorios para verificar el correo' },
  'Fechas de la demo': { nombre: 'las fechas de la tienda de ejemplo' },
  'Sincronización de costos': { nombre: 'la actualización de los costos', afecta: 'El gasto del mes quedó sin actualizar.' },
  'Search Console': { nombre: 'el envío de las tiendas a Google' },
  'Tokens de Instagram': { nombre: 'la renovación de los permisos de Instagram', afecta: 'Si sigue así, se desconectan las cuentas de los negocios.' },
  // Los lunes.
  'Reporte semanal con link': { nombre: 'el reporte semanal' },
} as const satisfies Record<string, { nombre: string; afecta?: string }>;

export type Paso = keyof typeof PASOS;

/** Un paso que no salió en una corrida. */
export interface Falla {
  paso: Paso;
  error: string;
  /** Si se pudo contar a quiénes afectó, en lugar de lo que dice PASOS. */
  afecta?: string;
}

/** Cada cuánto corren: de ahí sale cuándo una falla es de verdad. Mientras un paso siga fallando, se avisa una vez cada `repite`. */
const GRUPOS = {
  // Vuelve a intentarlo enseguida: cuenta si a los 10 minutos sigue fallando. Si anda y falla a cada rato es la misma falla.
  'cada-5': { aguanta: 10 * MINUTO, repite: DIA, vaYViene: true },
  // Una corrida bien es que se arregló: si después falla, es otra.
  noche: { aguanta: 0, repite: 6.5 * DIA, vaYViene: false },
  semana: { aguanta: 0, repite: 6.5 * DIA, vaYViene: false },
} as const;

export type Grupo = keyof typeof GRUPOS;
export const LOS_GRUPOS = Object.keys(GRUPOS) as Grupo[];
/** Dónde queda anotado (tabla avisos_equipo_estado). */
export const claveDelGrupo = (grupo: Grupo) => `tareas:${grupo}`;

interface Anotada {
  /** Desde cuándo falla. null: ya anda, y queda anotada un tiempo para no repetir el aviso si vuelve a fallar enseguida. */
  desde: string | null;
  error: string;
  afecta?: string;
  /** Cuándo se avisó. */
  avisada?: string;
}

export type Anotadas = Partial<Record<Paso, Anotada>>;

const lasAnotadas = (anotadas: Anotadas) => Object.entries(anotadas) as [Paso, Anotada][];
const pasoDesde = (iso: string, ahora: Date) => ahora.getTime() - Date.parse(iso);

/** Lo anotado después de una corrida: lo que ya venía fallando conserva desde cuándo, y lo que se arregló sale solo. */
export function anotarFallas(antes: Anotadas, fallas: readonly Falla[], grupo: Grupo, ahora: Date): Anotadas {
  const sigueAvisada = (una?: Anotada) => (una?.avisada && pasoDesde(una.avisada, ahora) < GRUPOS[grupo].repite ? { avisada: una.avisada } : null);
  const despues: Anotadas = {};
  for (const [paso, una] of lasAnotadas(antes)) {
    const avisada = GRUPOS[grupo].vaYViene && sigueAvisada(una);
    if (avisada) despues[paso] = { desde: null, error: una.error, ...avisada };
  }
  for (const { paso, error, afecta } of fallas) {
    despues[paso] = { desde: antes[paso]?.desde ?? ahora.toISOString(), error: error.slice(-300), ...(afecta ? { afecta } : {}), ...sigueAvisada(antes[paso]) };
  }
  return despues;
}

export function marcarAvisadas(anotadas: Anotadas, pasos: readonly Paso[], ahora: Date): Anotadas {
  const despues = { ...anotadas };
  for (const paso of pasos) {
    const una = despues[paso];
    if (una) despues[paso] = { ...una, avisada: ahora.toISOString() };
  }
  return despues;
}

/** Los pasos de un grupo que hay que avisar ahora. */
export const porAvisar = (anotadas: Anotadas, grupo: Grupo, ahora: Date): Paso[] =>
  lasAnotadas(anotadas)
    .filter(([paso, { desde, avisada }]) => paso in PASOS && !!desde && !avisada && pasoDesde(desde, ahora) >= GRUPOS[grupo].aguanta)
    .map(([paso]) => paso);

const MAXIMO_EN_LA_LISTA = 3;

/** Uno solo aunque hayan fallado varios: casi siempre es por lo mismo. */
export function avisoDePasos(pasos: readonly Paso[], anotadas: Anotadas, grupo: Grupo, ahora: Date): AvisoConClave {
  const [primero] = pasos;
  const { desde, error, afecta } = anotadas[primero]!;
  const hace = pasoDesde(desde!, ahora);
  // Si sigue fallando cuando se vuelve a avisar, la clave es otra.
  const cuales = pasos.map((p) => `${p}@${anotadas[p]?.desde}`).sort().join('|');
  const clave = createHash('sha256').update(`${cuales}#${Math.floor(hace / GRUPOS[grupo].repite)}`).digest('hex').slice(0, 16);
  const comun = { evento: 'tarea_fallida', asunto: claveDelGrupo(grupo), unaVez: `${claveDelGrupo(grupo)}:${clave}` } as const;
  // Lo de cada 5 minutos está fallando ahora; lo demás falló en su corrida.
  const ahoraMismo = grupo === 'cada-5';
  const cuando = {
    'cada-5': hace < DIA ? `Desde las ${diaYHoraArgentina(new Date(desde!)).hhmm}.` : `Desde hace ${duracion(hace)}.`,
    noche: 'Se vuelve a intentar a la medianoche.',
    semana: undefined,
  }[grupo];

  if (pasos.length === 1) {
    const { nombre, afecta: siempre }: { nombre: string; afecta?: string } = PASOS[primero];
    const varios = /^(los|las) /.test(nombre);
    return {
      ...comun,
      titulo: `${ahoraMismo ? (varios ? 'Fallan' : 'Falla') : varios ? 'Fallaron' : 'Falló'} ${nombre}`,
      cuerpo: enUnTexto([afecta ?? siempre, cuando, conQueFallo(error)]),
    };
  }
  const nombres: string[] = pasos.slice(0, MAXIMO_EN_LA_LISTA).map((p) => PASOS[p].nombre);
  if (pasos.length > MAXIMO_EN_LA_LISTA) nombres.push(`${pasos.length - MAXIMO_EN_LA_LISTA} más`);
  const lista = enLista(nombres);
  return {
    ...comun,
    titulo: `${ahoraMismo ? 'Fallan' : 'Fallaron'} ${pasos.length} tareas automáticas`,
    cuerpo: enUnTexto([`${lista.charAt(0).toUpperCase()}${lista.slice(1)}.`, cuando]),
  };
}

/**
 * Lo que quedó sin mandar del reporte de los lunes, de `tiendas` que lo reciben. `resultado`: null si el envío se cortó.
 * Devuelve null si les llegó a todas.
 */
export function faltaronEnElReporte(tiendas: number, resultado: { reportes: number; sinCanal: number } | null): string | null {
  if (!resultado) {
    const cortado = 'Se cortó antes de terminar';
    return tiendas ? `${cortado}: puede faltar${tiendas === 1 ? 'le' : 'les'} a ${cuantos(tiendas, 'tienda', 'tiendas')}.` : `${cortado}.`;
  }
  const faltaron = Math.max(0, tiendas - resultado.reportes) + resultado.sinCanal;
  if (faltaron === 0) return null;
  return `No se envió a ${faltaron < tiendas ? `${faltaron} de ${tiendas} tiendas` : cuantos(faltaron, 'tienda', 'tiendas')}.`;
}
