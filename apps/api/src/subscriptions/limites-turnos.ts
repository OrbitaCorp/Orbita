// Lo que deja hacer cada plan de Turnos (planes-turnos.ts):
//
//   - Independiente: una agenda y solo la cuenta del dueño (sin equipo: ni más personas, ni roles, ni comisiones).
//   - Equipo: hasta 5 agendas y una cuenta para cada uno (hasta 5, además del dueño).
//   - Centro: hasta 15 agendas y 15 cuentas, con el Avanzado incluido.
//
// El plan es el tamaño. El Avanzado se contrata aparte en cualquiera (Subscription.turnosAvanzado) y es lo que deja usar
// Orbi en WhatsApp, "te toca volver", la tarjeta de fidelidad y el catálogo. La regla para quien falta va en todos. Sin
// Avanzado lo configurado no se borra: deja de aplicarse, y vuelve tal cual si lo contrata.
//
// La prueba gratis (y cualquier cortesía) es Centro: se prueba todo. El plan
// elegido rige cuando se paga. Lo que ya existe no se toca (una agenda de más
// sigue tomando turnos): el plan frena lo NUEVO, y activar o bajar a un plan en
// el que no entra lo que ya hay pide antes desactivar lo que sobra (ver
// SubscriptionsService.activatePlan y cambiarPlanDeTurnos).
//
// Las agendas son los profesionales; en un negocio sin profesionales cargados
// (una sala, un estudio que se alquila por espacio), los espacios. Las cabinas
// de un spa con profesionales no cuentan: son dónde atiende cada uno.
//
// Funciones sueltas con el prisma de quien llama, sin servicio: las usan el
// catálogo de reservas, los miembros, Orbi y las suscripciones.
import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { AGENDAS_POR_PLAN, avanzadoIncluido, esPlanTurnos, NOMBRE_PLAN_TURNOS, PLANES_TURNOS, type PlanTurnos } from './planes-turnos';

type Prisma = Pick<PrismaService, 'business' | 'subscription' | 'reservaRecurso' | 'member'>;

/** Cuántas cuentas, además del dueño, entran en cada plan. */
export const CUENTAS_POR_PLAN: Record<PlanTurnos, number> = { independiente: 0, equipo: 5, centro: 15 };

/**
 * El plan que rige hoy en un negocio de Turnos y si tiene el Avanzado, o null si no es de Turnos. Una prueba o una cortesía (origin COMP) es
 * Centro; sin suscripción (la demo, un negocio sembrado a mano), también. Pagando, el que eligió (Independiente si es de
 * antes de los planes).
 */
export async function vigenteDeTurnos(
  prisma: Pick<PrismaService, 'business' | 'subscription'>,
  businessId: string,
): Promise<{ plan: PlanTurnos; avanzado: boolean } | null> {
  // Primero el rubro: en una tienda (la mayoría de las llamadas, por ejemplo cada mensaje que atiende Orbi) es lo único que se lee.
  const business = await prisma.business.findUnique({ where: { id: businessId }, select: { industry: true } });
  if (business?.industry !== 'turnos') return null;
  const sub = await prisma.subscription.findUnique({ where: { businessId }, select: { origin: true, turnosPlan: true, turnosAvanzado: true } });
  if (!sub || sub.origin === 'COMP') return { plan: 'centro', avanzado: true };
  const plan: PlanTurnos = esPlanTurnos(sub.turnosPlan) ? sub.turnosPlan : 'independiente';
  return { plan, avanzado: avanzadoIncluido(plan) || sub.turnosAvanzado === true };
}

/** Solo el plan que rige (para los topes de agendas y cuentas). */
export async function planVigenteDeTurnos(prisma: Prisma, businessId: string): Promise<PlanTurnos | null> {
  return (await vigenteDeTurnos(prisma, businessId))?.plan ?? null;
}

/** Si un negocio de Turnos tiene el Avanzado (contratado, por ser Centro o por estar en la prueba). */
export async function tieneAvanzadoDeTurnos(prisma: Pick<PrismaService, 'business' | 'subscription'>, businessId: string): Promise<boolean> {
  return (await vigenteDeTurnos(prisma, businessId))?.avanzado ?? false;
}

/** Lo que usa hoy un negocio de Turnos: agendas activas (ver arriba) y cuentas además del dueño. */
export async function usoDeTurnos(prisma: Prisma, businessId: string): Promise<{ agendas: number; profesionales: number; espacios: number; cuentas: number }> {
  const [porTipo, cuentas] = await Promise.all([
    prisma.reservaRecurso.groupBy({
      by: ['tipo'],
      where: { businessId, modulo: 'TURNOS', activo: true, tipo: { in: ['PROFESIONAL', 'ESPACIO'] } },
      _count: { _all: true },
    }),
    prisma.member.count({ where: { businessId, role: { name: { not: 'owner' } } } }),
  ]);
  const profesionales = porTipo.find((t) => t.tipo === 'PROFESIONAL')?._count._all ?? 0;
  const espacios = porTipo.find((t) => t.tipo === 'ESPACIO')?._count._all ?? 0;
  return { agendas: profesionales > 0 ? profesionales : espacios, profesionales, espacios, cuentas };
}

/** El plan más chico en el que entra lo que ya tiene (para sugerirlo). */
export function planQueAlcanza(uso: { agendas: number; cuentas: number }): PlanTurnos | null {
  return PLANES_TURNOS.find((p) => uso.agendas <= AGENDAS_POR_PLAN[p] && uso.cuentas <= CUENTAS_POR_PLAN[p]) ?? null;
}

/** Por qué lo que ya tiene no entra en ese plan, o null si entra. */
export function noEntraEn(plan: PlanTurnos, uso: { agendas: number; cuentas: number }): string | null {
  const nombre = NOMBRE_PLAN_TURNOS[plan];
  const agendas = AGENDAS_POR_PLAN[plan];
  const cuentas = CUENTAS_POR_PLAN[plan];
  if (uso.agendas > agendas) {
    return `${nombre} incluye ${agendas === 1 ? '1 agenda' : `hasta ${agendas} agendas`} y tenés ${uso.agendas} activas. Desactivá las que no uses o elegí un plan más grande.`;
  }
  if (uso.cuentas > cuentas) {
    return cuentas === 0
      ? `${nombre} es para quien atiende solo y tenés ${uso.cuentas} ${uso.cuentas === 1 ? 'cuenta' : 'cuentas'} del equipo. Borralas o elegí Equipo.`
      : `${nombre} incluye hasta ${cuentas} cuentas del equipo y tenés ${uso.cuentas}. Borrá las que no se usen o elegí un plan más grande.`;
  }
  return null;
}

const siguiente = (plan: PlanTurnos): PlanTurnos | null => PLANES_TURNOS[PLANES_TURNOS.indexOf(plan) + 1] ?? null;

/**
 * Antes de sumar una agenda: si ya no entra en el plan, un error que dice qué plan la incluye. No hace nada en un negocio
 * que no es de Turnos, ni con una agenda que no cuenta (un espacio cuando hay profesionales).
 */
export async function verificarAgendaNueva(prisma: Prisma, businessId: string, tipo: string): Promise<void> {
  if (tipo !== 'PROFESIONAL' && tipo !== 'ESPACIO') return;
  const plan = await planVigenteDeTurnos(prisma, businessId);
  if (!plan) return;
  const uso = await usoDeTurnos(prisma, businessId);
  const despues = tipo === 'PROFESIONAL' ? uso.profesionales + 1 : uso.profesionales > 0 ? 0 : uso.espacios + 1;
  const tope = AGENDAS_POR_PLAN[plan];
  if (despues <= tope) return;
  const mas = siguiente(plan);
  throw new BadRequestException(
    `Tu plan ${NOMBRE_PLAN_TURNOS[plan]} incluye ${tope === 1 ? '1 agenda' : `hasta ${tope} agendas`}.` +
      (mas ? ` Para sumar más, pasá a ${NOMBRE_PLAN_TURNOS[mas]} desde Configuración → Suscripción.` : ' Escribinos y lo vemos.'),
  );
}

/** Antes de invitar una cuenta del equipo en un negocio de Turnos. */
export async function verificarCuentaNueva(prisma: Prisma, businessId: string): Promise<void> {
  const plan = await planVigenteDeTurnos(prisma, businessId);
  if (!plan) return;
  const { cuentas } = await usoDeTurnos(prisma, businessId);
  const tope = CUENTAS_POR_PLAN[plan];
  if (cuentas + 1 <= tope) return;
  const mas = siguiente(plan);
  throw new BadRequestException(
    (tope === 0
      ? `Tu plan ${NOMBRE_PLAN_TURNOS[plan]} es para quien atiende solo: no incluye cuentas del equipo.`
      : `Tu plan ${NOMBRE_PLAN_TURNOS[plan]} incluye hasta ${tope} cuentas del equipo.`) +
      (mas ? ` Pasá a ${NOMBRE_PLAN_TURNOS[mas]} desde Configuración → Suscripción.` : ' Escribinos y lo vemos.'),
  );
}

/** Cuántas personas hay en el equipo guardado en `datos` de la config, o null si todavía no se guardó ninguno. */
function personasEnDatos(datos: unknown): number | null {
  const turnos = (datos as { turnos?: { equipo?: { personas?: unknown } } } | null | undefined)?.turnos;
  return Array.isArray(turnos?.equipo?.personas) ? turnos.equipo.personas.length : null;
}

/**
 * Antes de guardar la config de Turnos: en Independiente no se suma gente al equipo (es lo que abre los roles y las
 * comisiones). Solo frena lo que crece: lo que ya estaba se puede editar y sacar. El primer guardado no se mira: el
 * panel anota ahí a quien ya atendía.
 */
export async function verificarEquipoNuevo(prisma: Prisma, businessId: string, antes: unknown, despues: unknown): Promise<void> {
  const habia = personasEnDatos(antes);
  const quedan = personasEnDatos(despues);
  if (habia === null || quedan === null || quedan <= Math.max(1, habia)) return;
  if ((await planVigenteDeTurnos(prisma, businessId)) !== 'independiente') return;
  throw new BadRequestException('Tu plan Independiente es para quien atiende solo: no incluye equipo. Pasá a Equipo desde Configuración → Suscripción.');
}
