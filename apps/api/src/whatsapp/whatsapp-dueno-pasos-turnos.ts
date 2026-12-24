// Los primeros pasos de quien creó su negocio de Turnos por WhatsApp, de a uno, como los de una tienda
// (whatsapp-dueno-pasos.ts, que delega acá cuando el negocio es de Turnos):
//
//   1) revisar los servicios y los precios (los cambia ahí mismo, escribiéndole a Orbi), 2) confirmar el email con el código,
//   3) sumar al equipo o cargar los espacios, si dijo que no atiende solo, 4) conectar Mercado Pago, si pide seña,
//   5) elegir cómo se ve su página. Al final, el link para compartir y qué le puede pedir a Orbi.
//
// Las palabras salen del rubro (onboarding/rubros-turnos.ts): barberos o lashistas, cabinas o consultorios, clientes o
// pacientes. Lo que se hace en el panel va con el link directo a esa pantalla.
import { linkDelPanel } from '../common/utils/links-de-la-tienda';
import { esPorEspacio, genteDe, unidadesDe, type RubroTurnosApi } from '../onboarding/rubros-turnos';
import { AGENDAS_POR_PLAN, type PlanTurnos } from '../subscriptions/planes-turnos';
import { ID_PASO_CODIGO, ID_PASO_LUEGO, ID_PASO_PANEL, ID_PASO_SALTAR, ID_PASO_SERVICIOS_OK, ID_PASO_YA_ESTA } from './whatsapp-dueno-pasos-ids';
import type { MensajeDelPaso } from './whatsapp-dueno-pasos';

export type PasoDeTurnos = 'servicios' | 'email' | 'equipo' | 'sena' | 'pagina';
export const PASOS_DE_TURNOS: readonly PasoDeTurnos[] = ['servicios', 'email', 'equipo', 'sena', 'pagina'];

/** Lo que ya tiene el negocio. */
export interface AvanceDeTurnos {
  nombre: string;
  portada: string;
  subdominio: string;
  rubro: RubroTurnosApi;
  /** Cuántos dijo que atienden. null = no se sabe: no se le pide sumar a nadie. */
  plan: PlanTurnos | null;
  servicios: { nombre: string; duracion: number; precio: number }[];
  /** Personas o espacios con agenda. */
  agendas: number;
  email: string | null;
  emailConfirmado: boolean;
  /** Pide seña para reservar. */
  conSena: boolean;
  /** La seña ya se paga con su Mercado Pago. */
  cobraOnline: boolean;
  /** Ya eligió cómo se ve su página. */
  conPagina: boolean;
}

const hecho: Record<PasoDeTurnos, (a: AvanceDeTurnos) => boolean> = {
  // Los servicios nacen con precios de ejemplo del rubro: solo él sabe si están bien. Se da por hecho cuando lo dice.
  servicios: (a) => a.servicios.length === 0,
  email: (a) => a.emailConfirmado || !a.email,
  equipo: (a) => !a.plan || a.plan === 'independiente' || a.agendas > 1,
  sena: (a) => !a.conSena || a.cobraOnline,
  pagina: (a) => a.conPagina,
};
export const pasoHechoDeTurnos = (p: PasoDeTurnos, a: AvanceDeTurnos): boolean => hecho[p](a);
export const pasoQueFaltaDeTurnos = (a: AvanceDeTurnos, salteados: readonly string[] = []): PasoDeTurnos | null =>
  PASOS_DE_TURNOS.find((p) => !hecho[p](a) && !salteados.includes(p)) ?? null;

const LUGAR: Record<PasoDeTurnos, string> = {
  servicios: 'vista=servicios', email: 'vista=configuracion&tab=negocio', equipo: 'vista=equipo', sena: 'vista=pagos', pagina: 'vista=configuracion&tab=apariencia',
};
/** El link directo a la pantalla de ese paso en el panel. */
export const linkDeTurnos = (a: Pick<AvanceDeTurnos, 'subdominio' | 'rubro'>, paso: PasoDeTurnos): string =>
  linkDelPanel(a.subdominio, `/panel/turnos?${paso === 'equipo' && esPorEspacio(a.rubro) ? 'vista=espacios' : LUGAR[paso]}`);

const pesos = (n: number) => (n > 0 ? `$${Math.round(n).toLocaleString('es-AR')}` : 'sin cargo');
const MAX_SERVICIOS_A_LA_VISTA = 8;
const cortar = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

function listaDeServicios(a: AvanceDeTurnos): string[] {
  const vistos = a.servicios.slice(0, MAX_SERVICIOS_A_LA_VISTA).map((s) => `- ${cortar(s.nombre, 40)}: ${s.duracion} min, ${pesos(s.precio)}`);
  const mas = a.servicios.length - vistos.length;
  return mas > 0 ? [...vistos, `Y ${mas} más.`] : vistos;
}

/** "Sumá a los otros barberos" / "Cargá tus cabinas". */
function sumarAgendas(a: AvanceDeTurnos): string {
  const [uno, varios] = unidadesDe(a.rubro);
  const tope = a.plan ? AGENDAS_POR_PLAN[a.plan] : 1;
  return esPorEspacio(a.rubro)
    ? `Me dijiste que tenés más de ${uno === 'consultorio' || uno === 'equipo' ? 'un' : 'una'} ${uno}. Hoy hay una sola agenda cargada: sumá las demás y se pueden dar turnos a la vez, hasta ${tope} ${varios}.`
    : `Me dijiste que no atendés solo. Sumá a los demás (hasta ${tope} en total): cada ${uno} tiene su agenda y recibe un email para entrar a ver sus turnos.`;
}

export function mensajeDelPasoDeTurnos(paso: PasoDeTurnos, a: AvanceDeTurnos): MensajeDelPaso {
  const saltar = { id: `${ID_PASO_SALTAR}${paso}`, titulo: 'Saltear este paso' };
  const yaEsta = { id: ID_PASO_YA_ESTA, titulo: 'Ya está' };
  switch (paso) {
    case 'servicios':
      return {
        texto: [
          `Empecemos por lo que ven tus ${genteDe(a.rubro)} al reservar. Estos son tus servicios:`,
          ...listaDeServicios(a),
          '',
          `¿Están bien? Si querés cambiar algo, escribímelo acá mismo, por ejemplo: "${cortar(a.servicios[0]?.nombre ?? 'el primero', 40)} sale 15000", o "agregá otro servicio".`,
        ].join('\n'),
        botones: [{ id: ID_PASO_SERVICIOS_OK, titulo: 'Están bien' }, { id: ID_PASO_PANEL, titulo: 'Desde el panel' }, { id: ID_PASO_LUEGO, titulo: 'Más tarde' }],
      };
    case 'email':
      return {
        texto: `Ahora confirmemos tu email, así te llegan los avisos de cada reserva. Te mando un código de 6 números a ${a.email} y lo pegás acá. ¿Te lo envío?`,
        botones: [{ id: ID_PASO_CODIGO, titulo: 'Enviar código' }, saltar],
      };
    case 'equipo':
      return { texto: `${sumarAgendas(a)}\n\nSe hace desde acá: ${linkDeTurnos(a, 'equipo')}`, botones: [yaEsta, saltar] };
    case 'sena':
      return {
        texto: [
          'Pedís seña para reservar. Con Mercado Pago conectado, se paga sola en el momento de sacar el turno y te llega directo a tu cuenta.',
          '',
          `Se conecta una sola vez, entrando con tu cuenta: ${linkDeTurnos(a, 'sena')}`,
          'Es la parte que dice *Cobro online*.',
          '',
          'Si no, la seña la coordinás vos con cada uno.',
        ].join('\n'),
        botones: [yaEsta, saltar],
      };
    case 'pagina':
      return {
        texto: `Falta lo último: cómo se ve tu página. Hay plantillas pensadas para ${a.rubro.label.toLowerCase()}, y le podés poner tu foto y tu color: ${linkDeTurnos(a, 'pagina')}`,
        botones: [yaEsta, { ...saltar, titulo: 'Dejarla como está' }],
      };
  }
}

/** Dijo «Ya está» y todavía no se ve hecho. La página no se le discute: puede haberle gustado como estaba. */
export function todaviaNo(paso: PasoDeTurnos, a: AvanceDeTurnos): string | null {
  if (hecho[paso](a)) return null;
  if (paso === 'equipo') return `Todavía veo una sola agenda. ${esPorEspacio(a.rubro) ? 'Agregá las que faltan' : 'Tocá *Invitar miembro* y cargá su nombre y su email'}: ${linkDeTurnos(a, 'equipo')}`;
  if (paso === 'sena') return `Todavía no veo tu Mercado Pago conectado. Entrá acá, buscá *Cobro online* y conectá tu cuenta: ${linkDeTurnos(a, 'sena')}`;
  return null;
}
export const botonesDeTodaviaNo = (paso: PasoDeTurnos) => [{ id: ID_PASO_YA_ESTA, titulo: 'Ya está' }, { id: `${ID_PASO_SALTAR}${paso}`, titulo: 'Saltear este paso' }];

export const serviciosDesdeElPanel = (a: AvanceDeTurnos): string =>
  [
    `Entrá directo acá: ${linkDeTurnos(a, 'servicios')}`,
    'Tocá *Editar* en el que quieras cambiar, o *Nuevo servicio* si falta alguno.',
    'Si no tenés la contraseña, escribime *link del panel*.',
    '',
    'Cuando termines, escribime *listo* y vamos con el próximo paso.',
  ].join('\n');

export const QUE_SERVICIO_CAMBIA = 'Decime cuál y cómo queda, por ejemplo: "el primero sale 15000 y dura 40 minutos". Si falta alguno, contame cómo se llama, cuánto dura y cuánto sale.';

/** Acaba de cambiar algo con Orbi mientras revisaba los servicios: casi siempre hay otro para cambiar. */
export const otroServicio: MensajeDelPaso = {
  texto: 'Si querés cambiar otro servicio, escribímelo. Si ya están todos bien, seguimos.',
  botones: [{ id: ID_PASO_SERVICIOS_OK, titulo: 'Están bien' }],
};

export function loQueYaHizoEnTurnos(a: AvanceDeTurnos): string[] {
  const [, varios] = unidadesDe(a.rubro);
  return [
    ...(a.emailConfirmado ? ['confirmaste tu email'] : []),
    ...(a.agendas > 1 ? [`cargaste ${a.agendas} ${varios}`] : []),
    ...(a.conSena && a.cobraOnline ? ['conectaste Mercado Pago'] : []),
    ...(a.conPagina ? ['elegiste cómo se ve tu página'] : []),
  ];
}

export const todoListoEnTurnos = (a: AvanceDeTurnos): string =>
  [
    `¡Eso es todo! *${a.nombre}* ya recibe reservas: ${a.portada}`,
    '',
    `Compartí el link en tu Instagram y en tu estado de WhatsApp, y pasáselo a tus ${genteDe(a.rubro)}.`,
    '',
    'Y tu agenda la manejás por acá. Por ejemplo, escribime:',
    `- "Anotá a Ana mañana a las 10 para ${cortar(a.servicios[0]?.nombre ?? 'el primer servicio', 40)}"`,
    '- "¿Qué turnos tengo mañana?"',
    '- "El viernes a la tarde no atiendo"',
  ].join('\n');
