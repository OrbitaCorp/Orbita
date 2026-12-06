import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import type { LlmToolDefinition } from '../../orbi/llm/llm-adapter.interface';
import { fechaArgentina, inicioDeMesArgentina } from '../../common/utils/hora-argentina';
import { describeError } from '../../common/utils/describe-error.util';

// Lo que Orbi puede consultar cuando le escribe un SOCIO al WhatsApp de la empresa: las métricas de Órbita, los datos
// de un negocio (lo mismo que ve el super panel) y las charlas del bot de ventas. Todo es de SOLO LECTURA: no hay
// ninguna herramienta que cambie algo. Los datos de los clientes de cada tienda (nombres, teléfonos, correos) no salen:
// de un negocio se cuentan pedidos y ventas, no quién compró.

const DIA_MS = 86_400_000;
/** Igual que el super panel: los negocios de prueba y las demos no cuentan en las métricas. */
const SOLO_REALES = { isTest: false, isDemo: false, deletedAt: null } satisfies Prisma.BusinessWhereInput;

export type ResultadoDeHerramienta = { ok: true; datos: unknown } | { ok: false; error: string };

export const HERRAMIENTAS_DE_SOCIOS: LlmToolDefinition[] = [
  {
    name: 'resumen_de_orbita',
    description: 'Métricas generales de Órbita hoy: negocios (activos, pausados, sin terminar, nuevos), suscripciones por estado y plan, ingreso mensual, cobros del mes y vencimientos de los próximos 7 días.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'negocios_recientes',
    description: 'Los negocios que se registraron en los últimos días, del más nuevo al más viejo (hasta 20).',
    parameters: { type: 'object', properties: { dias: { type: 'number', description: 'Cuántos días para atrás (1 a 90). Por defecto 7.' } } },
  },
  {
    name: 'buscar_negocio',
    description: 'Busca negocios por nombre o subdominio. Usala antes de datos_de_un_negocio para conseguir su id.',
    parameters: { type: 'object', properties: { texto: { type: 'string', description: 'Parte del nombre o del subdominio.' } }, required: ['texto'] },
  },
  {
    name: 'datos_de_un_negocio',
    description: 'Ficha de un negocio: estado, plan y suscripción, dueño, productos, pedidos y ventas (últimos 30 días y total) y sus últimos pedidos.',
    parameters: { type: 'object', properties: { negocio_id: { type: 'string', description: 'El id que devuelve buscar_negocio.' } }, required: ['negocio_id'] },
  },
  {
    name: 'charlas_del_bot',
    description: 'Lo que pasó en los chats de Órbita con posibles clientes (Instagram y WhatsApp de la empresa): cuántas charlas hubo, cuántas respondió el bot y cuáles están esperando al equipo.',
    parameters: {
      type: 'object',
      properties: {
        dias: { type: 'number', description: 'Cuántos días para atrás (1 a 30). Por defecto 7.' },
        canal: { type: 'string', enum: ['WHATSAPP', 'INSTAGRAM', 'TODOS'], description: 'Por defecto TODOS.' },
      },
    },
  },
];

const numero = (v: unknown) => Number(v ?? 0);
const entre = (v: unknown, min: number, max: number, def: number) => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
};
const estadoDelNegocio = (b: { isActive: boolean; isPaused: boolean }) => (!b.isActive ? 'sin terminar el alta' : b.isPaused ? 'pausado' : 'activo');

export class DatosInternos {
  constructor(
    private readonly prisma: PrismaService,
    /** El negocio de la empresa: el de las charlas del bot de ventas. */
    private readonly negocioDeLaEmpresa: () => Promise<string | null>,
    /** Los números de los socios: sus charlas no son de clientes y no se cuentan. */
    private readonly numerosDeSocios: string[] = [],
  ) {}

  async ejecutar(nombre: string, args: Record<string, unknown>): Promise<ResultadoDeHerramienta> {
    try {
      switch (nombre) {
        case 'resumen_de_orbita':
          return { ok: true, datos: await this.resumen() };
        case 'negocios_recientes':
          return { ok: true, datos: await this.recientes(entre(args.dias, 1, 90, 7)) };
        case 'buscar_negocio': {
          const texto = typeof args.texto === 'string' ? args.texto.trim() : '';
          if (texto.length < 2) return { ok: false, error: 'Pasá al menos 2 letras del nombre o del subdominio.' };
          return { ok: true, datos: await this.buscar(texto.slice(0, 60)) };
        }
        case 'datos_de_un_negocio': {
          const id = typeof args.negocio_id === 'string' ? args.negocio_id.trim() : '';
          if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: 'Ese no es un id de negocio: buscalo primero con buscar_negocio.' };
          const ficha = await this.negocio(id);
          return ficha ? { ok: true, datos: ficha } : { ok: false, error: 'No existe un negocio con ese id.' };
        }
        case 'charlas_del_bot': {
          const canal = args.canal === 'WHATSAPP' || args.canal === 'INSTAGRAM' ? args.canal : null;
          return { ok: true, datos: await this.charlas(entre(args.dias, 1, 30, 7), canal) };
        }
        default:
          return { ok: false, error: `No existe la herramienta ${nombre}.` };
      }
    } catch (e) {
      return { ok: false, error: `No se pudo leer: ${describeError(e).slice(0, 200)}` };
    }
  }

  private async resumen() {
    const ahora = new Date();
    const hace7 = new Date(ahora.getTime() - 7 * DIA_MS);
    const hace30 = new Date(ahora.getTime() - 30 * DIA_MS);
    const en7 = new Date(ahora.getTime() + 7 * DIA_MS);
    const inicioDelMes = inicioDeMesArgentina(ahora);
    const reales = { business: SOLO_REALES };

    const [total, activos, pausados, sinTerminar, nuevos7, nuevos30, porEstado, porOrigen, porPlan, mrr, cobros, fallidos, vencen] = await Promise.all([
      this.prisma.business.count({ where: SOLO_REALES }),
      this.prisma.business.count({ where: { ...SOLO_REALES, isActive: true, isPaused: false } }),
      this.prisma.business.count({ where: { ...SOLO_REALES, isActive: true, isPaused: true } }),
      this.prisma.business.count({ where: { ...SOLO_REALES, isActive: false } }),
      this.prisma.business.count({ where: { ...SOLO_REALES, createdAt: { gte: hace7 } } }),
      this.prisma.business.count({ where: { ...SOLO_REALES, createdAt: { gte: hace30 } } }),
      this.prisma.subscription.groupBy({ by: ['status'], where: reales, _count: { _all: true } }),
      this.prisma.subscription.groupBy({ by: ['origin'], where: { ...reales, status: 'ACTIVE' }, _count: { _all: true } }),
      this.prisma.subscription.groupBy({ by: ['plan'], where: { ...reales, status: 'ACTIVE' }, _count: { _all: true } }),
      this.prisma.subscription.aggregate({ _sum: { amount: true }, where: { ...reales, status: 'ACTIVE', origin: 'PAID' } }),
      this.prisma.subscriptionPayment.aggregate({ _sum: { amount: true }, _count: true, where: { status: 'APPROVED', paidAt: { gte: inicioDelMes }, subscription: reales } }),
      this.prisma.subscriptionPayment.count({ where: { status: 'FAILED', createdAt: { gte: inicioDelMes }, subscription: reales } }),
      this.prisma.subscription.findMany({
        where: { ...reales, status: { in: ['ACTIVE', 'PAST_DUE'] }, currentPeriodEnd: { gte: ahora, lte: en7 } },
        orderBy: { currentPeriodEnd: 'asc' },
        take: 15,
        select: { origin: true, plan: true, amount: true, currentPeriodEnd: true, business: { select: { name: true, subdomain: true } } },
      }),
    ]);
    const mapa = <K extends string>(filas: { _count: { _all: number } }[], clave: K) =>
      Object.fromEntries(filas.map((f) => [String((f as unknown as Record<K, unknown>)[clave]), f._count._all]));

    return {
      fecha: fechaArgentina(ahora),
      negocios: { total, activos, pausados, sinTerminarElAlta: sinTerminar, nuevosUltimos7Dias: nuevos7, nuevosUltimos30Dias: nuevos30 },
      suscripciones: {
        porEstado: mapa(porEstado, 'status'),
        activasPorOrigen: mapa(porOrigen, 'origin'),
        activasPorPlan: mapa(porPlan, 'plan'),
        ingresoMensualDeLasPagas: numero(mrr._sum.amount),
        moneda: 'ARS',
      },
      cobrosDelMes: { aprobados: cobros._count, total: numero(cobros._sum.amount), fallidos },
      vencenEnLosProximos7Dias: vencen.map((s) => ({
        negocio: s.business.name,
        subdominio: s.business.subdomain,
        origen: s.origin === 'COMP' ? 'cortesía' : 'paga',
        plan: s.plan,
        monto: numero(s.amount),
        vence: fechaArgentina(s.currentPeriodEnd),
      })),
      aclaracion: 'No incluye negocios de prueba ni demos. PAID = paga con Mercado Pago; COMP = cortesía.',
    };
  }

  private async recientes(dias: number) {
    const desde = new Date(Date.now() - dias * DIA_MS);
    const filas = await this.prisma.business.findMany({
      where: { ...SOLO_REALES, createdAt: { gte: desde } },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, name: true, subdomain: true, industry: true, isActive: true, isPaused: true, createdAt: true, subscription: { select: { status: true, origin: true, plan: true } } },
    });
    const total = await this.prisma.business.count({ where: { ...SOLO_REALES, createdAt: { gte: desde } } });
    return {
      dias,
      total,
      negocios: filas.map((b) => ({
        id: b.id,
        nombre: b.name,
        subdominio: b.subdomain,
        rubro: b.industry,
        estado: estadoDelNegocio(b),
        alta: fechaArgentina(b.createdAt),
        suscripcion: b.subscription ? `${b.subscription.status} · ${b.subscription.origin === 'COMP' ? 'cortesía' : 'paga'} · ${b.subscription.plan}` : 'sin suscripción',
      })),
    };
  }

  private async buscar(texto: string) {
    const filas = await this.prisma.business.findMany({
      where: { deletedAt: null, OR: [{ name: { contains: texto, mode: 'insensitive' } }, { subdomain: { contains: texto.toLowerCase() } }] },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: { id: true, name: true, subdomain: true, industry: true, isActive: true, isPaused: true, isTest: true, isDemo: true },
    });
    return filas.map((b) => ({
      id: b.id,
      nombre: b.name,
      subdominio: b.subdomain,
      rubro: b.industry,
      estado: estadoDelNegocio(b),
      ...(b.isTest || b.isDemo ? { dePrueba: true } : {}),
    }));
  }

  private async negocio(businessId: string) {
    const b = await this.prisma.business.findFirst({
      where: { id: businessId, deletedAt: null },
      select: {
        name: true, subdomain: true, industry: true, mode: true, isActive: true, isPaused: true, isTest: true, isDemo: true, createdAt: true,
        subscription: { select: { status: true, origin: true, plan: true, amount: true, currentPeriodEnd: true, planActive: true } },
        members: { orderBy: { createdAt: 'asc' }, take: 1, select: { name: true, email: true } },
      },
    });
    if (!b) return null;
    const hace30 = new Date(Date.now() - 30 * DIA_MS);
    const vigentes = { businessId, status: { not: 'CANCELLED' as const }, deletedAt: null };
    const [productos, productosActivos, ventasTotal, ventas30, ultimos, ultimoAcceso] = await Promise.all([
      this.prisma.product.count({ where: { businessId, deletedAt: null } }),
      this.prisma.product.count({ where: { businessId, deletedAt: null, status: 'PUBLISHED' } }),
      this.prisma.order.aggregate({ _sum: { total: true }, _count: true, where: vigentes }),
      this.prisma.order.aggregate({ _sum: { total: true }, _count: true, where: { ...vigentes, createdAt: { gte: hace30 } } }),
      this.prisma.order.findMany({
        where: { businessId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { orderNumber: true, total: true, status: true, channel: true, createdAt: true },
      }),
      this.prisma.member.aggregate({ _max: { lastAccessAt: true }, where: { businessId } }),
    ]);
    const s = b.subscription;
    return {
      nombre: b.name,
      tienda: `${b.subdomain}.orbita.site`,
      rubro: b.industry,
      modo: b.mode === 'SHOWCASE' ? 'vidriera (sin venta online)' : 'tienda completa',
      estado: estadoDelNegocio(b),
      ...(b.isTest || b.isDemo ? { dePrueba: true } : {}),
      alta: fechaArgentina(b.createdAt),
      dueno: b.members[0] ? { nombre: b.members[0].name, correo: b.members[0].email } : null,
      ultimoIngresoDelEquipo: ultimoAcceso._max.lastAccessAt ? fechaArgentina(ultimoAcceso._max.lastAccessAt) : 'nunca',
      suscripcion: s
        ? { estado: s.status, origen: s.origin === 'COMP' ? 'cortesía' : 'paga', plan: s.plan, monto: numero(s.amount), vence: fechaArgentina(s.currentPeriodEnd), planActivo: s.planActive }
        : null,
      productos: { total: productos, publicados: productosActivos },
      pedidos: {
        total: ventasTotal._count,
        ventasTotales: numero(ventasTotal._sum.total),
        ultimos30Dias: ventas30._count,
        ventasUltimos30Dias: numero(ventas30._sum.total),
        moneda: 'ARS',
        aclaracion: 'Sin contar los cancelados.',
      },
      ultimosPedidos: ultimos.map((o) => ({ numero: o.orderNumber, fecha: fechaArgentina(o.createdAt), total: numero(o.total), estado: o.status, canal: o.channel === 'POS' ? 'mostrador' : 'online' })),
    };
  }

  private async charlas(dias: number, canal: 'WHATSAPP' | 'INSTAGRAM' | null) {
    const businessId = await this.negocioDeLaEmpresa();
    if (!businessId) return { error: 'No se encontró el negocio de la empresa.' };
    const desde = new Date(Date.now() - dias * DIA_MS);
    const canales = canal ? [canal] : (['WHATSAPP', 'INSTAGRAM'] as const);
    // Las charlas con los socios no son de clientes.
    const sinSocios: Prisma.ConversationWhereInput = this.numerosDeSocios.length ? { NOT: { customer: { whatsappId: { in: this.numerosDeSocios } } } } : {};

    const porCanal = await Promise.all(canales.map(async (c) => {
      const [charlas, respuestasDelBot, esperando] = await Promise.all([
        this.prisma.conversation.count({ where: { businessId, ...sinSocios, messages: { some: { channel: c, sender: 'CUSTOMER', createdAt: { gte: desde } } } } }),
        this.prisma.message.count({ where: { channel: c, viaOrbi: true, createdAt: { gte: desde }, conversation: { businessId, ...sinSocios } } }),
        this.prisma.conversation.findMany({
          where: { businessId, ...sinSocios, botEstado: 'DERIVADO', messages: { some: { channel: c } } },
          orderBy: { botCambiadoAt: 'desc' },
          take: 10,
          select: {
            botMotivo: true, botCambiadoAt: true,
            customer: { select: { firstName: true } },
            messages: { where: { sender: 'CUSTOMER' }, orderBy: { createdAt: 'desc' }, take: 1, select: { text: true } },
          },
        }),
      ]);
      return {
        canal: c,
        charlasConMensajesNuevos: charlas,
        respuestasDelBot,
        esperandoAlEquipo: esperando.map((x) => ({
          nombre: x.customer.firstName,
          desde: x.botCambiadoAt ? fechaArgentina(x.botCambiadoAt) : null,
          motivo: x.botMotivo,
          ultimoMensaje: x.messages[0]?.text.slice(0, 200) ?? null,
        })),
      };
    }));
    return { dias, canales: porCanal };
  }
}

/** Lo que sabe Orbi cuando le escribe un socio: es un compañero de trabajo, no un cliente. */
export function promptDeSocios(nombre: string | null): string {
  return [
    'Sos Orbi, el asistente interno de Órbita (plataforma argentina de tiendas online). Te escribe por WhatsApp '
      + (nombre ? `${nombre}, uno de los socios de Órbita.` : 'uno de los socios de Órbita.'),
    'Le contestás preguntas sobre cómo va Órbita: métricas, negocios registrados, suscripciones y cobros, los datos de una tienda puntual y las charlas del bot de ventas.',
    '',
    'Reglas:',
    '- Para cualquier número o dato, usá las herramientas. No inventes ni estimes cifras: si una herramienta no lo trae, decí que no lo tenés.',
    '- Para hablar de una tienda puntual, primero buscala con buscar_negocio; si hay varias que coinciden, preguntá cuál.',
    '- Solo leés: no podés cambiar nada (ni planes, ni negocios, ni mandar mensajes). Si te piden un cambio, decí que se hace desde el super panel.',
    '- Español rioplatense, directo, como un compañero de trabajo. Respuestas cortas con los números que importan; podés usar *negrita* de WhatsApp y listas cortas con guiones.',
    '- Los montos van en pesos con separador de miles (por ejemplo $45.000). Las fechas como las devuelven las herramientas.',
    '- No repitas datos de clientes de las tiendas: de una tienda se cuentan pedidos y ventas, no quién compró.',
  ].join('\n');
}
