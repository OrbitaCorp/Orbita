import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EmailSendStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { describeError } from '../../common/utils/describe-error.util';
import { SELECT_DIRECCION_DE_LA_TIENDA, linksDeLaTienda } from '../../common/utils/links-de-la-tienda';
import { elegirNumeroDelDueno } from '../../marketing/whatsapp-ventas/numero-del-dueno';
import { WhatsappVentasService } from '../../marketing/whatsapp-ventas/whatsapp-ventas.service';
import { RUBRO_TRASLADOS } from '../../onboarding/modulos-alta';
import { SubscriptionsService } from '../../subscriptions/subscriptions.service';
import { ACCION_LOG_SEGUIMIENTO as ACCION_LOG, MENSAJES_SEGUIMIENTO, mensajeSeguimiento, plantillaSeguimiento } from '../../whatsapp/plantillas-seguimiento';
import { WhatsappService } from '../../whatsapp/whatsapp.service';
import { vendeProductos } from '../cartera';
import { moduloDe } from '../modulos-negocio';
import { ETAPAS, etapaDe, type Etapa } from './etapas';
import { ETAPAS_EN_EL_PANEL, nombreDePila } from './plantillas';
import { SeguimientoDto } from './seguimiento.dto';

const DIA_MS = 24 * 60 * 60 * 1000;
// Un seguimiento por la misma etapa en este tiempo deja a la tienda "al día":
// no vuelve a aparecer como pendiente hasta que cambie de etapa o pase el plazo.
const DIAS_AL_DIA = 30;

type NegocioConDatos = Awaited<ReturnType<SeguimientoService['negocios']>>[number];
/** Un seguimiento que ya salió: los de WhatsApp y los correos de antes del 30/12/2026, que siguen contando. */
type Enviado = { businessId: string; etapa: string | null; canal: 'whatsapp' | 'correo'; estado: string | null; respuesta: string | null; fecha: Date };

const fechaLarga = (d: Date) => d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' });

// Superadmin → Seguimiento: en qué etapa está cada negocio, a quién le falta un
// mensaje y el mensaje en sí. Sale del WhatsApp de Órbita al celular del dueño,
// con la plantilla de Meta de esa etapa, uno por uno y a mano: no hay envío
// automático. Cada envío queda en platform_admin_logs (quién, a qué negocio y por
// qué etapa) y en la bandeja de WhatsApp, que también dice si le llegó.
@Injectable()
export class SeguimientoService {
  private readonly logger = new Logger(SeguimientoService.name);
  /** Ya están todas pedidas a Meta: el cron no lo vuelve a mirar hasta que arranque otra versión. */
  private pedidas = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsappService,
    private readonly suscripciones: SubscriptionsService,
    private readonly ventas: WhatsappVentasService,
  ) {}

  etapas() {
    return ETAPAS.map((etapa) => ({ etapa, ...ETAPAS_EN_EL_PANEL[etapa] }));
  }

  /** Cron de 5 minutos: le pide a Meta las que falten, así están aprobadas cuando alguien quiera mandar una. */
  async prepararPlantillas(): Promise<number> {
    if (this.pedidas) return 0;
    const empresa = await this.ventas.negocioId();
    if (!empresa) return 0;
    let nuevas = 0;
    let falla: unknown = null;
    for (const etapa of ETAPAS) {
      if (await this.whatsapp.estadoPlantilla(empresa, MENSAJES_SEGUIMIENTO[etapa].plantilla)) continue;
      try {
        await this.whatsapp.asegurarPlantilla(empresa, plantillaSeguimiento(etapa, SeguimientoService.web()));
        nuevas++;
      } catch (e) {
        // Que una no salga no frena a las otras: esa se vuelve a pedir en la próxima corrida.
        falla ??= e;
      }
    }
    if (falla) throw falla;
    this.pedidas = true;
    return nuevas;
  }

  async listar() {
    const ahora = new Date();
    const negocios = await this.negocios();
    const ids = negocios.map((n) => n.id);
    const [numeros, enviados] = await Promise.all([this.numeros(negocios), this.enviados(ids)]);
    const porNegocio = new Map<string, Enviado[]>();
    for (const e of enviados) porNegocio.set(e.businessId, [...(porNegocio.get(e.businessId) ?? []), e]);

    const filas = negocios.map((n) => {
      const etapa = this.etapa(n, ahora);
      const suyos = porNegocio.get(n.id) ?? [];
      const ultimo = suyos[0] ?? null;
      const dueno = n.members[0] ?? null;
      const { cargados, pedidos } = this.avance(n);
      const whatsapp = numeros.get(n.id) ?? null;
      return {
        id: n.id,
        name: n.name,
        subdomain: n.subdomain,
        modulo: moduloDe(n.reservasConfig),
        esTraslados: n.industry === RUBRO_TRASLADOS,
        etapa,
        pendiente: !!whatsapp && !suyos.some((e) => this.alDia(e, etapa, ahora)),
        createdAt: n.createdAt.toISOString(),
        publicada: n.isActive,
        cargados,
        pedidos,
        whatsapp,
        owner: dueno ? { name: dueno.name, email: dueno.email, lastAccessAt: dueno.lastAccessAt?.toISOString() ?? null } : null,
        ultimoSeguimiento: ultimo
          ? { etapa: ultimo.etapa, canal: ultimo.canal, estado: ultimo.estado, respuesta: ultimo.respuesta, fecha: ultimo.fecha.toISOString(), cantidad: suyos.length }
          : null,
      };
    });
    // Primero lo pendiente, y adentro en el orden de las etapas (lo urgente arriba).
    const orden = (e: Etapa) => ETAPAS.indexOf(e);
    return filas.sort((a, b) => Number(b.pendiente) - Number(a.pendiente) || orden(a.etapa) - orden(b.etapa) || b.createdAt.localeCompare(a.createdAt));
  }

  /** Cómo le llegaría: a qué número, el texto, qué hace cada botón y, si no se puede mandar, por qué. */
  async mensaje(dto: SeguimientoDto) {
    const { empresa, numero, estado, m, impedimento } = await this.preparar(dto);
    return { numero, texto: m.texto, botones: m.botones, estado: empresa ? estado : null, impedimento };
  }

  async enviar(adminId: string, dto: SeguimientoDto) {
    const { empresa, numero, m, impedimento } = await this.preparar(dto);
    if (impedimento || !empresa || !numero) throw new BadRequestException(impedimento ?? 'No se puede mandar');
    // Dos clics, o dos personas a la vez: el segundo no sale.
    const reciente = (await this.enviados([dto.businessId])).find((e) => e.etapa === dto.etapa && e.estado !== 'failed' && Date.now() - e.fecha.getTime() < DIA_MS);
    if (reciente) throw new ConflictException('Ya se le mandó este mensaje en las últimas 24 horas');

    const externalId = await this.whatsapp.enviarPlantilla(empresa, numero, m.plantilla, m.componentes);
    // El registro nunca rompe un envío que ya salió.
    await this.prisma.platformAdminLog
      .create({ data: { adminId, action: ACCION_LOG, targetType: 'business', targetId: dto.businessId, details: { etapa: dto.etapa, externalId } } })
      .catch((e) => this.logger.warn(`No se pudo registrar el seguimiento a ${dto.businessId}: ${describeError(e)}`));
    return { ok: true as const, numero };
  }

  // ── Datos ─────────────────────────────────────────────────────────────────

  private static web(): string {
    return (process.env.FRONTEND_URL ?? 'https://orbita.site').replace(/\/+$/, '');
  }

  private async preparar(dto: SeguimientoDto) {
    const [negocio] = await this.negocios({ id: dto.businessId });
    if (!negocio) throw new NotFoundException('Negocio no encontrado');
    const [empresa, numeros, pago] = await Promise.all([
      this.ventas.negocioId(),
      this.numeros([negocio]),
      MENSAJES_SEGUIMIENTO[dto.etapa].pagar ? this.suscripciones.comoPagar(negocio.id) : null,
    ]);
    const numero = numeros.get(negocio.id) ?? null;
    const m = mensajeSeguimiento(dto.etapa, {
      businessId: negocio.id,
      // Sin nombre del dueño, el saludo va al negocio ("Hola Kiosco Sol").
      nombre: nombreDePila(negocio.members[0]?.name) || negocio.name,
      negocio: negocio.name,
      direccion: linksDeLaTienda(negocio).portada,
      vence: negocio.subscription ? fechaLarga(negocio.subscription.currentPeriodEnd) : 'fin de mes',
      link: pago?.link,
      esTienda: vendeProductos(moduloDe(negocio.reservasConfig)),
      conOrbi: negocio.addons.length > 0,
    });
    const estado = empresa ? ((await this.whatsapp.estadoPlantilla(empresa, m.plantilla))?.estado ?? null) : null;

    const impedimento = await (async (): Promise<string | null> => {
      if (!empresa || !(await this.ventas.duenosPorEsteNumero(empresa))) {
        return 'El WhatsApp de Órbita no está atendiendo a los dueños. Prendé «Manejar la tienda por WhatsApp» en Marketing → WhatsApp.';
      }
      if (!numero) return 'Este negocio no tiene cargado un WhatsApp al que escribirle.';
      if (MENSAJES_SEGUIMIENTO[dto.etapa].pagar) {
        if (!pago) return 'Este negocio no tiene una suscripción para pagar.';
        const vencido = pago.vence.getTime() <= Date.now();
        // Tiene el plan al día y lo suspendió el equipo desde el superadmin: el mensaje le diría que debe.
        if (pago.pausada && !vencido) return `Tiene el plan al día hasta el ${fechaLarga(pago.vence)} y está suspendido desde el superadmin: no hay nada para cobrarle.`;
        if (negocio.subscription?.mpPreapprovalId && pago.alDia) return 'Se le cobra solo con débito automático: no tiene que pagar nada a mano.';
        if (dto.etapa === 'pago_pendiente' && pago.alDia) return 'Este negocio tiene el plan al día: no hay nada para cobrarle.';
        if (dto.etapa === 'por_vencer' && vencido) return 'El plan ya venció. Mandale el de «Pago pendiente».';
      }
      if (estado === 'REJECTED') return 'Meta rechazó este mensaje: hay que cambiarle el texto.';
      if (estado === 'PAUSED' || estado === 'DISABLED') return 'Meta frenó este mensaje porque varias personas lo marcaron como no deseado.';
      if (estado !== 'APPROVED') return 'Meta todavía está revisando este mensaje. Cuando lo apruebe, se puede mandar.';
      return null;
    })();
    return { empresa, numero, estado, m, impedimento };
  }

  /** ¿Ese envío deja al negocio al día en esta etapa? Uno que no llegó no cuenta. */
  private alDia(e: Enviado, etapa: Etapa, ahora: Date): boolean {
    return e.etapa === etapa && e.estado !== 'failed' && ahora.getTime() - e.fecha.getTime() < DIAS_AL_DIA * DIA_MS;
  }

  /** Lo que ya se les mandó, lo último primero. */
  private async enviados(ids: string[]): Promise<Enviado[]> {
    const [porWhatsapp, correos] = await Promise.all([
      this.prisma.platformAdminLog.findMany({
        where: { action: ACCION_LOG, targetType: 'business', targetId: { in: ids } },
        select: { targetId: true, details: true, createdAt: true },
      }),
      this.prisma.platformOutboundMail.findMany({
        where: { businessId: { in: ids }, followUpStage: { not: null }, status: { not: EmailSendStatus.FAILED } },
        select: { businessId: true, followUpStage: true, createdAt: true },
      }),
    ]);
    const detalle = (d: unknown) => (d ?? {}) as { etapa?: string; externalId?: string; respuesta?: string };
    const externos = porWhatsapp.map((l) => detalle(l.details).externalId).filter((x): x is string => !!x);
    const estados = new Map(
      (externos.length ? await this.prisma.whatsappPlantillaEnviada.findMany({ where: { externalId: { in: externos } }, select: { externalId: true, estado: true } }) : []).map((p) => [p.externalId, p.estado]),
    );
    return [
      ...porWhatsapp.map((l): Enviado => {
        const { etapa, externalId, respuesta } = detalle(l.details);
        return { businessId: l.targetId, etapa: etapa ?? null, canal: 'whatsapp', estado: estados.get(externalId ?? '') ?? null, respuesta: respuesta ?? null, fecha: l.createdAt };
      }),
      ...correos.map((c): Enviado => ({ businessId: c.businessId!, etapa: c.followUpStage, canal: 'correo', estado: null, respuesta: null, fecha: c.createdAt })),
    ].sort((a, b) => b.fecha.getTime() - a.fecha.getTime());
  }

  /** A qué celular se le escribe a cada dueño: el suyo primero y, si no hay, el de atención (numero-del-dueno.ts). */
  private async numeros(negocios: NegocioConDatos[]): Promise<Map<string, string>> {
    const ids = negocios.map((n) => n.id);
    const empresa = await this.ventas.negocioId();
    const [altas, vinculados, conexiones] = await Promise.all([
      // Las altas son conversaciones con la empresa: `businessId` es el de Órbita y `tiendaId`, el negocio que se creó.
      empresa ? this.prisma.altaWhatsapp.findMany({ where: { businessId: empresa, tiendaId: { in: ids }, estado: 'CREADA' }, orderBy: { creadaAt: 'desc' }, select: { tiendaId: true, waId: true } }) : [],
      this.prisma.whatsappOwnerNumber.findMany({ where: { businessId: { in: ids } }, orderBy: [{ lastInboundAt: { sort: 'desc', nulls: 'last' } }], select: { businessId: true, waId: true } }),
      this.prisma.whatsappConnection.findMany({ where: { status: 'ACTIVE' }, select: { displayPhone: true } }),
    ]);
    const conectados = conexiones.map((c) => c.displayPhone ?? '');
    const r = new Map<string, string>();
    for (const n of negocios) {
      const numero = elegirNumeroDelDueno({
        deAtencion: n.businessConfig?.whatsapp,
        deAlta: altas.find((a) => a.tiendaId === n.id)?.waId,
        vinculados: vinculados.filter((v) => v.businessId === n.id).map((v) => v.waId),
        conectados,
        primero: 'suyo',
      });
      if (numero) r.set(n.id, numero);
    }
    return r;
  }

  private negocios(where: { id?: string } = {}) {
    return this.prisma.business.findMany({
      // La demo pública y los negocios de prueba no son clientes; un borrado definitivo, tampoco.
      where: { ...where, isDemo: false, isTest: false, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, name: true, industry: true, createdAt: true, isActive: true, isPaused: true, cancelledAt: true,
        ...SELECT_DIRECCION_DE_LA_TIENDA,
        subscription: { select: { status: true, currentPeriodEnd: true, mpPreapprovalId: true, _count: { select: { payments: { where: { status: 'APPROVED' } } } } } },
        members: { where: { role: { name: 'owner' } }, select: { name: true, email: true, lastAccessAt: true }, orderBy: { createdAt: 'asc' }, take: 1 },
        businessConfig: { select: { whatsapp: true } },
        reservasConfig: { select: { modulo: true } },
        contactTapsDaily: { select: { taps: true } },
        addons: { where: { type: 'ADVANCED', isActive: true, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }, select: { id: true }, take: 1 },
        _count: { select: { products: { where: { deletedAt: null } }, orders: { where: { deletedAt: null } }, reservasRecursos: { where: { eliminadoEn: null } }, reservas: true } },
      },
    });
  }

  /**
   * Lo que cargó y lo que le entró: productos y pedidos en una tienda; agendas o espacios y reservas en los otros módulos. Traslados no
   * vende online: carga destinos y le entran consultas (los toques en Llamar y WhatsApp de su página).
   */
  private avance(n: NegocioConDatos): { cargados: number; pedidos: number } {
    if (n.industry === RUBRO_TRASLADOS) return { cargados: n._count.products, pedidos: n.contactTapsDaily.reduce((t, d) => t + d.taps, 0) };
    return vendeProductos(moduloDe(n.reservasConfig))
      ? { cargados: n._count.products, pedidos: n._count.orders }
      : { cargados: n._count.reservasRecursos, pedidos: n._count.reservas };
  }

  private etapa(n: NegocioConDatos, ahora: Date): Etapa {
    const { cargados, pedidos } = this.avance(n);
    return etapaDe(
      {
        creadoEl: n.createdAt,
        publicada: n.isActive,
        pausada: n.isPaused,
        dadaDeBaja: !!n.cancelledAt,
        productos: cargados,
        pedidos,
        ultimoAccesoDueno: n.members[0]?.lastAccessAt ?? null,
        suscripcion: n.subscription
          ? { status: n.subscription.status, currentPeriodEnd: n.subscription.currentPeriodEnd, renuevaSolo: !!n.subscription.mpPreapprovalId, nuncaPago: n.subscription._count.payments === 0 }
          : null,
      },
      ahora,
    );
  }
}
