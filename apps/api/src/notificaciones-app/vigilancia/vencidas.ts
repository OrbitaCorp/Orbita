// Aparte del PDF, pedido por Ale (30/12/2026). A un negocio se le terminó el período (lo que pagó, la prueba gratis o una
// cortesía) y todavía no pagó el que sigue: corren los días de gracia. Si no paga, lo próximo es el aviso 12 (avisoDeSuspension,
// en subscriptions/avisos-al-telefono.ts). Lógica pura: lo que se lee de la base está en vigilancia.service.ts.

import { diaYHoraArgentina } from '../../common/utils/hora-argentina';
import { esHoraDeDescanso, recortar } from '../avisos-del-equipo';
import { RESUMENES } from './resumenes';
import { cuantos, DIA, enLista, type AvisoConClave } from './textos';

export interface SuscripcionVencida {
  id: string;
  /** PAID, o COMP si es una cortesía (con `esPrueba`, la prueba gratis). */
  origin: string;
  esPrueba: boolean;
  gracePeriodDays: number;
  currentPeriodEnd: Date;
  business: { id: string; name: string };
}

/** Hasta esta cantidad, cada una va en su aviso, que abre la ficha del negocio. Más juntas son uno solo, con los nombres. */
export const DE_A_UNA = 3;
const NOMBRES_A_LA_VISTA = 4;

/**
 * De 9 a 22. Las marca el mantenimiento de la medianoche, y a esa hora no lo lee nadie: esperan al resumen de lo pendiente,
 * que dice cuántas son pero no de quién.
 */
export const esHoraDeLasVencidas = (ahora: Date): boolean => diaYHoraArgentina(ahora).hhmm >= RESUMENES.pendientes.desde && !esHoraDeDescanso(ahora);

/** Una por período: si paga y vuelve a vencer, es otra. */
export const claveDeLaVencida = ({ id, currentPeriodEnd }: Pick<SuscripcionVencida, 'id' | 'currentPeriodEnd'>): string => `vencida:${id}:${currentPeriodEnd.toISOString()}`;

export function avisoDeVencida(vencida: SuscripcionVencida, ahora: Date): AvisoConClave {
  const { origin, esPrueba, gracePeriodDays, currentPeriodEnd, business } = vencida;
  const [que, hacer] = origin === 'COMP' ? [`Terminó la ${esPrueba ? 'prueba gratis' : 'cortesía'}`, 'elegir un plan'] : ['No registró el pago del nuevo período', 'hacerlo'];
  // La misma cuenta que el correo que recibe el dueño (SubscriptionsService.processLifecycleNotices).
  const quedan = gracePeriodDays - Math.floor((ahora.getTime() - currentPeriodEnd.getTime()) / DIA);
  return {
    evento: 'suscripcion_vencida',
    titulo: `Suscripción vencida: ${business.name}`,
    cuerpo: `${que}. ${quedan > 0 ? `Tiene ${cuantos(quedan, 'día', 'días')} para ${hacer} antes de que se suspenda.` : 'Se suspende hoy a la medianoche si no paga.'}`,
    negocioId: business.id,
    // El de sus pagos: en el iPhone, «Pago recibido» reemplaza a este.
    asunto: `pago:${business.id}`,
    unaVez: claveDeLaVencida(vencida),
  };
}

/** Varias juntas, de la que venció último a la primera. */
export function avisoDeVencidas(vencidas: readonly SuscripcionVencida[]): AvisoConClave {
  const nombres = vencidas.slice(0, NOMBRES_A_LA_VISTA).map((v) => recortar(v.business.name, 40));
  const resto = vencidas.length - nombres.length;
  return {
    evento: 'suscripcion_vencida',
    titulo: cuantos(vencidas.length, 'suscripción vencida', 'suscripciones vencidas'),
    cuerpo: `${enLista([...nombres, ...(resto > 0 ? [`${resto} más`] : [])])}. Todavía pueden pagar antes de que se suspendan.`,
    unaVez: `varias:${claveDeLaVencida(vencidas[0])}`,
  };
}
