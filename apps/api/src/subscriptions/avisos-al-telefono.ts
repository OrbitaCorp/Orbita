// Lo que le llega al teléfono del equipo sobre los clientes y sus pagos: los avisos 8 a 13 de la lista de los socios
// (notificaciones-app/avisos-del-equipo.ts, donde está quién los recibe, qué pantalla abren y si suenan). Acá, el texto y
// cuándo se repiten.

import { citar, type AvisoAlEquipo } from '../notificaciones-app/avisos-del-equipo';
import { fmtPesos } from '../common/utils/pesos';
import type { ModuloAlta } from '../onboarding/modulos-alta';
import type { Origen } from '../wizard-analytics/origen';
import { esPlanTurnos, NOMBRE_PLAN_TURNOS } from './planes-turnos';

export interface NegocioDelAviso {
  id: string;
  name: string;
}

/** Mercado Pago reintenta un cobro rechazado varias veces en pocos días, y hay avisos que el barrido repite cada noche. */
export const UNA_SEMANA_MS = 7 * 24 * 60 * 60_000;

const MODULO: Readonly<Record<ModuloAlta | 'turismo', string>> = {
  tienda: 'Tienda',
  turnos: 'Turnos',
  alquileres: 'Alquileres',
  gimnasio: 'Gimnasio',
  pos: 'Punto de venta',
  turismo: 'Turismo',
};

const VINO_POR: Readonly<Record<Origen | 'captacion', string>> = {
  anuncio_instagram: 'un anuncio de Instagram',
  anuncio_facebook: 'un anuncio de Facebook',
  anuncio_google: 'un anuncio de Google',
  anuncio_otro: 'un anuncio',
  instagram: 'Instagram',
  facebook: 'Facebook',
  google: 'Google',
  whatsapp: 'WhatsApp',
  otro_sitio: 'otra página',
  directo: 'la web',
  captacion: 'la captación',
};

/** 8. Se registró alguien. Es un solo aviso: la cuenta y su negocio nacen juntos, y si ya pagó el primer mes lo dice acá. */
export function avisoDeAlta(d: {
  negocio: NegocioDelAviso;
  modulo: ModuloAlta | 'turismo';
  vinoPor: Origen | 'captacion';
  entro: { diasGratis: number } | { pago: number } | 'codigo';
  /** Quien ya tenía cuenta y sumó otro espacio. */
  yaTeniaCuenta?: boolean;
}): AvisoAlEquipo {
  const entro =
    d.entro === 'codigo' ? 'con un código del 100%' : 'pago' in d.entro ? `ya pagó el primer mes: ${fmtPesos(d.entro.pago)}` : `con los ${d.entro.diasGratis} días gratis`;
  return {
    evento: 'negocio_nuevo',
    titulo: `Negocio nuevo: ${d.negocio.name}`,
    cuerpo: `Vino por ${VINO_POR[d.vinoPor]}. ${MODULO[d.modulo]}, ${entro}.${d.yaTeniaCuenta ? ' Ya tenía otro negocio en Órbita.' : ''}`,
    negocioId: d.negocio.id,
    asunto: `alta:${d.negocio.id}`,
  };
}

/** 8. Uno que no entró por el alta de la web ni por WhatsApp: el registro directo o el superadmin. */
export const avisoDeAltaDirecta = (negocio: NegocioDelAviso, como: string): AvisoAlEquipo => ({
  evento: 'negocio_nuevo',
  titulo: `Negocio nuevo: ${negocio.name}`,
  cuerpo: como,
  negocioId: negocio.id,
  asunto: `alta:${negocio.id}`,
});

const nombreDelPlan = (plan: string, turnosPlan?: string | null): string =>
  esPlanTurnos(turnosPlan)
    ? `${NOMBRE_PLAN_TURNOS[turnosPlan]} de Turnos`
    : plan.endsWith('Avanzado')
      ? `${plan.slice(0, -'Avanzado'.length)} con Avanzado`
      : plan;

/**
 * 10. Entró un pago. Una sola vez por pago: Mercado Pago avisa el mismo cobro por dos lados, y la vuelta del navegador
 * lo confirma casi al mismo tiempo.
 */
export function avisoDePago(
  negocio: NegocioDelAviso,
  d: { pagoId: string; monto: number; /** null: la suscripción tiene un plan que no existe, y el cobro no la renovó. */ plan: string | null; turnosPlan?: string | null; primero?: 'pago' | 'débito automático' },
): AvisoAlEquipo {
  const monto = fmtPesos(d.monto);
  return {
    evento: 'pago_recibido',
    titulo: `Pago recibido: ${negocio.name}`,
    cuerpo: d.plan
      ? `Plan ${nombreDelPlan(d.plan, d.turnosPlan)}${d.primero ? `, primer ${d.primero}` : ''}: ${monto}.`
      : `Pagó ${monto}, pero no se le renovó solo: hay que revisar qué plan tiene.`,
    negocioId: negocio.id,
    asunto: `pago:${negocio.id}`,
    unaVez: `pago:${d.pagoId}`,
  };
}

/** 11. No se le pudo cobrar: el débito automático, o el pago que hizo desde el panel. Uno por semana; si después paga, el otro aviso lo reemplaza. */
export const avisoDePagoRechazado = (negocio: NegocioDelAviso, desdeElPanel = false): AvisoAlEquipo => ({
  evento: 'pago_rechazado',
  titulo: `Pago rechazado: ${negocio.name}`,
  cuerpo: desdeElPanel ? 'Quiso pagar su plan y Mercado Pago no le aceptó el pago.' : 'Mercado Pago no pudo cobrar la tarjeta.',
  negocioId: negocio.id,
  asunto: `pago:${negocio.id}`,
  esperaMs: UNA_SEMANA_MS,
});

/** 12. Se le terminó la gracia: la tienda dejó de verse. */
export function avisoDeSuspension(negocio: NegocioDelAviso, sub: { origin: string; esPrueba?: boolean; gracePeriodDays: number }): AvisoAlEquipo {
  const dias = sub.gracePeriodDays;
  return {
    evento: 'negocio_suspendido',
    titulo: `Se suspendió ${negocio.name}`,
    cuerpo:
      sub.origin === 'COMP'
        ? `Terminó ${sub.esPrueba ? 'la prueba gratis' : 'la cortesía'} y pasaron ${dias} días sin elegir un plan.`
        : `Pasaron los ${dias} días de gracia sin pagar.`,
    negocioId: negocio.id,
    asunto: `suspendido:${negocio.id}`,
  };
}

/** 13. Pidió la baja desde su panel. */
export function avisoDeBaja(negocio: NegocioDelAviso, motivo: string | undefined, diasParaVolver: number): AvisoAlEquipo {
  // Sin el punto final de quien lo escribió: el de la frase va después de las comillas.
  const porQue = motivo?.replace(/[\s.]+$/, '');
  return {
    evento: 'negocio_baja',
    titulo: `${negocio.name} canceló su plan`,
    cuerpo: `${porQue ? `Motivo: ${citar(porQue)}.` : 'No dejó el motivo.'} Tiene ${diasParaVolver} días para volver.`,
    negocioId: negocio.id,
    asunto: `baja:${negocio.id}`,
  };
}

/** 9. La baja quedó hecha, pero Mercado Pago no dejó cancelar el débito: si nadie lo corta, se le sigue cobrando. */
export const avisoDeDebitoSinCortar = (negocio: NegocioDelAviso): AvisoAlEquipo => ({
  evento: 'cobro_para_revisar',
  titulo: `Hay que cortar el débito de ${negocio.name}`,
  cuerpo: 'Se dio de baja y Mercado Pago no dejó cancelar la suscripción. Hay que cancelarla a mano.',
  negocioId: negocio.id,
  asunto: `debito-vivo:${negocio.id}`,
});

/** 9. Se le cobró a quien ya se había ido. */
export const avisoDeCobroTrasLaBaja = (negocio: NegocioDelAviso, pagoId: string): AvisoAlEquipo => ({
  evento: 'cobro_para_revisar',
  titulo: `Se le cobró a ${negocio.name} después de la baja`,
  cuerpo: 'La suscripción seguía viva en Mercado Pago. Revisá si hay que devolverle el pago.',
  negocioId: negocio.id,
  asunto: `cobro-tras-la-baja:${negocio.id}`,
  unaVez: `cobro-tras-la-baja:${pagoId}`,
});
