import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { describeError } from '../../common/utils/describe-error.util';
import { diaYHoraArgentina } from '../../common/utils/hora-argentina';
import { SubscriptionsService } from '../../subscriptions/subscriptions.service';
import { WhatsappService } from '../../whatsapp/whatsapp.service';
import { NOMBRE_PAGAR_PLAN, NOMBRE_PRUEBA_VENCIDA, mensajePagarPlan, plantillaPagarPlan } from '../../whatsapp/plantillas';
import { fechaCorta } from './alta/textos';
import { numeroDelDueno } from './numero-del-dueno';
import { WhatsappVentasService } from './whatsapp-ventas.service';

const JOB = 'aviso-pago';
/** Si Meta falla se reintenta en la próxima corrida, hasta tres veces: el correo sale igual por su lado. */
const MAX_INTENTOS = 3;
const SEMANA_MS = 7 * 86_400_000;

/**
 * El plan se vence y hay que pagarlo a mano: un WhatsApp al dueño, desde el número de Órbita, con el botón "Pagar ahora",
 * que abre su link de pago sin iniciar sesión (pedido de Mateo, 29/12/2026). Uno solo por vencimiento:
 *   - prueba gratis o cortesía, en sus últimas 24 horas;
 *   - suscripción sin débito automático, apenas vence, que es cuando se la puede pagar.
 * Con débito automático no sale nada: se cobra solo. Los correos de vencimiento siguen igual.
 *
 * Reemplaza al del día que termina la prueba (WhatsappVentasService.avisarPruebasVencidas), que era solo para quien creó su
 * tienda por WhatsApp y sigue saliendo mientras Meta no apruebe esta plantilla.
 */
@Injectable()
export class AvisoPagoWhatsappService {
  private readonly logger = new Logger(AvisoPagoWhatsappService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsappService,
    private readonly suscripciones: SubscriptionsService,
    private readonly ventas: WhatsappVentasService,
  ) {}

  private static web(): string {
    return (process.env.FRONTEND_URL ?? 'https://orbita.site').replace(/\/+$/, '');
  }

  /** Cron de 5 minutos. Pide la plantilla a Meta si no se pidió y, de 9 a 21 h, avisa a los que toca. */
  async avisar(ahora = new Date()): Promise<{ enviados: number; plantilla: string | null }> {
    const empresa = await this.ventas.negocioId();
    // Si el dueño contesta "¿cuánto es?" le tiene que responder Orbi: sin eso, no se escribe.
    if (!empresa || !(await this.ventas.duenosPorEsteNumero(empresa))) return { enviados: 0, plantilla: null };
    const plantilla = (await this.whatsapp.estadoPlantilla(empresa, NOMBRE_PAGAR_PLAN)) ?? (await this.whatsapp.asegurarPlantilla(empresa, plantillaPagarPlan(AvisoPagoWhatsappService.web())));
    const r = { enviados: 0, plantilla: plantilla.estado };
    const { hhmm } = diaYHoraArgentina(ahora);
    if (plantilla.estado !== 'APPROVED' || hhmm < '09:00' || hhmm >= '21:00') return r;

    for (const { businessId, vence, whatsapp } of await this.suscripciones.porPagarAMano(ahora)) {
      if (businessId === empresa) continue;
      try {
        if (await this.avisarA(empresa, businessId, vence, whatsapp, ahora)) r.enviados++;
      } catch (e) {
        this.logger.warn(`Aviso de pago de ${businessId}: no salió — ${describeError(e)}`);
      }
    }
    return r;
  }

  private async avisarA(empresa: string, businessId: string, vence: Date, deAtencion: string | null, ahora: Date): Promise<boolean> {
    const clave = `${businessId}:${vence.toISOString()}`;
    const intentos = await this.prisma.cronRun.findMany({ where: { job: JOB, runKey: { startsWith: `${clave}:` } }, select: { ok: true } });
    // Solo se reintenta lo que falló seguro. Uno a medias pudo haber salido: no se arriesga un segundo mensaje.
    if (intentos.length >= MAX_INTENTOS || intentos.some((i) => i.ok !== false)) return false;

    const alta = await this.prisma.altaWhatsapp.findFirst({
      where: { businessId: empresa, tiendaId: businessId, estado: 'CREADA' },
      orderBy: { creadaAt: 'desc' },
      select: { waId: true },
    });
    // Es sobre su plan: primero su celular y recién después el de atención, que lo puede leer un empleado.
    const numero = await numeroDelDueno(this.prisma, businessId, { deAtencion, deAlta: alta?.waId, primero: 'suyo' });
    if (!numero) return false;
    // El aviso anterior, por si le llegó justo antes de que Meta aprobara este.
    const yaAvisado = await this.prisma.whatsappPlantillaEnviada.findFirst({
      where: { businessId: empresa, waId: numero, plantilla: NOMBRE_PRUEBA_VENCIDA, estado: { not: 'failed' }, createdAt: { gte: new Date(ahora.getTime() - SEMANA_MS) } },
      select: { id: true },
    });
    if (yaAvisado) return false;

    // Quizás acaba de pagar y la confirmación de Mercado Pago no llegó: se pregunta antes de escribirle.
    await this.suscripciones.rescatarActivacionesPendientes(businessId);
    const p = await this.suscripciones.comoPagar(businessId);
    if (!p || p.alDia || p.pausada || p.vence.getTime() !== vence.getTime()) return false;

    // Se toma ANTES de mandarlo: si dos corridas llegan juntas, la segunda no crea la fila y no manda nada.
    const runKey = `${clave}:${intentos.length + 1}`;
    const { count } = await this.prisma.cronRun.createMany({ data: [{ job: JOB, runKey }], skipDuplicates: true });
    if (count === 0) return false;
    const terminar = (ok: boolean, detalle: string | null) =>
      this.prisma.cronRun.update({ where: { job_runKey: { job: JOB, runKey } }, data: { finishedAt: new Date(), ok, detalle } });

    const { componentes } = mensajePagarPlan({ negocio: p.nombre, vence: fechaCorta(p.vence), hasta: fechaCorta(p.hasta), link: p.link });
    try {
      await this.whatsapp.enviarPlantilla(empresa, numero, NOMBRE_PAGAR_PLAN, componentes);
    } catch (e) {
      await terminar(false, describeError(e).slice(0, 500));
      throw e;
    }
    await terminar(true, null);
    return true;
  }
}
