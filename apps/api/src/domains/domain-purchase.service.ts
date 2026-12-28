import { BadRequestException, Injectable, Logger, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { WebhookSignatureValidator, InvalidWebhookSignatureError } from 'mercadopago';
import { PrismaService } from '../prisma/prisma.service';
import { sumarAniosCalendario } from '../common/utils/fechas';
import { VercelDomainsService } from './vercel-domains.service';
import { MercadopagoService } from '../mercadopago/mercadopago.service';
import { AuditService, CambioAuditoria } from '../audit/audit.service';
import { CheckoutDomainPurchaseDto } from './dto/checkout-domain-purchase.dto';
import { SearchDomainPurchaseDto } from './dto/search-domain-purchase.dto';
import { esDominioDeOrbita } from './dominio-de-orbita';
import { NotificacionesEquipoService } from '../notificaciones-app/notificaciones-equipo.service';

// Compra real de un dominio nuevo (.com, .store, etc.) vía la API de
// registrador de Vercel — reemplaza la idea original de tercerizar a
// OpenSRS/ResellerClub (nunca se dio de alta ninguna cuenta ahí): Vercel YA
// es un registrador real, con la MISMA cuenta/token que se usa para
// vincular dominios propios (LINKED, ver vercel-domains.service.ts).
//
// Vercel le cobra a la tarjeta de LA CUENTA DE ORBITACORP, no al dueño del
// negocio (no tiene cuenta en Vercel) — así que acá se cobra primero, con
// margen, vía Mercado Pago con el token de PLATAFORMA (MP_ACCESS_TOKEN, el
// mismo que usa subscriptions.service.ts para la suscripción mensual — NO
// el OAuth por-negocio que usa el checkout del storefront, esa plata nunca
// pasa por Órbita) y recién cuando ese pago se confirma (webhook) se llama
// a Vercel para comprar de verdad.
//
// DomainPurchaseOrder es un modelo APARTE de CustomDomain a propósito: un
// pedido pasa por estados (pago pendiente, pago aprobado pero Vercel
// todavía procesando) que no tienen sentido en un dominio ya activo —
// CustomDomain solo se crea cuando la compra en Vercel termina bien.
@Injectable()
export class DomainPurchaseService {
  private readonly logger = new Logger(DomainPurchaseService.name);

  // Margen de Órbita sobre el precio real de Vercel — FIJO en pesos, no un
  // % (decisión explícita del dueño: "nos quedamos con 2mil pesos", subido
  // después a $5.000). Se suma sobre el costo real ya convertido a ARS,
  // ANTES de "engordar" por la comisión de MP — así los $5.000 son lo que
  // Órbita efectivamente termina teniendo en el bolsillo por cada dominio,
  // sea barato (.store, ~US$2) o caro (.net, ~US$30): no escala con el
  // precio del dominio.
  private static readonly DOMAIN_MARGIN_FLAT_ARS = 5000;
  // Comisión de Mercado Pago (Checkout Pro, "al instante" — la tasa más
  // alta de las 4 disponibles, se usa esa porque Órbita necesita la plata
  // ya para poder pagarle a Vercel, no puede esperar 10-35 días). OJO: la
  // tabla que confirmó el dueño dice "no incluye IVA ni retenciones" — el %
  // real termina siendo más alto, falta que contable lo confirme antes de
  // producción.
  private static readonly MP_FEE_INSTANT = 0.0629;
  private static readonly DOLAR_CACHE_MS = 60 * 60 * 1000; // 1 hora
  private static readonly TLD_PRICE_CACHE_MS = 60 * 60 * 1000; // 1 hora

  // TLDs que se ofrecen en la búsqueda cuando el dueño escribe solo un
  // nombre, sin TLD ("lenteslindos") — pedido explícito: "el usuario
  // desconoce los tipos de dominios que hay", mismo criterio que las
  // plataformas de venta de dominios (mostrar variantes). `.com.ar`/`.ar`
  // NO están acá a propósito: confirmado en vivo que Vercel no los soporta
  // (`tld_not_supported`) — un negocio que quiera `.com.ar` sigue el camino
  // de VINCULAR (comprarlo en NIC Argentina y apuntarlo acá).
  private static readonly SEARCH_TLDS = ['com', 'store', 'shop', 'online', 'net', 'org'];

  private dolarCache: { venta: number; at: number } | null = null;
  private tldPriceCache = new Map<string, { price: number | null; at: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly vercelDomains: VercelDomainsService,
    private readonly mercadopago: MercadopagoService,
    // Registro de auditoría de la compra (quién la inició, y qué pasó cuando
    // MP confirmó el pago: comprado, fallido y reembolsado, o comprado sin
    // vincular). Hallazgo `auditoria-acciones-sin-registro`. Opcional solo
    // para los tests.
    private readonly audit?: AuditService,
    // Aviso configurable al dueño (dominio_comprado, ver
    // notifications.service.ts) — opcional, mismo criterio que audit.
    private readonly eventEmitter?: EventEmitter2,
    // El teléfono de los socios (la app del equipo): un dominio pagado que
    // no quedó andando lo tiene que mirar alguien. Mismo criterio, opcional.
    @Optional() private readonly equipo?: NotificacionesEquipoService,
  ) {}

  // Todas las entradas de una compra comparten entityId (el pedido de compra):
  // el CustomDomain recién existe cuando Vercel terminó, y el panel tiene que
  // poder seguir el pedido desde que se cobró hasta que se resolvió.
  private registrarCompra(order: { id: string; businessId: string }, memberId: string | null, action: 'CREATE' | 'UPDATE', changes: CambioAuditoria[]) {
    return this.audit?.registrar({ businessId: order.businessId, memberId, entityType: 'domain', entityId: order.id, action, changes });
  }

  // ── Tipo de cambio ────────────────────────────────────────────────────
  // dolarapi.com — pública, gratis, sin auth (confirmada funcionando antes
  // de escribir esto). Cacheada en memoria: no hace falta pegarle en cada
  // cotización que teclea el dueño. `USD_ARS_RATE_FALLBACK` (env var, a
  // cargar a mano con el dólar del día) cubre si la API de terceros está
  // caída — sin ninguna de las dos, no se puede cotizar (no se inventa un
  // número).
  private async getDolarVenta(): Promise<number> {
    if (this.dolarCache && Date.now() - this.dolarCache.at < DomainPurchaseService.DOLAR_CACHE_MS) {
      return this.dolarCache.venta;
    }
    try {
      const res = await fetch('https://dolarapi.com/v1/dolares/oficial');
      const data = await res.json();
      const venta = Number(data?.venta);
      if (!venta || Number.isNaN(venta)) throw new Error('respuesta sin `venta` numérico');
      this.dolarCache = { venta, at: Date.now() };
      return venta;
    } catch (e) {
      this.logger.warn(`No se pudo obtener el dólar de dolarapi.com: ${e instanceof Error ? e.message : e}`);
      const fallback = this.config.get<string>('USD_ARS_RATE_FALLBACK');
      const fallbackNum = fallback ? Number(fallback) : NaN;
      if (!fallbackNum || Number.isNaN(fallbackNum)) {
        throw new BadRequestException('No se pudo obtener el tipo de cambio para cotizar el dominio — probá de nuevo en un momento');
      }
      return fallbackNum;
    }
  }

  // precioConMargen = lo que Órbita quiere QUEDARSE neto (costo real +
  // margen fijo). precioACobrar se "engorda" para que, después de que MP se
  // cobre su comisión, lo que efectivamente llega siga siendo precioConMargen
  // — no alcanza con sumar el % de la comisión sin más (eso subcobraría).
  private priceToCharge(priceVercelUsd: number, dolarVenta: number): number {
    const baseArs = priceVercelUsd * dolarVenta;
    const conMargen = baseArs + DomainPurchaseService.DOMAIN_MARGIN_FLAT_ARS;
    const aCobrar = conMargen / (1 - DomainPurchaseService.MP_FEE_INSTANT);
    return Math.round(aCobrar * 100) / 100;
  }

  private webhookUrl(orderId: string): string {
    const redirectUri = this.config.getOrThrow<string>('MERCADOPAGO_REDIRECT_URI');
    const base = redirectUri.replace('/mercadopago/oauth/callback', '/webhooks/mercadopago/domain-purchase');
    return `${base}?orderId=${orderId}`;
  }

  // Precio BASE de un TLD, cacheado — usado por search() para no pegarle a
  // Vercel una vez por TLD en cada tecla que escribe el dueño. Es un precio
  // aproximado (no refleja "premium pricing" de un dominio puntual, ver el
  // comentario de VercelDomainsService#getTldPrice) — startCheckout() sigue
  // pidiendo el precio EXACTO del dominio elegido antes de cobrar.
  private async getCachedTldPrice(tld: string): Promise<number | null> {
    const cached = this.tldPriceCache.get(tld);
    if (cached && Date.now() - cached.at < DomainPurchaseService.TLD_PRICE_CACHE_MS) return cached.price;
    const price = await this.vercelDomains.getTldPrice(tld);
    this.tldPriceCache.set(tld, { price, at: Date.now() });
    return price;
  }

  // ── Búsqueda multi-TLD — "el usuario desconoce los tipos de dominios que
  // hay", mismo criterio que las plataformas de venta de dominios: mostrar
  // variantes disponibles en vez de exigir que el dueño sepa de antemano
  // qué TLD escribir. Si escribe un dominio completo (con punto, ej.
  // "lenteslindos.io") se chequea SOLO ese, tal cual — no se le agregan más
  // TLDs a algo que ya eligió a propósito.
  async search(dto: SearchDomainPurchaseDto) {
    const query = dto.query.trim().toLowerCase();
    const esExacto = query.includes('.');

    const candidatos = esExacto
      ? [{ domain: query, tld: query.split('.').slice(1).join('.') }]
      : DomainPurchaseService.SEARCH_TLDS.map(tld => ({ domain: `${query}.${tld}`, tld }));

    // Validar el nombre resultante antes de gastar una llamada a Vercel —
    // mismo patrón laxo (deja que Vercel decida si "existe" de verdad) que
    // LinkDomainDto, pero corta basura obvia.
    const formatoValido = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;
    const validos = candidatos.filter(c => formatoValido.test(c.domain));
    if (validos.length === 0) return [];

    const [disponibilidad, dolarVenta] = await Promise.all([
      this.vercelDomains.checkAvailabilityBatch(validos.map(c => c.domain)),
      this.getDolarVenta(),
    ]);

    const resultados = await Promise.all(validos.map(async ({ domain, tld }) => {
      const available = disponibilidad.get(domain) ?? false;
      if (!available) return { domain, tld, available: false, priceVercel: null, priceCharged: null };
      const priceVercel = await this.getCachedTldPrice(tld);
      if (priceVercel === null) return { domain, tld, available: true, priceVercel: null, priceCharged: null };
      return { domain, tld, available: true, priceVercel, priceCharged: this.priceToCharge(priceVercel, dolarVenta) };
    }));

    // Disponibles primero, y entre ellos los más baratos primero — mismo
    // criterio de "lo más atractivo arriba" que usan las plataformas de
    // venta de dominios.
    return resultados.sort((a, b) => {
      if (a.available !== b.available) return a.available ? -1 : 1;
      return (a.priceCharged ?? Infinity) - (b.priceCharged ?? Infinity);
    });
  }

  // ── Arranca el pago — crea el pedido PENDING_PAYMENT + la preferencia de MP ──
  async startCheckout(businessId: string, dto: CheckoutDomainPurchaseDto, actorId?: string) {
    const domain = dto.domain.trim().toLowerCase();
    if (esDominioDeOrbita(domain)) throw new BadRequestException('Ese dominio no está disponible');
    // Si otro negocio ya lo vinculó (LINKED, esperando DNS), comprarlo acá
    // terminaba con Vercel cobrado y la vinculación rechazada por el @unique
    // de custom_domains: se corta ANTES de cobrar (auditoría interna 10/09,
    // ítem `api.domains`).
    const yaVinculado = await this.prisma.customDomain.findUnique({ where: { domain }, select: { id: true } });
    if (yaVinculado) throw new BadRequestException('Ese dominio ya está vinculado a una tienda de Órbita');
    // Re-chequea disponibilidad Y precio EN ESTE MOMENTO — no confía en lo
    // que haya cotizado el frontend hace rato (pudo cambiar, o alguien más
    // agarrar el dominio mientras tanto).
    const [available, dolarVenta] = await Promise.all([
      this.vercelDomains.checkAvailability(domain),
      this.getDolarVenta(),
    ]);
    if (!available) throw new BadRequestException('Ese dominio ya no está disponible');
    const priceVercel = await this.vercelDomains.getPrice(domain, 1);
    const priceCharged = this.priceToCharge(priceVercel, dolarVenta);

    const order = await this.prisma.domainPurchaseOrder.create({
      data: {
        businessId, domain, years: 1,
        priceVercel, priceCharged,
        contactFirstName: dto.contact.firstName,
        contactLastName: dto.contact.lastName,
        contactEmail: dto.contact.email,
        contactPhone: dto.contact.phone,
        contactAddress1: dto.contact.address1,
        contactCity: dto.contact.city,
        contactState: dto.contact.state,
        contactZip: dto.contact.zip,
        contactCountry: dto.contact.country,
      },
    });

    // `dto.returnUrl` es la pantalla de Dominios sin más — el orderId recién
    // existe acá (se acaba de crear arriba), así que se agrega EN EL
    // BACKEND antes de mandarlo a MP; el frontend no lo conoce todavía en
    // el momento de armar el request.
    const backUrl = `${dto.returnUrl}${dto.returnUrl.includes('?') ? '&' : '?'}domainOrder=${order.id}`;
    const { mpPreferenceId, initPoint } = await this.mercadopago.createPlatformPreference(
      [{ id: order.id, title: `Dominio ${domain} (1 año)`, quantity: 1, unit_price: priceCharged }],
      order.id,
      this.webhookUrl(order.id),
      backUrl,
    );
    await this.prisma.domainPurchaseOrder.update({ where: { id: order.id }, data: { mpPreferenceId } });
    // Quién mandó a comprar qué dominio y por cuánto se lo cobró.
    await this.registrarCompra({ id: order.id, businessId }, actorId ?? null, 'CREATE', [
      { field: 'domain', before: null, after: domain },
      { field: 'priceCharged', before: null, after: priceCharged },
      { field: 'status', before: null, after: 'PENDING_PAYMENT' },
    ]);
    return { orderId: order.id, initPoint };
  }

  // ── Estado del pedido — para que el panel sondee después de volver de MP ──
  async getOrderForBusiness(businessId: string, orderId: string) {
    const order = await this.prisma.domainPurchaseOrder.findFirst({ where: { id: orderId, businessId } });
    if (!order) throw new NotFoundException('Pedido de dominio no encontrado');
    return order;
  }

  // ── Webhook: MP confirma el pago → recién ACÁ se compra de verdad ────
  async handleWebhookRequest(
    body: Record<string, unknown>,
    headers: Record<string, string | string[] | undefined>,
    query: Record<string, string | string[] | undefined>,
  ): Promise<{ received: true }> {
    const topic = this.firstValue(query.topic) ?? this.firstValue(query.type) ?? (body?.type as string | undefined);
    if (topic && topic !== 'payment') return { received: true };

    // Misma validación de firma (HMAC) que mercadopago.service.ts —
    // MP_WEBHOOK_SECRET es un secreto de la app completa, no por
    // integración, así que sirve igual acá. Sin `toleranceSeconds` a
    // propósito: mismo bug real del SDK oficial ya documentado (compara
    // segundos contra milisegundos sin convertir) — nunca se confía en el
    // contenido del webhook igual, siempre se vuelve a preguntar a MP.
    const secret = this.config.get<string>('MP_WEBHOOK_SECRET');
    // Sin secreto no hay forma de saber que el aviso viene de Mercado Pago.
    // Antes se procesaba igual; ahora se responde 503 para que MP reintente
    // cuando esté configurado (hallazgo "webhooks sin firma" del 09/09,
    // cerrado para este webhook en la auditoría interna del 10/09, ítem
    // `api.domains`). En producción el secreto está cargado (deploy.sh).
    if (!secret) {
      this.logger.error('MP_WEBHOOK_SECRET no configurado: webhook de compra de dominio rechazado');
      throw new ServiceUnavailableException('Webhook no disponible');
    }
    try {
      WebhookSignatureValidator.validate({
        xSignature: headers['x-signature'],
        xRequestId: headers['x-request-id'],
        dataId: query['data.id'] ?? (body?.data as { id?: string } | undefined)?.id,
        secret,
      });
    } catch (err) {
      if (err instanceof InvalidWebhookSignatureError) {
        this.logger.warn(`Webhook de compra de dominio con firma inválida (${err.reason}) — se ignora.`);
        return { received: true };
      }
      throw err;
    }

    const data = body?.data as { id?: string } | undefined;
    const mpPaymentId = data?.id ?? (body?.id as string | undefined);
    const orderId = typeof query.orderId === 'string' ? query.orderId : undefined;

    try {
      await this.handlePaymentConfirmed(orderId, mpPaymentId);
    } catch (err) {
      this.logger.error(`Webhook de compra de dominio (pedido ${orderId}, pago ${mpPaymentId}) falló`, err as Error);
    }
    return { received: true };
  }

  private firstValue(v: string | string[] | undefined): string | undefined {
    return Array.isArray(v) ? v[0] : v;
  }

  // ── El corazón del flujo: pago confirmado → comprar en Vercel → vincular ──
  async handlePaymentConfirmed(orderId: string | undefined, mpPaymentId: string | undefined): Promise<void> {
    if (!orderId || !mpPaymentId) {
      this.logger.warn('Webhook de compra de dominio sin orderId o payment id — se ignora');
      return;
    }
    const order = await this.prisma.domainPurchaseOrder.findUnique({ where: { id: orderId } });
    if (!order) {
      this.logger.warn(`Webhook de compra de dominio: pedido ${orderId} no encontrado`);
      return;
    }
    // Idempotencia — mismo criterio que mercadopago.service.ts: si MP
    // reintenta la notificación, no se reprocesa un pedido que ya terminó.
    if (order.status !== 'PENDING_PAYMENT') return;

    const pago = await this.mercadopago.getPlatformPayment(mpPaymentId);
    // El pago tiene que ser DE ESTE pedido. Antes el control era
    // `external_reference != null && distinto`, así que un pago SIN
    // external_reference lo pasaba: cualquier cobro aprobado de la cuenta de
    // plataforma servía para "pagar" un dominio (auditoría interna 10/09,
    // ítem `api.domains`). createPlatformPreference siempre lo manda.
    if (String(pago.external_reference ?? '') !== orderId) {
      this.logger.warn(`Pago ${mpPaymentId} no corresponde al pedido ${orderId} (external_reference: ${pago.external_reference}) — se ignora`);
      return;
    }
    if (pago.status !== 'approved') return; // sigue PENDING_PAYMENT — puede llegar otro webhook

    // Y tiene que cubrir lo cotizado, en pesos: Vercel le cobra a la tarjeta
    // de Órbita el precio real, pague lo que pague el dueño.
    const cobrado = Number(pago.transaction_amount ?? 0);
    if (pago.currency_id !== 'ARS' || cobrado + 0.01 < Number(order.priceCharged)) {
      this.logger.warn(`Pago ${mpPaymentId} (${pago.currency_id} ${cobrado}) no cubre el pedido ${orderId} (ARS ${order.priceCharged}) — se ignora`);
      return;
    }

    // Dos avisos del mismo pago al mismo tiempo (MP reintenta, o llegan juntos
    // el webhook y el de otro topic) veían los dos PENDING_PAYMENT y compraban
    // el dominio DOS veces en Vercel. El paso a PAID es condicional: solo el
    // primero lo gana, el resto sale acá.
    const { count } = await this.prisma.domainPurchaseOrder.updateMany({
      where: { id: orderId, status: 'PENDING_PAYMENT' },
      data: { status: 'PAID', mpPaymentId },
    });
    if (count === 0) return;

    // "Comprar" y "vincular" se separan: si Vercel ya compró el dominio (con la
    // tarjeta de Órbita) y lo que falla es vincularlo, reembolsarle al dueño
    // dejaba a Órbita pagando un dominio que el negocio se llevaba gratis. En
    // ese caso el pedido queda PAID con el motivo, para resolverlo a mano, y
    // NO se reembolsa (auditoría interna 10/09, ítem `api.domains`).
    let vercelOrderId: string | null = null;
    try {
      ({ orderId: vercelOrderId } = await this.vercelDomains.buyDomain(
        order.domain,
        order.years,
        {
          firstName: order.contactFirstName, lastName: order.contactLastName,
          email: order.contactEmail, phone: order.contactPhone,
          address1: order.contactAddress1, city: order.contactCity,
          state: order.contactState, zip: order.contactZip, country: order.contactCountry,
        },
        Number(order.priceVercel),
        false, // autoRenew — ver plan: sin mecanismo de recobro todavía, se deja apagado a propósito
      ));
      await this.prisma.domainPurchaseOrder.update({ where: { id: orderId }, data: { vercelOrderId } });

      // Un dominio comprado en Vercel ya es de su propia infraestructura —
      // se vincula solo, a diferencia de LINKED (que necesita que el dueño
      // cargue DNS a mano en otro lado).
      await this.vercelDomains.addDomain(order.domain);
      const customDomain = await this.prisma.customDomain.create({
        data: {
          businessId: order.businessId,
          domain: order.domain,
          source: 'PURCHASED',
          registrar: 'vercel',
          status: 'PENDING', // se confirma ACTIVE con el mismo verifyDns() de siempre
          purchasedAt: new Date(),
          // Años calendario, como el registrador (una compra del 29/02 vence el
          // 28/02 de un año no bisiesto): ver common/utils/fechas.ts.
          expiresAt: sumarAniosCalendario(new Date(), order.years),
          autoRenew: false,
        },
      });

      await this.prisma.domainPurchaseOrder.update({
        where: { id: orderId },
        data: { status: 'COMPLETED', vercelOrderId, customDomainId: customDomain.id },
      });
      // Sin actor: lo resolvió el webhook de MP, no alguien del panel.
      await this.registrarCompra(order, null, 'UPDATE', [
        { field: 'domain', before: null, after: order.domain },
        { field: 'status', before: 'PENDING_PAYMENT', after: 'COMPLETED' },
        { field: 'customDomainId', before: null, after: customDomain.id },
      ]);
      this.eventEmitter?.emit('notification.dominio_comprado', {
        businessId: order.businessId,
        domain: order.domain,
        domainId: customDomain.id,
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Error desconocido comprando el dominio en Vercel';
      if (vercelOrderId) {
        this.logger.error(
          `Dominio ${order.domain} COMPRADO en Vercel (orden ${vercelOrderId}) pero no se pudo vincular al pedido ${orderId} — requiere atención manual, no se reembolsa`,
          err as Error,
        );
        await this.prisma.domainPurchaseOrder.update({
          where: { id: orderId },
          data: { failReason: `Comprado en Vercel, falta vincular: ${reason}`.slice(0, 500) },
        });
        await this.registrarCompra(order, null, 'UPDATE', [
          { field: 'domain', before: null, after: order.domain },
          { field: 'failReason', before: null, after: `Comprado en Vercel, falta vincular: ${reason}`.slice(0, 500) },
        ]);
        await this.avisarAlEquipo(order, 'Está comprado y pagado, pero no quedó conectado a la tienda.');
        return;
      }
      this.logger.error(`Compra de dominio ${order.domain} (pedido ${orderId}) falló después de cobrar — reembolsando`, err as Error);
      // El reembolso queda en el registro con el id de MP (o sin él si falló:
      // ahí es plata que hay que devolver a mano).
      let mpRefundId: string | null = null;
      let reembolsado = false;
      try {
        ({ id: mpRefundId } = await this.mercadopago.refundPlatformPayment(mpPaymentId));
        reembolsado = true;
      } catch (refundErr) {
        // No debería pasar nunca (el pago se acaba de confirmar aprobado),
        // pero si el reembolso automático falla, queda bien logueado para
        // resolverlo a mano — no se pierde el dinero sin dejar rastro.
        this.logger.error(`REEMBOLSO FALLIDO para el pedido ${orderId} (pago ${mpPaymentId}) — requiere atención manual`, refundErr as Error);
      }
      await this.prisma.domainPurchaseOrder.update({ where: { id: orderId }, data: { status: 'FAILED', failReason: reason } });
      await this.registrarCompra(order, null, 'UPDATE', [
        { field: 'domain', before: null, after: order.domain },
        { field: 'status', before: 'PENDING_PAYMENT', after: 'FAILED' },
        { field: 'failReason', before: null, after: reason },
        { field: 'refund', before: null, after: { monto: Number(order.priceCharged), mpRefundId } },
      ]);
      await this.avisarAlEquipo(
        order,
        reembolsado ? 'No se pudo comprar y se le devolvió la plata.' : 'No se pudo comprar ni devolver la plata: hay que devolverla a mano.',
      );
    }
  }

  // Al teléfono de los socios. Antes esto quedaba solo en el log. Nunca tira.
  private async avisarAlEquipo(order: { id: string; businessId: string; domain: string }, que: string): Promise<void> {
    await this.equipo?.avisar({
      evento: 'dominio_para_revisar',
      titulo: `Revisá el dominio ${order.domain}`,
      cuerpo: que,
      negocioId: order.businessId,
      asunto: `dominio:${order.id}`,
    });
  }
}
