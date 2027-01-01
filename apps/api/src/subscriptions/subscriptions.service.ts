import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleInit, Optional, ServiceUnavailableException } from '@nestjs/common';
import { NotificacionesEquipoService } from '../notificaciones-app/notificaciones-equipo.service';
import type { AvisoAlEquipo } from '../notificaciones-app/avisos-del-equipo';
import {
  avisoDeAlta, avisoDeBaja, avisoDeCobroTrasLaBaja, avisoDeDebitoSinCortar, avisoDePago, avisoDePagoRechazado, avisoDeSuspension, UNA_SEMANA_MS, type NegocioDelAviso,
} from './avisos-al-telefono';
import * as argon2 from 'argon2';
import { ConfigService } from '@nestjs/config';
import {
  MercadoPagoConfig,
  PreApproval,
  // Plan de MP: es lo que arma el link de activación (ver activatePlan).
  PreApprovalPlan,
  Payment,
  Preference,
  // `Invoice` es el cliente de /authorized_payments: cada cobro recurrente que
  // genera una preapproval. NO es un pago: trae adentro el id del pago real
  // (ver el comentario de `resolverIdDePago` en el webhook).
  Invoice,
  WebhookSignatureValidator,
  InvalidWebhookSignatureError,
} from 'mercadopago';
import { Prisma } from '@prisma/client';
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { OnboardingService } from '../onboarding/onboarding.service';
import type { AltaTrasladosDto, VehiculoAltaDto } from '../onboarding/dto/alta-traslados.dto';
import { BusinessesService } from '../businesses/businesses.service';
import { suspendidoPorPlataforma } from '../businesses/suspension';
import { PAGINA_CAIDA, avisarYEsperar } from '../google-ads/eventos';
import { BranchesService } from '../branches/branches.service';
import { AuthService } from '../auth/auth.service';
import { RegisterBusinessDto } from '../onboarding/dto/register-business.dto';
import type { AltaTurnosDto } from '../onboarding/dto/alta-turnos.dto';
import { StartPendingCheckoutDto, PendingWizardDto } from './dto/start-pending-checkout.dto';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import { describeError } from '../common/utils/describe-error.util';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RUBRO_TRASLADOS, leerModulosAlta, moduloDelRubro } from '../onboarding/modulos-alta';
import { esSubrubroPos } from '../pos/dominio/subrubros';
import { clasificarOrigen } from '../wizard-analytics/origen';
import {
  avanzadoIncluido, CLAVE_AVANZADO_INDEPENDIENTE, CLAVE_AVANZADO_TURNOS, copiarPrecios, esPlanTurnos, grupoDeRubro, leerClaveTurnos, montoDeTurnos, NOMBRE_PLAN_TURNOS,
  PRECIOS_TURNOS_POR_DEFECTO, preciosDelAvanzado,
  type GrupoTurnos, type PlanTurnos, type PreciosTurnos,
} from './planes-turnos';
import { CUENTAS_POR_PLAN, noEntraEn, usoDeTurnos, vigenteDeTurnos } from './limites-turnos';
import { resultadosDelAvanzado, type ResultadosAvanzado } from './resultados-avanzado';

/** Lo que hace falta de la suscripción para saber qué paga un negocio de Turnos. */
type SubDeTurnos = { businessId: string; turnosPlan?: string | null; turnosAvanzado?: boolean };

// Suscripción del negocio hacia Órbita (no confundir con los pagos de los
// clientes hacia el negocio, que viven en el módulo mercadopago/).
//
// DISEÑO GENERAL (planes múltiples, RBT — 2026-09; campañas de precio, 2026-10):
//
//   1. TODA cuenta paga arranca pagando su PRIMER MES con un PAGO ÚNICO
//      (Preference/Checkout Pro), no con una preapproval. El monto es el
//      precio de lista del plan mensual elegido, o el precio congelado si
//      entra por una campaña (ver PriceCampaign y "Campañas de precio" más
//      abajo). Hasta el 2026-10 este primer cobro era el "beneficio de
//      bienvenida": 3 meses por $5.500 / $10.900. Ya no existe para altas
//      nuevas; BIENVENIDA_LEGADO queda solo para confirmar los checkouts que
//      se pidieron antes del cambio. Los negocios que lo están cursando no
//      cambian en nada: su Subscription ya tiene el período de 3 meses.
//   2. El plan elegido (mensual/semestral/anual) NO se factura todavía en
//      ese momento — queda anotado (`Subscription.plan`) pero
//      `planActive=false`. Recién se activa cuando ese primer período termina: el
//      dueño entra al panel, ve que terminó y autoriza SU preapproval real
//      (ver activatePlan/confirmPlanActivation). Por qué no queda
//      automatizado desde el día 1 con un `start_date` futuro: se investigó
//      (2026-09-07) y la documentación de MP dice que, al autorizar CUALQUIER
//      preapproval, se hace una cobranza de validación de tarjeta aparte —
//      sin relación clara con el `start_date` pedido. Eso es un cargo
//      inesperado en la tarjeta del dueño el día del alta, que no vale la
//      pena arriesgar sin poder confirmarlo primero contra un vendedor de
//      test real (el sandbox de MP exige que comprador Y vendedor sean los
//      dos de test o los dos reales para crear una preapproval; las
//      credenciales de test disponibles están atadas a una cuenta real).
//   3. Cambiar de plan (panel → Configuración → Suscripción) tampoco puede
//      aplicarse al toque: confirmado en el SDK que una preapproval ya
//      autorizada solo permite cambiar el MONTO, nunca la frecuencia — y los
//      3 planes tienen frecuencias distintas entre sí (1/6/12 meses). Un
//      cambio de plan se anota en `Subscription.nextPlan` y se activa recién
//      cuando termina el período actual, mismo mecanismo que el punto 2.
//   4. El link para autorizar el plan (puntos 2 y 3) es un PLAN de MP
//      (preapproval_plan) sin email, que paga cualquier cuenta de MP (desde el
//      26/11; antes era una preapproval con `payer_email` y solo la podía pagar
//      la cuenta de MP con el mismo email que el panel). Esas suscripciones no
//      traen external_reference: el negocio sale de SubscriptionPlanCheckout,
//      por el plan al confirmar y por la suscripción en cada cobro.
//
// DISEÑO (heredado, sin cambios): nada se crea en Business/Member hasta que
// MP confirma el pago. Los datos de la cuenta + el wizard viajan en
// `PendingSignup` (tabla temporal, ver schema.prisma) desde que se pide el
// checkout hasta que se confirma — así un pago que nunca se completa no deja
// ningún negocio/email/subdominio "ocupado" esperando que alguien lo borre a
// mano.

// Prefijo del id de alta para los códigos del 100%, que no pasan por MP. Es lo
// único que distingue un alta gratis de una paga en confirmAndCreate(), y no
// puede colisionar con un id real de MercadoPago (los suyos son numéricos o
// hexadecimales, nunca empiezan con esto).
const FREE_SIGNUP_PREFIX = 'FREE-';

// Prefijo de la referencia sintética de un PendingSignup PAGO (no gratis)
// mientras cursa el beneficio de bienvenida. No es un id de MP: es lo que
// este backend le pone como `external_reference` a la Preference de pago
// único, para poder encontrar el PendingSignup correspondiente cuando llega
// el webhook del pago — el negocio todavía no existe en ese momento, así que
// no hay businessId para usar como referencia (a diferencia de los cobros
// recurrentes de un plan ya activo, que sí usan el businessId).
const PENDING_REF_PREFIX = 'PEND-';

// Prefijo de la referencia sintética para pagar/activar un plan (mensual,
// semestral o anual) desde el panel o /activar/{token} con Checkout Pro
// (Preference), en lugar de preapproval_plan: saltea la pantalla intermedia de
// MP donde "Elegir medio de pago" queda trabado en algunos celulares (16/12).
// Se guarda en `SubscriptionPlanCheckout.mpPlanId` y se usa como
// `external_reference` en la Preference y en la URL de vuelta.
const PLAN_CHECKOUT_REF_PREFIX = 'PLAN-';

// Días antes del vencimiento desde los cuales una cuenta de cortesía (COMP) ya
// puede ejecutar el pago de su primer plan sin esperar al día 0 (mismo criterio
// visual que el aviso en el panel, Suscripcion.tsx / Header.tsx /
// SubscriptionStatusBanner.tsx).
export const CORTESIA_VENTANA_PAGO_DIAS = 3;

// Una alta pagada que el barrido nocturno rescató o no pudo resolver (ver
// rescatarAltasPagadas): lo mínimo para identificarla en el aviso interno.
interface AltaAvisada {
  ref: string;
  email: string;
  detalle: string;
}

// Exportados (no solo de uso interno): subscriptions.controller.ts los
// necesita para validar el `?plan=` de GET /discount/:code sin duplicar la
// lista de keys ahí también.
export type PlanKey =
  | 'mensual'
  | 'semestral'
  | 'anual'
  | 'mensualAvanzado'
  | 'semestralAvanzado'
  | 'anualAvanzado';
const PLAN_KEYS: readonly PlanKey[] = [
  'mensual',
  'semestral',
  'anual',
  'mensualAvanzado',
  'semestralAvanzado',
  'anualAvanzado',
];

export function esPlanKey(v: unknown): v is PlanKey {
  return typeof v === 'string' && (PLAN_KEYS as readonly string[]).includes(v);
}

// Único punto de verdad para "esta key incluye el paquete Avanzado" — lo usan
// tanto la elección de tier de bienvenida como el sync de BusinessAddon (ver
// syncAddonAvanzado). Los tres períodos con Avanzado lo heredan de acá: no hay
// ninguna otra parte del servicio que liste las keys "con Avanzado" a mano.
function incluyeAvanzado(plan: PlanKey): boolean {
  return plan === 'mensualAvanzado' || plan === 'semestralAvanzado' || plan === 'anualAvanzado';
}

type CicloConfig = { amount: number; frequency: number; frequencyType: 'days' | 'months' };

// El viejo beneficio de bienvenida (3 meses por un pago único). Ya no se le
// ofrece a nadie: se conserva SOLO para confirmar un PendingSignup creado
// antes del cambio a campañas de precio (2026-10), que no trae `primerCobro`
// en su payload — esa persona vio y pagó este monto, y le corresponden los 3
// meses. Se puede borrar cuando no quede ninguna alta pendiente vieja (el TTL
// es de 48 h).
const BIENVENIDA_LEGADO: { base: CicloConfig; avanzado: CicloConfig } = {
  base: { amount: 5500, frequency: 3, frequencyType: 'months' },
  avanzado: { amount: 10900, frequency: 3, frequencyType: 'months' },
};

// Los planes reales. Ya incluyen la comisión real de MP sobre Suscripciones
// (6,29% + IVA, 7,61% efectivo — confirmado contra la documentación oficial
// de MP el 2026-09-07): el neto de la tabla es lo que Órbita recibe LIMPIO,
// y el monto es lo que se cobra (neto / 0.9239, redondeado hacia arriba).
//   Mensual:            $15.000 netos/mes  -> $16.500/mes
//   Semestral:          $13.500 netos/mes  -> $88.000 cada 6 meses (~$14.667/mes)
//   Anual:               $12.000 netos/mes  -> $156.000/año ($13.000/mes)
//   Mensual + Avanzado: $20.000 netos/mes  -> $21.700/mes (mismo redondeo que
//     arriba: 20000/0.9239=21647.36 -> $21.700). UN SOLO cargo combinado —
//     el paquete Avanzado nunca se factura aparte, ver syncAddonAvanzado.
//
// Semestral y Anual CON Avanzado (2026-09-15, decisión del dueño): antes
// Avanzado existía solo mes a mes, así que quien lo quería no podía aprovechar
// ningún descuento por período. Los montos salen de aplicarle al mensual con
// Avanzado el MISMO descuento que ya tiene Base en ese período, y redondear al
// millar:
//   Semestral + Avanzado: 21.700 × (14.667/16.500) × 6 = 115.736 -> $116.000
//                         (≈$19.333/mes, −11% igual que el semestral de Base)
//   Anual + Avanzado:     21.700 × (13.000/16.500) × 12 = 205.164 -> $205.000
//                         (≈$17.083/mes, −21% igual que el anual de Base)
//
// Estos son los valores POR DEFECTO. Desde 2026-10 los montos se editan desde
// el superadmin (tabla plan_prices) y el service trabaja con `this.planes`,
// que es esto mismo con los montos vigentes encima (ver cargarPrecios). La
// frecuencia de cada plan no se edita: es lo que el plan ES.
//
// OJO: planDePreapproval() encuentra el plan por (amount, frequency,
// frequencyType), así que dos planes no pueden compartir esa terna o un cobro
// de MP se activaría como el plan equivocado. platform.service.ts lo valida al
// guardar precios (Avanzado siempre más caro que Base en el mismo período).
const PLANES_POR_DEFECTO: Record<PlanKey, CicloConfig> = {
  mensual: { amount: 16500, frequency: 1, frequencyType: 'months' },
  semestral: { amount: 88000, frequency: 6, frequencyType: 'months' },
  anual: { amount: 156000, frequency: 12, frequencyType: 'months' },
  mensualAvanzado: { amount: 21700, frequency: 1, frequencyType: 'months' },
  semestralAvanzado: { amount: 116000, frequency: 6, frequencyType: 'months' },
  anualAvanzado: { amount: 205000, frequency: 12, frequencyType: 'months' },
};

// Lo que se guarda en PendingSignup.payload. La contraseña NO: viaja su hash
// en `passwordHash` y registerBusiness() lo usa tal cual. Antes iba en texto
// plano (trade-off de PENDIENTES.md) y la fila vive hasta 48 h; se cambió en
// la auditoría interna del 10/09 (ítem `api.subscriptions`). Una fila vieja
// con `account.password` y sin hash sigue funcionando: registerBusiness()
// hashea si no le llega el hash.
type PendingPayload = {
  account: RegisterBusinessDto;
  passwordHash?: string;
  // El espacio se suma a una cuenta que ya existe: el miembro de quien ya se comprobó la contraseña (auth/espacios.ts).
  sumarA?: string;
  wizard: PendingWizardDto;
  // Plan elegido en el checkout — no se factura todavía (ver comentario de
  // arriba), pero queda guardado desde el día 1 para saber qué activar
  // cuando termine el beneficio de bienvenida.
  plan: PlanKey;
  // Lo que se le mandó a cobrar a MP por el primer período, ANTES de cualquier
  // código de descuento, y cuánto dura ese período. Se resuelve una vez, al
  // pedir el link, por el mismo motivo que `discount`: si entre el checkout y
  // la confirmación se apaga la campaña o se le acaba el cupo, vale lo que la
  // persona vio y pagó. Ausente en las altas pedidas antes de 2026-10 (ver
  // BIENVENIDA_LEGADO).
  primerCobro?: CicloConfig & { currency: string };
  // Alta con días gratis (sin pago ni tarjeta): la suscripción nace como la del alta por WhatsApp (crearNegocioDePrueba).
  prueba?: { dias: number };
  // Campaña de precio por la que entra esta alta, si hay una.
  campaign?: { id: string; name: string; frozenAmount: number; months: number };
  // Descuento de plataforma aplicado en el checkout. Se resuelve UNA vez, al
  // pedir el link de pago, y viaja acá hasta la confirmación: así el monto que
  // se guarda en Subscription es exactamente el que autorizó el cliente en MP,
  // aunque mientras tanto alguien haya editado o desactivado el código.
  // expiresAt/includesAdvancedAddon solo importan para un código del 100%
  // (ver confirmAndCreate): la cortesía usa expiresAt como currentPeriodEnd
  // en vez del período de bienvenida por defecto, e includesAdvancedAddon
  // fuerza el addon Avanzado sin importar el plan elegido.
  discount?: {
    codeId: string;
    code: string;
    percentOff: number;
    amountBase: number;
    amountFinal: number;
    expiresAt: string | null;
    includesAdvancedAddon: boolean;
  };
};

// Cada cuánto se vuelven a leer los precios de la base. Cloud Run puede tener
// varias instancias: la que guarda un precio nuevo lo ve al instante, las demás
// en este plazo como mucho.
const PRECIOS_TTL_MS = 30_000;

@Injectable()
export class SubscriptionsService implements OnModuleInit {
  private readonly logger = new Logger(SubscriptionsService.name);
  // Los planes con sus montos vigentes y todos los montos que tuvo cada uno
  // (ver cargarPrecios). Arrancan en los valores por defecto.
  private planes: Record<PlanKey, CicloConfig> = PLANES_POR_DEFECTO;
  private preciosAnteriores: { plan: PlanKey; amount: number }[] = [];
  // Los de Turnos (planes-turnos.ts): misma tabla, claves `turnos.<grupo>.<plan>`.
  private turnos: PreciosTurnos = copiarPrecios(PRECIOS_TURNOS_POR_DEFECTO);
  private preciosLeidosEn = 0;
  private _preapproval: PreApproval | undefined;
  private _preapprovalPlan: PreApprovalPlan | undefined;
  // Última vez que getForBusiness le preguntó a MP por el link pendiente de
  // cada negocio (ver rescatarActivacionesPendientes): el banner del panel lo
  // llama en cada pantalla y no hace falta consultar MP más de una vez por minuto.
  private readonly rescateConsultadoEn = new Map<string, number>();
  private _payment: Payment | undefined;
  private _preference: Preference | undefined;
  private _invoice: Invoice | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly onboardingService: OnboardingService,
    private readonly businessesService: BusinessesService,
    private readonly branchesService: BranchesService,
    private readonly authService: AuthService,
    private readonly mail: MailService,
    // Último y opcional a propósito: los specs viejos construyen el service
    // con menos argumentos (mismo criterio que el resto de los services con
    // AuditService).
    private readonly audit?: AuditService,
    // Aviso configurable de cobro exitoso (cobro_suscripcion) — mismo
    // criterio, opcional.
    private readonly eventEmitter?: EventEmitter2,
    // El teléfono del equipo de Órbita (la app es del equipo): las altas, los
    // pagos, las suspensiones, las bajas y los avisos internos de cobros
    // (avisos-al-telefono.ts). Mismo criterio, opcional.
    @Optional() private readonly equipo?: NotificacionesEquipoService,
  ) {}

  async onModuleInit() {
    await this.cargarPrecios().catch((err) =>
      this.logger.error(`No se pudieron leer los precios de lista al arrancar (se reintenta en el primer uso): ${describeError(err)}`),
    );
  }

  // Trae de plan_prices los montos vigentes de cada plan. Lo llama todo método
  // público que cobra o muestra un precio de lista, antes de usarlo; con el
  // TTL son como mucho dos consultas por minuto por instancia. Si la consulta
  // falla, el error sube: cobrar con un precio viejo o por defecto sin que
  // nadie se entere es peor que rechazar ese pedido.
  async cargarPrecios(forzar = false): Promise<void> {
    // Los specs que arman el service con un prisma parcial no tienen la tabla.
    const tabla = (this.prisma as { planPrice?: PrismaService['planPrice'] }).planPrice;
    if (!tabla) return;
    if (!forzar && Date.now() - this.preciosLeidosEn < PRECIOS_TTL_MS) return;

    const filas = await tabla.findMany({ orderBy: { createdAt: 'asc' }, select: { plan: true, amount: true } });
    const planes = { ...PLANES_POR_DEFECTO };
    const anteriores: { plan: PlanKey; amount: number }[] = [];
    const turnos = copiarPrecios(PRECIOS_TURNOS_POR_DEFECTO);
    for (const f of filas) {
      if (f.plan === CLAVE_AVANZADO_TURNOS) {
        turnos.avanzado = Number(f.amount);
        continue;
      }
      if (f.plan === CLAVE_AVANZADO_INDEPENDIENTE) {
        turnos.avanzadoIndependiente = Number(f.amount);
        continue;
      }
      const deTurnos = leerClaveTurnos(f.plan);
      if (deTurnos) {
        turnos[deTurnos.grupo][deTurnos.plan] = Number(f.amount);
        continue;
      }
      if (!esPlanKey(f.plan)) continue;
      const amount = Number(f.amount);
      // En orden cronológico: la última fila de cada plan es la vigente.
      planes[f.plan] = { ...PLANES_POR_DEFECTO[f.plan], amount };
      anteriores.push({ plan: f.plan, amount });
    }
    // Más nuevo primero, y al final los valores por defecto: son el precio que
    // tenía cada plan antes de que existiera la tabla.
    anteriores.reverse();
    for (const k of PLAN_KEYS) anteriores.push({ plan: k, amount: PLANES_POR_DEFECTO[k].amount });
    this.planes = planes;
    this.turnos = turnos;
    this.preciosAnteriores = anteriores;
    this.preciosLeidosEn = Date.now();
  }

  // Los seis planes con su monto vigente y cada cuántos meses se cobran. Para
  // la landing, el wizard, el panel y el superadmin.
  async preciosVigentes(): Promise<Record<PlanKey, { amount: number; months: number }>> {
    await this.cargarPrecios();
    const out = {} as Record<PlanKey, { amount: number; months: number }>;
    for (const k of PLAN_KEYS) out[k] = { amount: this.planes[k].amount, months: this.planes[k].frequency };
    return out;
  }

  // Los nueve precios de Turnos (grupo de rubros × plan) y lo que suma el
  // Avanzado, por mes. Para el alta, la landing y el superadmin.
  async preciosTurnos(): Promise<PreciosTurnos> {
    await this.cargarPrecios();
    return copiarPrecios(this.turnos);
  }

  // ── Cobro de un negocio de Turnos ─────────────────────────────────────────
  //
  // Un negocio de Turnos paga por mes el precio de su plan (Independiente, Equipo o Centro) en el grupo de su rubro,
  // más el Avanzado de Turnos si lo contrató (en Centro viene incluido) (planes-turnos.ts). Para el resto del ciclo de vida es una suscripción mensual como cualquier otra: `plan` queda en
  // 'mensual' (lo que define el ciclo de cobro y renovación) y el monto sale de acá. Sin el Avanzado de la tienda,
  // y por ahora sin códigos ni campañas. Un negocio de Turnos creado antes de que existieran los planes
  // (turnosPlan vacío) paga Independiente.

  /** El plan de Turnos de un negocio, si sumó el Avanzado, su grupo y cuánto sale hoy; null si el negocio no es de Turnos. */
  private async turnosDe(sub: SubDeTurnos): Promise<{
    plan: PlanTurnos; avanzado: boolean; grupo: GrupoTurnos; amount: number; precios: Record<PlanTurnos, number>;
    /** Lo que suma el Avanzado en su plan y en cada uno (cambia entre Independiente y Equipo). */
    precioAvanzado: number; preciosAvanzado: Record<PlanTurnos, number>;
  } | null> {
    const business = await this.prisma.business.findUnique({ where: { id: sub.businessId }, select: { industry: true, subrubros: true } });
    if (!esPlanTurnos(sub.turnosPlan) && business?.industry !== 'turnos') return null;
    await this.cargarPrecios();
    const plan: PlanTurnos = esPlanTurnos(sub.turnosPlan) ? sub.turnosPlan : 'independiente';
    const grupo = grupoDeRubro(business?.subrubros?.[0]);
    const avanzado = sub.turnosAvanzado === true;
    const preciosAvanzado = preciosDelAvanzado(this.turnos);
    return {
      plan, avanzado, grupo, amount: montoDeTurnos(this.turnos[grupo], preciosAvanzado, plan, avanzado), precios: { ...this.turnos[grupo] },
      precioAvanzado: preciosAvanzado[plan], preciosAvanzado,
    };
  }

  private async turnosDelPanel(sub: SubDeTurnos) {
    const turnos = await this.turnosDe(sub);
    if (!turnos) return null;
    const [vigente, uso] = await Promise.all([vigenteDeTurnos(this.prisma, sub.businessId), usoDeTurnos(this.prisma, sub.businessId)]);
    return { ...turnos, vigente: vigente?.plan ?? null, avanzadoVigente: vigente?.avanzado ?? false, uso: { agendas: uso.agendas, cuentas: uso.cuentas }, cuentasPorPlan: CUENTAS_POR_PLAN };
  }

  /** Lo que el Avanzado hizo por el negocio en el período que cursa (ver resultados-avanzado.ts). null si no es de Turnos. */
  async resultadosDelAvanzado(businessId: string): Promise<ResultadosAvanzado | null> {
    const sub = await this.prisma.subscription.findUnique({ where: { businessId } });
    if (!sub || !(await this.turnosDe(sub))) return null;
    return resultadosDelAvanzado(this.prisma, businessId, sub.currentPeriodStart);
  }

  /**
   * Cambiar de plan un negocio de Turnos, o sumar y sacar el Avanzado (`avanzado`; sin él queda como estaba). Sin débito autorizado (la prueba, o un plan vencido) solo se anota: es el que
   * se activa al pagar. Con el débito ya autorizado, se le cambia el monto a la suscripción de Mercado Pago (MP deja
   * cambiar el monto, no la frecuencia, y acá la frecuencia no cambia): el plan nuevo rige ya y se cobra desde el
   * próximo débito.
   */
  async cambiarPlanDeTurnos(businessId: string, nuevo: PlanTurnos, actorId?: string, avanzado?: boolean) {
    const sub = await this.prisma.subscription.findUnique({ where: { businessId } });
    if (!sub) throw new NotFoundException('Este negocio no tiene una suscripción');
    const turnos = await this.turnosDe(sub);
    if (!turnos) throw new BadRequestException('Este negocio no es de Turnos.');
    const conAvanzado = avanzado ?? turnos.avanzado;
    const monto = montoDeTurnos(turnos.precios, turnos.preciosAvanzado, nuevo, conAvanzado);
    const debitoAutorizado = sub.origin === 'PAID' && sub.planActive && !!sub.mpPreapprovalId && sub.status !== 'CANCELLED';
    // Pagando, el plan rige ya: no se baja a uno donde no entra lo que tiene. En la prueba (que es Centro) se puede
    // elegir igual; el aviso queda en Suscripción y se pide resolverlo al pagar (activatePlan).
    const noEntra = noEntraEn(nuevo, await usoDeTurnos(this.prisma, businessId));
    if (debitoAutorizado && noEntra) throw new BadRequestException(noEntra);
    // En Centro el Avanzado ya viene: prenderlo o apagarlo ahí no cambia lo que paga. Si no cambió nada, el monto que ya
    // se debita queda como está (aunque los precios de lista se hayan movido).
    const loTiene = (p: PlanTurnos, a: boolean) => a || avanzadoIncluido(p);
    const cambiaElCobro = debitoAutorizado && (nuevo !== turnos.plan || loTiene(nuevo, conAvanzado) !== loTiene(turnos.plan, turnos.avanzado));
    if (cambiaElCobro) {
      try {
        await this.preapproval.update({
          id: sub.mpPreapprovalId!,
          body: { auto_recurring: { transaction_amount: monto, currency_id: this.currency } },
        });
      } catch (err) {
        this.logger.warn(`No se pudo cambiar el monto de la preapproval ${sub.mpPreapprovalId} de ${businessId}: ${this.mpErrorMessage(err)}`);
        throw new BadRequestException('Mercado Pago no nos dejó cambiar el monto de tu débito. Probá de nuevo en un rato.');
      }
    }
    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: { turnosPlan: nuevo, turnosAvanzado: conAvanzado, ...(cambiaElCobro ? { amount: new Prisma.Decimal(monto) } : {}) },
    });
    // Un link de pago pedido con el plan anterior ya no sirve: cobraría el monto viejo.
    if (!debitoAutorizado) await this.reemplazarLinksAnteriores(businessId, '');
    await this.audit?.registrar({
      businessId, memberId: actorId, entityType: 'subscription', entityId: sub.id, action: 'UPDATE',
      changes: [
        ...(nuevo !== sub.turnosPlan ? [{ field: 'turnosPlan', before: sub.turnosPlan, after: nuevo }] : []),
        ...(conAvanzado !== turnos.avanzado ? [{ field: 'turnosAvanzado', before: turnos.avanzado, after: conAvanzado }] : []),
      ],
    });
    return { plan: nuevo, avanzado: conAvanzado, amount: debitoAutorizado && !cambiaElCobro ? Number(sub.amount) : monto, desdeElProximoCobro: debitoAutorizado, aviso: noEntra };
  }

  // Valores por defecto de cada plan (los del código), para que el superadmin
  // pueda mostrar de dónde se partió.
  preciosPorDefecto(): Record<PlanKey, number> {
    const out = {} as Record<PlanKey, number>;
    for (const k of PLAN_KEYS) out[k] = PLANES_POR_DEFECTO[k].amount;
    return out;
  }

  // true si hay token de MP configurado. Los crons lo usan para no romper en
  // entornos sin MP (dev sin credenciales).
  private get mpConfigured(): boolean {
    return !!this.config.get<string>('MP_ACCESS_TOKEN');
  }

  // URL pública del webhook que confirma altas pagadas (handleWebhook). Se
  // deriva de MERCADOPAGO_REDIRECT_URI igual que mercadopago.service.ts arma la
  // de pedidos, así no hay una variable más que mantener. undefined si no es
  // https (dev local): MP no puede llegar a localhost y rechazaría la
  // Preference entera por un notification_url inválido.
  private get urlWebhookAltas(): string | undefined {
    const redirect = this.config.get<string>('MERCADOPAGO_REDIRECT_URI') ?? '';
    const url = redirect.replace('/mercadopago/oauth/callback', '/webhooks/mercadopago/preapproval');
    // source_news=webhooks: sin esto MP manda además el aviso IPN viejo
    // (topic=payment / merchant_order, "Feed v2.0"), que no trae firma y cae
    // en "firma inválida" en el log por cada pago (se vio el 01/10). El aviso
    // que sirve es el webhook firmado.
    return url.startsWith('https://') && url !== redirect ? `${url}?source_news=webhooks` : undefined;
  }

  private mpConfig(): MercadoPagoConfig {
    const accessToken = this.config.get<string>('MP_ACCESS_TOKEN');
    if (!accessToken) {
      throw new BadRequestException(
        'MercadoPago no está configurado en este entorno (falta MP_ACCESS_TOKEN)',
      );
    }
    return new MercadoPagoConfig({ accessToken });
  }

  // Clientes perezosos: si el token no está configurado, la app tiene que poder
  // arrancar igual (el resto del backend no depende de MP).
  private get preapproval(): PreApproval {
    if (!this._preapproval) this._preapproval = new PreApproval(this.mpConfig());
    return this._preapproval;
  }

  private get preapprovalPlan(): PreApprovalPlan {
    if (!this._preapprovalPlan) this._preapprovalPlan = new PreApprovalPlan(this.mpConfig());
    return this._preapprovalPlan;
  }

  private get payment(): Payment {
    if (!this._payment) this._payment = new Payment(this.mpConfig());
    return this._payment;
  }

  private get preference(): Preference {
    if (!this._preference) this._preference = new Preference(this.mpConfig());
    return this._preference;
  }

  private get invoice(): Invoice {
    if (!this._invoice) this._invoice = new Invoice(this.mpConfig());
    return this._invoice;
  }

  private get currency(): string {
    return this.config.get<string>('MP_SUBSCRIPTION_CURRENCY') ?? 'ARS';
  }

  // El precio de verdad NO sale de env: sale de los planes o de la campaña.
  //
  // Antes salía de MP_SUBSCRIPTION_AMOUNT/FREQUENCY/FREQUENCY_TYPE, y un valor
  // de prueba olvidado en el hosting (15 cada 3 días, que es el minimo que
  // acepta MP) estuvo cobrandole eso a los negocios reales. Un precio que se
  // puede pisar sin querer desde un panel, y sin que nada avise, no puede ser
  // la fuente de verdad de lo que se le cobra a la gente.
  //
  // Las env siguen sirviendo para probar el alta con montos y ciclos cortos,
  // pero hay que pedirlo EXPRESAMENTE con MP_PLAN_OVERRIDE=true. Así el
  // override es una decisión explícita y no algo que quedó prendido. Pisa el
  // primer cobro que hubiese correspondido (de lista o de campaña). Los
  // planes recurrentes no tienen override — son precios fijos, probar su
  // activación se hace con el flujo real.
  private primerCobroParaPlan(
    plan: PlanKey,
    campania?: { priceBase: Prisma.Decimal | number; priceAdvanced: Prisma.Decimal | number },
  ): CicloConfig & { currency: string } {
    const currency = this.currency;
    // El alta solo acepta los dos planes mensuales (StartPendingCheckoutDto):
    // el primer período es siempre UN mes, al precio de lista o al congelado.
    const lista = this.planes[incluyeAvanzado(plan) ? 'mensualAvanzado' : 'mensual'];
    // Si alguien bajó el precio de lista por debajo del de la campaña, se cobra
    // la lista: una "promo" más cara que el precio normal no se le cobra a nadie.
    const deCampania = campania ? Number(incluyeAvanzado(plan) ? campania.priceAdvanced : campania.priceBase) : null;
    const base: CicloConfig = deCampania !== null && deCampania < lista.amount ? { ...lista, amount: deCampania } : lista;
    if (this.config.get<string>('MP_PLAN_OVERRIDE') !== 'true') {
      return { ...base, currency };
    }

    const frequencyType = this.config.get<string>('MP_SUBSCRIPTION_FREQUENCY_TYPE') ?? base.frequencyType;
    if (frequencyType !== 'days' && frequencyType !== 'months') {
      throw new BadRequestException('MP_SUBSCRIPTION_FREQUENCY_TYPE debe ser "days" o "months"');
    }
    const ciclo: CicloConfig & { currency: string } = {
      amount: Number(this.config.get<string>('MP_SUBSCRIPTION_AMOUNT') ?? base.amount),
      frequency: Number(this.config.get<string>('MP_SUBSCRIPTION_FREQUENCY') ?? base.frequency),
      frequencyType,
      currency,
    };
    this.logger.warn(
      `MP_PLAN_OVERRIDE activo: el primer cobro del alta (plan ${plan}) sale por ${ciclo.amount} ${ciclo.currency} cada ${ciclo.frequency} ${ciclo.frequencyType} en vez del monto real. Que esto NO quede prendido en produccion.`,
    );
    return ciclo;
  }

  // Lo que pagó un alta pedida antes de las campañas de precio — ver
  // BIENVENIDA_LEGADO.
  private bienvenidaLegado(plan: PlanKey): CicloConfig & { currency: string } {
    return { ...(incluyeAvanzado(plan) ? BIENVENIDA_LEGADO.avanzado : BIENVENIDA_LEGADO.base), currency: this.currency };
  }

  // Precios de lista por mes y el mínimo de MP: lo que necesita el superadmin
  // para validar una campaña (un precio congelado tiene que quedar por debajo
  // del de lista y por encima del mínimo cobrable).
  preciosDeLista(): { base: number; avanzado: number; minAmount: number } {
    return { base: this.planes.mensual.amount, avanzado: this.planes.mensualAvanzado.amount, minAmount: this.montoMinimo };
  }

  private cicloDelPlan(plan: string): CicloConfig {
    const ciclo = this.planes[plan as PlanKey];
    if (!ciclo) throw new BadRequestException(`Plan desconocido: ${plan}`);
    return ciclo;
  }

  // Monto mínimo que acepta MP por cobro, configurable porque depende del país
  // y de la moneda y MP lo cambia sin avisar. Si algún día sube, se ajusta acá
  // sin tocar código.
  private get montoMinimo(): number {
    return Number(this.config.get<string>('MP_MIN_TRANSACTION_AMOUNT') ?? 15);
  }

  // Hasta que porcentaje se puede descontar sin que el cobro caiga por debajo
  // del minimo de MP. Lo usa el panel para no dejar crear un codigo que despues
  // va a reventar recien al pagar. Se calcula contra el primer mes de Base a
  // precio de lista; un alta que entra por una campaña paga menos, pero ahí
  // resolverDescuento vuelve a chequear el mínimo contra el monto real.
  //
  // El 100% NO entra en este limite y siempre esta permitido: ese camino no
  // habla con MP (ver startCheckoutPending), asi que ningun minimo lo afecta.
  //
  // Si el plan cuesta lo mismo que el minimo, maxPercentOff da 0: ahi no existe
  // ningun descuento parcial posible y el 100% es la unica opcion.
  limitesDescuento(): { amountBase: number; minAmount: number; maxPercentOff: number } {
    const { amount } = this.primerCobroParaPlan('mensual');
    const minAmount = this.montoMinimo;
    const maxPercentOff = amount <= minAmount ? 0 : Math.floor((1 - minAmount / amount) * 100);
    return { amountBase: amount, minAmount, maxPercentOff };
  }

  private periodEnd(from: Date, ciclo: { frequency: number; frequencyType: 'days' | 'months' }): Date {
    const end = new Date(from);
    if (ciclo.frequencyType === 'days') end.setDate(end.getDate() + ciclo.frequency);
    else end.setMonth(end.getMonth() + ciclo.frequency);
    return end;
  }

  // Destinatario de los mails del ciclo de vida de la suscripción: el/los
  // owner del negocio (mismo criterio que listOwners() en platform.service.ts
  // — `role: { name: 'owner' }`, no un "email de cuenta" separado que no
  // existe en el modelo). Puede haber más de un member con rol owner; se
  // manda a todos para no depender de que uno solo revise el mail.
  private async ownerEmails(businessId: string): Promise<string[]> {
    const owners = await this.prisma.member.findMany({
      where: { businessId, role: { name: 'owner' }, status: 'ACTIVE' },
      select: { email: true },
    });
    return owners.map((o) => o.email);
  }

  private frontendUrlBase(): string {
    return this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3001';
  }

  private mpErrorMessage(err: unknown): string {
    // El SDK de MP tira un objeto propio { message, status, cause } — NO una
    // instancia real de Error (confirmado probándolo contra MP real).
    //
    // `message` sola no alcanza para diagnosticar: MP devuelve genericos como
    // "User bad request" y mete el motivo REAL en `cause`. Sin esto, un alta
    // rechazada no dice si el problema fue el monto, el email del pagador o la
    // URL de retorno, y hay que adivinar.
    if (!err || typeof err !== 'object') return 'MercadoPago rechazó la solicitud';
    const e = err as { message?: unknown; cause?: unknown; error?: unknown };
    const base = typeof e.message === 'string' && e.message ? e.message : 'MercadoPago rechazó la solicitud';

    const causas = Array.isArray(e.cause) ? e.cause : e.cause ? [e.cause] : [];
    const detalles = causas
      .map((c) => {
        if (typeof c === 'string') return c;
        if (c && typeof c === 'object') {
          const { code, description } = c as { code?: unknown; description?: unknown };
          const desc = typeof description === 'string' ? description : '';
          const cod = code === undefined || code === null ? '' : String(code);
          return [desc, cod && `(${cod})`].filter(Boolean).join(' ');
        }
        return '';
      })
      .filter(Boolean);

    return detalles.length ? `${base}: ${detalles.join('; ')}` : base;
  }

  // ── Alta pendiente (todavía sin cuenta creada) ───────────────────────────

  // Pide el link de MP para pagar el primer mes, SIN crear nada
  // en Business ni Member — los datos de la cuenta y el wizard quedan en
  // PendingSignup hasta que MP confirma (ver confirmAndCreate). Rechaza
  // temprano si el email ya está en uso, para no generar un link que después
  // no se puede usar.
  async startCheckoutPending(dto: StartPendingCheckoutDto) {
    // Un módulo apagado en Superadmin → Wizard no se puede crear, aunque se llame a la API a mano.
    const modulo = moduloDelRubro(dto.wizard?.rubro);
    if (!(await leerModulosAlta(this.prisma))[modulo]) {
      throw new BadRequestException('Por ahora no se pueden crear negocios de este tipo desde el alta.');
    }
    // Un negocio de Turnos arranca con los días gratis y paga su plan de Turnos al terminar (activatePlan): el primer
    // mes pagado del alta es el de la tienda, con sus precios.
    if (dto.wizard?.rubro === 'turnos' && !dto.prueba) {
      throw new BadRequestException('Los negocios de Turnos empiezan con los días gratis.');
    }
    if (modulo === 'pos') {
      // Todavía no tiene precio propio: pagar el primer mes cobraría el de la tienda.
      if (!dto.prueba) throw new BadRequestException('El punto de venta empieza con los días gratis.');
      const subrubros = dto.wizard?.subrubros ?? [];
      if (!subrubros.length || !subrubros.every(esSubrubroPos)) throw new BadRequestException('Elegí qué vende tu negocio.');
    }
    const { available, cuentaExistente } = (await this.onboardingService.checkEmail(dto.account.email)) as { available: boolean; cuentaExistente?: boolean };
    // Con un email que ya tiene cuenta, el espacio se le suma: hace falta la contraseña de siempre, no una nueva.
    const cuenta = !available && cuentaExistente
      ? await this.authService.verificarCuentaExistente(dto.account.email, dto.account.password)
      : null;
    if (!available && !cuenta) {
      throw new ConflictException(
        cuentaExistente
          ? 'Ya tenés una cuenta con este email. Poné la contraseña de siempre para sumarle este espacio.'
          : 'Este email ya tiene un negocio registrado en Orbita',
      );
    }

    // Lo que la persona escribió en "código" puede ser el de una campaña
    // privada (cortesía de precio congelado) o un código de descuento común.
    // Sin código, o con uno de descuento, entra por la campaña pública si hay
    // una prendida y con lugares.
    await this.cargarPrecios();
    const frontendUrlPrueba = this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3001';

    // Los días gratis (decisión del usuario, 14/12/2026: también desde la web, no solo por WhatsApp). No pasa por
    // Mercado Pago ni toma códigos o campañas: eso se aplica al pagar, cuando termina la prueba (/activar). Usa el mismo
    // camino que un código del 100% (PendingSignup con id sintético → pago-retorno → confirmAndCreate).
    if (dto.prueba) {
      if (dto.discountCode) throw new BadRequestException('Con un código no hace falta la prueba gratis: quitá el código o pagá con él.');
      await this.verificarCupoDePruebas();
      if (cuenta) await this.verificarPruebaDelRubro(dto.account.email, dto.wizard.rubro ?? 'tienda');
      const ref = `${FREE_SIGNUP_PREFIX}${randomUUID()}`;
      const payload = await this.armarPayload(dto, undefined, this.primerCobroParaPlan(dto.plan, undefined), undefined, cuenta);
      await this.prisma.pendingSignup.create({
        data: { preapprovalId: ref, payload: { ...payload, prueba: { dias: this.diasDePrueba } } as unknown as Prisma.InputJsonValue },
      });
      return { preapprovalId: ref, initPoint: `${frontendUrlPrueba}/onboarding/pago-retorno?preapproval_id=${ref}`, free: true };
    }

    const { campania: candidata, codigoDescuento } = await this.resolverCampania(dto.discountCode);
    const campania = this.siRebaja(candidata, dto.plan);
    const primerCobro = this.primerCobroParaPlan(dto.plan, campania);
    const { amount, currency } = primerCobro;
    const frontendUrl = this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3001';

    // El descuento se resuelve ANTES de hablar con MP: lo que se le manda a
    // cobrar tiene que ser exactamente el precio con descuento, no el de lista.
    // Un código de porcentaje se aplica sobre lo que toque pagar ese primer mes,
    // sea el precio de lista o el congelado de la campaña pública.
    const discount = await this.resolverDescuento(codigoDescuento, amount);
    const montoACobrar = discount ? discount.amountFinal : amount;
    const campaign = campania
      ? { id: campania.id, name: campania.name, frozenAmount: amount, months: campania.months }
      : undefined;

    // Código del 100%: no hay nada que cobrar, así que no se habla con MP —
    // una Preference con unit_price 0 la rechaza. Se guarda el mismo
    // PendingSignup de siempre pero con un id sintético, y se manda al dueño a
    // la MISMA pantalla de vuelta que usa el pago real: ahí
    // confirmAndCreate() crea la cuenta y devuelve la sesión por el BFF, sin
    // ningún camino paralelo que pueda divergir del probado.
    // Se exige el descuento explicito y no solo `montoACobrar === 0`: si algun
    // dia el precio del beneficio quedara en 0 por un .env mal cargado, esa
    // version regalaria TODAS las altas en silencio. Asi, sin un codigo del
    // 100% de por medio, un precio invalido sigue fallando contra MP y se nota.
    if (discount && discount.amountFinal === 0) {
      const ref = `${FREE_SIGNUP_PREFIX}${randomUUID()}`;
      // Un alta gratis no entra a ninguna campaña: es una cortesía completa,
      // no paga ningún mes y no tiene por qué gastar un lugar del cupo.
      const payload = await this.armarPayload(dto, discount, primerCobro, undefined, cuenta);
      await this.prisma.pendingSignup.create({
        data: { preapprovalId: ref, payload: payload as unknown as Prisma.InputJsonValue },
      });
      return {
        preapprovalId: ref,
        initPoint: `${frontendUrl}/onboarding/pago-retorno?preapproval_id=${ref}`,
        free: true,
      };
    }

    // Pago único (Preference/Checkout Pro), no preapproval — ver el comentario
    // de diseño al principio del archivo (punto 1). `ref` es nuestra propia
    // referencia sintética: el negocio todavía no existe, así que no hay
    // businessId que usar como external_reference todavía.
    const ref = `${PENDING_REF_PREFIX}${randomUUID()}`;
    let response;
    try {
      response = await this.preference.create({
        body: {
          items: [
            {
              id: 'primer-mes',
              title: campaign ? 'Órbita — primer mes (precio congelado)' : 'Órbita — primer mes',
              quantity: 1,
              unit_price: montoACobrar,
              currency_id: currency,
            },
          ],
          payer: { email: dto.account.email },
          external_reference: ref,
          // Sin esto el único camino para crear la cuenta era que el navegador
          // volviera a /onboarding/pago-retorno. Si la persona pagaba desde la
          // app de Mercado Pago (o cerraba la pestaña) el pago quedaba
          // aprobado y la cuenta sin crear — caso real del 24/09 (pago
          // 180757333764). Con el aviso, MP le pega a la API por su cuenta.
          ...(this.urlWebhookAltas ? { notification_url: this.urlWebhookAltas } : {}),
          back_urls: {
            success: `${frontendUrl}/onboarding/pago-retorno`,
            pending: `${frontendUrl}/onboarding/pago-retorno`,
            failure: `${frontendUrl}/onboarding/pago-retorno`,
          },
          auto_return: 'approved',
        },
      });
    } catch (err) {
      const motivo = this.mpErrorMessage(err);
      // Crudo y completo: `mpErrorMessage` resume, pero si MP suma un campo
      // nuevo esto es lo unico que lo deja ver sin volver a desplegar.
      this.logger.warn(
        `MP rechazó la creación de la preference del primer mes (monto ${montoACobrar} ${currency}, payer ${dto.account.email}): ${motivo} — crudo: ${JSON.stringify(err, Object.getOwnPropertyNames(Object(err))).slice(0, 1500)}`,
      );
      throw new BadRequestException(`MercadoPago rechazó el alta: ${motivo}`);
    }

    if (!response.id || !response.init_point) {
      throw new BadRequestException('MercadoPago no devolvió un link de pago válido');
    }

    const payload = await this.armarPayload(dto, discount, primerCobro, campaign, cuenta);
    await this.prisma.pendingSignup.create({
      data: { preapprovalId: ref, payload: payload as unknown as Prisma.InputJsonValue },
    });

    // El campo se sigue llamando `preapprovalId` en la respuesta (y en
    // ConfirmSubscriptionDto/pago-retorno.tsx) por compatibilidad con esas dos
    // capas — dejó de ser literalmente un id de preapproval, ahora es esta
    // referencia sintética (`ref`), pero el contrato externo no cambió.
    return { preapprovalId: ref, initPoint: response.init_point, free: false };
  }

  // El payload del alta pendiente, con la contraseña ya hasheada (ver el
  // comentario de PendingPayload).
  private async armarPayload(
    dto: StartPendingCheckoutDto,
    discount: PendingPayload['discount'],
    primerCobro: NonNullable<PendingPayload['primerCobro']>,
    campaign: PendingPayload['campaign'],
    existente: { id: string; passwordHash: string } | null,
  ): Promise<PendingPayload> {
    const passwordHash = existente?.passwordHash ?? (await argon2.hash(dto.account.password, { type: argon2.argon2id }));
    const { password: _sinGuardar, ...cuenta } = dto.account;
    void _sinGuardar;
    return {
      account: cuenta as RegisterBusinessDto,
      passwordHash,
      ...(existente ? { sumarA: existente.id } : {}),
      wizard: dto.wizard,
      plan: dto.plan,
      primerCobro,
      ...(campaign ? { campaign } : {}),
      ...(discount ? { discount } : {}),
    };
  }

  // ── Campañas de precio congelado ─────────────────────────────────────────

  // Por qué una campaña no se puede usar AHORA, o null si está disponible. El
  // texto es el que ve quien escribió el código de una campaña privada.
  private motivoCampaniaNoDisponible(c: {
    isActive: boolean;
    startsAt: Date | null;
    endsAt: Date | null;
    maxSlots: number | null;
    usedSlots: number;
  }): string | null {
    const now = new Date();
    if (!c.isActive) return 'Ese código está desactivado';
    if (c.startsAt && c.startsAt > now) return 'Ese código todavía no está vigente';
    if (c.endsAt && c.endsAt <= now) return 'Ese código venció';
    if (c.maxSlots !== null && c.usedSlots >= c.maxSlots) return 'Ese código ya se usó todas las veces permitidas';
    return null;
  }

  // La campaña pública que se le aplica sola a un alta nueva: activa, dentro
  // de sus fechas y con lugares. platform.service.ts no deja prender dos
  // públicas a la vez; si igual hubiera más de una, gana la más vieja.
  private async campaniaPublicaVigente() {
    const publicas = await this.prisma.priceCampaign.findMany({
      where: { code: null, isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    return publicas.find((c) => this.motivoCampaniaNoDisponible(c) === null);
  }

  // Decide por qué campaña entra un alta y qué queda para tratar como código
  // de descuento. Un código que coincide con una campaña privada se consume
  // acá (tira 400 si esa campaña no está disponible: cobrar el precio de lista
  // callado sería peor que fallar); cualquier otro sigue a resolverDescuento.
  private async resolverCampania(codigo: string | undefined) {
    const code = codigo?.trim().toUpperCase();
    if (code) {
      const privada = await this.prisma.priceCampaign.findUnique({ where: { code } });
      if (privada) {
        const motivo = this.motivoCampaniaNoDisponible(privada);
        if (motivo) throw new BadRequestException(motivo);
        return { campania: privada, codigoDescuento: undefined };
      }
    }
    return { campania: await this.campaniaPublicaVigente(), codigoDescuento: codigo };
  }

  // Una campaña cuyo precio para este plan no queda por debajo del de lista no
  // se aplica (ver primerCobroParaPlan): el alta entra sin campaña, y así
  // tampoco gasta un lugar ni queda con un "congelado" que no congela nada.
  private siRebaja<C extends { priceBase: Prisma.Decimal | number; priceAdvanced: Prisma.Decimal | number }>(
    campania: C | undefined,
    plan: PlanKey,
  ): C | undefined {
    if (!campania) return undefined;
    const lista = this.planes[incluyeAvanzado(plan) ? 'mensualAvanzado' : 'mensual'].amount;
    return Number(incluyeAvanzado(plan) ? campania.priceAdvanced : campania.priceBase) < lista ? campania : undefined;
  }

  // Lo que muestran la landing y el wizard del alta: los precios de lista y,
  // si hay una campaña pública vigente, el precio congelado y cuántos lugares
  // quedan. Es la ÚNICA fuente de eso para el frontend: prender, apagar o
  // editar la campaña desde el superadmin cambia lo que se ve sin desplegar.
  async ofertaPublica() {
    const plans = await this.preciosVigentes();
    const turnos = copiarPrecios(this.turnos);
    const { base, avanzado } = this.preciosDeLista();
    const vigente = await this.campaniaPublicaVigente();
    // Solo se anuncia si rebaja los DOS planes: la landing tacha los dos precios.
    const c = this.siRebaja(vigente, 'mensual') && this.siRebaja(vigente, 'mensualAvanzado') ? vigente : undefined;
    return {
      currency: this.currency,
      list: { base, avanzado },
      // Los seis planes (período × Base/Avanzado) con su monto vigente.
      plans,
      // Los de Turnos: por mes, según el grupo del rubro y el plan, y lo que suma el Avanzado. Sin campaña ni código todavía.
      turnos,
      campaign: c
        ? {
            name: c.name,
            priceBase: Number(c.priceBase),
            priceAdvanced: Number(c.priceAdvanced),
            months: c.months,
            maxSlots: c.maxSlots,
            // Con el contador apagado no se manda cuántos quedan: el número
            // no tiene que poder leerse ni mirando la respuesta de la API.
            // `maxSlots` sí va, porque es lo que dice el anuncio ("para los
            // primeros N comercios") aunque no se muestre la cuenta.
            slotsLeft: c.maxSlots === null || !c.showCounter ? null : Math.max(c.maxSlots - c.usedSlots, 0),
            endsAt: c.endsAt ? c.endsAt.toISOString() : null,
          }
        : null,
    };
  }

  // Valida un código de descuento de plataforma y devuelve el monto ya
  // calculado. Devuelve undefined si no vino código; tira 400 si vino uno que
  // no sirve — cobrar el precio lleno callado sería peor que fallar.
  private async resolverDescuento(codigo: string | undefined, amountBase: number) {
    const code = codigo?.trim().toUpperCase();
    if (!code) return undefined;

    const dc = await this.prisma.platformDiscountCode.findUnique({ where: { code } });
    if (!dc) throw new BadRequestException('El código de descuento no existe');
    if (!dc.isActive) throw new BadRequestException('Ese código de descuento está desactivado');
    if (dc.expiresAt && dc.expiresAt <= new Date()) throw new BadRequestException('Ese código de descuento venció');
    if (dc.maxUses !== null && dc.usedCount >= dc.maxUses) {
      throw new BadRequestException('Ese código de descuento ya se usó todas las veces permitidas');
    }

    // Se redondea a 2 decimales: MP rechaza montos con más precisión.
    const amountFinal = Math.round(amountBase * (1 - dc.percentOff / 100) * 100) / 100;

    // MP tiene un monto mínimo por cobro y rechaza cualquier cosa por debajo
    // ("Cannot pay an amount lower than $ 15.00"). Sin este chequeo el dueño
    // aplicaba el código, veía un precio rebajado lindo en pantalla y recién
    // se enteraba al apretar Pagar, con un error de MP que no explica nada.
    // Mejor decírselo acá, que es donde todavía puede hacer algo.
    // El cero no cuenta: ese camino ni siquiera habla con MP.
    const minimo = this.montoMinimo;
    if (amountFinal > 0 && amountFinal < minimo) {
      throw new BadRequestException(
        `Con ese código el plan queda en $${amountFinal} y Mercado Pago no cobra menos de $${minimo}`,
      );
    }
    // Cero es válido y significa alta gratis: startCheckoutPending() ni siquiera
    // llama a MP en ese caso. Negativo sí sería un porcentaje corrupto en la
    // base (el DTO topea en 100), y ahí conviene fallar antes que regalar plata.
    if (amountFinal < 0) {
      throw new BadRequestException('Ese código de descuento tiene un porcentaje inválido');
    }

    return {
      codeId: dc.id,
      code: dc.code,
      percentOff: dc.percentOff,
      amountBase,
      amountFinal,
      expiresAt: dc.expiresAt ? dc.expiresAt.toISOString() : null,
      includesAdvancedAddon: dc.includesAdvancedAddon,
    };
  }

  // Previsualización para el wizard: mismo criterio de validez que el cobro
  // real, pero sin efectos. Reusa resolverDescuento para que no puedan
  // divergir (que la preview diga una cosa y el cobro haga otra). Necesita
  // `plan` desde 2026-09 (rediseño "Base"/"Base + Avanzado"): cada tarjeta
  // tiene su propio monto, así que el código se previsualiza contra la que
  // esté eligiendo el usuario en ese momento, no una fija.
  //
  // `frozenMonths` viene con valor cuando el código es el de una campaña
  // privada: ahí no es "X% sobre el primer mes" sino "este precio durante N
  // meses", y el wizard lo muestra distinto.
  async previewDiscount(code: string, plan: PlanKey) {
    await this.cargarPrecios();
    const { campania: candidata, codigoDescuento } = await this.resolverCampania(code);
    const campania = this.siRebaja(candidata, plan);
    const { amount, currency } = this.primerCobroParaPlan(plan, campania);
    if (candidata && !codigoDescuento && !campania) {
      throw new BadRequestException('Ese código ya no mejora el precio actual del plan');
    }
    if (campania && !codigoDescuento) {
      const lista = this.primerCobroParaPlan(plan).amount;
      return {
        code: campania.code ?? code,
        percentOff: lista > 0 ? Math.round((1 - amount / lista) * 100) : 0,
        amountBase: lista,
        amountFinal: amount,
        currency,
        frozenMonths: campania.months,
      };
    }
    const d = await this.resolverDescuento(codigoDescuento, amount);
    if (!d) throw new BadRequestException('Falta el código');
    return {
      code: d.code,
      percentOff: d.percentOff,
      amountBase: d.amountBase,
      amountFinal: d.amountFinal,
      currency,
      frozenMonths: null,
    };
  }

  // Consume un uso del código de forma ATÓMICA: el chequeo del tope y el
  // incremento van en la misma sentencia, así dos altas simultáneas con el
  // último uso disponible no pueden pasar las dos. Devuelve false si el código
  // se agotó, se venció o se desactivó entre el checkout y la confirmación.
  private async consumirDescuento(
    tx: Prisma.TransactionClient,
    codeId: string,
  ): Promise<boolean> {
    const filas = await tx.$executeRaw`
      UPDATE platform_discount_codes
         SET used_count = used_count + 1, updated_at = NOW()
       WHERE id = ${codeId}
         AND is_active = true
         AND (expires_at IS NULL OR expires_at > NOW())
         AND (max_uses IS NULL OR used_count < max_uses)
    `;
    return filas > 0;
  }

  // ── Confirmación: acá recién se crea la cuenta real ──────────────────────

  // Idempotente: la llaman tanto el webhook como la vuelta del navegador, en
  // cualquier orden, y puede que ninguna de las dos llegue nunca (el cron de
  // limpieza se encarga de esos). Si el PendingSignup ya no existe, alguien ya
  // lo consumió — no es un error, es el caso normal de la carrera webhook vs
  // browser.
  //
  // `ref` es el `preapprovalId` sintético de startCheckoutPending: para un
  // alta gratis, el id con prefijo FREE-; para una paga, la referencia PEND-
  // que se le puso como external_reference a la Preference del beneficio de
  // bienvenida.
  async confirmAndCreate(ref: string) {
    const pending = await this.prisma.pendingSignup.findUnique({ where: { preapprovalId: ref } });
    if (!pending) {
      // Sin alta pendiente hay dos casos muy distintos: una ref que nunca
      // existió, o una que el webhook de MP (o el barrido) YA consumió y de la
      // que ya salió la cuenta. Quien vuelve de MP cae casi siempre en el
      // segundo: el webhook llega unos segundos antes que el navegador, crea
      // la cuenta y devuelve la sesión a MP (que la descarta), y la vuelta del
      // navegador encontraba el alta vacía y mostraba "pago pendiente" a quien
      // ya había pagado y ya tenía su cuenta (14/10, euge-joyas). Se le
      // pregunta a MP: con un pago aprobado para esta ref, la cuenta existe y
      // alcanza con que inicie sesión. No se emite sesión acá: la ref viaja en
      // la URL y no debe servir para entrar más de una vez.
      if (ref.startsWith(PENDING_REF_PREFIX) && this.mpConfigured) {
        try {
          const busqueda = await this.payment.search({ options: { external_reference: ref } });
          if ((busqueda.results ?? []).some((p) => p.status === 'approved')) {
            return { activated: false, status: 'ya_creada' };
          }
        } catch (err) {
          this.logger.warn(`No se pudo buscar el pago de un alta ya consumida ${ref}: ${this.mpErrorMessage(err)}`);
        }
      }
      return { activated: false, status: 'already_consumed_or_unknown' };
    }

    // Alta gratis por código del 100%: no existe pago que consultar. El
    // permiso ya se validó al pedir el checkout (el código estaba activo, no
    // vencido y con usos disponibles) y quedó registrado en el PendingSignup,
    // que es de un solo uso — así que llegar acá con este id ES la autorización.
    const esGratis = ref.startsWith(FREE_SIGNUP_PREFIX);
    const { account, passwordHash, wizard, plan, discount, primerCobro, campaign, prueba, sumarA } = pending.payload as unknown as PendingPayload;
    // Lo que se mandó a cobrar al pedir el link. Un alta pedida antes de las
    // campañas de precio no lo trae: pagó la bienvenida vieja de 3 meses.
    const cobro = primerCobro ?? this.bienvenidaLegado(plan);
    if (!esGratis) {
      // A diferencia de la preapproval vieja (un GET por id alcanzaba), acá no
      // tenemos el id del pago — solo nuestra propia referencia. Se busca por
      // external_reference, que es lo que se le puso a la Preference al
      // crearla.
      let busqueda;
      try {
        busqueda = await this.payment.search({ options: { external_reference: ref } });
      } catch (err) {
        this.logger.warn(`No se pudo buscar el pago del alta para ${ref}: ${this.mpErrorMessage(err)}`);
        return { activated: false, status: 'search_failed' };
      }
      const aprobado = (busqueda.results ?? []).find((p) => p.status === 'approved');
      if (!aprobado?.id) {
        // Todavía no pagó (o MP no lo confirmó todavía) — no se borra el
        // PendingSignup, puede confirmar más tarde (reintento manual o el
        // webhook cuando MP avise).
        const estado = (busqueda.results ?? [])[0]?.status ?? 'unknown';
        return { activated: false, status: estado };
      }
      // Lo cobrado tiene que ser lo que se pidió cobrar (con descuento si lo
      // hubo) y en la moneda del plan — mismo control que el webhook de
      // pedidos (auditoría interna 10/09, ítem `api.subscriptions`). Si no,
      // no se crea la cuenta y queda en el log para revisarlo a mano.
      const { amount: montoLista, currency: monedaPlan } = cobro;
      const esperado = discount ? discount.amountFinal : montoLista;
      if (aprobado.currency_id !== monedaPlan || Number(aprobado.transaction_amount ?? 0) + 0.01 < esperado) {
        this.logger.error(
          `Pago del alta ${aprobado.id} (${ref}): MP cobró ${aprobado.currency_id ?? '?'} ${aprobado.transaction_amount ?? 0} y se esperaban ${monedaPlan} ${esperado} — no se crea la cuenta`,
        );
        return { activated: false, status: 'monto_no_coincide' };
      }
    }

    let business: { id: string; subdomain: string };
    let memberId: string;
    let branchId: string;
    try {
      const sumar = sumarA ? { memberId: sumarA, pendiente: ref } : undefined;
      const result = await (wizard?.rubro === RUBRO_TRASLADOS || wizard?.rubro === 'pos'
        ? this.onboardingService.registerBusiness(account, passwordHash, sumar, wizard.rubro)
        : sumar
          ? this.onboardingService.registerBusiness(account, passwordHash, sumar)
          : this.onboardingService.registerBusiness(account, passwordHash));
      business = result.business;
      memberId = result.member.id;
      branchId = result.branch.id;
    } catch (err) {
      // Carrera: el webhook y la vuelta del browser llegaron casi juntos y los
      // dos pasaron el check de PendingSignup antes de que el primero borrara
      // la fila. registerBusiness() ya rechazó el segundo por email duplicado
      // — buscamos el negocio que YA se creó y devolvemos éxito igual, en vez
      // de mostrarle un error a alguien que en realidad ya tiene su cuenta.
      if (err instanceof ConflictException) {
        const existente = await this.prisma.member.findFirst({
          where: { email: { equals: account.email, mode: 'insensitive' } },
          include: { business: { select: { id: true, subdomain: true } } },
          // Con varios espacios en la misma cuenta, el que se acaba de crear.
          orderBy: { createdAt: 'desc' },
        });
        if (existente) {
          await this.prisma.pendingSignup.deleteMany({ where: { preapprovalId: ref } });
          return { activated: true, subdomain: existente.business.subdomain, free: esGratis };
        }
      }
      throw err;
    }

    // Al teléfono del equipo. Arranca ahora, y no al final, para que llegue
    // aunque falle algo de lo que sigue: la cuenta ya existe. Se lo espera antes
    // de responder (ver NotificacionesEquipoService.avisar); nunca tira.
    const avisado = this.equipo?.avisar(async () =>
      avisoDeAlta({
        negocio: { id: business.id, name: account.businessName },
        modulo: moduloDelRubro(wizard.rubro),
        vinoPor: (await this.vinoDeLaCaptacion(wizard.telefono)) ? 'captacion' : clasificarOrigen(wizard.origen),
        entro: prueba ? { diasGratis: prueba.dias } : esGratis ? 'codigo' : { pago: Number(discount ? discount.amountFinal : cobro.amount) },
        yaTeniaCuenta: !!sumarA,
      }),
    );

    // Aplica el resto de los datos del wizard. Ninguno de estos pasos revierte
    // la cuenta si falla — mismo criterio que ya usaba completeOnboarding() en
    // el frontend: el negocio ya existe, el dueño puede completar lo que faltó
    // desde el panel. Son independientes entre sí (todos solo necesitan el
    // businessId/branchId que ya tenemos) así que corren en paralelo — antes
    // iban secuenciales y sumaban varios segundos al tiempo de confirmación,
    // que el usuario ve como "tarda mucho" en /onboarding/pago-retorno.
    const pagos = wizard.pagos ?? [];
    // Traslados no vende online: siempre le consultan por teléfono o WhatsApp, igual que en el alta por WhatsApp.
    const traslados = wizard.rubro === RUBRO_TRASLADOS;
    const tareas: Promise<unknown>[] = [
      this.onboardingService.updateDraft(business.id, {
        industry: wizard.rubro,
        description: wizard.descripcion,
        subrubros: traslados ? [] : wizard.subrubros,
        subdomain: wizard.subdominio || undefined,
        mode: traslados ? 'SHOWCASE' : wizard.modoVenta ? (wizard.modoVenta === 'vidriera' ? 'SHOWCASE' : 'FULL') : undefined,
        teamSize: wizard.teamSize || undefined,
        operatesPhysical: wizard.operatesPhysical,
        operatesOnline: wizard.operatesOnline,
      }),
      this.businessesService.updateConfig(business.id, {
        email: account.email,
        whatsapp: wizard.telefono || undefined,
        acceptsCash: pagos.includes('efectivo'),
        acceptsTransfer: pagos.includes('transferencia'),
        // `pagos` ya no lo manda el wizard del frontend (ver comentario en
        // startPendingCheckout()) — SIEMPRE llega vacío en el flujo real de hoy, y
        // la tienda nace con todos los métodos de pago apagados (registerBusiness).
        // Este updateConfig() no los puede volver a prender: antes dejaba
        // Mercado Pago en true cuando `pagos` venía vacío. El dueño prende lo que
        // ofrece desde Configuración, después de conectar su cuenta.
        acceptsMercadopago: pagos.includes('mercadopago'),
        acceptsCard: pagos.includes('tarjeta'),
        ...(pagos.includes('transferencia') ? { transferAlias: wizard.transferAlias } : {}),
      }),
    ];
    if (wizard.operatesPhysical) {
      tareas.push(
        this.branchesService.update(business.id, branchId, {
          address: wizard.direccion || undefined,
          latitude: wizard.latitude,
          longitude: wizard.longitude,
        }),
      );
    }
    // La ciudad base de Traslados: no es un local (no va al mapa), pero sale en su página y en lo que lee Google.
    const ciudadBase = traslados && !wizard.operatesPhysical ? wizard.direccion?.trim() : undefined;
    if (ciudadBase) tareas.push(this.branchesService.update(business.id, branchId, { address: ciudadBase }));
    const nombres = ['updateDraft', 'updateConfig'];
    if (wizard.operatesPhysical || ciudadBase) nombres.push('branch.update');
    if (wizard.logoDataUrl) {
      tareas.push(this.businessesService.uploadLogo(business.id, this.decodeDataUrl(wizard.logoDataUrl)));
      nombres.push('uploadLogo');
    }
    // Un negocio de Turnos nace con su agenda armada (config, primera agenda y
    // servicios del alta). Si falla, el negocio igual existe: el panel de
    // Turnos lo dice y el dueño lo arma desde Configuración.
    if (wizard.rubro === 'turnos' && wizard.turnos) {
      tareas.push(this.onboardingService.sembrarTurnos(business.id, memberId, wizard.turnos));
      nombres.push('sembrarTurnos');
    }
    if (wizard.rubro === 'pos') {
      tareas.push(this.onboardingService.sembrarPos(business.id, wizard.subrubros ?? []));
      nombres.push('sembrarPos');
    }
    // Y uno de Traslados, con sus destinos, su flota y su diseño. Mismo criterio: si falla, se cargan desde el panel.
    if (traslados && wizard.traslados) {
      tareas.push(this.armarPaginaDeTraslados(business.id, wizard.traslados));
      nombres.push('armarPaginaDeTraslados');
    }
    const resultados = await Promise.allSettled(tareas);
    resultados.forEach((r, i) => {
      if (r.status === 'rejected') {
        // El subdominio elegido, por ejemplo, pudo habérselo llevado otro
        // mientras el pago estaba pendiente (ventana de minutos, no segundos)
        // — el negocio se queda con el subdominio auto-generado por
        // registerBusiness(). No es ideal, pero no vale la pena una
        // reserva/lock para esto todavía.
        this.logger.warn(`confirmAndCreate — ${nombres[i]} falló para ${business.id}: ${(r.reason as Error)?.message}`);
      }
    });

    // Bug encontrado el 16/09: `business.subdomain` es el auto-generado por
    // registerBusiness() de más arriba — `business` nunca se refresca
    // después. tareas[0] (updateDraft, siempre el primero, incondicional) es
    // quien de verdad lo cambia al que el dueño eligió en el wizard. Devolver
    // el viejo mandaba a la pantalla de vuelta (pago-retorno.tsx) a un
    // "irAlPanel()" hacia un subdominio que YA NO es el del negocio: el
    // /api/auth/refresh de esa página detecta el desajuste (RBT-660,
    // WRONG_TENANT) y rebota al recién registrado al login del apex — justo
    // después de haber creado la cuenta con éxito, en los dos flujos (pago
    // real o alta gratis, es el mismo confirmAndCreate para ambos). Si el
    // update falló (el único caso real donde queda el auto-generado, ver el
    // warn de arriba), se usa `business.subdomain`, que ahí sí es el vigente.
    const subdomainFinal = resultados[0].status === 'fulfilled'
      ? (resultados[0].value as { subdomain: string }).subdomain
      : business.subdomain;

    const now = new Date();
    const { frequency, frequencyType, amount: montoBienvenida, currency } = cobro;
    // Un alta gratis (código del 100%) usa la vigencia que el superadmin le
    // puso al código como currentPeriodEnd — no el primer mes por
    // defecto: la cortesía dura lo que el código diga (ver
    // validarVigenciaObligatoria en platform.service.ts, que exige esta fecha
    // al crear un código del 100%). Fallback al período por defecto solo para
    // códigos viejos, creados antes de que la vigencia fuera obligatoria.
    const periodEnd = esGratis && discount?.expiresAt
      ? new Date(discount.expiresAt)
      : this.periodEnd(now, { frequency, frequencyType });
    // El monto que se guarda es el que MP realmente autorizó, no el de lista:
    // si hubo descuento, se cobra el rebajado.
    const montoSuscripcion = discount ? discount.amountFinal : montoBienvenida;
    // Precio congelado: el primer mes ya se pagó recién, así que quedan
    // `months - 1` cobros a ese precio para cuando autorice el débito
    // automático (ver activatePlan). Un alta gratis nunca trae campaña.
    const congelado = !esGratis && campaign
      ? {
          campaignId: campaign.id,
          frozenAmount: new Prisma.Decimal(campaign.frozenAmount),
          frozenChargesLeft: Math.max(campaign.months - 1, 0),
        }
      : {};
    // Un alta gratis se guarda como cortesía (origin COMP), no como paga: no
    // hay pago ni preapproval en MP, así que dejarla en PAID haría que el cron
    // de mora la persiguiera buscando cobros que nunca van a existir y
    // terminara suspendiéndola. Como toda cortesía, vence al final del período
    // y se renueva desde la ficha del negocio — el plan elegido no se factura
    // nunca (`planActive: true` de entrada para que el flujo de activación no
    // la toque).
    //
    // Se crea ANTES de publish() a propósito (auditoría de seguridad,
    // 2026-09-08): BusinessesService.publish() exige que exista una fila de
    // Subscription antes de dejar `isActive: true` — es el único gate real
    // contra activar una tienda sin haber pasado por acá (ver publish()).
    if (prueba) {
      // Igual que crearNegocioDePrueba: Avanzado incluido durante la prueba y, al pagar, el plan que eligió.
      const vence = new Date(now.getTime() + prueba.dias * 86_400_000);
      await this.prisma.subscription.create({
        data: {
          businessId: business.id,
          origin: 'COMP',
          esPrueba: true,
          status: 'ACTIVE',
          plan: 'mensualAvanzado',
          nextPlan: plan,
          turnosPlan: wizard.rubro === 'turnos' ? wizard.turnos?.plan ?? null : null,
          turnosAvanzado: wizard.rubro === 'turnos' && wizard.turnos?.avanzado === true,
          planActive: true,
          amount: new Prisma.Decimal(0),
          currency,
          currentPeriodStart: now,
          currentPeriodEnd: vence,
          grantReason: `Prueba gratis de ${prueba.dias} días (alta web)`,
        },
      });
      await this.syncAddonAvanzado(this.prisma, business.id, 'mensualAvanzado', vence);
      await this.businessesService.publish(business.id);
      const sesion = await this.authService.issueSession(memberId, 'member', business.id);
      await this.prisma.pendingSignup.deleteMany({ where: { preapprovalId: ref } });
      await avisado;
      return {
        activated: true, subdomain: subdomainFinal, businessId: business.id, free: true, frozen: null,
        prueba: { dias: prueba.dias, vence: vence.toISOString() },
        accessToken: sesion.token, refreshToken: sesion.refreshToken,
      };
    }

    const subscription = await this.prisma.subscription.upsert({
      where: { businessId: business.id },
      update: { status: 'ACTIVE', currentPeriodStart: now, currentPeriodEnd: periodEnd },
      create: {
        businessId: business.id,
        origin: esGratis ? 'COMP' : 'PAID',
        status: 'ACTIVE',
        plan,
        turnosPlan: wizard.rubro === 'turnos' ? wizard.turnos?.plan ?? null : null,
        turnosAvanzado: wizard.rubro === 'turnos' && wizard.turnos?.avanzado === true,
        planActive: esGratis,
        amount: montoSuscripcion,
        currency,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        mpPreapprovalId: null,
        ...congelado,
      },
    });
    void subscription;

    // Ocupa un lugar de la campaña. Sin tope en el UPDATE a propósito: el cupo
    // se chequea al pedir el link (resolverCampania), y a quien ya pagó el
    // precio congelado se le respeta aunque el último lugar se haya ido
    // mientras pagaba — mismo criterio que con los códigos de descuento. Con
    // varios checkouts abiertos a la vez sobre el último lugar, la campaña
    // puede cerrar uno o dos por encima del cupo. No bloqueante.
    if (!esGratis && campaign) {
      await this.prisma.priceCampaign
        .update({ where: { id: campaign.id }, data: { usedSlots: { increment: 1 } } })
        .catch((err) => this.logger.error(`No se pudo contar el lugar de la campaña ${campaign.name} para ${business.id}: ${describeError(err)}`));
    }

    // Sin condicionar a esGratis: una cortesía con plan 'mensualAvanzado'
    // también recibe el addon — ver el comentario de syncAddonAvanzado. El
    // último argumento fuerza el addon cuando el código del 100% lo marcó con
    // includesAdvancedAddon, sin importar qué plan haya elegido el dueño.
    await this.syncAddonAvanzado(this.prisma, business.id, plan, periodEnd, esGratis && !!discount?.includesAdvancedAddon);

    await this.businessesService.publish(business.id);

    // Recién acá se consume el uso del código: si se contara al pedir el link
    // de pago, cada checkout abandonado quemaría un uso. No bloqueante — el
    // negocio ya está activo y ya se le cobró el precio con descuento, así que
    // si esto falla se registra y sigue, en vez de dejar el alta a medio hacer.
    if (discount) {
      try {
        await this.prisma.$transaction(async (tx) => {
          const consumido = await this.consumirDescuento(tx, discount.codeId);
          if (!consumido) {
            this.logger.warn(
              `El código ${discount.code} ya no estaba disponible al confirmar ${business.id}; se respeta el precio autorizado en MP igual`,
            );
          }
          await tx.platformDiscountRedemption.create({
            data: {
              codeId: discount.codeId,
              businessId: business.id,
              email: account.email,
              amountBase: new Prisma.Decimal(discount.amountBase),
              amountFinal: new Prisma.Decimal(discount.amountFinal),
            },
          });
        });
      } catch (err) {
        this.logger.error(`No se pudo registrar el uso del código ${discount.code} para ${business.id}: ${(err as Error)?.message}`);
      }
    }

    const session = await this.authService.issueSession(memberId, 'member', business.id);
    await this.prisma.pendingSignup.deleteMany({ where: { preapprovalId: ref } });
    await avisado;

    return {
      activated: true,
      subdomain: subdomainFinal,
      // Lo necesita la pantalla de vuelta para entrar al panel por la ruta
      // legacy (/admin/{id}/...) en los entornos donde la sesion no viaja al
      // subdominio — en dev, con ROOT_DOMAIN=localhost, la cookie es host-only.
      businessId: business.id,
      // La pantalla de vuelta habla del primer mes pago, que en
      // un alta gratis sería mentira: no hay nada cobrado ni agendado en MP.
      free: esGratis,
      // Para que la pantalla de vuelta pueda decir "entraste con precio
      // congelado por N meses".
      frozen: !esGratis && campaign ? { amount: campaign.frozenAmount, months: campaign.months } : null,
      accessToken: session.token,
      refreshToken: session.refreshToken,
    };
  }

  // ── Prueba gratis (alta por WhatsApp, docs/producto/ALTA-POR-WHATSAPP.md) ──

  /**
   * Crea un negocio YA PUBLICADO con una prueba gratis de `dias` días, sin cobrar nada antes (el alta web, en cambio,
   * cobra el primer mes antes de crear la cuenta: ver confirmAndCreate). La prueba es una cortesía (origin COMP) marcada
   * con `esPrueba`:
   *   - Durante la prueba tiene todo, Avanzado incluido (decisión D2): `plan` = mensualAvanzado y el addon hasta el
   *     vencimiento. Al activar se cobra Base (`nextPlan` = mensual) salvo que el dueño elija Avanzado (changePlan).
   *   - No entra a ninguna campaña al crearse: el lugar se ocupa recién al pagar, si la campaña sigue abierta (D1, ver
   *     congelamientoDePrueba y confirmPlanActivation). Así una prueba que no paga no gasta un lugar.
   *   - Vence como toda cortesía: avisos por mail, gracia y pausa (processLifecycleNotices / reconcileOverdueSubscriptions).
   *
   * No pasa por confirmAndCreate a propósito: ese es el camino del cobro (PendingSignup, pago aprobado, códigos,
   * campañas, logo) y acá no aplica nada de eso. Lo que sí comparten es lo de fondo: registerBusiness, updateDraft,
   * updateConfig, la dirección de la sucursal, sembrarTurnos, syncAddonAvanzado y publish.
   *
   * Con `turnos` el negocio es de Turnos (industry "turnos", el rubro en subrubros) y nace con su agenda armada, igual que
   * desde el alta web: el horario, la seña, la primera agenda y los servicios (sembrarTurnos). Sin carrito ni modo de
   * venta. La prueba es la misma cortesía; mientras dura rige Centro (limites-turnos.ts) y el plan se elige al activar.
   */
  async crearNegocioDePrueba(d: {
    ownerName: string;
    email: string;
    businessName: string;
    subdominio: string;
    subrubros: string[];
    /** Solo tiendas. */
    modo?: 'FULL' | 'SHOWCASE';
    /** El número del dueño (dígitos, con código de país): queda como WhatsApp de contacto de la tienda. */
    whatsapp: string;
    dias: number;
    turnos?: { alta: AltaTurnosDto; operatesPhysical: boolean; operatesOnline: boolean; direccion?: string | null };
    /** Turismo / Traslados (MVP): el negocio nace con ese rubro (su panel, sus plantillas y su Orbi) en vez de como tienda. */
    rubro?: 'turismo';
    /** Solo Traslados: lo mismo que pregunta el alta web, la ciudad base y la flota (sin fotos). */
    traslados?: { ciudad: string | null; vehiculos: Omit<VehiculoAltaDto, 'foto'>[] };
  }): Promise<{ businessId: string; memberId: string; subdomain: string; vence: Date }> {
    await this.cargarPrecios();
    // Nadie conoce esta contraseña: el dueño elige la suya con el link que le llega por WhatsApp
    // (AuthService.crearAccesoPorWhatsapp). Así nunca se escribe una contraseña en el chat.
    const passwordHash = await argon2.hash(randomBytes(32).toString('base64url'), { type: argon2.argon2id });
    const cuenta: RegisterBusinessDto = { ownerName: d.ownerName, email: d.email, businessName: d.businessName, password: '' };
    const { business, member, branch } = await (d.rubro
      ? this.onboardingService.registerBusiness(cuenta, passwordHash, undefined, d.rubro)
      : this.onboardingService.registerBusiness(cuenta, passwordHash));
    const t = d.turnos;
    // Al teléfono del equipo, como en confirmAndCreate.
    const avisado = this.equipo?.avisar(async () =>
      avisoDeAlta({
        negocio: { id: business.id, name: d.businessName },
        modulo: t ? 'turnos' : d.rubro ?? 'tienda',
        vinoPor: (await this.vinoDeLaCaptacion(d.whatsapp)) ? 'captacion' : 'whatsapp',
        entro: { diasGratis: d.dias },
      }),
    );

    // Lo mismo que hace el alta web (confirmAndCreate). Si el subdominio elegido se lo llevó otro en estos segundos,
    // queda el que generó registerBusiness: la tienda igual se crea y el link que se le manda es el real.
    let subdomain = business.subdomain;
    try {
      const actualizado = await this.onboardingService.updateDraft(
        business.id,
        t
          ? { industry: 'turnos', subrubros: [t.alta.rubro], subdomain: d.subdominio, operatesPhysical: t.operatesPhysical, operatesOnline: t.operatesOnline }
          : { industry: d.rubro ?? 'tienda', subrubros: d.subrubros, subdomain: d.subdominio, mode: d.modo, operatesPhysical: false, operatesOnline: true },
      );
      subdomain = (actualizado as { subdomain?: string }).subdomain ?? subdomain;
    } catch (err) {
      this.logger.warn(`crearNegocioDePrueba — updateDraft falló para ${business.id}: ${describeError(err)}`);
    }
    await this.businessesService
      .updateConfig(business.id, {
        email: d.email,
        whatsapp: d.whatsapp,
        // Con carrito, el cliente puede comprar desde el primer día: el pago queda "a coordinar" hasta que el dueño
        // conecte Mercado Pago o cargue sus medios de pago en el panel (decisión D3).
        ...(!t && d.modo === 'FULL' ? { acceptsCoordinateLater: true } : {}),
      })
      .catch((err) => this.logger.warn(`crearNegocioDePrueba — updateConfig falló para ${business.id}: ${describeError(err)}`));
    if (t) {
      // Como en confirmAndCreate: la dirección va en la sucursal y solo si atiende en un local (la de quien va a
      // domicilio puede ser su casa, y la página no la muestra). Si algo de esto falla, el negocio igual existe: el panel
      // de Turnos lo dice y el dueño lo arma desde Configuración.
      if (t.operatesPhysical && t.direccion && branch?.id) {
        await this.branchesService
          .update(business.id, branch.id, { address: t.direccion })
          .catch((err) => this.logger.warn(`crearNegocioDePrueba — la dirección falló para ${business.id}: ${describeError(err)}`));
      }
      await this.onboardingService
        .sembrarTurnos(business.id, member.id, t.alta)
        .catch((err) => this.logger.error(`crearNegocioDePrueba — sembrarTurnos falló para ${business.id}: ${describeError(err)}`));
    }

    if (d.traslados) {
      // Donde los guarda el alta web (confirmAndCreate). Si falla, la página igual existe y se cargan desde el panel.
      const { ciudad, vehiculos } = d.traslados;
      if (ciudad && branch?.id) {
        await this.branchesService
          .update(business.id, branch.id, { address: ciudad })
          .catch((err) => this.logger.warn(`crearNegocioDePrueba — la ciudad falló para ${business.id}: ${describeError(err)}`));
      }
      if (vehiculos.length) {
        await this.onboardingService
          .sembrarTraslados(business.id, { destinos: [], vehiculos })
          .catch((err) => this.logger.error(`crearNegocioDePrueba — sembrarTraslados falló para ${business.id}: ${describeError(err)}`));
      }
    }

    const ahora = new Date();
    const vence = new Date(ahora.getTime() + d.dias * 86_400_000);
    // Antes de publish(), que exige que exista la suscripción (ver el comentario equivalente en confirmAndCreate).
    await this.prisma.subscription.create({
      data: {
        businessId: business.id,
        origin: 'COMP',
        esPrueba: true,
        status: 'ACTIVE',
        plan: 'mensualAvanzado',
        nextPlan: 'mensual',
        planActive: true,
        amount: new Prisma.Decimal(0),
        currency: this.currency,
        currentPeriodStart: ahora,
        currentPeriodEnd: vence,
        grantReason: `Prueba gratis de ${d.dias} días (alta por WhatsApp)`,
        // El tamaño que contó en el alta, como en la web: es el plan que se le ofrece al activar. Mientras dura la prueba rige todo.
        turnosPlan: t?.alta.plan ?? null,
      },
    });
    await this.syncAddonAvanzado(this.prisma, business.id, 'mensualAvanzado', vence);
    await this.businessesService.publish(business.id);
    await avisado;
    return { businessId: business.id, memberId: member.id, subdomain, vence };
  }

  /** Los días gratis: los mismos para el alta web y la de WhatsApp (ALTA_WHATSAPP_DIAS_PRUEBA). */
  get diasDePrueba(): number {
    const n = Number(this.config.get<string>('ALTA_WHATSAPP_DIAS_PRUEBA') ?? 25);
    return Number.isFinite(n) && n >= 1 && n <= 90 ? Math.round(n) : 25;
  }

  /**
   * Un tope de pruebas gratis por día desde la web (PRUEBAS_WEB_TOPE_DIARIO, 40 por defecto; 0 las apaga), contra alguien
   * que cree tiendas en serie con emails inventados. Pasado el tope, se puede seguir pagando el primer mes.
   */
  private async verificarCupoDePruebas(): Promise<void> {
    const n = Number(this.config.get<string>('PRUEBAS_WEB_TOPE_DIARIO') ?? 40);
    const tope = Number.isFinite(n) && n >= 0 ? Math.round(n) : 40;
    const hoy = await this.prisma.subscription.count({
      where: { esPrueba: true, grantReason: { endsWith: '(alta web)' }, createdAt: { gte: new Date(Date.now() - 86_400_000) } },
    });
    if (hoy >= tope) {
      throw new BadRequestException('Por hoy no quedan pruebas gratis. Podés crear tu espacio pagando el primer mes, o volver mañana.');
    }
  }

  /**
   * Una prueba gratis por rubro y por cuenta: quien ya probó la tienda puede probar los turnos, pero no abrir una tienda
   * gratis atrás de otra. Cuenta también las que terminaron o se dieron de baja.
   */
  private async verificarPruebaDelRubro(email: string, rubro: string): Promise<void> {
    // El rubro de una tienda se puede escribir a mano en Configuración: es tienda todo lo que no es de otro módulo.
    const otrosModulos = ['turnos', 'alquileres', 'gimnasio', 'pos', RUBRO_TRASLADOS];
    const industry = otrosModulos.includes(rubro) ? rubro : { notIn: otrosModulos };
    const yaProbo = await this.prisma.subscription.findFirst({
      where: { esPrueba: true, business: { industry, members: { some: { email, role: { name: 'owner' } } } } },
      select: { id: true },
    });
    if (yaProbo) {
      throw new BadRequestException('Ya usaste la prueba gratis de este rubro con tu cuenta. Podés crear este espacio pagando el primer mes.');
    }
  }

  /**
   * El precio de la campaña pública vigente para una prueba que todavía no entró a ninguna (D1: el lugar se ocupa al
   * pagar). Mismas reglas que el alta web: solo planes mensuales y solo si la campaña rebaja el precio de lista.
   */
  private async congelamientoDePrueba(
    sub: { esPrueba?: boolean; campaignId?: string | null },
    plan: PlanKey,
  ): Promise<{ amount: number; charges: number; campaignId: string } | undefined> {
    if (!sub.esPrueba || sub.campaignId) return undefined;
    const ciclo = this.planes[plan];
    if (ciclo.frequency !== 1 || ciclo.frequencyType !== 'months') return undefined;
    const campania = this.siRebaja(await this.campaniaPublicaVigente(), plan);
    if (!campania) return undefined;
    const amount = Number(incluyeAvanzado(plan) ? campania.priceAdvanced : campania.priceBase);
    if (amount < this.montoMinimo) return undefined;
    return { amount, charges: campania.months, campaignId: campania.id };
  }

  // ── Link para activar una prueba sin iniciar sesión (alta por WhatsApp, Etapa 2) ──
  //
  // `orbita.site/activar/{token}`: lo llevan los mails de vencimiento de una prueba (urlParaActivar) y lo manda Orbi
  // por WhatsApp si el dueño pide pagar. No vence ni se guarda: el token es el id del negocio firmado con HMAC
  // (JWT_SECRET). Lo único que deja hacer es elegir Base o Avanzado y pedir el link de Mercado Pago del propio
  // negocio, lo mismo que el botón del panel; tenerlo no da acceso a nada más.

  private firmaDeActivacion(businessId: string): string {
    const secreto = this.config.get<string>('JWT_SECRET') ?? '';
    return createHmac('sha256', secreto).update(`activar-prueba:${businessId}`).digest('base64url').slice(0, 32);
  }

  linkDeActivacion(businessId: string): string {
    const token = `${Buffer.from(businessId, 'utf8').toString('base64url')}.${this.firmaDeActivacion(businessId)}`;
    return `${this.frontendUrlBase().replace(/\/+$/, '')}/activar/${token}`;
  }

  private negocioDelToken(token: string): string | null {
    if (typeof token !== 'string' || token.length > 200) return null;
    const [parte, firma] = token.split('.');
    if (!parte || !firma) return null;
    const businessId = Buffer.from(parte, 'base64url').toString('utf8');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(businessId)) return null;
    const esperada = Buffer.from(this.firmaDeActivacion(businessId));
    const dada = Buffer.from(firma);
    return esperada.length === dada.length && timingSafeEqual(esperada, dada) ? businessId : null;
  }

  private async pruebaDelToken(token: string) {
    const businessId = this.negocioDelToken(token);
    const sub = businessId ? await this.prisma.subscription.findUnique({ where: { businessId } }) : null;
    // Desde el 14/12 sirve para cualquier tienda, no solo las pruebas gratis: un dueño que no se acuerda cómo entrar al
    // panel paga igual (el link se lo da Orbi por WhatsApp o el superadmin). Lo único que deja hacer sigue siendo elegir
    // el plan y pedir el link de Mercado Pago de ESE negocio.
    if (!businessId || !sub) throw new NotFoundException('Este link no es válido. Escribinos y te mandamos uno nuevo.');
    const pagado =
      sub.origin === 'PAID' &&
      sub.planActive &&
      sub.status === 'ACTIVE' &&
      (!!sub.mpPreapprovalId || sub.currentPeriodEnd.getTime() > Date.now());
    // Misma regla que activatePlan: una cortesía (la prueba lo es) se paga desde los últimos días; lo demás, ya vencido.
    const ventana = sub.origin === 'COMP' ? CORTESIA_VENTANA_PAGO_DIAS * 86_400_000 : 0;
    const desde = new Date(sub.currentPeriodEnd.getTime() - ventana);
    return { businessId, sub, pagado, desde, puedeActivar: !pagado && Date.now() >= desde.getTime() };
  }

  /**
   * Cómo paga su plan un negocio, para contestarlo por WhatsApp: una prueba gratis que todavía no pagó (`esPrueba`), con
   * su link de activación, que no pide sesión; cualquier otra suscripción, desde el panel. `hasta` es el último día
   * online si no paga (con la gracia).
   */
  async comoPagar(businessId: string): Promise<{ nombre: string; esPrueba: boolean; alDia: boolean; pausada: boolean; vence: Date; hasta: Date; link: string; turnos: boolean; traslados: boolean } | null> {
    const [sub, business] = await Promise.all([
      this.prisma.subscription.findUnique({ where: { businessId } }),
      this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, subdomain: true, industry: true } }),
    ]);
    if (!sub || !business) return null;
    // Igual que en pruebaDelToken: una prueba que ya pagó sigue marcada `esPrueba`, pero su link de activación no sirve más.
    const pagado =
      sub.origin === 'PAID' &&
      sub.planActive &&
      sub.status === 'ACTIVE' &&
      (!!sub.mpPreapprovalId || sub.currentPeriodEnd.getTime() > Date.now());
    const esPrueba = sub.esPrueba && sub.origin === 'COMP';
    return {
      nombre: business.name,
      esPrueba,
      alDia: pagado,
      pausada: sub.status === 'SUSPENDED',
      vence: sub.currentPeriodEnd,
      hasta: new Date(sub.currentPeriodEnd.getTime() + sub.gracePeriodDays * 86_400_000),
      // El link sin sesión para todas: el del panel pide entrar, y es justo lo que a algunos no les sale.
      link: this.linkDeActivacion(businessId),
      // Un negocio de Turnos elige entre Independiente, Equipo y Centro (no Base o Avanzado): cambia lo que se le dice.
      turnos: business.industry === 'turnos',
      traslados: business.industry === 'turismo',
    };
  }

  /** Las pruebas gratis que vencieron entre esas fechas y siguen sin pagar (para el aviso de WhatsApp de ese día). */
  async pruebasVencidas(desde: Date, hasta: Date): Promise<{ businessId: string; vence: Date }[]> {
    const subs = await this.prisma.subscription.findMany({
      where: {
        esPrueba: true, origin: 'COMP', status: { in: ['ACTIVE', 'PAST_DUE'] }, currentPeriodEnd: { gte: desde, lte: hasta },
        business: { deletedAt: null, cancelledAt: null, isDemo: false },
      },
      orderBy: { currentPeriodEnd: 'asc' },
      take: 50,
      select: { businessId: true, currentPeriodEnd: true },
    });
    return subs.map((s) => ({ businessId: s.businessId, vence: s.currentPeriodEnd }));
  }

  /**
   * A quién le toca pagar a mano ahora, para el aviso por WhatsApp (marketing/whatsapp-ventas/aviso-pago.service). Una
   * cortesía o prueba gratis, en sus últimas 24 horas; una suscripción sin débito automático, apenas vence: antes el link
   * todavía no la deja pagar (ver pruebaDelToken). Hasta dos días después, por si venció de noche o Meta no respondía.
   */
  async porPagarAMano(ahora: Date): Promise<{ businessId: string; vence: Date; whatsapp: string | null }[]> {
    const DIA_MS = 86_400_000;
    const desde = new Date(ahora.getTime() - 2 * DIA_MS);
    const subs = await this.prisma.subscription.findMany({
      where: {
        status: { in: ['ACTIVE', 'PAST_DUE'] },
        mpPreapprovalId: null,
        business: { deletedAt: null, cancelledAt: null, isDemo: false, isTest: false },
        OR: [
          { origin: 'COMP', currentPeriodEnd: { gte: desde, lte: new Date(ahora.getTime() + DIA_MS) } },
          { origin: 'PAID', currentPeriodEnd: { gte: desde, lte: ahora } },
        ],
      },
      orderBy: { currentPeriodEnd: 'asc' },
      take: 50,
      select: { businessId: true, currentPeriodEnd: true, business: { select: { businessConfig: { select: { whatsapp: true } } } } },
    });
    return subs.map((s) => ({ businessId: s.businessId, vence: s.currentPeriodEnd, whatsapp: s.business.businessConfig?.whatsapp ?? null }));
  }

  /** Lo que muestra la página /activar/{token}: la tienda, hasta cuándo es gratis y cuánto sale cada plan. */
  async activacionDePrueba(token: string) {
    const { businessId, sub, pagado, desde, puedeActivar } = await this.pruebaDelToken(token);
    const [business, oferta, turnos] = await Promise.all([
      this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, subdomain: true, industry: true } }),
      this.ofertaPublica(),
      this.turnosDe(sub),
    ]);
    return {
      negocio: business?.name ?? '',
      subdominio: business?.subdomain ?? null,
      // Cambia las palabras de la pantalla ("tu página" y no "tu tienda"); los planes son los mismos.
      traslados: business?.industry === RUBRO_TRASLADOS,
      esPrueba: sub.esPrueba,
      vence: sub.currentPeriodEnd.toISOString(),
      pausada: sub.status === 'SUSPENDED',
      activo: pagado,
      puedeActivar,
      desde: desde.toISOString(),
      planElegido: (sub.nextPlan ?? sub.plan) === 'mensualAvanzado' ? ('avanzado' as const) : ('base' as const),
      precios: oferta.list,
      campania: oferta.campaign ? { base: oferta.campaign.priceBase, avanzado: oferta.campaign.priceAdvanced, meses: oferta.campaign.months } : null,
      // Un negocio de Turnos elige entre sus tres planes (y no ve los de la tienda) y si se queda con el Avanzado, con lo
      // que le hizo en la prueba.
      turnos: turnos
        ? {
            plan: turnos.plan, avanzado: turnos.avanzado, grupo: turnos.grupo, precios: turnos.precios,
            precioAvanzado: turnos.precioAvanzado, preciosAvanzado: turnos.preciosAvanzado,
            resultados: await resultadosDelAvanzado(this.prisma, businessId, sub.currentPeriodStart),
          }
        : null,
    };
  }

  /**
   * Elegir el plan desde /activar/{token} y, si ya se puede pagar, el link de Mercado Pago. Antes de la ventana de pago
   * solo guarda la elección (initPoint null): el link de MP se pide recién cuando se puede autorizar.
   */
  async activarPrueba(
    token: string,
    plan: 'base' | 'avanzado' | PlanTurnos,
    conAvanzado?: boolean,
  ): Promise<{ initPoint: string | null; plan: string }> {
    const { businessId, sub, pagado, puedeActivar } = await this.pruebaDelToken(token);
    if (pagado) throw new BadRequestException('Tu plan ya está activo.');
    const esDeTurnos = !!(await this.turnosDe(sub));
    if (esDeTurnos !== esPlanTurnos(plan)) throw new BadRequestException('Ese plan no es de este tipo de negocio.');
    let elegido: string;
    if (esPlanTurnos(plan)) {
      await this.cambiarPlanDeTurnos(businessId, plan, undefined, conAvanzado);
      elegido = plan;
    } else {
      elegido = plan === 'avanzado' ? 'mensualAvanzado' : 'mensual';
      await this.changePlan(businessId, elegido as PlanKey);
    }
    if (!puedeActivar) return { initPoint: null, plan: elegido };
    // activatePlan no usa el miembro (queda en audit_logs como cambio sin actor, igual que el cron).
    return this.activatePlan(businessId, '');
  }

  /** Sube las fotos del alta y siembra la página. Una foto que no se pudo subir no frena lo demás: ese destino o vehículo nace sin ella. */
  private async armarPaginaDeTraslados(businessId: string, alta: AltaTrasladosDto): Promise<void> {
    const subir = async (foto?: string): Promise<string | undefined> => {
      if (!foto) return undefined;
      try {
        return (await this.businessesService.uploadStorefrontImage(businessId, this.decodeDataUrl(foto))).url;
      } catch (err) {
        this.logger.warn(`Alta de Traslados ${businessId}: no se pudo subir una foto (${describeError(err)})`);
        return undefined;
      }
    };
    const [portadaUrl, destinos, vehiculos] = await Promise.all([
      subir(alta.fotoPortada),
      Promise.all(alta.destinos.map(async ({ nombre, precio, foto }) => ({ nombre, precio, fotoUrl: await subir(foto) }))),
      Promise.all(alta.vehiculos.map(async ({ nombre, pasajeros, valijas, aire, foto }) => ({ nombre, pasajeros, valijas, aire, fotoUrl: await subir(foto) }))),
    ]);
    await this.onboardingService.sembrarTraslados(businessId, { plantilla: alta.plantilla, portadaUrl, destinos, vehiculos });
  }

  private decodeDataUrl(dataUrl: string): { buffer: Buffer; mimetype: string; originalname: string } {
    const [header, base64] = dataUrl.split(',');
    const mimetype = header.match(/data:(.*);base64/)?.[1] ?? 'image/png';
    const ext = mimetype.split('/')[1] ?? 'png';
    return { buffer: Buffer.from(base64, 'base64'), mimetype, originalname: `logo.${ext}` };
  }

  // ── Paquete Avanzado (RBT — rediseño "Base"/"Base + Avanzado", 2026-09) ──

  // Mantiene BusinessAddon('ADVANCED') en espejo EXACTO del período de la
  // suscripción: se reescribe explícitamente en cada lugar que toca
  // `currentPeriodEnd` (confirmAndCreate, confirmPlanActivation,
  // recordPayment) — nunca se asume que un `expiresAt` viejo sigue vigente.
  // `grantedBy` queda null a propósito: distingue esto (otorgado por el
  // sistema vía la suscripción) de un otorgamiento manual de un
  // platform_admin, que sigue siendo un camino válido aparte (ver
  // BusinessesService.getAddons/hasActiveAddon).
  //
  // Efecto secundario deliberado: como `expiresAt` nunca se extiende sin
  // pasar por uno de esos 3 puntos, el acceso a las funciones de Avanzado
  // (AddonGuard) se apaga apenas vence el período — incluso antes que
  // arranque la gracia de la tienda (reconcileOverdueSubscriptions). No hace
  // falta ningún revoke explícito ahí: alcanza con no volver a extender.
  private async syncAddonAvanzado(
    tx: Prisma.TransactionClient | PrismaService,
    businessId: string,
    plan: PlanKey,
    periodEnd: Date,
    // Forzado desde confirmAndCreate() cuando el código del 100% usado tenía
    // includesAdvancedAddon — el resto de las llamadas (activatePlan,
    // changePlan) no lo pasan y quedan con el criterio de siempre (solo por
    // el plan elegido).
    forzarAvanzado = false,
  ): Promise<void> {
    const activo = incluyeAvanzado(plan) || forzarAvanzado;
    await tx.businessAddon.upsert({
      where: { businessId_type: { businessId, type: 'ADVANCED' } },
      create: { businessId, type: 'ADVANCED', isActive: activo, expiresAt: activo ? periodEnd : new Date(), grantedBy: null },
      update: { isActive: activo, expiresAt: activo ? periodEnd : new Date() },
    });
  }

  // ── Activación del plan elegido (fin del beneficio / cambio de plan) ─────

  // Da de baja una preapproval en MP. Devuelve si MP confirmó la baja, porque
  // no todos los que la llaman quieren lo mismo ante un `false`: activatePlan
  // sigue de largo (va a crear otra igual), pero cancelBusiness NO puede
  // borrar el `mpPreapprovalId` de la base — ese id es lo único con lo que se
  // puede reintentar frenar un débito que del lado de MP sigue vivo.
  private async cancelarPreapproval(mpPreapprovalId: string, businessId: string): Promise<boolean> {
    if (!this.mpConfigured) {
      this.logger.warn(`No se canceló la preapproval ${mpPreapprovalId} de ${businessId}: MercadoPago no está configurado en este entorno`);
      return false;
    }
    try {
      await this.preapproval.update({ id: mpPreapprovalId, body: { status: 'cancelled' } });
      return true;
    } catch (err) {
      this.logger.warn(`No se pudo cancelar la preapproval ${mpPreapprovalId} de ${businessId}: ${this.mpErrorMessage(err)}`);
      return false;
    }
  }

  private tituloCheckoutPlan(plan: PlanKey): string {
    const titulos: Record<PlanKey, string> = {
      mensual: 'Órbita — Plan Base mensual',
      semestral: 'Órbita — Plan Base semestral (6 meses)',
      anual: 'Órbita — Plan Base anual (12 meses)',
      mensualAvanzado: 'Órbita — Plan Base + Avanzado mensual',
      semestralAvanzado: 'Órbita — Plan Base + Avanzado semestral (6 meses)',
      anualAvanzado: 'Órbita — Plan Base + Avanzado anual (12 meses)',
    };
    return titulos[plan];
  }

  // Arma el link de MP (Checkout Pro / Preference) para pagar o activar el plan
  // elegido — se llama desde el panel o /activar/{token} una vez que
  // `currentPeriodEnd` ya pasó (o en los últimos días de una cortesía). No
  // toca la base todavía: recién se aplica cuando MP confirma el pago (ver
  // confirmPlanActivation / confirmarPagoDePlan).
  //
  // Usa Preference (sin `payer`) igual que el alta del primer mes: va directo a
  // "¿Cómo querés pagar?" con cualquier cuenta de MP o sin cuenta, y evita la
  // pantalla intermedia de `subscriptions/checkout` donde el botón "Elegir
  // medio de pago" quedaba muerto en Chrome iOS modo escritorio (16/12).
  // De qué negocio es lo dice SubscriptionPlanCheckout (mpPlanId = PLAN-<uuid>).
  async activatePlan(businessId: string, _memberId: string, discountCode?: string) {
    await this.cargarPrecios();
    const sub = await this.prisma.subscription.findUnique({ where: { businessId } });
    if (!sub) throw new NotFoundException('Este negocio no tiene una suscripción');
    // Antes esto bloqueaba a las cuentas de cortesía sin excepción — quedaban
    // en un callejón sin salida: si un superadmin no volvía a tocarlas, no
    // había forma de pasar a un plan pago. Desde el rediseño de ciclo de vida
    // (RBT, 2026-09) una cortesía vencida se comporta igual que el fin del
    // beneficio de bienvenida: el dueño elige su plan (ver changePlan, que
    // también dejó de bloquear origin=COMP) y lo activa acá mismo. El plan
    // por default de una comp (`'standard'`, seteado en platform.service.ts
    // grantComp) no es una PlanKey real — sub.nextPlan ?? sub.plan más abajo
    // exige que haya elegido uno real antes de poder activar.
    const ahora = new Date();
    const esCortesiaPorVencer =
      sub.origin === 'COMP' &&
      sub.currentPeriodEnd.getTime() - ahora.getTime() <= CORTESIA_VENTANA_PAGO_DIAS * 86_400_000;
    if (sub.currentPeriodEnd > ahora && !esCortesiaPorVencer) {
      throw new BadRequestException(
        `Todavía no terminó tu período actual (vence el ${sub.currentPeriodEnd.toISOString().slice(0, 10)}) — no hay nada para activar todavía`,
      );
    }

    // Un negocio de Turnos paga el mensual al precio de su plan de Turnos (ver turnosDe): sin códigos ni campañas.
    const turnos = await this.turnosDe(sub);
    if (turnos && discountCode?.trim()) {
      throw new BadRequestException('Los códigos de descuento todavía no valen para los planes de Turnos.');
    }
    // Lo que tiene (armado durante la prueba, que es Centro) tiene que entrar en el plan que va a pagar.
    const noEntra = turnos ? noEntraEn(turnos.plan, await usoDeTurnos(this.prisma, businessId)) : null;
    if (noEntra) throw new BadRequestException(noEntra);
    const plan = turnos ? 'mensual' : (sub.nextPlan ?? sub.plan);
    if (!esPlanKey(plan)) {
      // Caso esperado para una comp recién vencida: todavía tiene el
      // 'standard' de grantComp, nunca eligió un plan real. Mensaje
      // específico en vez del genérico "plan desconocido".
      if (sub.origin === 'COMP') {
        throw new BadRequestException('Elegí un plan antes de activarlo (Configuración → Suscripción → cambiar plan)');
      }
      throw new BadRequestException(`Plan desconocido: ${plan}`);
    }
    const amount = turnos ? turnos.amount : this.cicloDelPlan(plan).amount;
    const frontendUrl = this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3001';

    // Código de descuento: vale SOLO para el cobro actual.
    // Precio congelado de una campaña: mismo mecanismo, pero por los cobros
    // que le queden al negocio en vez de uno solo. No se combina con un código
    // (ya está pagando menos que la lista).
    // Una prueba gratis (esPrueba) que todavía no entró a una campaña toma la vigente acá, al pagar (D1).
    const congelado: { amount: number; charges: number; campaignId?: string } | undefined = turnos
      ? undefined
      : ((await this.congelamientoPendiente(sub, plan)) ?? (await this.congelamientoDePrueba(sub, plan)));
    if (congelado && discountCode?.trim()) {
      throw new BadRequestException('Ya tenés el precio congelado en tu plan: no se combina con un código de descuento.');
    }
    const descuento = congelado ? undefined : await this.resolverDescuentoDeActivacion(discountCode, amount);
    const montoACobrar = congelado ? congelado.amount : descuento ? descuento.amountFinal : amount;

    // Si ya había una preapproval activa (esto es un cambio de plan, o un
    // negocio que pasa de débito automático a pago por período), se cancela
    // antes de crear el link para evitar doble cobro.
    if (sub.mpPreapprovalId) await this.cancelarPreapproval(sub.mpPreapprovalId, businessId);
    // Un descuento de una activación anterior que quedó a medias ya no tiene a
    // qué aplicarse: su preapproval se acaba de dar de baja (o nunca se pagó).
    await this.prisma.subscriptionActivationDiscount.updateMany({
      where: { businessId, status: { in: ['PENDING', 'ACTIVE', 'PAID'] } },
      data: { status: 'CLOSED' },
    });

    const ref = `${PLAN_CHECKOUT_REF_PREFIX}${randomUUID()}`;
    let response;
    try {
      response = await this.preference.create({
        body: {
          items: [
            {
              id: turnos ? `turnos-${turnos.plan}` : `plan-${plan}`,
              title: turnos
                ? `Órbita Turnos — plan ${NOMBRE_PLAN_TURNOS[turnos.plan]}${turnos.avanzado && !avanzadoIncluido(turnos.plan) ? ' + Avanzado' : ''}`
                : this.tituloCheckoutPlan(plan),
              quantity: 1,
              unit_price: montoACobrar,
              currency_id: this.currency,
            },
          ],
          external_reference: ref,
          ...(this.urlWebhookAltas ? { notification_url: this.urlWebhookAltas } : {}),
          back_urls: {
            success: `${frontendUrl}/onboarding/plan-activado`,
            pending: `${frontendUrl}/onboarding/plan-activado`,
            failure: `${frontendUrl}/onboarding/plan-activado`,
          },
          auto_return: 'approved',
        },
      });
    } catch (err) {
      const motivo = this.mpErrorMessage(err);
      this.logger.warn(`MP rechazó la creación del link del plan ${plan} para ${businessId}: ${motivo}`);
      throw new BadRequestException(`MercadoPago rechazó la activación: ${motivo}`);
    }
    if (!response.id || !response.init_point) {
      throw new BadRequestException('MercadoPago no devolvió un link de pago válido');
    }
    const checkout = await this.prisma.subscriptionPlanCheckout.create({
      data: {
        businessId,
        mpPlanId: ref,
        plan,
        amountList: new Prisma.Decimal(amount),
        amountFinal: new Prisma.Decimal(montoACobrar),
        discounted: !!(descuento || congelado),
        codeId: descuento?.codeId ?? null,
        campaignId: congelado ? (congelado.campaignId ?? sub.campaignId) : null,
        chargesTotal: congelado?.charges ?? 1,
      },
    });
    await this.reemplazarLinksAnteriores(businessId, checkout.id);
    return { initPoint: response.init_point, plan };
  }

  // Los links que el negocio había pedido antes quedan reemplazados por el
  // nuevo (cambió de plan, aplicó un código, o volvió a apretar el botón): en
  // la base pasan a SUPERSEDED, y si alguno viejo era un `preapproval_plan` se
  // desactiva en MP. Ninguno tiene pago/suscriptor (si alguien lo hubiera
  // pagado, la fila estaría en USED).
  private async reemplazarLinksAnteriores(businessId: string, vigenteId: string) {
    const anteriores = await this.prisma.subscriptionPlanCheckout.findMany({
      where: { businessId, status: 'PENDING', id: { not: vigenteId } },
      select: { id: true, mpPlanId: true },
    });
    if (anteriores.length === 0) return;
    await this.prisma.subscriptionPlanCheckout.updateMany({
      where: { id: { in: anteriores.map((a) => a.id) }, status: 'PENDING' },
      data: { status: 'SUPERSEDED' },
    });
    for (const a of anteriores) {
      if (a.mpPlanId.startsWith(PLAN_CHECKOUT_REF_PREFIX)) continue;
      await this.preapprovalPlan
        .update({ id: a.mpPlanId, updatePreApprovalPlanRequest: { status: 'inactive' } })
        .catch((err) => this.logger.warn(`No se pudo desactivar en MP el link ${a.mpPlanId} de ${businessId}: ${this.mpErrorMessage(err)}`));
    }
  }

  // ¿De qué negocio es esta suscripción de MP? Las de antes del 26/11 traen el
  // businessId en external_reference; las que salen de un link de plan, no:
  // se reconocen por el plan del que salieron.
  private async checkoutDePlan(mpPlanId: string | undefined) {
    if (!mpPlanId) return null;
    return this.prisma.subscriptionPlanCheckout.findUnique({ where: { mpPlanId } });
  }

  // Precio congelado para el plan elegido: cuando hay campaña vinculada toma el
  // monto de Base o Base + Avanzado según corresponda (un negocio que venía
  // de cortesía o cambia de tier antes de activar tiene que pagar el monto de
  // SU tier en la campaña, no el que quedó guardado antes del cambio).
  private async precioCongeladoParaPlan(
    sub: { campaignId?: string | null; frozenAmount: Prisma.Decimal | null },
    plan: PlanKey,
  ): Promise<number | null> {
    if (!sub.frozenAmount) return null;
    const tabla = (this.prisma as { priceCampaign?: PrismaService['priceCampaign'] }).priceCampaign;
    if (sub.campaignId && tabla) {
      const campania = await tabla.findUnique({
        where: { id: sub.campaignId },
        select: { priceBase: true, priceAdvanced: true },
      });
      if (campania) return Number(incluyeAvanzado(plan) ? campania.priceAdvanced : campania.priceBase);
    }
    return Number(sub.frozenAmount);
  }

  // ¿A este negocio le quedan cobros a precio congelado para el plan que está
  // por activar? Solo vale para los planes de cobro mensual: el congelamiento
  // es "pagás $X por mes", y un semestral o un anual ya traen su propio
  // descuento por período. Si el dueño elige uno de esos, los meses congelados
  // que tenga no se usan (siguen ahí si después vuelve al mensual).
  private async congelamientoPendiente(
    sub: { campaignId?: string | null; frozenAmount: Prisma.Decimal | null; frozenChargesLeft: number },
    plan: PlanKey,
  ): Promise<{ amount: number; charges: number } | undefined> {
    if (!sub.frozenAmount || sub.frozenChargesLeft <= 0) return undefined;
    const ciclo = this.planes[plan];
    if (ciclo.frequency !== 1 || ciclo.frequencyType !== 'months') return undefined;
    const amount = await this.precioCongeladoParaPlan(sub, plan);
    // Un "congelado" que no baja el precio (subió la lista por debajo, dato
    // corrupto) o que MP no puede cobrar no es un congelamiento: se cobra lista.
    if (amount === null || amount >= ciclo.amount || amount < this.montoMinimo) return undefined;
    return { amount, charges: sub.frozenChargesLeft };
  }

  // Un código del 100% es una cuenta de cortesía (alta gratis), no un descuento
  // sobre el plan: MP no acepta una suscripción de $0 y regalar todos los meses
  // no es lo que hace un código de activación. Se rechaza con un mensaje claro
  // en vez de dejar que MP devuelva un error críptico.
  private async resolverDescuentoDeActivacion(codigo: string | undefined, amountLista: number) {
    const d = await this.resolverDescuento(codigo, amountLista);
    if (d && d.amountFinal <= 0) {
      throw new BadRequestException('Ese código regala la cuenta entera y solo sirve para el alta. Para activar tu plan usá uno con un descuento menor al 100%.');
    }
    return d;
  }

  // Previsualización en Configuración → Suscripción: el mismo cálculo que hará
  // activatePlan, contra el plan que le toca activar a ESTE negocio (el precio
  // de lista, no el de bienvenida del alta).
  async previewActivationDiscount(businessId: string, code: string) {
    await this.cargarPrecios();
    const sub = await this.prisma.subscription.findUnique({ where: { businessId } });
    if (!sub) throw new NotFoundException('Este negocio no tiene una suscripción');
    const plan = sub.nextPlan ?? sub.plan;
    if (!esPlanKey(plan)) throw new BadRequestException('Elegí un plan antes de aplicar un código');
    if (await this.congelamientoPendiente(sub, plan)) {
      throw new BadRequestException('Ya tenés el precio congelado en tu plan: no se combina con un código de descuento.');
    }
    const { amount } = this.cicloDelPlan(plan);
    const d = await this.resolverDescuentoDeActivacion(code, amount);
    if (!d) throw new BadRequestException('Falta el código');
    return { code: d.code, percentOff: d.percentOff, amountBase: d.amountBase, amountFinal: d.amountFinal, currency: this.currency };
  }

  // Idempotente y con la misma desconfianza de siempre: vuelve a preguntarle
  // a MP el estado real antes de tocar la suscripción.
  async confirmPlanActivation(mpPreapprovalId: string) {
    if (mpPreapprovalId.startsWith(PLAN_CHECKOUT_REF_PREFIX)) {
      return this.confirmarPagoDePlan(mpPreapprovalId);
    }
    await this.cargarPrecios();
    const mp = await this.preapproval.get({ id: mpPreapprovalId });
    if (mp.status !== 'authorized') return { activated: false, status: mp.status ?? 'unknown' };

    // Las suscripciones que salen de un link de plan no traen external_reference:
    // el negocio sale de la fila del link (ver activatePlan). El SDK no tipa
    // `preapproval_plan_id` en la respuesta, pero MP lo devuelve.
    const checkout = await this.checkoutDePlan((mp as { preapproval_plan_id?: string }).preapproval_plan_id);
    const businessId = mp.external_reference || checkout?.businessId;
    if (!businessId) return { activated: false, status: 'sin_external_reference' };

    const sub = await this.prisma.subscription.findUnique({ where: { businessId } });
    if (!sub) return { activated: false, status: 'sin_suscripcion' };

    // La pantalla de vuelta necesita el subdominio para poder mandar al dueño
    // de nuevo a SU panel (mismo criterio que confirmAndCreate/pago-retorno).
    const business = await this.prisma.business.findUnique({ where: { id: businessId }, select: { subdomain: true } });

    // Ya aplicado (reintento del webhook, o browser + webhook casi juntos).
    if (sub.mpPreapprovalId === mpPreapprovalId && sub.planActive) {
      return { activated: true, status: 'ya_aplicado', subdomain: business?.subdomain, businessId };
    }

    // El plan que se activa es el que el dueño AUTORIZÓ en MP (monto,
    // frecuencia y moneda de la preapproval), no el que figure hoy en la
    // suscripción. Antes se tomaba `nextPlan ?? plan`: si el dueño pedía el
    // link del mensual y antes de autorizarlo cambiaba a anual, quedaba en
    // "anual" (12 meses por cobro) pagando $16.500 por mes (auditoría interna
    // 10/09, ítem `api.subscriptions`).
    // Con un código de descuento el monto autorizado es el rebajado, que no
    // coincide con ningún precio de lista: se reconoce por la fila que dejó
    // activatePlan (mismo plan, misma frecuencia y EXACTAMENTE el monto que se
    // le mandó a cobrar a MP). Cualquier otra combinación sigue sin activarse.
    let descuento = await this.prisma.subscriptionActivationDiscount.findUnique({ where: { preapprovalId: mpPreapprovalId } });
    // Con un link de plan, la fila del descuento recién se puede crear ahora:
    // hasta que alguien paga no existe el id de la suscripción.
    if (!descuento && checkout?.discounted) descuento = await this.descuentoDelLink(checkout, mpPreapprovalId);
    const planConDescuento =
      descuento && esPlanKey(descuento.plan) && this.coincideConDescuento(mp.auto_recurring, descuento.plan, Number(descuento.amountFinal))
        ? descuento.plan
        : undefined;
    // Un link sin descuento se reconoce por su fila: mismo plan, misma frecuencia y EXACTAMENTE el monto que se mandó a
    // cobrar. Es lo que reconoce el plan de un negocio de Turnos, cuyo monto no es ningún precio de Tienda (y si
    // coincidiera con uno, el plan que vale es el del link). Para una tienda da lo mismo que planDePreapproval.
    const planDelLink =
      checkout && !checkout.discounted && esPlanKey(checkout.plan) && this.coincideConDescuento(mp.auto_recurring, checkout.plan, Number(checkout.amountFinal))
        ? checkout.plan
        : undefined;
    const plan = planConDescuento ?? planDelLink ?? this.planDePreapproval(mp.auto_recurring);
    if (!plan) {
      this.logger.error(`Preapproval ${mpPreapprovalId} de ${businessId} no coincide con ningún plan (${JSON.stringify(mp.auto_recurring ?? null)}) — no se activa`);
      return { activated: false, status: 'plan_no_coincide' };
    }
    const ciclo = this.planes[plan];
    const now = new Date();
    const periodEnd = this.periodEnd(now, ciclo);
    // Si la tienda estaba suspendida por mora (lo normal: terminó la
    // bienvenida y el cron la suspendió), vuelve al aire — publish() solo
    // marca isActive, no despausa, y antes quedaba pausada con el plan pago.
    // Una suspensión del super admin no se levanta sola (mismo criterio que
    // recordPayment).
    const reactivar = sub.status === 'SUSPENDED' && !(await suspendidoPorPlataforma(this.prisma, businessId));

    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: {
        // Si esto era una cortesía que recién autorizó SU primera preapproval
        // real, pasa a ser una cuenta paga de ahí en más (no-op si ya lo era).
        origin: 'PAID',
        status: 'ACTIVE',
        plan,
        nextPlan: null,
        planActive: true,
        mpPreapprovalId,
        // Con descuento, lo que MP cobra este primer ciclo (después se
        // restaura el de lista, ver restaurarPrecioDeLista).
        // Sin descuento, lo que MP tiene autorizado: si el dueño pidió el link
        // antes de un cambio de precios, paga el precio que aceptó.
        amount: planConDescuento && descuento ? descuento.amountFinal : Number(mp.auto_recurring?.transaction_amount ?? ciclo.amount),
        ...(planConDescuento && descuento && !descuento.codeId ? { frozenAmount: descuento.amountFinal } : {}),
        currency: this.currency,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
      },
    });
    if (planConDescuento && descuento && descuento.status === 'PENDING') {
      await this.marcarDescuentoActivado(descuento, businessId);
    }
    // Una prueba gratis entra a la campaña recién ahora, que pagó (D1): queda con el precio congelado del link y ocupa
    // su lugar. Sin tope en el UPDATE, mismo criterio que confirmAndCreate (a quien ya pagó se le respeta el precio).
    if (sub.esPrueba && !sub.campaignId && checkout?.campaignId && planConDescuento) {
      await this.prisma.subscription.update({
        where: { id: sub.id },
        data: { campaignId: checkout.campaignId, frozenAmount: checkout.amountFinal, frozenChargesLeft: checkout.chargesTotal },
      });
      await this.prisma.priceCampaign
        .update({ where: { id: checkout.campaignId }, data: { usedSlots: { increment: 1 } } })
        .catch((err) => this.logger.error(`No se pudo contar el lugar de la campaña para la prueba ${businessId}: ${describeError(err)}`));
    }
    if (checkout) {
      await this.prisma.subscriptionPlanCheckout.update({
        where: { id: checkout.id },
        data: { status: 'USED', preapprovalId: mpPreapprovalId, usedAt: checkout.usedAt ?? now },
      });
    }
    await this.darDeBajaSuscripcionAnterior(sub.mpPreapprovalId, mpPreapprovalId, businessId);
    await this.syncAddonAvanzado(this.prisma, businessId, plan, periodEnd);
    await this.businessesService.publish(businessId).catch(() => undefined); // por si venía suspendida por mora
    if (reactivar) {
      await this.prisma.business.update({ where: { id: businessId }, data: { isPaused: false } });
    }
    await this.audit?.registrar({
      businessId, entityType: 'subscription', entityId: sub.id, action: 'ACTIVATE',
      changes: [
        { field: 'plan', before: sub.plan, after: plan },
        { field: 'mpPreapprovalId', before: sub.mpPreapprovalId, after: mpPreapprovalId },
      ],
    });
    await this.notificarReactivacion(businessId).catch((e) =>
      this.logger.warn(`No se pudo mandar el mail de reactivación para ${businessId}: ${e}`),
    );

    return { activated: true, plan, subdomain: business?.subdomain, businessId };
  }

  // Confirma un pago de activación/renovación de plan hecho por Checkout Pro
  // (external_reference = PLAN-<uuid>). Vuelve a preguntarle a MP por el pago
  // real antes de activar, y usa un reclamo atómico sobre `SubscriptionPlanCheckout`
  // para que la vuelta del navegador y el webhook no activen dos veces.
  private async confirmarPagoDePlan(ref: string) {
    await this.cargarPrecios();
    const checkout = await this.prisma.subscriptionPlanCheckout.findUnique({ where: { mpPlanId: ref } });
    if (!checkout) return { activated: false, status: 'checkout_desconocido' };

    const [sub, business] = await Promise.all([
      this.prisma.subscription.findUnique({ where: { businessId: checkout.businessId } }),
      this.prisma.business.findUnique({ where: { id: checkout.businessId }, select: { subdomain: true } }),
    ]);
    if (!sub) return { activated: false, status: 'sin_suscripcion' };

    const plan = esPlanKey(checkout.plan) ? checkout.plan : undefined;
    if (checkout.status === 'USED') {
      return { activated: true, status: 'ya_aplicado', plan, subdomain: business?.subdomain, businessId: checkout.businessId };
    }
    if (!plan) {
      this.logger.error(`Checkout ${ref} de ${checkout.businessId} tiene un plan inválido (${checkout.plan}) — no se activa`);
      return { activated: false, status: 'plan_no_coincide' };
    }

    let busqueda;
    try {
      busqueda = await this.payment.search({ options: { external_reference: ref } });
    } catch (err) {
      this.logger.warn(`No se pudo buscar el pago del plan para ${ref}: ${this.mpErrorMessage(err)}`);
      return { activated: false, status: 'search_failed' };
    }
    const aprobado = (busqueda.results ?? []).find((p) => p.status === 'approved');
    if (!aprobado?.id) {
      const ultimo = (busqueda.results ?? [])[0];
      const estado = ultimo?.status ?? 'pending';
      // Solo uno de hoy: un link sin pagar se vuelve a mirar cada noche y al abrir el panel (rescatarActivacionesPendientes).
      if (estado === 'rejected' && Date.now() - new Date(ultimo?.date_created ?? 0).getTime() < 86_400_000) {
        await this.avisarDelNegocio(checkout.businessId, (negocio) => avisoDePagoRechazado(negocio, true));
      }
      return { activated: false, status: estado };
    }

    const esperado = Number(checkout.amountFinal);
    if (aprobado.currency_id !== this.currency || Number(aprobado.transaction_amount ?? 0) + 0.01 < esperado) {
      this.logger.error(
        `Pago ${aprobado.id} (${ref}): MP cobró ${aprobado.currency_id ?? '?'} ${aprobado.transaction_amount ?? 0} y se esperaban ${this.currency} ${esperado} — no se activa`,
      );
      return { activated: false, status: 'monto_no_coincide' };
    }

    const mpPaymentId = String(aprobado.id);
    const now = new Date();
    const claimed = await this.prisma.subscriptionPlanCheckout.updateMany({
      where: { id: checkout.id, businessId: checkout.businessId, status: { not: 'USED' } },
      data: { status: 'USED', preapprovalId: mpPaymentId, usedAt: now },
    });
    if (claimed.count === 0) {
      return { activated: true, status: 'ya_aplicado', plan, subdomain: business?.subdomain, businessId: checkout.businessId };
    }

    const ciclo = this.planes[plan];
    const periodEnd = this.periodEnd(now, ciclo);
    const reactivar = sub.status === 'SUSPENDED' && !(await suspendidoPorPlataforma(this.prisma, checkout.businessId));

    let frozenData: { campaignId?: string; frozenAmount?: Prisma.Decimal; frozenChargesLeft?: number } = {};
    let entroACampaniaPrueba = false;
    if (sub.esPrueba && !sub.campaignId && checkout.campaignId && checkout.discounted && !checkout.codeId) {
      frozenData = {
        campaignId: checkout.campaignId,
        frozenAmount: checkout.amountFinal,
        frozenChargesLeft: Math.max(checkout.chargesTotal - 1, 0),
      };
      entroACampaniaPrueba = true;
    } else if (checkout.discounted && !checkout.codeId && (sub.frozenChargesLeft ?? 0) > 0) {
      frozenData = {
        frozenAmount: checkout.amountFinal,
        frozenChargesLeft: Math.max(sub.frozenChargesLeft - 1, 0),
      };
    }

    await this.prisma.subscription.update({
      where: { id: sub.id },
      data: {
        origin: 'PAID',
        status: 'ACTIVE',
        plan,
        nextPlan: null,
        planActive: true,
        mpPreapprovalId: null,
        amount: checkout.amountFinal,
        currency: this.currency,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        ...frozenData,
      },
    });

    if (entroACampaniaPrueba && checkout.campaignId) {
      await this.prisma.priceCampaign
        .update({ where: { id: checkout.campaignId }, data: { usedSlots: { increment: 1 } } })
        .catch((err) => this.logger.error(`No se pudo contar el lugar de la campaña para la prueba ${checkout.businessId}: ${describeError(err)}`));
    }

    if ((this.prisma as { subscriptionPayment?: PrismaService['subscriptionPayment'] }).subscriptionPayment) {
      const yaRegistrado = await this.prisma.subscriptionPayment.findFirst({ where: { mpPaymentId }, select: { id: true } });
      if (!yaRegistrado) {
        await this.prisma.subscriptionPayment.create({
          data: {
            subscriptionId: sub.id,
            amount: new Prisma.Decimal(Number(aprobado.transaction_amount ?? checkout.amountFinal)),
            status: 'APPROVED',
            periodStart: now,
            periodEnd,
            mpPaymentId,
            paidAt: aprobado.date_approved ? new Date(aprobado.date_approved) : now,
            failedReason: null,
          },
        });
      }
    }

    if (checkout.codeId) {
      try {
        const dueno = await this.prisma.member.findFirst({
          where: { businessId: checkout.businessId },
          orderBy: { createdAt: 'asc' },
          select: { email: true },
        });
        await this.prisma.$transaction(async (tx) => {
          const consumido = await this.consumirDescuento(tx, checkout.codeId!);
          if (!consumido) {
            this.logger.warn(`El código de la activación de ${checkout.businessId} ya no estaba disponible al confirmar; se respeta el pago aprobado igual`);
          }
          await tx.platformDiscountRedemption.create({
            data: {
              codeId: checkout.codeId!,
              businessId: checkout.businessId,
              email: dueno?.email ?? '(sin mail)',
              amountBase: checkout.amountList,
              amountFinal: checkout.amountFinal,
            },
          });
        });
      } catch (err) {
        this.logger.error(`No se pudo registrar el uso del código de activación de ${checkout.businessId}: ${describeError(err)}`);
      }
    }

    await this.darDeBajaSuscripcionAnterior(sub.mpPreapprovalId, '', checkout.businessId);
    await this.syncAddonAvanzado(this.prisma, checkout.businessId, plan, periodEnd);
    await this.businessesService.publish(checkout.businessId).catch(() => undefined);
    if (reactivar) {
      await this.prisma.business.update({ where: { id: checkout.businessId }, data: { isPaused: false } });
    }
    await this.audit?.registrar({
      businessId: checkout.businessId,
      entityType: 'subscription',
      entityId: sub.id,
      action: 'ACTIVATE',
      changes: [
        { field: 'plan', before: sub.plan, after: plan },
        { field: 'mpPreapprovalId', before: sub.mpPreapprovalId, after: null },
      ],
    });
    await this.notificarReactivacion(checkout.businessId).catch((e) =>
      this.logger.warn(`No se pudo mandar el mail de reactivación para ${checkout.businessId}: ${e}`),
    );
    await this.avisarDelNegocio(checkout.businessId, (negocio) =>
      avisoDePago(negocio, {
        pagoId: mpPaymentId,
        monto: Number(aprobado.transaction_amount ?? checkout.amountFinal),
        plan,
        turnosPlan: sub.turnosPlan,
        // Estaba en la prueba o en una cortesía: hasta acá no había pagado nunca.
        ...(sub.origin === 'COMP' ? { primero: 'pago' as const } : {}),
      }),
    );

    return { activated: true, plan, subdomain: business?.subdomain, businessId: checkout.businessId };
  }

  // Crea la fila del descuento de un link de plan con el id de la suscripción
  // que acaba de pagarse. Si la confirmación llega dos veces a la vez (la vuelta
  // del navegador y el webhook), la segunda choca con la unique y relee.
  private async descuentoDelLink(
    checkout: { businessId: string; codeId: string | null; campaignId: string | null; plan: string; amountList: Prisma.Decimal; amountFinal: Prisma.Decimal; chargesTotal: number },
    mpPreapprovalId: string,
  ) {
    try {
      return await this.prisma.subscriptionActivationDiscount.create({
        data: {
          businessId: checkout.businessId,
          preapprovalId: mpPreapprovalId,
          codeId: checkout.codeId,
          campaignId: checkout.campaignId,
          plan: checkout.plan,
          amountList: checkout.amountList,
          amountFinal: checkout.amountFinal,
          chargesTotal: checkout.chargesTotal,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return this.prisma.subscriptionActivationDiscount.findUnique({ where: { preapprovalId: mpPreapprovalId } });
      }
      throw err;
    }
  }

  // Una sola suscripción por negocio. Si la que tenía guardada sigue
  // autorizada en MP (la baja de activatePlan falló, o se pagó dos veces el
  // mismo link), se la da de baja: la que vale es la que se acaba de autorizar,
  // que es lo último que eligió el dueño. Lo normal es que la anterior ya esté
  // cancelada y esto no haga nada. Si la anterior llegó a cobrar este período,
  // la devolución es a mano: se avisa por mail.
  private async darDeBajaSuscripcionAnterior(anteriorId: string | null, nuevaId: string, businessId: string) {
    if (!anteriorId || anteriorId === nuevaId) return;
    try {
      const anterior = await this.preapproval.get({ id: anteriorId });
      if (anterior.status !== 'authorized') return;
      const ok = await this.cancelarPreapproval(anteriorId, businessId);
      this.logger.warn(`Negocio ${businessId}: la suscripción ${anteriorId} seguía autorizada al activar ${nuevaId} — ${ok ? 'dada de baja' : 'NO se pudo dar de baja'}`);
      await this.avisarInterno(
        'Un negocio tenía dos suscripciones autorizadas en Mercado Pago',
        `<p>Al activar la suscripción ${nuevaId} del negocio ${businessId}, la anterior (${anteriorId}) seguía autorizada. ${ok ? 'Se dio de baja.' : '<strong>No se pudo dar de baja</strong>: hay que cancelarla a mano en Mercado Pago.'} Revisá si llegó a cobrar este período dos veces y, si es así, devolvé uno de los cobros.</p>`,
        businessId,
      );
    } catch (err) {
      this.logger.error(`No se pudo revisar la suscripción anterior ${anteriorId} de ${businessId}: ${this.mpErrorMessage(err)}`);
    }
  }

  // ¿Lo que MP tiene autorizado es exactamente el plan con el monto rebajado
  // que pidió activatePlan?
  private coincideConDescuento(
    rec: { transaction_amount?: number; frequency?: number; frequency_type?: string; currency_id?: string } | undefined,
    plan: PlanKey,
    amountFinal: number,
  ): boolean {
    if (!rec || rec.currency_id !== this.currency) return false;
    const ciclo = this.planes[plan];
    return (
      Math.abs(Number(rec.transaction_amount) - amountFinal) < 0.005 &&
      Number(rec.frequency) === ciclo.frequency &&
      rec.frequency_type === ciclo.frequencyType
    );
  }

  // La preapproval con descuento quedó autorizada: pasa a ACTIVE y recién acá
  // se consume el uso del código (si se contara al pedir el link, cada link
  // abandonado quemaría un uso — mismo criterio que confirmAndCreate). No
  // bloqueante: el plan ya está activo y ya se autorizó el monto rebajado, así
  // que si esto falla se registra y sigue.
  private async marcarDescuentoActivado(
    descuento: { id: string; codeId: string | null; amountList: Prisma.Decimal; amountFinal: Prisma.Decimal },
    businessId: string,
  ) {
    await this.prisma.subscriptionActivationDiscount.update({
      where: { id: descuento.id },
      data: { status: 'ACTIVE', activatedAt: new Date() },
    });
    // Precio congelado de una campaña: no hay código que consumir (el lugar de
    // la campaña ya se contó en el alta).
    const codeId = descuento.codeId;
    if (!codeId) return;
    try {
      const dueno = await this.prisma.member.findFirst({ where: { businessId }, orderBy: { createdAt: 'asc' }, select: { email: true } });
      await this.prisma.$transaction(async (tx) => {
        const consumido = await this.consumirDescuento(tx, codeId);
        if (!consumido) {
          this.logger.warn(`El código de la activación de ${businessId} ya no estaba disponible al confirmar; se respeta el precio autorizado en MP igual`);
        }
        await tx.platformDiscountRedemption.create({
          data: {
            codeId,
            businessId,
            email: dueno?.email ?? '(sin mail)',
            amountBase: descuento.amountList,
            amountFinal: descuento.amountFinal,
          },
        });
      });
    } catch (err) {
      this.logger.error(`No se pudo registrar el uso del código de activación de ${businessId}: ${describeError(err)}`);
    }
  }

  // Lleva la fila de un descuento de activación al siguiente estado que
  // corresponda, hasta donde se pueda hoy. Idempotente: la llaman el registro
  // de cada cobro y el barrido nocturno, en cualquier orden.
  //   PENDING → ACTIVE   si MP ya tiene la preapproval autorizada
  //   ACTIVE  → PAID     si ya se cobraron `chargesTotal` veces desde el link
  //                      (1 con un código, varios con un precio congelado)
  //   PAID    → RESTORED devolviéndole a la preapproval el precio de lista
  //
  // `conRespaldo` (solo el barrido nocturno): si por nuestros registros todavía
  // faltan cobros, se le pregunta a Mercado Pago cuántos hizo de verdad. La
  // suba al precio de lista se dispara al registrar un cobro, y ese registro
  // depende de que llegue el aviso de MP: sin esto, un aviso perdido dejaba al
  // negocio pagando el precio rebajado para siempre, sin que nadie se entere.
  private async avanzarDescuentoDeActivacion(id: string, businessId: string, conRespaldo = false): Promise<void> {
    let fila = await this.prisma.subscriptionActivationDiscount.findFirst({ where: { id, businessId } });
    if (!fila) return;

    if (fila.status === 'PENDING') {
      const r = await this.confirmPlanActivation(fila.preapprovalId);
      if (!r.activated) return;
      fila = await this.prisma.subscriptionActivationDiscount.findFirst({ where: { id, businessId } });
      if (!fila) return;
    }

    if (fila.status === 'ACTIVE') {
      let cobros = await this.prisma.subscriptionPayment.count({
        where: {
          subscription: { businessId: fila.businessId },
          status: 'APPROVED',
          mpPaymentId: { not: null },
          paidAt: { gte: fila.createdAt },
        },
      });
      if (conRespaldo && cobros < fila.chargesTotal) {
        const segunMP = await this.cobrosSegunMercadoPago(fila);
        if (segunMP > cobros) {
          this.logger.error(
            `Descuento de activación de ${fila.businessId} (preapproval ${fila.preapprovalId}): hay ${cobros} cobro(s) registrado(s) y Mercado Pago informa ${segunMP}. Se perdió el aviso de algún cobro; se sigue con lo que dice MP.`,
          );
          await this.avisarInterno(
            'Se perdió el aviso de un cobro de suscripción',
            `<p>El negocio ${fila.businessId} (preapproval ${fila.preapprovalId}) tiene ${cobros} cobro(s) registrado(s) y Mercado Pago informa ${segunMP}. El precio rebajado se corta igual cuando corresponde, pero conviene revisar por qué no llegó el aviso y completar el historial de facturación a mano.</p>`,
            fila.businessId,
          );
          cobros = segunMP;
        }
      }
      // Precio congelado: se va descontando en la suscripción lo que queda,
      // que es lo que muestra el panel y lo que usa activatePlan si el dueño
      // vuelve a pedir el link (por ejemplo tras un cambio de plan).
      if (!fila.codeId && cobros > 0) {
        await this.prisma.subscription.updateMany({
          where: { businessId: fila.businessId, mpPreapprovalId: fila.preapprovalId },
          data: { frozenChargesLeft: Math.max(fila.chargesTotal - cobros, 0) },
        });
      }
      if (cobros < fila.chargesTotal) return;
      fila = await this.prisma.subscriptionActivationDiscount.update({ where: { id }, data: { status: 'PAID' } });
    }

    if (fila.status === 'PAID') await this.restaurarPrecioDeLista(fila);
  }

  // Devuelve a la preapproval el precio de lista: el descuento valía solo para
  // el primer cobro (o para los meses congelados de una campaña). MP permite cambiar el MONTO de una preapproval ya
  // autorizada (no la frecuencia), y el cambio rige desde el próximo cobro. Si
  // MP falla, la fila queda en PAID y el barrido nocturno reintenta — nunca se
  // da por restaurada sin que MP lo haya aceptado.
  private async restaurarPrecioDeLista(fila: { id: string; businessId: string; preapprovalId: string; amountList: Prisma.Decimal; amountFinal: Prisma.Decimal; codeId: string | null }) {
    try {
      await this.preapproval.update({
        id: fila.preapprovalId,
        body: { auto_recurring: { transaction_amount: Number(fila.amountList), currency_id: this.currency } },
      });
    } catch (err) {
      this.logger.error(
        `No se pudo devolver el precio de lista a la preapproval ${fila.preapprovalId} de ${fila.businessId}: ${this.mpErrorMessage(err)} — se reintenta esta noche`,
      );
      return;
    }
    await this.prisma.subscriptionActivationDiscount.update({ where: { id: fila.id }, data: { status: 'RESTORED', restoredAt: new Date() } });
    await this.prisma.subscription.updateMany({
      where: { businessId: fila.businessId, mpPreapprovalId: fila.preapprovalId },
      data: { amount: fila.amountList, ...(fila.codeId ? {} : { frozenChargesLeft: 0 }) },
    });
    this.logger.log(`Descuento de activación de ${fila.businessId}: precio de lista devuelto a la preapproval ${fila.preapprovalId}`);
    // Fin de un precio congelado: se le avisa al dueño que el próximo débito ya
    // sale al precio de lista. Solo llega acá una vez por fila (PAID →
    // RESTORED). Con un código de un solo cobro no se manda: ahí el precio
    // rebajado era un descuento puntual que el dueño aplicó ese mismo día.
    if (!fila.codeId) {
      await this.notificarFinDePrecioCongelado(fila).catch((e) =>
        this.logger.warn(`No se pudo mandar el aviso de fin de precio congelado de ${fila.businessId}: ${describeError(e)}`),
      );
    }
  }

  private async notificarFinDePrecioCongelado(fila: { businessId: string; amountList: Prisma.Decimal; amountFinal: Prisma.Decimal }): Promise<void> {
    const { business, emails } = await this.destinatarios(fila.businessId);
    if (!business || emails.length === 0) return;
    const sub = await this.prisma.subscription.findUnique({ where: { businessId: fila.businessId }, select: { currentPeriodEnd: true } });
    const pesos = (n: Prisma.Decimal) => `$${Number(n).toLocaleString('es-AR', { maximumFractionDigits: 0 })}`;
    // El próximo cobro es cuando vence el período que se acaba de pagar. Si esa
    // fecha ya pasó (se llegó acá por el respaldo, sin el cobro registrado) no
    // se inventa una: el mail sale sin fecha.
    const nextChargeDate = sub && sub.currentPeriodEnd > new Date()
      ? sub.currentPeriodEnd.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' })
      : undefined;
    for (const email of emails) {
      await this.mail.sendFrozenPriceEnded(
        email,
        { businessName: business.name, frozenAmount: pesos(fila.amountFinal), listAmount: pesos(fila.amountList), nextChargeDate, manageUrl: this.manageUrl(business.subdomain) },
        { businessId: fila.businessId },
      );
    }
  }

  // Cuántos cobros hizo Mercado Pago sobre esta preapproval, para el respaldo
  // de avanzarDescuentoDeActivacion. La fuente es el propio resumen de MP
  // (`summarized.charged_quantity`). Si MP no lo informa, se estima por fecha:
  // el cobro N cae N-1 meses después de la autorización, así que pasada esa
  // fecha (más 5 días de margen para los reintentos de MP) y con la
  // preapproval todavía autorizada, se dan por hechos. Devuelve 0 ante
  // cualquier duda: sin certeza no se le sube el precio a nadie.
  private async cobrosSegunMercadoPago(fila: { preapprovalId: string; chargesTotal: number; activatedAt: Date | null }): Promise<number> {
    let mp;
    try {
      mp = await this.preapproval.get({ id: fila.preapprovalId });
    } catch (err) {
      this.logger.warn(`No se pudo consultar la preapproval ${fila.preapprovalId} para el respaldo de cobros: ${this.mpErrorMessage(err)}`);
      return 0;
    }
    const informados = mp.summarized?.charged_quantity;
    if (typeof informados === 'number') return informados;
    if (mp.status !== 'authorized' || !fila.activatedAt) return 0;
    const limite = new Date(fila.activatedAt);
    limite.setMonth(limite.getMonth() + fila.chargesTotal - 1);
    limite.setDate(limite.getDate() + 5);
    return new Date() >= limite ? fila.chargesTotal : 0;
  }

  // Barrido nocturno de los descuentos de activación que quedaron a medias:
  // reintenta lo que falló (sobre todo devolver el precio de lista) y cierra lo
  // que ya no tiene sentido. Un cliente que se queda pagando el monto rebajado
  // para siempre es plata que se pierde en silencio, así que si una fila lleva
  // más de un día en PAID sin poder restaurarse se avisa.
  async reconciliarDescuentosDeActivacion() {
    if (!this.mpConfigured) return;
    const filas = await this.prisma.subscriptionActivationDiscount.findMany({
      where: { status: { in: ['PENDING', 'ACTIVE', 'PAID'] } },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    const atascadas: string[] = [];
    for (const fila of filas) {
      try {
        const sub = await this.prisma.subscription.findUnique({ where: { businessId: fila.businessId }, select: { status: true, mpPreapprovalId: true } });
        const hace7dias = Date.now() - 7 * 24 * 60 * 60 * 1000;
        // Link nunca pagado, o suscripción que ya no es esta preapproval (cambio
        // de plan, baja): no hay nada que restaurar.
        const obsoleta =
          !sub ||
          sub.status === 'CANCELLED' ||
          (fila.status !== 'PENDING' && sub.mpPreapprovalId !== fila.preapprovalId) ||
          (fila.status === 'PENDING' && fila.createdAt.getTime() < hace7dias);
        if (obsoleta) {
          await this.prisma.subscriptionActivationDiscount.update({ where: { id: fila.id }, data: { status: 'CLOSED' } });
          continue;
        }
        await this.avanzarDescuentoDeActivacion(fila.id, fila.businessId, true);
        const despues = await this.prisma.subscriptionActivationDiscount.findFirst({ where: { id: fila.id, businessId: fila.businessId }, select: { status: true, updatedAt: true } });
        if (despues?.status === 'PAID' && despues.updatedAt.getTime() < Date.now() - 24 * 60 * 60 * 1000) {
          atascadas.push(`${fila.businessId} — preapproval ${fila.preapprovalId}`);
        }
      } catch (err) {
        this.logger.error(`Descuento de activación ${fila.id}: ${describeError(err)}`);
      }
    }
    if (atascadas.length > 0) {
      this.logger.error(`Descuentos de activación SIN poder devolver el precio de lista: ${atascadas.join(' | ')}`);
      await this.avisarInterno(
        'Hay suscripciones cobrando el monto con descuento: falta devolver el precio de lista',
        `<p>El primer cobro con código ya se registró pero no se pudo devolver el precio de lista en Mercado Pago (se reintenta todas las noches). Si nadie lo corrige, el próximo cobro sale con descuento.</p><ul>${atascadas.map((a) => `<li>${a}</li>`).join('')}</ul>`,
      );
    }
  }

  // A qué plan corresponde lo que MP tiene autorizado. undefined si no es
  // ninguno (otra moneda, un monto que ningún plan tuvo nunca): en ese caso no
  // se activa nada.
  //
  // Primero contra los precios vigentes. Si no coincide, contra los que tuvo
  // cada plan antes (del más nuevo al más viejo): un link de activación pedido
  // antes de un cambio de precios se autoriza al monto viejo, y esa persona
  // tiene que quedar con su plan igual.
  private planDePreapproval(
    rec: { transaction_amount?: number; frequency?: number; frequency_type?: string; currency_id?: string } | undefined,
  ): PlanKey | undefined {
    if (!rec || rec.currency_id !== this.currency) return undefined;
    const mismoCiclo = (k: PlanKey) => this.planes[k].frequency === Number(rec.frequency) && this.planes[k].frequencyType === rec.frequency_type;
    const monto = Number(rec.transaction_amount);
    return (
      PLAN_KEYS.find((k) => this.planes[k].amount === monto && mismoCiclo(k)) ??
      this.preciosAnteriores.find((p) => p.amount === monto && mismoCiclo(p.plan))?.plan
    );
  }

  // ── Cambio de plan (panel → Configuración → Suscripción) ────────────────

  // Ver el punto 3 del comentario de diseño al principio del archivo: nunca
  // aplica al toque, porque MP no deja cambiarle la frecuencia a una
  // preapproval ya autorizada. Dos casos:
  //   - Todavía cursando el beneficio de bienvenida (planActive=false): no
  //     hay ninguna preapproval que tocar, así que el plan elegido
  //     simplemente se reemplaza — se va a activar ESE cuando termine el
  //     beneficio.
  //   - Ya con un plan activo: se anota en `nextPlan` y se aplica recién en
  //     la próxima renovación (mismo mecanismo de activatePlan de arriba).
  //
  // Ya NO bloquea origin=COMP (RBT — ciclo de vida de suscripciones, 2026-09):
  // es el mecanismo que usa el dueño de una cortesía para elegir SU plan real
  // antes de poder activarlo (ver el comentario de activatePlan). Una comp
  // siempre tiene planActive=true, así que siempre cae en la rama `nextPlan`
  // de abajo — se activa recién cuando el dueño llama a activatePlan().
  async changePlan(businessId: string, nuevoPlan: PlanKey, actorId?: string) {
    const sub = await this.prisma.subscription.findUnique({ where: { businessId } });
    if (!sub) throw new NotFoundException('Este negocio no tiene una suscripción');

    // Cada cambio queda en audit_logs con quién lo pidió (auditoría interna
    // 10/09, ítem `api.subscriptions`: antes no quedaba rastro).
    const registrar = (field: 'plan' | 'nextPlan', before: string | null, after: string | null) =>
      this.audit?.registrar({ businessId, memberId: actorId, entityType: 'subscription', entityId: sub.id, action: 'UPDATE', changes: [{ field, before, after }] });

    if (!sub.planActive) {
      await this.prisma.subscription.update({ where: { id: sub.id }, data: { plan: nuevoPlan, nextPlan: null } });
      await registrar('plan', sub.plan, nuevoPlan);
      return { appliesNow: true, plan: nuevoPlan, effectiveFrom: sub.currentPeriodEnd };
    }

    if (sub.plan === nuevoPlan) {
      // Deshace un cambio pendiente si pidió volver al plan actual.
      await this.prisma.subscription.update({ where: { id: sub.id }, data: { nextPlan: null } });
      await registrar('nextPlan', sub.nextPlan, null);
      return { appliesNow: false, plan: nuevoPlan, effectiveFrom: null };
    }

    await this.prisma.subscription.update({ where: { id: sub.id }, data: { nextPlan: nuevoPlan } });
    await registrar('nextPlan', sub.nextPlan, nuevoPlan);
    return { appliesNow: false, plan: nuevoPlan, effectiveFrom: sub.currentPeriodEnd };
  }

  // ── Cancelación voluntaria + ventana de 60 días (RBT, 2026-09) ───────────

  // Ventana entre "el dueño decide dar de baja la tienda" y el borrado
  // definitivo simulado — reactivable en cualquier momento de por medio (ver
  // reactivateFromCancellation). Un solo número, no una config por negocio:
  // es política de la plataforma, no algo que un dueño o un superadmin
  // debería poder alargar/acortar caso por caso.
  private static readonly DIAS_VENTANA_CANCELACION = 60;

  // La llama tanto el propio dueño (SubscriptionsController) como un
  // superadmin (platform.service.ts) — mismo efecto en la base, cada uno
  // decide aparte qué auditoría dejar (el superadmin loguea en
  // PlatformAdminLog, el dueño no necesita esa traza). `porElDueno`: lo pidió
  // él, así que el equipo se entera por el teléfono, con el motivo si lo dejó;
  // si lo hizo un superadmin, ya lo sabe.
  async cancelBusiness(businessId: string, { porElDueno = false, motivo }: { porElDueno?: boolean; motivo?: string } = {}): Promise<{ scheduledDeletionAt: Date }> {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { name: true, subdomain: true, cancelledAt: true, deletedAt: true },
    });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    if (business.deletedAt) throw new BadRequestException('Esta tienda ya fue eliminada de forma permanente');
    if (business.cancelledAt) throw new BadRequestException('Esta tienda ya está dada de baja');

    const now = new Date();
    const scheduledDeletionAt = new Date(now);
    scheduledDeletionAt.setDate(scheduledDeletionAt.getDate() + SubscriptionsService.DIAS_VENTANA_CANCELACION);

    // Cortar el débito ANTES de tocar la base (auditoría interna, hallazgo
    // `businesses-sin-baja` / RBT-699): hasta acá la baja pausaba la tienda y
    // ponía la suscripción en CANCELLED, pero la preapproval seguía viva en
    // MercadoPago, así que al que se fue se le seguía cobrando todos los meses
    // — y cada cobro aprobado volvía a poner la suscripción en ACTIVE.
    //
    // El id se borra SOLO si MP confirmó la baja. Si falló, se conserva: es lo
    // único con lo que se puede reintentar, y mientras tanto el cobro que
    // llegue igual lo frena la guarda de recordPayment.
    const sub = await this.prisma.subscription.findUnique({ where: { businessId } });
    const preapprovalCancelada = sub?.mpPreapprovalId
      ? await this.cancelarPreapproval(sub.mpPreapprovalId, businessId)
      : true;
    if (!preapprovalCancelada) {
      this.logger.error(
        `Baja de ${businessId}: NO se pudo cancelar la preapproval ${sub?.mpPreapprovalId} en MercadoPago. ` +
          'La tienda queda dada de baja igual, pero hay que cancelarla a mano desde el panel de MP.',
      );
    }

    // isPaused: true de una vez (no hace falta esperar al cron de esta
    // noche) — mismo criterio que cualquier otra pausa: la tienda deja de
    // verse para los clientes al instante. Subscription.status pasa a
    // CANCELLED si existe (una comp sin Subscription real no debería poder
    // pasar, pero la fila puede no existir en negocios muy viejos/de prueba).
    await this.prisma.$transaction([
      this.prisma.business.update({
        where: { id: businessId },
        data: { cancelledAt: now, scheduledDeletionAt, isPaused: true, cancellationWarningEmailSentAt: null },
      }),
      this.prisma.subscription.updateMany({
        where: { businessId },
        // `planActive` no se toca a propósito: ponerlo en false haría que, si
        // el dueño reactiva dentro de los 60 días, el cron le mande el aviso
        // de "tu período de bienvenida está por vencer" (ver PRE_AVISO).
        data: { status: 'CANCELLED', ...(preapprovalCancelada ? { mpPreapprovalId: null } : {}) },
      }),
    ]);

    await avisarYEsperar(this.eventEmitter, PAGINA_CAIDA, { businessId });

    const { emails } = await this.destinatarios(businessId);
    const deletionDate = scheduledDeletionAt.toISOString().slice(0, 10);
    const undoUrl = this.manageUrl(business.subdomain);
    for (const email of emails) {
      await this.mail
        .sendBusinessCancellationConfirmed(email, { businessName: business.name, deletionDate, undoUrl }, { businessId })
        .catch((e) => this.logger.warn(`No se pudo mandar la confirmación de cancelación de ${businessId}: ${e}`));
    }
    const porQue = motivo?.trim();
    // Queda en el historial del negocio: el aviso al teléfono se borra a los 30 días.
    if (porQue && sub) {
      await this.audit?.registrar({
        businessId, entityType: 'subscription', entityId: sub.id, action: 'DEACTIVATE', changes: [{ field: 'motivo', before: null, after: porQue }],
      });
    }
    if (porElDueno) {
      await this.avisarDelNegocio(businessId, (negocio) => avisoDeBaja(negocio, porQue, SubscriptionsService.DIAS_VENTANA_CANCELACION));
    }
    if (!preapprovalCancelada) await this.avisarDelNegocio(businessId, avisoDeDebitoSinCortar);

    return { scheduledDeletionAt };
  }

  // Deshace una cancelación TODAVÍA dentro de la ventana de 60 días — no
  // aplica una vez que `deletedAt` ya se seteó (borrado definitivo simulado,
  // sin vuelta atrás). No reactiva la tienda a un estado "sano" mágicamente:
  // si el período de facturación de fondo también estaba vencido, la
  // suscripción vuelve a ACTIVE o PAST_DUE según corresponda — el cron
  // nocturno de siempre (reconcileOverdueSubscriptions) se hace cargo desde
  // ahí en más, sin lógica especial acá.
  async reactivateFromCancellation(businessId: string): Promise<void> {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { name: true, subdomain: true, cancelledAt: true, deletedAt: true },
    });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    if (business.deletedAt) {
      throw new BadRequestException('Esta tienda ya fue eliminada de forma permanente — no se puede reactivar');
    }
    if (!business.cancelledAt) throw new BadRequestException('Esta tienda no está dada de baja');

    await this.prisma.business.update({
      where: { id: businessId },
      data: { cancelledAt: null, scheduledDeletionAt: null, cancellationWarningEmailSentAt: null, isPaused: false },
    });

    const sub = await this.prisma.subscription.findUnique({ where: { businessId } });
    if (sub && sub.status === 'CANCELLED') {
      const now = new Date();
      await this.prisma.subscription.update({
        where: { id: sub.id },
        data: { status: sub.currentPeriodEnd > now ? 'ACTIVE' : 'PAST_DUE' },
      });
    }

    const { emails } = await this.destinatarios(businessId);
    const storeUrl = `https://${business.subdomain}.orbita.site`;
    for (const email of emails) {
      await this.mail
        .sendBusinessCancellationUndone(email, { businessName: business.name, storeUrl }, { businessId })
        .catch((e) => this.logger.warn(`No se pudo mandar la confirmación de reactivación de ${businessId}: ${e}`));
    }
  }

  // ── Registro de cada cobro (historial de facturación) ─────────────────────

  // Registra en subscription_payments el resultado de un débito automático de
  // un plan YA ACTIVO y, si fue aprobado, renueva el período y saca al
  // negocio de la mora. Es idempotente por mpPaymentId: si MP reenvía el
  // mismo pago, no se duplica. No se usa para el cobro único del beneficio de
  // bienvenida (ver confirmAndCreate): a esa altura el negocio todavía no
  // existe, no hay `Subscription` contra la cual buscar.
  // `preapprovalId`: la suscripción de la que sale el cobro, cuando el aviso de
  // MP la trae (el de cobro recurrente, ver handleWebhook).
  async recordPayment(mpPaymentId: string, preapprovalId?: string) {
    const pago = await this.payment.get({ id: mpPaymentId });

    // Las suscripciones de antes del 26/11 propagan su external_reference
    // (= businessId) a cada cobro. Las que salen de un link de plan no traen
    // ninguno: el negocio se busca por la suscripción del cobro.
    let businessId = pago.external_reference || undefined;
    if (!businessId) {
      const deLaSuscripcion = preapprovalId ?? this.suscripcionDelPago(pago);
      if (deLaSuscripcion) businessId = await this.negocioDeSuscripcion(deLaSuscripcion);
    }
    if (!businessId) {
      this.logger.warn(
        `Pago ${mpPaymentId} (estado ${pago.status ?? '?'}, ${pago.transaction_amount ?? '?'}) sin external_reference ni suscripción conocida — no hay a qué negocio imputarlo, se ignora`,
      );
      return { recorded: false, reason: 'sin_external_reference' };
    }

    const sub = await this.prisma.subscription.findUnique({ where: { businessId } });
    if (!sub) {
      this.logger.warn(`Pago ${mpPaymentId}: no hay suscripción para business ${businessId} — se ignora`);
      return { recorded: false, reason: 'sin_suscripcion' };
    }
    // Plan desconocido (las filas viejas traen el 'standard' del @default del
    // schema, o el 'starter' que escribía el alta anterior) — el cobro se
    // registra IGUAL. La plata se movió, y el historial de facturación es
    // justamente lo que tiene que quedar; descartarlo era perder el único
    // rastro del cobro (hallazgo `decision.webhook-cobros-vacio`). Lo único
    // que no se puede hacer sin un plan conocido es calcular el ciclo, así
    // que más abajo NO se renueva el período ni se toca el addon: queda el
    // cobro anotado y un error en el log para acomodarlo a mano.
    const plan = esPlanKey(sub.plan) ? sub.plan : undefined;
    if (!plan) {
      this.logger.error(
        `Pago ${mpPaymentId}: la suscripción de ${businessId} tiene un plan desconocido (${sub.plan}) — se registra el cobro pero NO se renueva el período`,
      );
    }

    // Idempotencia: si ya registramos este pago de MP, no lo duplicamos.
    const yaRegistrado = await this.prisma.subscriptionPayment.findFirst({
      where: { subscriptionId: sub.id, mpPaymentId },
    });
    if (yaRegistrado) {
      // Log explícito: "no se registró" sin motivo visible era indistinguible
      // de un webhook perdido cuando se revisa por qué falta un cobro.
      this.logger.log(`Pago ${mpPaymentId} de ${businessId}: ya estaba registrado (reintento de MP) — no se duplica`);
      return { recorded: false, duplicated: true, reason: 'duplicado' };
    }

    const aprobado = pago.status === 'approved';
    const montoCobro = pago.transaction_amount ?? Number(sub.amount);

    // Una suscripción dada de baja NO vuelve sola. Si igual llegó un cobro es
    // que la preapproval sobrevivió a la baja (ver cancelBusiness): se deja
    // registrado para que quede el rastro de la plata que se le cobró, se
    // reintenta cancelar la preapproval, y no se renueva el período ni se
    // despausa la tienda. Antes, este mismo cobro la devolvía a ACTIVE
    // (auditoría interna, hallazgo `businesses-sin-baja` / RBT-699).
    const cancelada = sub.status === 'CANCELLED';
    if (cancelada) {
      this.logger.error(
        `Pago ${mpPaymentId} de ${businessId}: llegó un cobro de una suscripción CANCELLED — la preapproval ` +
          `${sub.mpPreapprovalId ?? '(sin id guardado)'} seguía viva. Se registra sin reactivar.`,
      );
      if (sub.mpPreapprovalId) {
        const ok = await this.cancelarPreapproval(sub.mpPreapprovalId, businessId);
        if (ok) await this.prisma.subscription.update({ where: { id: sub.id }, data: { mpPreapprovalId: null } });
      }
    }

    const now = new Date();
    // El cobro paga el período que arranca cuando vencía el anterior.
    const periodStart = sub.currentPeriodEnd < now ? sub.currentPeriodEnd : now;
    // Sin plan conocido no hay ciclo que sumar: se deja el vencimiento que ya
    // tenía la suscripción (o el propio arranque si ya venció), para que la
    // fila del historial exista igual con fechas que no inventan nada.
    const periodEnd = plan
      ? this.periodEnd(periodStart, this.cicloDelPlan(plan))
      : sub.currentPeriodEnd > periodStart
        ? sub.currentPeriodEnd
        : periodStart;

    // Un cobro aprobado vuelve a poner en línea SOLO una tienda que estaba
    // suspendida por mora. Antes despausaba siempre: si el dueño la había
    // pausado a mano (vacaciones), el cobro del mes la reabría sola, y si la
    // había suspendido el super admin, el cobro automático levantaba la
    // suspensión (auditoría interna 10/09, ítem `api.businesses`).
    const reactivar = aprobado && sub.status === 'SUSPENDED' && !(await suspendidoPorPlataforma(this.prisma, businessId));
    // Se guarda ANTES de la transacción: es lo que decide si corresponde
    // mandar el mail de "reactivada" después — un cobro aprobado de una
    // suscripción que ya estaba ACTIVE es la renovación normal de todos los
    // meses, no un rescate de mora, y no vale la pena avisar por mail cada vez.
    const veniaEnProblemas = sub.status !== 'ACTIVE';

    await this.prisma.$transaction(async (tx) => {
      await tx.subscriptionPayment.create({
        data: {
          subscriptionId: sub.id,
          amount: new Prisma.Decimal(montoCobro),
          status: aprobado ? 'APPROVED' : 'FAILED',
          periodStart,
          periodEnd,
          mpPaymentId,
          paidAt: aprobado ? (pago.date_approved ? new Date(pago.date_approved) : now) : null,
          failedReason: aprobado ? null : (pago.status_detail ?? pago.status ?? 'rechazado'),
        },
      });

      // Un cobro aprobado renueva el período y reactiva si estaba en mora.
      // Con el plan desconocido no se renueva nada (ver arriba): el cobro
      // queda registrado, la suscripción sin tocar.
      if (aprobado && !cancelada && plan) {
        await tx.subscription.update({
          where: { id: sub.id },
          data: { status: 'ACTIVE', currentPeriodStart: periodStart, currentPeriodEnd: periodEnd },
        });
        await this.syncAddonAvanzado(tx, businessId, plan, periodEnd);
        // Si había sido suspendido por falta de pago, vuelve al aire.
        if (reactivar) {
          await tx.business.update({ where: { id: businessId }, data: { isActive: true, isPaused: false } });
        }
      }
    });

    if (aprobado && !cancelada && plan && veniaEnProblemas) {
      await this.notificarReactivacion(businessId).catch((e) =>
        this.logger.warn(`No se pudo mandar el mail de reactivación para ${businessId}: ${e}`),
      );
    } else if (aprobado && !cancelada && plan) {
      // Renovación normal (la suscripción ya estaba ACTIVE) — recibo simple,
      // configurable (dispatch(), ver notifications.service.ts): a diferencia
      // de la reactivación de arriba y del aviso de pago fallido (siempre
      // ON), esto es un "nice to have" que puede ser ruido mes a mes, así que
      // el dueño lo prende si lo quiere (hallazgo de la auditoría de mails,
      // pedido explícito de Ale, 25/09).
      this.eventEmitter?.emit('notification.cobro_suscripcion', { businessId, amount: montoCobro });
    }
    // Si este era el primer cobro de una activación con código de descuento,
    // ahora corresponde devolverle a la preapproval el precio de lista.
    // Es un paso de apoyo: el cobro ya quedó registrado arriba y ninguna falla
    // de acá puede tumbar recordPayment (un cobro real nunca se pierde). Si
    // algo sale mal queda en el log y lo reintenta el barrido nocturno.
    if (aprobado && !cancelada) {
      try {
        const pendientes = await this.prisma.subscriptionActivationDiscount.findMany({
          where: { businessId, status: { in: ['PENDING', 'ACTIVE', 'PAID'] } },
          select: { id: true },
        });
        for (const f of pendientes) {
          await this.avanzarDescuentoDeActivacion(f.id, businessId).catch((e) =>
            this.logger.error(`Descuento de activación ${f.id} tras el cobro ${mpPaymentId}: ${describeError(e)}`),
          );
        }
      } catch (e) {
        this.logger.error(`Descuentos de activación de ${businessId} tras el cobro ${mpPaymentId}: ${describeError(e)}`);
      }
    }
    // Aviso INMEDIATO (webhook) de un cobro recurrente rechazado — tenía
    // plantilla y función armadas (sendSubscriptionPaymentFailed) pero
    // ningún llamador en todo el backend (auditoría de mails, pedido
    // explícito de vincularla). Distinto del barrido nocturno
    // (processLifecycleNotices/GRACIA_INICIO): ese recién avisa —con un
    // texto genérico— al otro día, cuando currentPeriodEnd ya venció; este
    // es lo primero que ve el dueño, el mismo día del rechazo.
    if (!aprobado && !cancelada) {
      await this.notificarPagoFallido(businessId, sub, montoCobro).catch((e) =>
        this.logger.warn(`No se pudo mandar el mail de pago fallido para ${businessId}: ${e}`),
      );
      if (pago.status === 'rejected') await this.avisarDelNegocio(businessId, (negocio) => avisoDePagoRechazado(negocio));
    }
    // Al teléfono del equipo: el pago o, si ya se había dado de baja, que se le cobró igual (hasta acá quedaba en el log).
    if (aprobado) {
      await this.avisarDelNegocio(businessId, async (negocio) => {
        if (cancelada) return avisoDeCobroTrasLaBaja(negocio, mpPaymentId);
        const anteriores = await this.prisma.subscriptionPayment.count({
          where: { subscriptionId: sub.id, status: 'APPROVED', mpPaymentId: { not: mpPaymentId } },
        });
        return avisoDePago(negocio, {
          pagoId: mpPaymentId,
          monto: Number(montoCobro),
          plan: plan ?? null,
          turnosPlan: sub.turnosPlan,
          // «Primer débito», no «primer pago»: quien pagó el primer mes al registrarse no tiene ese pago en el historial.
          ...(anteriores === 0 ? { primero: 'débito automático' as const } : {}),
        });
      });
    }

    return { recorded: true, approved: aprobado, cancelled: cancelada, renewed: aprobado && !cancelada && !!plan };
  }

  // El id de la suscripción de la que sale un cobro, si el pago lo trae. MP lo
  // informa en `metadata.preapproval_id` o en
  // `point_of_interaction.transaction_data.subscription_id` según el caso; el
  // SDK no tipa ninguno de los dos.
  private suscripcionDelPago(pago: { metadata?: unknown; point_of_interaction?: unknown }): string | undefined {
    const meta = pago.metadata as { preapproval_id?: unknown } | undefined;
    const poi = pago.point_of_interaction as { transaction_data?: { subscription_id?: unknown } } | undefined;
    const id = meta?.preapproval_id ?? poi?.transaction_data?.subscription_id;
    return typeof id === 'string' && id ? id : undefined;
  }

  // De qué negocio es una suscripción de MP, para imputarle un cobro que no
  // trae external_reference. Primero lo que ya sabemos (la suscripción activa
  // del negocio, o el link que la originó); si no, se le pregunta a MP de qué
  // plan salió. En ese último caso el cobro llegó antes que la confirmación
  // (MP cobra al autorizar, y los avisos no llegan en orden): se activa el plan
  // primero, así el cobro se registra contra el plan que se acaba de pagar.
  private async negocioDeSuscripcion(preapprovalId: string): Promise<string | undefined> {
    const sub = await this.prisma.subscription.findFirst({ where: { mpPreapprovalId: preapprovalId }, select: { businessId: true } });
    if (sub) return sub.businessId;
    const usado = await this.prisma.subscriptionPlanCheckout.findFirst({ where: { preapprovalId }, select: { businessId: true } });
    if (usado) return usado.businessId;

    let mp;
    try {
      mp = await this.preapproval.get({ id: preapprovalId });
    } catch (err) {
      this.logger.warn(`No se pudo consultar la suscripción ${preapprovalId} para imputar un cobro: ${this.mpErrorMessage(err)}`);
      return undefined;
    }
    const checkout = await this.checkoutDePlan((mp as { preapproval_plan_id?: string }).preapproval_plan_id);
    const businessId = mp.external_reference || checkout?.businessId;
    if (checkout) {
      const r = await this.confirmPlanActivation(preapprovalId).catch((err) => {
        this.logger.error(`No se pudo activar la suscripción ${preapprovalId} antes de registrar su cobro: ${describeError(err)}`);
        return undefined;
      });
      if (r) this.logger.log(`Suscripción ${preapprovalId} activada al llegar su cobro: ${JSON.stringify(r)}`);
    }
    return businessId;
  }

  // Busca en MP las suscripciones ya autorizadas desde links que seguimos
  // viendo pendientes, y las activa. Es el respaldo de la confirmación: si el
  // dueño pagó y cerró la pestaña antes de volver, y además se perdió el aviso
  // de MP, sin esto el plan no se activaba nunca y el barrido de mora terminaba
  // suspendiendo una tienda que estaba pagando.
  // Con `businessId` (al abrir el panel) mira solo ese negocio; sin él (barrido
  // nocturno) mira todos y vence los links de más de 30 días.
  async rescatarActivacionesPendientes(businessId?: string): Promise<number> {
    if (!this.mpConfigured) return 0;
    const limite = new Date(Date.now() - 30 * 86_400_000);
    const pendientes = await this.prisma.subscriptionPlanCheckout.findMany({
      where: { status: 'PENDING', createdAt: { gte: limite }, ...(businessId ? { businessId } : {}) },
      orderBy: { createdAt: 'asc' },
      take: 200,
      select: { mpPlanId: true, businessId: true },
    });
    let activadas = 0;
    for (const p of pendientes) {
      try {
        if (p.mpPlanId.startsWith(PLAN_CHECKOUT_REF_PREFIX)) {
          const c = await this.confirmPlanActivation(p.mpPlanId);
          if (c.activated) {
            activadas++;
            this.logger.warn(`Activación rescatada: el negocio ${p.businessId} había pagado el link ${p.mpPlanId} sin que llegara la confirmación`);
          }
          continue;
        }
        const r = await this.preapproval.search({ options: { preapproval_plan_id: p.mpPlanId, status: 'authorized' } });
        for (const s of r.results ?? []) {
          if (!s.id || s.status !== 'authorized') continue;
          const c = await this.confirmPlanActivation(s.id);
          if (c.activated) {
            activadas++;
            this.logger.warn(`Activación rescatada: el negocio ${p.businessId} había pagado el link ${p.mpPlanId} (suscripción ${s.id}) sin que llegara la confirmación`);
          }
        }
      } catch (err) {
        this.logger.warn(`No se pudo revisar en MP el link ${p.mpPlanId} de ${p.businessId}: ${this.mpErrorMessage(err)}`);
      }
    }
    if (!businessId) {
      await this.prisma.subscriptionPlanCheckout.updateMany({
        where: { status: 'PENDING', createdAt: { lt: limite } },
        data: { status: 'EXPIRED' },
      });
    }
    return activadas;
  }

  // Si el negocio tiene un link de activación sin confirmar, se fija en MP si
  // ya lo pagó: así quien pagó y cerró la pestaña ve el plan activo apenas
  // vuelve al panel, sin esperar al barrido de la noche. Solo consulta MP si hay
  // un link pendiente, una vez por minuto como mucho, y nunca rompe la lectura.
  private async rescatarAlAbrirElPanel(businessId: string): Promise<void> {
    const ultima = this.rescateConsultadoEn.get(businessId) ?? 0;
    if (Date.now() - ultima < 60_000) return;
    try {
      if (!this.mpConfigured) return;
      const pendiente = await this.prisma.subscriptionPlanCheckout.findFirst({ where: { businessId, status: 'PENDING' }, select: { id: true } });
      if (!pendiente) return;
      this.rescateConsultadoEn.set(businessId, Date.now());
      await this.rescatarActivacionesPendientes(businessId);
    } catch (err) {
      this.logger.warn(`No se pudo revisar el link de activación pendiente de ${businessId}: ${describeError(err)}`);
    }
  }

  // Mail de "tu tienda está activa de nuevo" — lo dispara tanto un cobro
  // aprobado que saca de mora (recordPayment) como una activación de plan
  // (confirmPlanActivation), así que vive en un solo lugar. Best-effort: un
  // mail que no sale no puede voltear la reactivación real, que ya se aplicó
  // en la base antes de llegar acá.
  private async notificarReactivacion(businessId: string): Promise<void> {
    const { business, emails } = await this.destinatarios(businessId);
    if (!business || emails.length === 0) return;
    const storeUrl = `https://${business.subdomain}.orbita.site`;
    for (const email of emails) {
      await this.mail.sendSubscriptionReactivated(email, { businessName: business.name, storeUrl }, { businessId });
    }
  }

  // retryDate: no tenemos visibilidad del cronograma de reintentos propio de
  // MercadoPago para una preapproval (es interno de ellos, no lo expone la
  // API) — se usa el vencimiento del período actual (currentPeriodEnd), que
  // es la fecha real hasta la que el negocio sigue cubierto y a partir de la
  // cual arranca la gracia si el cobro sigue sin resolverse. Igual de
  // gracePeriodDays completos porque a esta altura la suscripción todavía no
  // entró en gracia (eso lo decide reconcileOverdueSubscriptions() por
  // currentPeriodEnd, no este webhook) — es el total disponible, no un
  // remanente ya consumido.
  private async notificarPagoFallido(
    businessId: string,
    sub: { currentPeriodEnd: Date; gracePeriodDays: number },
    amount: number,
  ): Promise<void> {
    const { business, emails } = await this.destinatarios(businessId);
    if (!business || emails.length === 0) return;
    const manageUrl = this.manageUrl(business.subdomain);
    const retryDate = sub.currentPeriodEnd.toISOString().slice(0, 10);
    for (const email of emails) {
      await this.mail.sendSubscriptionPaymentFailed(
        email,
        { businessName: business.name, amount, retryDate, graceDaysLeft: sub.gracePeriodDays, manageUrl },
        { businessId },
      );
    }
  }

  // ── Webhook ──────────────────────────────────────────────────────────────

  // MP avisa acá cada vez que un pago o una preapproval cambia de estado.
  // Nunca confiamos en el contenido del webhook como fuente de verdad: sacamos
  // el id y volvemos a preguntarle a MP el estado real.
  //
  // `headers`/`query` se usan para validar la firma HMAC de MP (si hay secret
  // configurado). El validador reconstruye el manifiesto con esos datos, no
  // necesita el body crudo.
  async handleWebhook(
    body: Record<string, unknown>,
    headers: Record<string, string | string[] | undefined> = {},
    query: Record<string, string | string[] | undefined> = {},
  ) {
    const secret = this.config.get<string>('MP_WEBHOOK_SECRET');
    // Sin secreto no hay forma de saber que el aviso viene de Mercado Pago:
    // 503 para que MP reintente cuando esté configurado (hallazgo "webhooks
    // sin firma" del 09/09; con este quedan cerrados los tres webhooks, en la
    // auditoría interna del 10/09, ítem `api.subscriptions`).
    if (!secret) {
      this.logger.error('MP_WEBHOOK_SECRET no configurado: webhook de suscripciones rechazado');
      throw new ServiceUnavailableException('Webhook no disponible');
    }
    {
      try {
        WebhookSignatureValidator.validate({
          xSignature: headers['x-signature'],
          xRequestId: headers['x-request-id'],
          dataId: query['data.id'] ?? (body?.data as { id?: string })?.id,
          secret,
          // (2026-08-18) SIN `toleranceSeconds` — mismo bug real del SDK
          // oficial (mercadopago@3.2.0) documentado en
          // mercadopago.service.ts `handlePaymentsWebhookRequest()`: compara
          // el `ts` del header (segundos) contra `Date.now()` (milisegundos)
          // sin convertir unidades, así que con ese chequeo prendido
          // CUALQUIER webhook real tira "TimestampOutOfTolerance" siempre.
          // Seguro sacarlo: este handler nunca confía en el contenido del
          // webhook, siempre vuelve a preguntarle a MP el estado real antes
          // de tocar la suscripción (ver comentario arriba de este método).
        });
      } catch (err) {
        if (err instanceof InvalidWebhookSignatureError) {
          // Con contexto: un aviso real descartado por firma es exactamente lo
          // que dejó el historial de cobros vacío entre el 27/07 y el 18/08
          // (bug de `toleranceSeconds` del SDK, ver más arriba), y el log de
          // entonces no decía ni de qué tipo ni de qué id era.
          this.logger.warn(
            `Webhook de suscripciones con firma inválida (${err.reason}) — se ignora. ` +
              `type=${String(body?.type ?? body?.action ?? '?')} dataId=${String(query['data.id'] ?? (body?.data as { id?: string } | undefined)?.id ?? '?')} ` +
              `xSignaturePresente=${!!headers['x-signature']} xRequestId=${String(headers['x-request-id'] ?? '?')}`,
          );
          // 200 igual: no le damos pistas a un atacante ni gatillamos reintentos.
          return { received: true };
        }
        throw err;
      }
    }

    // El tipo distingue un cambio de la suscripción de un cobro concreto.
    const type = (body?.type ?? body?.action ?? '') as string;
    // Con notification_url en la Preference, MP manda además un aviso de
    // merchant_order por cada pago. No aporta nada (el pago llega aparte) y
    // caía en la rama de preapproval, que lo buscaba como si fuera una y
    // dejaba un error falso en el log.
    if (type.includes('merchant_order') || String(body?.topic ?? query['topic'] ?? '').includes('merchant_order')) {
      return { received: true };
    }
    // Cambios de un PLAN (los links de activación, ver activatePlan): no hay
    // nada que hacer, lo que importa es la suscripción que alguien crea desde
    // ahí, que llega con su propio aviso. Antes caía en la rama de preapproval
    // y dejaba un error falso en el log buscando el plan como suscripción.
    if (type.includes('preapproval_plan') || String(body?.topic ?? query['topic'] ?? '').includes('preapproval_plan')) {
      return { received: true };
    }
    const data = body?.data as { id?: string } | undefined;
    const id = data?.id ?? (body?.id as string | undefined);
    if (!id) {
      this.logger.warn('Webhook de MP sin id — se ignora');
      return { received: true };
    }

    try {
      if (type.includes('authorized_payment')) {
        // `subscription_authorized_payment` es el aviso de un cobro recurrente
        // de una preapproval — el tipo que MP usa para avisar la facturación
        // de una suscripción. OJO: el `data.id` de este tipo NO es un id de
        // pago, es el id del "authorized payment" (/authorized_payments/{id},
        // 10 dígitos) y adentro trae el id del pago real (12 dígitos).
        // Pedírselo a /v1/payments devuelve 404 y el cobro nunca se
        // registraba (hallazgo `decision.webhook-cobros-vacio`): cae en el
        // catch de abajo y queda solo un error en el log.
        const factura = await this.invoice.get({ id: String(id) });
        const pagoId = factura.payment?.id;
        if (!pagoId) {
          this.logger.error(
            `Webhook de cobro recurrente ${id} (preapproval ${factura.preapproval_id ?? '?'}, estado ${factura.status ?? '?'}): MP todavía no le asoció un pago — no hay nada que registrar`,
          );
        } else {
          // Con la suscripción: los cobros de un link de plan no traen
          // external_reference y se imputan por ella (ver recordPayment).
          const result = await this.recordPayment(String(pagoId), factura.preapproval_id ? String(factura.preapproval_id) : undefined);
          this.logger.log(`Webhook de cobro recurrente ${id} → pago ${pagoId}: ${JSON.stringify(result)}`);
        }
      } else if (type.includes('payment')) {
        // Un pago puede ser el beneficio de bienvenida de un alta que
        // todavía no existe como negocio (external_reference = nuestra
        // referencia PEND-, ver startCheckoutPending) o un cobro recurrente
        // de un plan ya activo (external_reference = businessId). Se mira UNA
        // vez para decidir a cuál de los dos flujos mandarlo — cada uno
        // vuelve a pedir el estado real por su cuenta igual, así que este
        // fetch extra no relaja la desconfianza de siempre.
        const pago = await this.payment.get({ id: String(id) });
        const ref = pago.external_reference ?? '';
        if (ref.startsWith(PENDING_REF_PREFIX) || ref.startsWith(FREE_SIGNUP_PREFIX)) {
          const result = await this.confirmAndCreate(ref);
          // SIN accessToken/refreshToken: confirmAndCreate devuelve la sesión
          // recién creada del dueño (la usa la vuelta del navegador) y
          // loguear el resultado entero dejaba un refresh token válido en
          // texto plano en Cloud Logging. Se vio el 01/10 en la primera alta
          // confirmada por este webhook.
          const { accessToken: _a, refreshToken: _r, ...seguro } = result as Record<string, unknown>;
          void _a;
          void _r;
          this.logger.log(`Webhook pago de bienvenida ${id} (ref ${ref}): ${JSON.stringify(seguro)}`);
        } else if (ref.startsWith(PLAN_CHECKOUT_REF_PREFIX)) {
          const result = await this.confirmPlanActivation(ref);
          this.logger.log(`Webhook pago de plan ${id} (ref ${ref}): ${JSON.stringify(result)}`);
        } else {
          const result = await this.recordPayment(String(id));
          this.logger.log(`Webhook pago ${id}: ${JSON.stringify(result)}`);
        }
      } else {
        // subscription_preapproval y afines: siempre son la activación de un
        // plan (mensual/semestral/anual) — el beneficio de bienvenida no usa
        // preapproval (ver comentario de diseño al principio del archivo).
        const result = await this.confirmPlanActivation(String(id));
        this.logger.log(`Webhook preapproval ${id}: ${JSON.stringify(result)}`);
      }
    } catch (err) {
      // Nunca devolvemos error a MP: si respondemos != 2xx reintenta en loop.
      // Queda logueado para revisarlo a mano — con el motivo en el propio
      // mensaje, porque el stack solo no alcanzaba para saber si el problema
      // fue MP, la base o un id que no existe.
      this.logger.error(
        `Webhook de MP ${id} (${type}) falló: ${(err as Error)?.message ?? String(err)} — NO se registró nada`,
        err as Error,
      );
    }
    return { received: true };
  }

  // ── Crons: ciclo de vida de la suscripción ────────────────────────────────

  // Mora: reconcilia las suscripciones cuyo período venció. Cubre DOS
  // situaciones con el mismo criterio de gracia → suspensión:
  //   - Un plan ya activo cuyo cobro automático falló o no llegó.
  //   - Un beneficio de bienvenida (o un plan) que terminó y el dueño
  //     todavía no activó el siguiente desde el panel (`planActive=false` o
  //     `mpPreapprovalId` nulo) — mismo destino que no pagar: unos días de
  //     gracia y, si no hizo nada, se suspende.
  // NO decide la mora solo por la fecha: si hay una preapproval, le vuelve a
  // preguntar a MP el estado real (MP reintenta los cobros fallidos por su
  // cuenta), así evitamos suspender a alguien solo porque no nos llegó el
  // webhook. La fecha + gracia es el backstop cuando MP ya no considera
  // activa la suscripción, o cuando no hay ninguna preapproval que consultar.
  // Ya NO es @Cron: Cloud Run escala a 0 entre requests (para no pagar una
  // instancia siempre prendida), así que un cron in-process no es confiable
  // ahí. Lo dispara Cloud Scheduler pegándole a un endpoint HTTP — ver
  // internal-cron/internal-cron.controller.ts y DEPLOYMENT.md § Cron jobs.
  // Unificado (RBT — ciclo de vida de suscripciones, 2026-09): antes las comp
  // vencían SIN gracia (directo a SUSPENDED) mientras que las pagas tenían
  // días de margen — inconsistente y no fue una decisión de producto, era
  // simplemente que a las comp nunca se les sumó la gracia cuando se armó ese
  // camino (RBT-651). Ahora las tres situaciones que dependen de un pago (fin
  // de bienvenida, cobro rechazado de un plan activo, fin de cortesía) pasan
  // por el MISMO recorrido y la MISMA gracia (`gracePeriodDays`, default 7 —
  // ver comentario del campo en schema.prisma).
  async reconcileOverdueSubscriptions() {
    const now = new Date();

    // Candidatas: cualquier origen, vigentes o ya en mora, con el período
    // vencido. El chequeo contra MP (más abajo) solo aplica a las pagas — una
    // comp no tiene nada que preguntarle a MercadoPago.
    const vencidas = await this.prisma.subscription.findMany({
      where: {
        status: { in: ['ACTIVE', 'PAST_DUE'] },
        currentPeriodEnd: { lt: now },
      },
    });

    for (const sub of vencidas) {
      try {
        if (sub.origin === 'PAID' && sub.mpPreapprovalId && this.mpConfigured) {
          const mp = await this.preapproval.get({ id: sub.mpPreapprovalId });
          // MP la sigue considerando activa → el cobro está al día por su lado,
          // probablemente nos perdimos el webhook del pago. No la penalizamos.
          if (mp.status === 'authorized') continue;
        }

        const graceEnd = new Date(sub.currentPeriodEnd);
        graceEnd.setDate(graceEnd.getDate() + sub.gracePeriodDays);

        if (now < graceEnd) {
          // Dentro de la gracia: marcar PAST_DUE pero seguir publicado.
          if (sub.status !== 'PAST_DUE') {
            await this.prisma.subscription.update({ where: { id: sub.id }, data: { status: 'PAST_DUE' } });
            this.logger.log(`Suscripción ${sub.id} (${sub.origin}) → PAST_DUE (gracia hasta ${graceEnd.toISOString()})`);
          }
        } else {
          // Gracia agotada: suspender y bajar la tienda (mismo criterio que la
          // suspensión manual del superadmin en platform.service.ts).
          await this.prisma.$transaction([
            this.prisma.subscription.update({ where: { id: sub.id }, data: { status: 'SUSPENDED' } }),
            this.prisma.business.update({ where: { id: sub.businessId }, data: { isPaused: true } }),
          ]);
          this.logger.log(`Suscripción ${sub.id} (${sub.origin}) → SUSPENDED (gracia vencida)`);
          await this.avisarDelNegocio(sub.businessId, (negocio) => avisoDeSuspension(negocio, sub));
        }
      } catch (err) {
        this.logger.error(`No se pudo reconciliar la suscripción ${sub.id}`, err as Error);
      }
    }
  }

  // Reserva el "derecho" a mandar un aviso puntual (stage + periodEnd) para
  // una suscripción — el `@@unique([subscriptionId, stage, periodEnd])` de
  // SubscriptionLifecycleNotice es lo que realmente resuelve la carrera entre
  // corridas del cron (mismo principio que CronRunsService.tomar()): si dos
  // corridas (o un reintento de Cloud Scheduler) llegan casi juntas, el
  // INSERT de la segunda choca contra el unique y devuelve false SIN mandar
  // el mail de nuevo. `periodEnd` es lo que hace que la secuencia se pueda
  // volver a mandar entera en el próximo ciclo de facturación, en vez de
  // "gastarse" una sola vez de por vida.
  private async reservarAviso(
    subscriptionId: string,
    stage: 'PRE_AVISO' | 'GRACIA_INICIO' | 'GRACIA_MEDIO' | 'SUSPENDIDA',
    periodEnd: Date,
  ): Promise<boolean> {
    try {
      await this.prisma.subscriptionLifecycleNotice.create({ data: { subscriptionId, stage, periodEnd } });
      return true;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return false;
      throw err;
    }
  }

  private manageUrl(subdomain: string): string {
    return `https://${subdomain}.orbita.site/admin/ventas/configuracion?vista=suscripcion`;
  }

  /**
   * A dónde manda el botón de los mails de vencimiento. Una prueba gratis (alta por WhatsApp) va al link propio de
   * activación, que no pide iniciar sesión: ese dueño quizás nunca eligió su contraseña. El resto, al panel.
   */
  private urlParaActivar(sub: { businessId: string; esPrueba?: boolean }, subdomain: string): string {
    return sub.esPrueba ? this.linkDeActivacion(sub.businessId) : this.manageUrl(subdomain);
  }

  // Avisos por mail del ciclo de vida (RBT, 2026-09) — corre después de
  // reconcileOverdueSubscriptions() en el mismo disparo nocturno. Se separó
  // en un método aparte (en vez de mandar cada mail en el momento exacto de
  // la transición de estado, arriba) porque el aviso a mitad de gracia
  // (GRACIA_MEDIO) tiene que dispararse un día en el que el estado NO cambia
  // (sigue en PAST_DUE varios días seguidos) — no hay ningún "momento de
  // transición" del que colgarse para ese caso, hace falta un barrido propio
  // por fecha todas las noches.
  async processLifecycleNotices(): Promise<void> {
    const now = new Date();

    // ── PRE_AVISO: UN solo aviso, el último día de una cortesía (también la prueba gratis y las tiendas sumadas a una
    // campaña), que no tiene débito automático y hay que pagar a mano.
    //
    // Hasta el 14/12/2026 eran cuatro (7, 4, 2 y 1 días antes) y también iban a la primera cuota de un plan pago sin
    // preapproval. Pedido del usuario: los dueños leían «está por vencer» una semana antes, querían pagar y el link no
    // los dejaba (una cortesía se paga recién en sus últimos CORTESIA_VENTANA_PAGO_DIAS días; un plan pago, desde que
    // vence), y terminaban escribiendo para preguntar. Ahora, como hacen los servicios grandes: un aviso cuando ya se
    // puede pagar, el último día, y después los de gracia (el día que vence, a mitad de la gracia y al suspender).
    // Un plan pago sin preapproval no recibe este: recién puede pagar al vencer, y ese día le llega GRACIA_INICIO.
    // Con débito automático (PAID + preapproval) nunca hubo aviso previo: si el cobro falla, avisa el webhook de pago.
    const DIA_MS = 24 * 60 * 60 * 1000;
    const porVencer = await this.prisma.subscription.findMany({
      where: {
        status: 'ACTIVE',
        origin: 'COMP',
        currentPeriodEnd: { gt: now, lte: new Date(now.getTime() + DIA_MS) },
      },
    });
    for (const sub of porVencer) {
      try {
        const hito = 1;
        const inicioHito = new Date(sub.currentPeriodEnd.getTime() - hito * DIA_MS);

        if ((this.prisma as any).emailLog?.findFirst) {
          const yaAvisado = await this.prisma.emailLog.findFirst({
            where: {
              businessId: sub.businessId,
              template: 'subscription-ending-soon',
              status: 'SENT',
              createdAt: { gte: inicioHito },
            },
            select: { id: true },
          });
          if (yaAvisado) continue;
        } else {
          if (!(await this.reservarAviso(sub.id, 'PRE_AVISO', sub.currentPeriodEnd))) continue;
        }

        const { business, emails } = await this.destinatarios(sub.businessId);
        if (!business || emails.length === 0) continue;
        const motivo = sub.origin === 'COMP' ? (sub.esPrueba ? 'Tu prueba gratis' : 'Tu período de cortesía') : !sub.planActive ? 'Tu primer período' : 'Tu suscripción';
        const endDate = sub.currentPeriodEnd.toLocaleDateString('es-AR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          timeZone: 'America/Argentina/Buenos_Aires',
        });
        const daysLeftText = '1 día';
        const manageUrl = this.urlParaActivar(sub, business.subdomain);
        for (const email of emails) {
          await this.mail.sendSubscriptionEndingSoon(
            email,
            { businessName: business.name, motivo, endDate, manageUrl, daysLeftText },
            { businessId: sub.businessId },
          );
        }
      } catch (err) {
        this.logger.error(`No se pudo mandar el PRE_AVISO de la suscripción ${sub.id}`, err as Error);
      }
    }

    // ── GRACIA_INICIO / GRACIA_MEDIO / SUSPENDIDA: cualquier suscripción
    // vencida, ya sea en gracia (PAST_DUE) o recién suspendida (SUSPENDED).
    const enGraciaOSuspendidas = await this.prisma.subscription.findMany({
      where: { status: { in: ['PAST_DUE', 'SUSPENDED'] }, currentPeriodEnd: { lt: now } },
    });
    for (const sub of enGraciaOSuspendidas) {
      try {
        const { business, emails } = await this.destinatarios(sub.businessId);
        if (!business || emails.length === 0) continue;

        if (sub.status === 'SUSPENDED') {
          if (await this.reservarAviso(sub.id, 'SUSPENDIDA', sub.currentPeriodEnd)) {
            const reactivateUrl = this.urlParaActivar(sub, business.subdomain);
            for (const email of emails) {
              await this.mail.sendSubscriptionSuspended(email, { businessName: business.name, reactivateUrl }, { businessId: sub.businessId });
            }
          }
          continue; // ya suspendida: no tiene sentido mandar gracia inicio/medio.
        }

        const diasEnGracia = Math.floor((now.getTime() - sub.currentPeriodEnd.getTime()) / 86_400_000);
        const graceDaysLeft = Math.max(sub.gracePeriodDays - diasEnGracia, 0);
        // null = plan pago ya activo cuyo cobro automático falló (no es fin
        // de bienvenida ni de cortesía) — motivo genérico en ese caso.
        const motivo = sub.origin === 'COMP' ? (sub.esPrueba ? 'Tu prueba gratis' : 'Tu período de cortesía') : !sub.planActive ? 'Tu primer período' : 'Tu suscripción';
        const manageUrl = this.urlParaActivar(sub, business.subdomain);

        if (await this.reservarAviso(sub.id, 'GRACIA_INICIO', sub.currentPeriodEnd)) {
          for (const email of emails) {
            await this.mail.sendSubscriptionPeriodEnded(email, { businessName: business.name, motivo, graceDaysLeft, manageUrl }, { businessId: sub.businessId });
          }
        }

        const mitad = Math.floor(sub.gracePeriodDays / 2);
        if (diasEnGracia >= mitad && (await this.reservarAviso(sub.id, 'GRACIA_MEDIO', sub.currentPeriodEnd))) {
          for (const email of emails) {
            await this.mail.sendSubscriptionGraceReminder(email, { businessName: business.name, graceDaysLeft, manageUrl }, { businessId: sub.businessId });
          }
        }
      } catch (err) {
        this.logger.error(`No se pudo procesar los avisos de la suscripción ${sub.id}`, err as Error);
      }
    }
  }

  private async destinatarios(businessId: string): Promise<{ business: { name: string; subdomain: string } | null; emails: string[] }> {
    const [business, emails] = await Promise.all([
      this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, subdomain: true } }),
      this.ownerEmails(businessId),
    ]);
    return { business, emails };
  }

  // Barrido nocturno de la ventana de 60 días (RBT — ciclo de vida de
  // suscripciones, 2026-09): mismo job que reconcileOverdueSubscriptions()/
  // processLifecycleNotices(), colgado del mismo disparo de
  // nightly-subscriptions-maintenance. Dos pasos:
  //   1. Aviso a los 7 días de cumplirse los 60 (idempotente por
  //      `cancellationWarningEmailSentAt`, no por la tabla de avisos de
  //      arriba — esto es un evento único por cancelación, no algo que se
  //      repita en cada ciclo de facturación, así que un campo nullable
  //      alcanza sin necesitar la unique de SubscriptionLifecycleNotice).
  //   2. Borrado definitivo al cumplirse los 60 sin que nadie haya
  //      reactivado — `deletedAt` marca el negocio como "no existe más" en
  //      todos lados (ver comentario del campo en schema.prisma) Y se purgan
  //      los datos personales (ver operacionesDeBorradoDefinitivo). La fila
  //      de `businesses` en sí NO se borra: es el ancla de los pedidos y
  //      pagos que hay que conservar por obligación fiscal, y casi todas las
  //      FK a `businesses` son ON DELETE RESTRICT.
  async processCancellationWindow(): Promise<void> {
    const now = new Date();

    const en7Dias = new Date(now);
    en7Dias.setDate(en7Dias.getDate() + 7);
    const porAvisar = await this.prisma.business.findMany({
      where: {
        deletedAt: null,
        cancelledAt: { not: null },
        scheduledDeletionAt: { gt: now, lte: en7Dias },
        cancellationWarningEmailSentAt: null,
      },
      select: { id: true, name: true, subdomain: true, scheduledDeletionAt: true },
    });
    for (const b of porAvisar) {
      try {
        const { emails } = await this.destinatarios(b.id);
        const deletionDate = b.scheduledDeletionAt!.toISOString().slice(0, 10);
        const undoUrl = this.manageUrl(b.subdomain);
        for (const email of emails) {
          await this.mail.sendBusinessDeletionWarning(email, { businessName: b.name, deletionDate, undoUrl }, { businessId: b.id });
        }
        // Se marca aunque no haya ningún owner activo a quien avisarle: es un
        // evento de una sola vez, no queremos reintentarlo cada noche.
        await this.prisma.business.update({ where: { id: b.id }, data: { cancellationWarningEmailSentAt: now } });
      } catch (err) {
        this.logger.error(`No se pudo avisar el borrado próximo del negocio ${b.id}`, err as Error);
      }
    }

    const porBorrar = await this.prisma.business.findMany({
      where: { deletedAt: null, cancelledAt: { not: null }, scheduledDeletionAt: { lt: now } },
      select: { id: true, name: true },
    });
    for (const b of porBorrar) {
      try {
        // Los destinatarios se resuelven ANTES de la purga: salen de
        // `members`, que es justamente una de las tablas que se vacían.
        const { emails } = await this.destinatarios(b.id);

        // Y el mail se manda ANTES de la transacción, no después, aunque sea
        // contraintuitivo: cada envío deja una fila en `email_logs` con el
        // mail del destinatario, así que mandarlo después dejaría como último
        // rastro en la base exactamente el dato personal que prometimos
        // borrar. Mandándolo antes, esa fila cae en la misma purga. El precio
        // es que si la transacción falla el dueño recibe el aviso igual y el
        // barrido de mañana lo vuelve a intentar (y a avisar) — un mail
        // repetido en un caso de error es preferible a un mail guardado para
        // siempre.
        for (const email of emails) {
          await this.mail.sendBusinessDeleted(email, { businessName: b.name }, { businessId: b.id });
        }

        await this.prisma.$transaction(this.operacionesDeBorradoDefinitivo(b.id, now));
        this.logger.log(`Negocio ${b.id} eliminado de forma definitiva (datos personales purgados) — venció la ventana de 60 días sin reactivarse`);
      } catch (err) {
        this.logger.error(`No se pudo eliminar definitivamente el negocio ${b.id}`, err as Error);
      }
    }
  }

  // Qué se borra y qué se conserva cuando la baja se hace definitiva (check
  // c1 del hallazgo `businesses-sin-baja` de la auditoría interna; criterio
  // decidido por el CEO el 2026-09-16).
  //
  // La regla en una línea: **se borra la PERSONA, se conserva el
  // COMPROBANTE**. Y no se anonimiza nada: no quedan filas con "Cliente
  // eliminado" ni mails tipo `borrado+123@…`, las filas de cuenta
  // directamente dejan de existir.
  //
  // SE CONSERVA lo que hay obligación de guardar 10 años ante la AFIP
  // (art. 48 del decreto reglamentario de la Ley 11.683: comprobantes y
  // registros respaldatorios): `orders` con sus `order_items`, `payments`,
  // `returns`, `credit_notes`, `cancellation_requests`, y lo que Órbita le
  // facturó al negocio (`subscription` + `subscription_payments`). La fila de
  // `businesses` también se conserva, con `deletedAt` seteado: es el ancla de
  // todo eso.
  //
  // La tensión real es que un pedido lleva datos personales ADENTRO: el
  // snapshot de `online_order_details` (buyerName, buyerEmail, buyerPhone,
  // buyerDni y la dirección de envío en texto plano). Eso NO se toca, y es a
  // propósito — es el comprobante mismo, no un dato de cuenta: sin el nombre
  // y el domicilio del comprador la factura no es una factura. El corte es
  // ese: si el dato personal vive DENTRO del comprobante fiscal, se queda; si
  // es de la cuenta (login, contacto, preferencias, historial), se va.
  //
  // SE BORRA todo lo que es cuenta o rastro de la persona: `members` y
  // `customers` (email, teléfono, DNI, fecha de nacimiento, avatar, hash de
  // contraseña, googleId), sus direcciones guardadas, sus sesiones y tokens,
  // sus conversaciones con la tienda, sus reseñas, el registro de mails
  // enviados y los logs de auditoría (que guardan `member_name`, el nombre
  // del empleado que hizo cada cosa). También las credenciales de Mercado
  // Pago del negocio: son un secreto que permite operar sobre la cuenta de MP
  // de alguien que ya se fue, no hay ninguna razón para conservarlas.
  //
  // Antes de borrar a una persona hay que soltar los punteros que le apuntan
  // desde lo que se conserva. Varias FK ya son ON DELETE SET NULL y se
  // resolverían solas, pero se nulean explícitamente igual por dos motivos:
  // se lee de una qué queda apuntando a quién, y hay tres columnas
  // (`credit_notes.customer_id`, `cancellation_requests.customer_id`,
  // `discount_redemptions.customer_id`) que NUNCA tuvieron FK — esas, si no
  // se nulean a mano, quedan apuntando a un cliente que ya no existe.
  //
  // Todo va en UNA sola transacción junto con el `deletedAt`: o el negocio
  // queda marcado como borrado Y sin datos personales, o no queda nada hecho
  // (y el barrido de mañana lo reintenta). Es idempotente por construcción —
  // son `updateMany`/`deleteMany` con `where`, correrlo de nuevo afecta 0
  // filas; además el `findMany` de arriba ya filtra por `deletedAt: null`.
  private operacionesDeBorradoDefinitivo(businessId: string, now: Date): Prisma.PrismaPromise<unknown>[] {
    const p = this.prisma;
    const delNegocio = { where: { businessId } };

    return [
      // 1. La marca de borrado, primero: si algo de lo que sigue falla, la
      //    transacción vuelve atrás y el negocio no queda a medio borrar.
      p.business.update({ where: { id: businessId }, data: { deletedAt: now } }),

      // 2. Soltar los punteros a personas desde lo que SE CONSERVA. El pedido
      //    se queda; deja de estar atado a la ficha del cliente y pasa a
      //    valerse por su propio snapshot, igual que una venta anónima de
      //    mostrador (`customerId` null ya significa eso).
      p.order.updateMany({ ...delNegocio, data: { customerId: null } }),
      // La dirección guardada se va, pero el envío ya está copiado en texto
      // plano en las columnas shipping* de la misma fila: el panel y el
      // comprobante siguen mostrando a dónde se mandó.
      p.onlineOrderDetails.updateMany({ where: { order: { businessId } }, data: { shippingAddressId: null } }),
      // Qué cajero confirmó la transferencia deja de importar cuando ya no
      // hay cajeros; el pago (monto, medio, fecha) queda intacto.
      p.payment.updateMany({ ...delNegocio, data: { verifiedBy: null } }),
      p.creditNote.updateMany({ ...delNegocio, data: { customerId: null } }),
      p.cancellationRequest.updateMany({ ...delNegocio, data: { customerId: null } }),
      p.discountRedemption.updateMany({ ...delNegocio, data: { customerId: null } }),
      p.stockMovement.updateMany({ ...delNegocio, data: { createdBy: null } }),
      // Un descuento personal (premio de un juego) deja de ser de nadie.
      p.discount.updateMany({ ...delNegocio, data: { customerId: null } }),
      p.gameSession.updateMany({ ...delNegocio, data: { customerId: null } }),

      // 3. Lo que es rastro de la persona y no respalda ninguna factura.
      //    `messages` y `email_verification_tokens` caerían solos por cascada,
      //    pero se borran explícitamente para no depender de que nadie le
      //    saque el `onDelete: Cascade` al schema sin darse cuenta.
      p.message.deleteMany({ where: { conversation: { businessId } } }),
      p.conversation.deleteMany(delNegocio),
      p.review.deleteMany(delNegocio),
      p.emailLog.deleteMany(delNegocio),
      p.auditLog.deleteMany(delNegocio),
      p.notification.deleteMany(delNegocio),
      p.orbiConversation.deleteMany(delNegocio),
      // Lo que Orbi guardó además de la conversación (Orbi fase 1, spec §3.11):
      // las acciones propuestas (guardan los argumentos, con nombres y montos
      // de la tienda) y las métricas de cada turno. La baja solo pone
      // `deletedAt`, así que el `onDelete: Cascade` del schema no corre nunca.
      p.orbiPendingAction.deleteMany(delNegocio),
      p.orbiTurn.deleteMany(delNegocio),
      // Medición y cupos de Orbi (spec 2026-10-03): los cupos y ajustes mensuales
      // de cada miembro y el registro de quién leyó qué conversación. Las dos
      // primeras tienen FK con cascade, pero la baja no borra la fila del negocio;
      // orbi_conversation_access ni siquiera tiene FK.
      p.orbiCupoAjuste.deleteMany(delNegocio),
      p.orbiCupoMiembro.deleteMany(delNegocio),
      p.orbiConversationAccess.deleteMany(delNegocio),
      // usage_events se conserva (es el gasto de la plataforma), pero sin a quién
      // ni de qué conversación (spec 2026-10-03, D12). Solo se tocan los metadata
      // que son objeto: track() guarda JSON null cuando el evento no trae metadata,
      // y `jsonb 'null' - 'x'` falla ("cannot delete from scalar") y tiraría abajo
      // la transacción entera.
      p.$executeRaw`UPDATE usage_events SET metadata = metadata - 'memberId' - 'conversationId' - 'turnId' WHERE business_id = ${businessId} AND jsonb_typeof(metadata) = 'object'`,
      // daily_quota no tiene businessId ni relación: la clave es
      // `<prefijo>:<negocio>` (orbi-panel:, ai-assist:, image-studio:). Los
      // ids son uuid, así que el sufijo `:<id>` no puede confundirse con otro.
      p.dailyQuota.deleteMany({ where: { key: { endsWith: `:${businessId}` } } }),
      p.refreshToken.deleteMany(delNegocio),
      p.passwordResetToken.deleteMany(delNegocio),
      p.emailVerificationToken.deleteMany({ where: { member: { businessId } } }),
      p.mpCredentials.deleteMany(delNegocio),
      p.googleAdsConnection.deleteMany(delNegocio),

      // 4. Y recién ahora las personas: ya no queda nada que las referencie.
      p.address.deleteMany({ where: { customer: { businessId } } }),
      p.customer.deleteMany(delNegocio),
      p.member.deleteMany(delNegocio),
    ];
  }

  // Limpieza de altas pendientes vencidas: si nunca se confirmó el pago (el
  // usuario abandonó en MP y nunca volvió, y el webhook tampoco llegó nunca),
  // el PendingSignup queda huérfano. A diferencia del viejo barrido de
  // negocios draft, esto es de bajo riesgo: la tabla no tiene ninguna relación
  // ni cascada, borrar una fila vieja no afecta nada más.
  // Ya NO es @Cron — mismo motivo que reconcileOverdueSubscriptions() arriba.
  //
  // ANTES de borrar, rescata las que SÍ se pagaron: el 24/09 una clienta pagó
  // ($5.500, aprobado) y no volvió a la pantalla de retorno; el webhook tampoco
  // llegó, y este barrido le borró el alta a las 48 h sin mirar si MP había
  // cobrado. Quedó con la plata cobrada, sin cuenta y sin los datos del wizard.
  // Ahora: toda alta con más de 15 min se reintenta confirmar (si MP tiene un
  // pago aprobado se crea la cuenta; si no, no pasa nada) y solo se borran las
  // vencidas que MP no cobró. Lo que no se pudo verificar o confirmar se
  // CONSERVA y se avisa, para que un cobro nunca se pierda en silencio.
  async cleanupExpiredPendingSignups() {
    const hours = Number(this.config.get<string>('PENDING_SIGNUP_TTL_HOURS') ?? 48);
    const cutoff = new Date();
    cutoff.setHours(cutoff.getHours() - hours);

    const conservar = await this.rescatarAltasPagadas();

    const { count } = await this.prisma.pendingSignup.deleteMany({
      where: {
        createdAt: { lt: cutoff },
        ...(conservar.length > 0 ? { preapprovalId: { notIn: conservar } } : {}),
      },
    });
    if (count > 0) this.logger.log(`Altas pendientes vencidas borradas: ${count}`);
  }

  // Devuelve las refs que NO hay que borrar todavía (no se pudo verificar el
  // pago o no se pudo crear la cuenta). Las gratis (FREE-) no se tocan: no hay
  // pago que rescatar y las sigue limpiando el TTL.
  private async rescatarAltasPagadas(): Promise<string[]> {
    if (!this.mpConfigured) return [];

    const hace15min = new Date(Date.now() - 15 * 60 * 1000);
    const pendientes = await this.prisma.pendingSignup.findMany({
      where: { createdAt: { lt: hace15min }, preapprovalId: { startsWith: PENDING_REF_PREFIX } },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });

    const conservar: string[] = [];
    const rescatadas: AltaAvisada[] = [];
    const problemas: AltaAvisada[] = [];

    for (const p of pendientes) {
      const email = (p.payload as { account?: { email?: string } } | null)?.account?.email ?? '(sin mail)';
      try {
        const r = await this.confirmAndCreate(p.preapprovalId);
        if (r.activated) {
          rescatadas.push({ ref: p.preapprovalId, email, detalle: `cuenta creada (${'subdomain' in r ? r.subdomain : '?'})` });
        } else if (r.status === 'search_failed') {
          // MP no respondió: no sabemos si pagó. Se conserva y se reintenta mañana.
          conservar.push(p.preapprovalId);
        } else if (r.status === 'monto_no_coincide') {
          conservar.push(p.preapprovalId);
          problemas.push({ ref: p.preapprovalId, email, detalle: 'hay un pago aprobado pero el monto no coincide: revisar a mano' });
        }
        // Cualquier otro estado (rejected, pending, unknown...) = no pagó: sigue el TTL.
      } catch (err) {
        conservar.push(p.preapprovalId);
        problemas.push({ ref: p.preapprovalId, email, detalle: `falló al crear la cuenta: ${describeError(err)}` });
      }
    }

    if (rescatadas.length > 0 || problemas.length > 0) {
      await this.avisarAltasPagadasSinCuenta(rescatadas, problemas);
    }
    return conservar;
  }

  // Aviso interno (no al cliente): un pago aprobado que quedó sin cuenta es
  // plata cobrada, y hasta ahora nos enterábamos solo si la persona escribía.
  // Va por log en nivel error (para poder alertar desde Cloud Logging) y por
  // mail a ALERTAS_PLATAFORMA_EMAIL. El mail es best-effort: si falla, el log
  // ya quedó.
  private async avisarAltasPagadasSinCuenta(rescatadas: AltaAvisada[], problemas: AltaAvisada[]) {
    const linea = (a: AltaAvisada) => `${a.email} — ${a.ref} — ${a.detalle}`;
    if (rescatadas.length > 0) {
      this.logger.error(`Altas pagadas que no se habían confirmado (se creó la cuenta ahora): ${rescatadas.map(linea).join(' | ')}`);
    }
    if (problemas.length > 0) {
      this.logger.error(`ALTAS PAGADAS SIN CUENTA que no se pudieron resolver solas: ${problemas.map(linea).join(' | ')}`);
    }

    const escapar = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const bloque = (titulo: string, items: AltaAvisada[]) =>
      items.length === 0
        ? ''
        : `<p><strong>${titulo}</strong></p><ul>${items.map((a) => `<li>${escapar(linea(a))}</li>`).join('')}</ul>`;
    await this.avisarInterno(
      problemas.length > 0 ? 'Alta pagada sin cuenta: requiere revisión' : 'Alta pagada recuperada por el barrido nocturno',
      bloque('Requieren revisión a mano (el pago está aprobado y la cuenta no se pudo crear)', problemas) +
        bloque('Recuperadas solas (el pago estaba aprobado y no se había confirmado)', rescatadas) +
        '<p>Si se repite seguido, revisar que el webhook de Mercado Pago esté llegando.</p>',
      undefined,
      // Las recuperadas ya salieron como un negocio nuevo.
      problemas.length > 0 ? problemas.map((p) => p.ref).join() : null,
    );
  }

  // Mail interno a quien atiende la plataforma (ALERTAS_PLATAFORMA_EMAIL,
  // default contacto@orbita-corp.com). Best-effort: si el mail falla, el log de
  // error que se escribió antes de llamar acá ya dejó el rastro.
  // `negocioId`: de cuál habla, si es de uno solo (la notificación abre su
  // ficha). `caso`: qué lo identifica, para no repetirlo; null si no va al
  // teléfono.
  private async avisarInterno(asunto: string, cuerpoHtml: string, negocioId?: string, caso: string | null = cuerpoHtml) {
    const to = this.config.get<string>('ALERTAS_PLATAFORMA_EMAIL') ?? 'contacto@orbita-corp.com';
    try {
      await this.mail.sendCustomEmail(to, asunto, cuerpoHtml);
    } catch (err) {
      this.logger.warn(`No se pudo mandar el aviso interno "${asunto}": ${describeError(err)}`);
    }
    if (caso === null) return;
    // Y al teléfono de los socios, con el asunto solo: el detalle (correos, ids)
    // queda en el mail. El barrido nocturno repite el mismo aviso hasta que
    // alguien lo resuelve: el mail sale cada noche; el teléfono, una vez por semana.
    await this.equipo?.avisar(() => ({
      evento: 'cobro_para_revisar',
      titulo: 'Cobro para revisar',
      cuerpo: `${asunto}. El detalle está en el correo de alertas.`,
      negocioId,
      asunto: `cobro:${createHash('sha256').update(asunto + caso).digest('hex').slice(0, 40)}`,
      esperaMs: UNA_SEMANA_MS,
    }));
  }

  // Al teléfono de los socios, sobre un negocio. Los de prueba y las demos no
  // cuentan, igual que en las métricas. Nunca tira: lo que lo dispara (un cobro,
  // una baja) ya pasó.
  private async avisarDelNegocio(businessId: string, armar: (negocio: NegocioDelAviso) => AvisoAlEquipo | Promise<AvisoAlEquipo>): Promise<void> {
    await this.equipo?.avisar(async () => {
      const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { id: true, name: true, isTest: true, isDemo: true } });
      return negocio && !negocio.isTest && !negocio.isDemo ? armar(negocio) : null;
    });
  }

  // Si ese teléfono es de un comercio al que le escribió la captación
  // (marketing/captacion). Se comparan los últimos diez dígitos, que son el
  // código de área y el número con o sin el 54 y el 9 adelante. Si no se puede
  // saber, no.
  private async vinoDeLaCaptacion(telefono: string | null | undefined): Promise<boolean> {
    const numero = (telefono ?? '').replace(/\D/g, '').slice(-10);
    if (numero.length < 10) return false;
    try {
      return !!(await this.prisma.marketingLead.findFirst({ where: { waId: { endsWith: numero }, envioAt: { not: null } }, select: { id: true } }));
    } catch (e) {
      this.logger.warn(`No se pudo ver si un alta vino de la captación: ${describeError(e)}`);
      return false;
    }
  }

  // ── Lectura ──────────────────────────────────────────────────────────────

  async getForBusiness(businessId: string) {
    await this.rescatarAlAbrirElPanel(businessId);
    const sub = await this.prisma.subscription.findUnique({ where: { businessId } });
    if (!sub) throw new NotFoundException('Este negocio no tiene una suscripción');
    let frozen: { amount: number; chargesLeft: number; amountBase?: number; amountAdvanced?: number } | null = null;
    if (sub.frozenAmount && sub.frozenChargesLeft > 0) {
      const tabla = (this.prisma as { priceCampaign?: PrismaService['priceCampaign'] }).priceCampaign;
      const campania =
        sub.campaignId && tabla
          ? await tabla.findUnique({
              where: { id: sub.campaignId },
              select: { priceBase: true, priceAdvanced: true },
            })
          : null;
      const elegido = sub.nextPlan ?? sub.plan;
      const planObjetivo: PlanKey = esPlanKey(elegido) ? elegido : 'mensual';
      const amount = campania
        ? Number(incluyeAvanzado(planObjetivo) ? campania.priceAdvanced : campania.priceBase)
        : Number(sub.frozenAmount);
      frozen = {
        amount,
        chargesLeft: sub.frozenChargesLeft,
        ...(campania ? { amountBase: Number(campania.priceBase), amountAdvanced: Number(campania.priceAdvanced) } : {}),
      };
    }
    return {
      id: sub.id,
      origin: sub.origin,
      status: sub.status,
      plan: sub.plan,
      nextPlan: sub.nextPlan,
      // false mientras se cursa el beneficio de bienvenida (o el período
      // anterior a un cambio de plan): el panel usa esto para saber si tiene
      // que ofrecer "activá tu plan" en vez de mostrarlo como ya facturando.
      planActive: sub.planActive,
      amount: Number(sub.amount),
      currency: sub.currency,
      currentPeriodStart: sub.currentPeriodStart,
      currentPeriodEnd: sub.currentPeriodEnd,
      gracePeriodDays: sub.gracePeriodDays,
      grantReason: sub.grantReason,
      // Precio congelado de una campaña: cuánto paga por mes y cuántos cobros
      // a ese precio le quedan. null si no tiene (o ya los usó todos).
      frozen,
      // Solo en un negocio de Turnos: su plan, su grupo de rubros, lo que sale cada plan por mes (ver turnosDe), el plan
      // que rige hoy (la prueba es Centro) y lo que usa contra lo que incluye cada plan (limites-turnos.ts).
      turnos: await this.turnosDelPanel(sub),
    };
  }

  async getPayments(businessId: string, page = 1, limit = 20) {
    const sub = await this.prisma.subscription.findUnique({ where: { businessId } });
    if (!sub) throw new NotFoundException('Este negocio no tiene una suscripción');

    const [items, total] = await Promise.all([
      this.prisma.subscriptionPayment.findMany({
        where: { subscriptionId: sub.id },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.subscriptionPayment.count({ where: { subscriptionId: sub.id } }),
    ]);

    return {
      data: items.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        status: p.status,
        periodStart: p.periodStart,
        periodEnd: p.periodEnd,
        paidAt: p.paidAt,
        failedReason: p.failedReason,
        // Sumado 10/09 (hallazgo MEDIA "comprobante-fijo"): el comprobante del
        // wizard de onboarding necesita un N° de operación real de MP en vez
        // de uno inventado — antes este campo no salía del service.
        mpPaymentId: p.mpPaymentId,
      })),
      total,
      page,
      limit,
    };
  }
}
