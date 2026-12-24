// Qué dice y adónde lleva cada notificación que llega al teléfono de alguien
// del equipo de Órbita. Lógica pura: se prueba sin base ni red
// (test/unit/notificaciones-equipo.unit-spec.ts).
//
// La app de celular (apps/mobile) es del equipo: muestra el superadmin. Lo que
// le llega es lo que la plataforma ya avisaba por mail a soporte o a
// ALERTAS_PLATAFORMA_EMAIL, más el alta de un negocio: cosas que piden que
// alguien las mire. No es un canal de los negocios: esos avisos (un pedido, una
// reserva) siguen yendo a la campana del panel y al mail del negocio.
//
// Cada aviso le llega a quien puede abrir la pantalla a la que lleva: los
// mismos roles que el menú del superadmin (apps/web, SuperAdminDashboard.tsx,
// navDelRol). Alguien de marketing no ve Soporte, así que no recibe sus avisos.

import type { RolDePlataforma } from '../common/decorators/platform-role.decorator';

export type EventoDelEquipo =
  // Un negocio abrió una consulta de soporte (desde su panel, desde la web pública o por WhatsApp).
  | 'soporte_consulta'
  // Un negocio volvió a escribir en una consulta que ya existía.
  | 'soporte_respuesta'
  // El dueño de un negocio pidió hablar con una persona por el WhatsApp de Órbita: Orbi dejó de contestarle.
  | 'consulta_humana'
  // Algo de cobros que no se resolvió solo y alguien tiene que mirar: un alta pagada que quedó
  // sin cuenta, dos suscripciones autorizadas, un cobro cuyo aviso se perdió (SubscriptionsService.avisarInterno).
  | 'cobro_para_revisar'
  // Se creó un negocio.
  | 'negocio_nuevo'
  // "Probar en este teléfono", desde el superadmin.
  | 'prueba';

/**
 * Los canales de Android (los crea la app, apps/mobile/src/notificaciones/aviso.ts).
 * Cada persona puede silenciar uno desde los ajustes del teléfono sin perder los
 * otros. Si un aviso llega con un canal que la app no creó, Android no lo
 * muestra: estos tres nombres no cambian.
 */
export type CanalDelEquipo = 'soporte' | 'negocios' | 'avisos';

const TODOS: readonly RolDePlataforma[] = ['SUPERADMIN', 'OPERATOR', 'MARKETING'];

interface DatosDelEvento {
  canal: CanalDelEquipo;
  /** Quién lo recibe: los roles que pueden abrir la pantalla a la que lleva. */
  roles: readonly RolDePlataforma[];
  /** La pantalla del superadmin que abre al tocarlo. */
  ruta: string;
}

export const EVENTOS_DEL_EQUIPO: Readonly<Record<EventoDelEquipo, DatosDelEvento>> = {
  soporte_consulta: { canal: 'soporte', roles: ['SUPERADMIN', 'OPERATOR'], ruta: '/superadmin?seccion=soporte' },
  soporte_respuesta: { canal: 'soporte', roles: ['SUPERADMIN', 'OPERATOR'], ruta: '/superadmin?seccion=soporte' },
  consulta_humana: { canal: 'soporte', roles: TODOS, ruta: '/superadmin?seccion=marketing' },
  // Lo que toca plata es de los fundadores (el mismo corte que PlatformAdminGuard).
  cobro_para_revisar: { canal: 'avisos', roles: ['SUPERADMIN'], ruta: '/superadmin?seccion=negocios' },
  negocio_nuevo: { canal: 'negocios', roles: TODOS, ruta: '/superadmin?seccion=negocios' },
  prueba: { canal: 'avisos', roles: TODOS, ruta: '/superadmin' },
};

/** Si a alguien con ese rol le corresponde el aviso. Un rol desconocido no recibe nada. */
export function leCorrespondeAlRol(rol: string | null | undefined, evento: EventoDelEquipo): boolean {
  return !!rol && (EVENTOS_DEL_EQUIPO[evento].roles as readonly string[]).includes(rol);
}

/** Lo que va en la notificación. La ruta y el canal salen del evento. */
export interface AvisoAlEquipo {
  evento: EventoDelEquipo;
  titulo: string;
  cuerpo: string;
}

/** Un mensaje para el servicio de Expo (https://docs.expo.dev/push-notifications/sending-notifications/). */
export interface MensajeAlEquipo {
  to: string;
  title: string;
  body: string;
  /** `ir`: la pantalla del superadmin. La app solo abre lo que empieza con /superadmin (apps/mobile, aviso.ts). */
  data: { ir: string; evento: EventoDelEquipo };
  sound: 'default';
  channelId: CanalDelEquipo;
  priority: 'high';
  ttl: number;
}

/** Una consulta de hace tres días ya no es una novedad: si el teléfono estuvo apagado más que eso, no llega. */
const VIDA_DEL_AVISO_S = 3 * 24 * 60 * 60;

const recortar = (texto: string, largo: number) => {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  return limpio.length > largo ? `${limpio.slice(0, largo - 1).trimEnd()}…` : limpio;
};

export function armarMensajeAlEquipo(token: string, aviso: AvisoAlEquipo): MensajeAlEquipo {
  const datos = EVENTOS_DEL_EQUIPO[aviso.evento];
  return {
    to: token,
    title: recortar(aviso.titulo, 100),
    body: recortar(aviso.cuerpo, 240),
    data: { ir: datos.ruta, evento: aviso.evento },
    sound: 'default',
    channelId: datos.canal,
    priority: 'high',
    ttl: VIDA_DEL_AVISO_S,
  };
}
