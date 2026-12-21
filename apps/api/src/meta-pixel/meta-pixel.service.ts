import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessesService } from '../businesses/businesses.service';
import { describeError } from '../common/utils/describe-error.util';
import { eventoDeCompra, normalizarClave, normalizarPixelId } from './meta-pixel.util';

/** Lo que manda OrdersService cuando un pedido pasa a ser una venta (ver emitirPedidoNuevo). */
interface PedidoNuevo {
  businessId: string;
  orderId: string;
  desdeLaTienda?: boolean;
  /** Lo tomó Orbi por el chat de WhatsApp o de Instagram (no hay navegador). */
  porChat?: boolean;
}

export interface EstadoPixel {
  tieneAvanzado: boolean;
  pixelId: string | null;
  conClave: boolean;
  claveProbadaAt: string | null;
  /** Lo último que Meta dice haber recibido del píxel (solo se puede preguntar con la clave). */
  ultimoEventoEnMeta: string | null;
  compras: { avisadas30Dias: number; ultimaAvisadaAt: string | null; ultimoError: { mensaje: string; at: string } | null };
}

const DIA_MS = 24 * 60 * 60 * 1000;
const ESPERA_MS = 15_000;

/**
 * Píxel de Meta propio de cada tienda (paquete Avanzado, Difusión → Anuncios).
 *
 * - El número del píxel lo usa la tienda en el navegador (StorefrontService.getConfig lo expone solo con Avanzado).
 * - Con la clave de la API de Conversiones, cada compra además se le avisa a Meta desde el servidor: cuenta las ventas
 *   que el navegador pierde (bloqueadores, iPhone, quien cierra la pestaña antes de volver de Mercado Pago). Navegador y
 *   servidor mandan la compra con el mismo `event_id`, así Meta la cuenta una sola vez.
 *
 * Nunca rompe una venta: cualquier error queda en el registro de la compra (MetaCompra) y en el log.
 * La clave se cifra con la misma llave que los tokens de WhatsApp (WHATSAPP_TOKEN_KEY): son tokens de Meta de cada
 * negocio y así no hace falta un secreto nuevo.
 */
@Injectable()
export class MetaPixelService {
  private readonly logger = new Logger(MetaPixelService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly businesses: BusinessesService,
  ) {}

  private get graph(): string {
    return `https://graph.facebook.com/${this.config.get<string>('META_GRAPH_VERSION') ?? this.config.get<string>('WHATSAPP_GRAPH_VERSION') ?? 'v23.0'}`;
  }

  private get llave(): string {
    const k = this.config.get<string>('WHATSAPP_TOKEN_KEY');
    if (!k) throw new ServiceUnavailableException('La clave de Meta no se puede guardar en este entorno');
    return k;
  }

  // ── Panel ────────────────────────────────────────────────────────────────

  async estado(businessId: string): Promise<EstadoPixel> {
    const desde = new Date(Date.now() - 30 * DIA_MS);
    const [tieneAvanzado, cfg, avisadas, ultima, conError] = await Promise.all([
      this.businesses.hasActiveAddon(businessId, 'ADVANCED'),
      this.prisma.metaPixelConfig.findUnique({ where: { businessId }, select: { pixelId: true, capiToken: true, capiProbadoAt: true } }),
      this.prisma.metaCompra.count({ where: { businessId, estado: 'enviada', enviadaAt: { gte: desde } } }),
      this.prisma.metaCompra.findFirst({ where: { businessId, estado: 'enviada' }, orderBy: { enviadaAt: 'desc' }, select: { enviadaAt: true } }),
      this.prisma.metaCompra.findFirst({ where: { businessId, estado: 'error' }, orderBy: { updatedAt: 'desc' }, select: { error: true, updatedAt: true } }),
    ]);
    const conClave = !!cfg?.capiToken;
    // Un error viejo, ya seguido de compras avisadas bien, no se muestra.
    const errorVigente = conError && (!ultima?.enviadaAt || conError.updatedAt > ultima.enviadaAt) ? conError : null;
    return {
      tieneAvanzado,
      pixelId: cfg?.pixelId ?? null,
      conClave,
      claveProbadaAt: cfg?.capiProbadoAt?.toISOString() ?? null,
      ultimoEventoEnMeta: conClave && cfg ? await this.ultimoEventoEnMeta(businessId, cfg.pixelId) : null,
      compras: {
        avisadas30Dias: avisadas,
        ultimaAvisadaAt: ultima?.enviadaAt?.toISOString() ?? null,
        ultimoError: errorVigente ? { mensaje: errorVigente.error ?? 'Meta no aceptó la compra', at: errorVigente.updatedAt.toISOString() } : null,
      },
    };
  }

  async guardarPixel(businessId: string, crudo: string): Promise<EstadoPixel> {
    const pixelId = normalizarPixelId(crudo);
    if (!pixelId) throw new BadRequestException('El número del píxel son solo dígitos (entre 10 y 20). Copialo del Administrador de eventos de Meta.');
    const previo = await this.prisma.metaPixelConfig.findUnique({ where: { businessId }, select: { pixelId: true } });
    await this.prisma.metaPixelConfig.upsert({
      where: { businessId },
      create: { businessId, pixelId },
      // Otro píxel: la clave era del anterior, se vuelve a pedir.
      update: previo?.pixelId === pixelId ? { pixelId } : { pixelId, capiToken: null, capiProbadoAt: null },
    });
    return this.estado(businessId);
  }

  /** Prueba la clave contra el píxel en Meta y, si anda, la guarda cifrada. */
  async guardarClave(businessId: string, crudo: string): Promise<EstadoPixel> {
    const clave = normalizarClave(crudo);
    if (!clave) throw new BadRequestException('Esa clave no tiene el formato de las que da Meta. Copiala entera desde el Administrador de eventos.');
    const cfg = await this.prisma.metaPixelConfig.findUnique({ where: { businessId }, select: { pixelId: true } });
    if (!cfg) throw new BadRequestException('Primero cargá el número de tu píxel.');
    const prueba = await this.pedirAMeta<{ id?: string }>(`/${cfg.pixelId}?fields=id`, clave, { method: 'GET' });
    if (!prueba.ok) {
      throw new BadRequestException(
        prueba.red
          ? 'No pudimos comunicarnos con Meta. Probá de nuevo en un momento.'
          : 'Meta no aceptó esa clave para este píxel. Revisá que la hayas generado desde la configuración de este mismo píxel.',
      );
    }
    await this.prisma.$executeRaw`
      UPDATE meta_pixel_configs
      SET capi_token = encode(pgp_sym_encrypt(${clave}, ${this.llave}), 'base64'), capi_probado_at = now(), updated_at = now()
      WHERE business_id = ${businessId}`;
    return this.estado(businessId);
  }

  async quitarClave(businessId: string): Promise<EstadoPixel> {
    await this.prisma.metaPixelConfig.updateMany({ where: { businessId }, data: { capiToken: null, capiProbadoAt: null } });
    return this.estado(businessId);
  }

  async quitar(businessId: string): Promise<EstadoPixel> {
    await this.prisma.metaPixelConfig.deleteMany({ where: { businessId } });
    return this.estado(businessId);
  }

  // ── Tienda ───────────────────────────────────────────────────────────────

  /** El píxel que corre en la tienda: solo con Avanzado, y nunca en la demo pública. */
  async pixelPublico(businessId: string, esDemo: boolean): Promise<string | null> {
    if (esDemo) return null;
    const cfg = await this.prisma.metaPixelConfig.findUnique({ where: { businessId }, select: { pixelId: true } });
    if (!cfg) return null;
    return (await this.businesses.hasActiveAddon(businessId, 'ADVANCED')) ? cfg.pixelId : null;
  }

  // ── Compras ──────────────────────────────────────────────────────────────

  /**
   * Un pedido pasó a ser una venta (con Mercado Pago, al aprobarse el pago): se le avisa a Meta si la tienda tiene la
   * clave y Avanzado. Las compras de la web necesitan la fila que dejó el checkout (con lo del navegador y la elección de
   * cookies del comprador); las que toma Orbi por chat no tienen navegador y la fila nace acá.
   */
  @OnEvent('notification.nuevo_pedido')
  async alEntrarUnPedido(p: PedidoNuevo): Promise<void> {
    if (!p.desdeLaTienda) return;
    try {
      await this.avisarCompra(p);
    } catch (e) {
      this.logger.warn(`Compra ${p.orderId} de ${p.businessId}: no se pudo avisar a Meta — ${describeError(e)}`);
    }
  }

  async avisarCompra(p: PedidoNuevo): Promise<'enviada' | 'error' | 'salteada' | 'nada'> {
    const fila = await this.prisma.metaCompra.findFirst({ where: { orderId: p.orderId, businessId: p.businessId } });
    if (!fila && !p.porChat) return 'nada'; // la tienda no tenía píxel cuando se compró

    const cerrar = (estado: 'enviada' | 'error' | 'salteada', error: string | null) =>
      this.prisma.metaCompra.updateMany({
        where: { orderId: p.orderId, businessId: p.businessId },
        // Lo que identifica al navegador ya no hace falta: no se guarda más de lo necesario.
        data: { estado, error, enviadaAt: estado === 'enviada' ? new Date() : null, fbp: null, fbc: null, ip: null, userAgent: null },
      });

    if (fila) {
      // Se reclama: si el aviso llega dos veces (reintentos del webhook de pago), sale una sola.
      const reclamada = await this.prisma.metaCompra.updateMany({ where: { orderId: p.orderId, businessId: p.businessId, estado: 'pendiente' }, data: { estado: 'enviando' } });
      if (reclamada.count === 0) return 'nada';
      if (fila.sinPublicidad) {
        await cerrar('salteada', null);
        return 'salteada';
      }
    }

    const cfg = await this.credenciales(p.businessId);
    const avanzado = cfg ? await this.businesses.hasActiveAddon(p.businessId, 'ADVANCED') : false;
    if (!cfg?.token || !avanzado) {
      if (fila) await cerrar('salteada', null);
      return 'salteada';
    }
    if (!fila) {
      try {
        await this.prisma.metaCompra.create({ data: { businessId: p.businessId, orderId: p.orderId, origen: 'chat', estado: 'enviando' } });
      } catch {
        return 'nada'; // ya la está mandando otro aviso
      }
    }

    const pedido = await this.prisma.order.findFirst({
      where: { id: p.orderId, businessId: p.businessId },
      select: {
        id: true, orderNumber: true, total: true, customerId: true,
        customer: { select: { firstName: true, lastName: true, email: true, phone: true } },
        onlineOrderDetails: { select: { buyerName: true, buyerEmail: true, buyerPhone: true } },
        items: { select: { quantity: true, unitPrice: true, editedPrice: true, variant: { select: { productId: true } } } },
      },
    });
    if (!pedido) {
      await cerrar('error', 'No se encontró el pedido');
      return 'error';
    }
    const det = pedido.onlineOrderDetails;
    const evento = eventoDeCompra({
      orderId: pedido.id,
      orderNumber: pedido.orderNumber,
      total: Number(pedido.total),
      cuando: new Date(),
      origen: fila?.origen === 'web' ? 'web' : 'chat',
      comprador: {
        nombre: det?.buyerName ?? [pedido.customer?.firstName, pedido.customer?.lastName].filter(Boolean).join(' '),
        email: det?.buyerEmail ?? pedido.customer?.email ?? null,
        telefono: det?.buyerPhone ?? pedido.customer?.phone ?? null,
        clienteId: pedido.customerId,
      },
      items: pedido.items.map((it) => ({ productId: it.variant?.productId ?? null, cantidad: it.quantity, precio: Number(it.editedPrice ?? it.unitPrice) })),
      navegador: fila ? { fbp: fila.fbp, fbc: fila.fbc, ip: fila.ip, userAgent: fila.userAgent, url: fila.url } : undefined,
    });
    if (!evento) {
      await cerrar('salteada', 'Sin datos para que Meta reconozca al comprador');
      return 'salteada';
    }
    const r = await this.pedirAMeta(`/${cfg.pixelId}/events`, cfg.token, { method: 'POST', body: JSON.stringify({ data: [evento] }) });
    if (r.ok) {
      await cerrar('enviada', null);
      return 'enviada';
    }
    await cerrar('error', r.codigo === 190 ? 'La clave de Meta dejó de funcionar: generá una nueva y cargala de nuevo.' : `Meta respondió: ${r.mensaje}`.slice(0, 300));
    return 'error';
  }

  // ── Meta ─────────────────────────────────────────────────────────────────

  private async credenciales(businessId: string): Promise<{ pixelId: string; token: string | null } | null> {
    const filas = await this.prisma.$queryRaw<{ pixel_id: string; token: string | null }[]>`
      SELECT pixel_id,
        CASE WHEN capi_token IS NULL THEN NULL ELSE pgp_sym_decrypt(decode(capi_token, 'base64'), ${this.llave}) END AS token
      FROM meta_pixel_configs WHERE business_id = ${businessId}`;
    const f = filas[0];
    return f ? { pixelId: f.pixel_id, token: f.token } : null;
  }

  private async ultimoEventoEnMeta(businessId: string, pixelId: string): Promise<string | null> {
    try {
      const cfg = await this.credenciales(businessId);
      if (!cfg?.token) return null;
      const r = await this.pedirAMeta<{ last_fired_time?: string }>(`/${pixelId}?fields=last_fired_time`, cfg.token, { method: 'GET' });
      return r.ok && r.json.last_fired_time ? new Date(r.json.last_fired_time).toISOString() : null;
    } catch {
      return null;
    }
  }

  private async pedirAMeta<T = unknown>(
    ruta: string,
    token: string,
    init: { method: 'GET' | 'POST'; body?: string },
  ): Promise<{ ok: true; json: T } | { ok: false; red: boolean; codigo?: number; mensaje: string }> {
    let res: Response;
    try {
      res = await fetch(`${this.graph}${ruta}`, {
        ...init,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(ESPERA_MS),
      });
    } catch (e) {
      this.logger.warn(`Meta (red) ${init.method} ${ruta.split('?')[0]}: ${describeError(e)}`);
      return { ok: false, red: true, mensaje: 'No se pudo comunicar con Meta' };
    }
    const json = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number } } & T;
    if (res.ok) return { ok: true, json };
    this.logger.warn(`Meta ${init.method} ${ruta.split('?')[0]} → ${res.status} código ${json.error?.code ?? '?'}: ${json.error?.message ?? ''}`);
    return { ok: false, red: false, codigo: json.error?.code, mensaje: json.error?.message ?? `HTTP ${res.status}` };
  }
}

