import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ArcaComprobante, ArcaConfig, Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { cuitValido, limpiarCuit } from '../common/utils/cuit';
import { fechaArgentina } from '../common/utils/hora-argentina';
import { MailService } from '../mail/mail.service';
import { NotificacionesEquipoService } from '../notificaciones-app/notificaciones-equipo.service';
import { PrismaService } from '../prisma/prisma.service';
import { CredencialesArca, leerCredenciales, topeConsumidorFinal } from './arca.config';
import { puntoVentaAsignado } from './punto-venta';
import { EmitirFacturaDto, GuardarConfigArcaDto } from './dto/arca.dto';
import { EmisorFactura, pdfDeFactura } from './pdf';
import {
  ItemFactura,
  IvaServicios,
  ReglaFiscal,
  calcularImportes,
  esNotaDeCredito,
  itemsDelPedido,
  itemsDelTurno,
  letraDe,
  notaDeCreditoDe,
  numeroFiscal,
  tipoDeFactura,
  validarReceptor,
} from './reglas';
import { ArcaError, ArcaNoResponde, Transporte, escaparXml, transporteHttps } from './soap';
import { Ticket, pedirTicket } from './wsaa';
import { AuthWsfe, Wsfe, authDe } from './wsfe';

const SERVICIO = 'wsfe';
const DURACION_CANDADO_MS = 3 * 60 * 1000;
const aammdd = (iso: string) => iso.replace(/-/g, '');
const conGuiones = (f: string) => (/^\d{8}$/.test(f) ? `${f.slice(0, 4)}-${f.slice(4, 6)}-${f.slice(6)}` : f);
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

const SIN_RESPUESTA = 'ARCA no respondió. La factura quedó pendiente: tocá «Reintentar» en unos minutos (no se va a duplicar).';

/** Lo que se factura: un pedido de Tienda o un turno. */
export type Origen = 'pedido' | 'turno';

interface Venta {
  de: { orderId: string } | { reservaId: string };
  total: number;
  alicuota: number | 'EXENTO';
  items: ItemFactura[];
  /** Un turno es siempre un servicio, prestado ese día; un pedido va con lo que el negocio configuró. */
  concepto?: number;
  fechaServicio?: string;
}

type Secuencia = { entorno: string; cuit: string; puntoVenta: number; tipo: number };

// Habilitación automática: a quién se sigue probando y de a cuántos por corrida del cron.
const DIAS_DE_ESPERA = 30;
const POR_CORRIDA = 3;

/** El mensaje de ARCA en algo que el dueño del negocio pueda resolver. */
export function explicarError(codigo: string, mensaje: string): string {
  if (/relaci[oó]n|no autorizad|ValidacionDeToken/i.test(mensaje) && !/expir|venc/i.test(mensaje)) {
    return `ARCA dice que Órbita todavía no está autorizada a facturar por tu CUIT. Revisá la delegación del web service de Facturación Electrónica. (ARCA ${codigo})`;
  }
  if (codigo === '10242' || codigo === '10243') {
    return `La condición frente al IVA del comprador no corresponde a esta factura. (ARCA ${codigo}: ${mensaje})`;
  }
  return `ARCA rechazó el comprobante: ${mensaje} (código ${codigo})`;
}

@Injectable()
export class ArcaService {
  private readonly logger = new Logger(ArcaService.name);
  /** Los tests los reemplazan por un ARCA de mentira. */
  transporte: Transporte = transporteHttps;
  leerCredenciales: () => CredencialesArca | null = () => leerCredenciales();

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    // El teléfono de los socios (la app del equipo), que son quienes habilitan. Opcional para los tests.
    @Optional() private readonly equipo?: NotificacionesEquipoService,
  ) {}

  private credenciales(): CredencialesArca {
    const c = this.leerCredenciales();
    if (!c) throw new ServiceUnavailableException('La facturación electrónica todavía no está disponible.');
    return c;
  }

  // ── Configuración del negocio ──────────────────────────────────────────

  async estado(businessId: string) {
    const cred = this.leerCredenciales();
    if (!cred) return { disponible: false as const };
    const [config, negocio] = await Promise.all([
      this.prisma.arcaConfig.findUnique({ where: { businessId } }),
      this.prisma.businessConfig.findUnique({ where: { businessId }, select: { cuit: true, legalName: true } }),
    ]);
    return {
      disponible: true as const,
      entorno: cred.entorno,
      cuitRepresentante: cred.cuitRepresentante,
      topeConsumidorFinal: topeConsumidorFinal(),
      config,
      habilitada: Boolean(config?.habilitadaAt),
      puntoVentaAsignado: puntoVentaAsignado(businessId),
      sugerido: { cuit: negocio?.cuit ?? '', razonSocial: negocio?.legalName ?? '' },
    };
  }

  async guardarConfig(businessId: string, memberId: string, dto: GuardarConfigArcaDto) {
    this.credenciales();
    const cuit = limpiarCuit(dto.cuit);
    if (!cuitValido(cuit)) throw new BadRequestException('El CUIT no es válido');
    const previa = await this.prisma.arcaConfig.findUnique({ where: { businessId } });
    const datos = {
      cuit,
      condicionIva: dto.condicionIva,
      puntoVenta: dto.puntoVenta,
      razonSocial: dto.razonSocial.trim(),
      domicilio: dto.domicilio.trim(),
      ingresosBrutos: dto.ingresosBrutos?.trim() || null,
      inicioActividades: dto.inicioActividades || null,
      concepto: dto.concepto ?? previa?.concepto ?? 1,
      ivaServicios: dto.ivaServicios ?? previa?.ivaServicios ?? '21',
      // Otro CUIT = otra persona fiscal: hay que volver a habilitarlo.
      habilitadaAt: previa && previa.cuit === cuit ? previa.habilitadaAt : null,
    };
    const config = await this.prisma.arcaConfig.upsert({
      where: { businessId },
      create: { businessId, ...datos },
      update: datos,
    });
    await this.audit.registrar({
      businessId,
      memberId,
      entityType: 'facturacion',
      entityId: businessId,
      action: previa ? 'UPDATE' : 'CREATE',
      changes: AuditService.diferencias({ ...previa }, { ...config }, ['cuit', 'condicionIva', 'puntoVenta', 'ivaServicios']),
    });
    if (!previa || previa.cuit !== cuit) await this.avisarAOrbita(businessId, config);
    if (config.habilitadaAt) return config;
    const habilitadaAt = await this.habilitarSiArcaConfirma(config);
    return habilitadaAt ? { ...config, habilitadaAt } : config;
  }

  // ── Habilitación automática ────────────────────────────────────────────
  // Dos cosas tienen que ser ciertas en ARCA: que el CUIT nos haya delegado la
  // facturación y que exista el punto de venta asignado a ESTE negocio (la
  // prueba de que el CUIT es suyo, ver punto-venta.ts).

  /** Habilita si ARCA lo confirma; devuelve desde cuándo, o null. Nunca tira. */
  private async habilitarSiArcaConfirma(config: ArcaConfig): Promise<Date | null> {
    try {
      const cred = this.credenciales();
      const puntos = await this.puntosEnArca(cred, config.cuit);
      const asignado = puntoVentaAsignado(config.businessId);
      // En homologación ARCA no lista puntos de venta: cualquiera sirve.
      const esSuyo = puntos.includes(asignado) || (cred.entorno === 'homologacion' && puntos.length === 0);
      if (!esSuyo) return null;
      // Si el número es el que ya usa otro negocio con ese CUIT, no prueba nada: lo mira una persona.
      const otros = await this.prisma.arcaConfig.findMany({ where: { cuit: config.cuit, businessId: { not: config.businessId } } });
      if (otros.some((o) => o.puntoVenta === asignado || puntoVentaAsignado(o.businessId) === asignado)) return null;

      const habilitadaAt = new Date();
      const hecho = await this.prisma.arcaConfig.updateMany({
        where: { businessId: config.businessId, cuit: config.cuit, habilitadaAt: null },
        data: { habilitadaAt },
      });
      // Otra petición (o el superadmin) lo habilitó antes: ya avisó.
      if (!hecho.count) return null;
      await this.audit.registrar({
        businessId: config.businessId,
        entityType: 'facturacion',
        entityId: config.businessId,
        action: 'UPDATE',
        changes: AuditService.diferencias({ habilitada: false }, { habilitada: true }, ['habilitada']),
      });
      await this.avisarAlDueno(config.businessId, !puntos.includes(config.puntoVenta) && puntos.length > 0);
      return habilitadaAt;
    } catch (e) {
      // Lo normal mientras no se haya aceptado la delegación: ARCA dice que no.
      if (!(e instanceof ArcaError)) this.logger.warn(`No se pudo comprobar la habilitación de ARCA: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  }

  /**
   * Para el cron: prueba los negocios que están esperando. Así quedan
   * habilitados solos cuando se acepta la delegación, sin que nadie entre.
   * Cada uno como mucho cada MINUTOS_ENTRE_PRUEBAS.
   */
  async habilitarPendientes(ahora = new Date()) {
    if (!this.leerCredenciales()) return { probados: 0, habilitados: 0 };
    const pendientes = await this.prisma.arcaConfig.findMany({
      where: { habilitadaAt: null, updatedAt: { gt: new Date(ahora.getTime() - DIAS_DE_ESPERA * 86_400_000) } },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });
    // Sin columna nueva: cada corrida (cada 5 minutos) toma a lo sumo unos pocos, rotando.
    const turno = Math.floor(ahora.getTime() / (5 * 60_000));
    const tanda = pendientes.length <= POR_CORRIDA ? pendientes : Array.from({ length: POR_CORRIDA }, (_, i) => pendientes[(turno * POR_CORRIDA + i) % pendientes.length]);
    let habilitados = 0;
    for (const config of tanda) if (await this.habilitarSiArcaConfirma(config)) habilitados++;
    return { probados: tanda.length, habilitados };
  }

  /** Puntos de venta que ARCA muestra para el CUIT, renovando el acceso si el guardado es anterior a la delegación. */
  private async puntosEnArca(cred: CredencialesArca, cuit: string): Promise<number[]> {
    const wsfe = new Wsfe(cred, this.transporte);
    try {
      return await wsfe.puntosDeVenta(await this.auth(cred, cuit));
    } catch (e) {
      if (!(e instanceof ArcaError)) throw e;
      // Si no se puede pedir otro, vale el rechazo de ARCA.
      const nuevo = await this.auth(cred, cuit, true).catch(() => Promise.reject(e));
      return wsfe.puntosDeVenta(nuevo);
    }
  }

  // ── Avisos ─────────────────────────────────────────────────────────────
  // Aceptar la delegación en ARCA es manual (no hay API): sin este correo nadie
  // se entera de que hay una esperando. El del dueño avisa que ya puede facturar.
  // Nunca tiran.

  private async avisarAOrbita(businessId: string, config: ArcaConfig) {
    try {
      const negocio = await this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true } });
      const nombre = negocio?.name ?? 'Un negocio';
      await this.equipo?.avisar({
        evento: 'cuit_para_habilitar',
        titulo: `Delegación de ARCA para aceptar: ${nombre}`,
        cuerpo: 'Pidió facturar con ARCA. Falta aceptarla en ARCA; los pasos están en el correo de alertas.',
        negocioId: businessId,
        asunto: `arca:${businessId}`,
        // Si se equivocó y lo corrige enseguida, es el mismo aviso.
        esperaMs: 60 * 60_000,
      });
      const web = process.env.FRONTEND_URL ?? 'https://orbita.site';
      const cuit = escaparXml(config.cuit);
      await this.mail.sendCustomEmail(
        process.env.ALERTAS_PLATAFORMA_EMAIL ?? 'contacto@orbita-corp.com',
        `${nombre} quiere facturar con ARCA`,
        `<p>${escaparXml(config.razonSocial)} · punto de venta ${config.puntoVenta}</p>` +
          `<p>CUIT del cliente: <strong style="font-size:20px">${cuit}</strong></p>` +
          '<p><a href="https://auth.afip.gob.ar/contribuyente_/login.xhtml"><strong>1. Entrar a ARCA</strong></a> con tu CUIT.</p>' +
          '<p><strong>2. Aceptación de Designación</strong> → <strong>Aceptar</strong> la de ese CUIT.</p>' +
          '<p><strong>3. Administrador de Relaciones</strong> → <strong>Nueva Relación</strong>:</p>' +
          '<ul>' +
          `<li>Representado: ${cuit}</li>` +
          '<li>Servicio → Buscar: ARCA → WebServices → Facturación Electrónica</li>' +
          '<li>Representante → Buscar: tu computador fiscal</li>' +
          '<li>Confirmar</li>' +
          '</ul>' +
          `<p>No hace falta tocar nada más: cuando ARCA muestre el punto de venta ${puntoVentaAsignado(businessId)} para ese CUIT, el negocio se habilita solo y se le avisa. ` +
          `Si no pasa, está el botón «Habilitar CUIT» en <a href="${escaparXml(web)}/superadmin/negocios/${escaparXml(businessId)}">el negocio</a>.</p>`,
      );
    } catch (e) {
      this.logger.warn(`No se pudo avisar la activación de ARCA: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private async avisarAlDueno(businessId: string, faltaPuntoVenta: boolean) {
    try {
      const dueno = await this.prisma.member.findFirst({
        where: { businessId, role: { name: 'owner' }, status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
        select: { email: true },
      });
      if (!dueno) return;
      await this.mail.sendCustomEmail(
        dueno.email,
        'Ya podés facturar con ARCA',
        faltaPuntoVenta
          ? '<p>Tu CUIT ya está habilitado, pero falta el punto de venta. Entrá a tu panel, abrí <strong>Facturas</strong> y tocá «Probar conexión con ARCA» para ver qué corregir.</p>'
          : '<p>Tu CUIT ya está habilitado y comprobamos la conexión con ARCA.</p><p>Abrí la venta o el turno que quieras facturar y tocá «Facturar».</p>',
      );
    } catch (e) {
      this.logger.warn(`No se pudo avisar al dueño que ya puede facturar: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /** Chequeo de punta a punta: qué falta para poder facturar. */
  async verificar(businessId: string) {
    const cred = this.credenciales();
    const config = await this.prisma.arcaConfig.findUnique({ where: { businessId } });
    const pasos: { clave: string; titulo: string; ok: boolean; detalle: string | null }[] = [];
    const paso = (clave: string, titulo: string, ok: boolean, detalle: string | null = null) => {
      pasos.push({ clave, titulo, ok, detalle });
    };
    const fin = () => ({ listo: pasos.every((p) => p.ok), pasos });

    paso('datos', 'Datos fiscales cargados', Boolean(config), config ? null : 'Completá y guardá el formulario.');
    if (!config) return fin();
    const habilitada = Boolean(config.habilitadaAt) || Boolean(await this.habilitarSiArcaConfirma(config));
    paso(
      'habilitacion',
      'CUIT comprobado en ARCA',
      habilitada,
      habilitada
        ? null
        : `Se comprueba solo cuando existan el punto de venta ${puntoVentaAsignado(businessId)} y el permiso a Órbita. Si los acabás de hacer, puede demorar unas horas.`,
    );
    // Sin habilitar no se consulta nada en ARCA con ese CUIT.
    if (!habilitada) return fin();

    const wsfe = new Wsfe(cred, this.transporte);
    try {
      const auth = await this.auth(cred, config.cuit);
      await wsfe.ultimoAutorizado(auth, config.puntoVenta, config.condicionIva === 'MONOTRIBUTO' ? 11 : 6);
      paso('delegacion', 'Delegación en ARCA', true);
      const puntos = await wsfe.puntosDeVenta(auth);
      // En homologación ARCA no lista puntos de venta: cualquiera sirve.
      const ok = puntos.includes(config.puntoVenta) || (cred.entorno === 'homologacion' && puntos.length === 0);
      paso(
        'punto-de-venta',
        `Punto de venta ${config.puntoVenta} para web services`,
        ok,
        ok ? null : puntos.length ? `Tus puntos de venta de web services son: ${puntos.join(', ')}.` : 'ARCA no encuentra un punto de venta de web services en tu CUIT.',
      );
    } catch (e) {
      const detalle =
        e instanceof ArcaError
          ? explicarError(e.codigo, e.message)
          : e instanceof ServiceUnavailableException
            ? e.message // problema del certificado de Órbita, no del comercio
            : 'ARCA no respondió. Probá de nuevo en unos minutos.';
      paso('delegacion', 'Delegación en ARCA', false, detalle);
    }
    return fin();
  }

  // ── Comprobantes ───────────────────────────────────────────────────────

  private publico(c: ArcaComprobante) {
    return {
      id: c.id,
      orderId: c.orderId,
      reservaId: c.reservaId,
      tipo: c.tipo,
      letra: letraDe(c.tipo),
      esNotaDeCredito: esNotaDeCredito(c.tipo),
      numero: c.numero !== null && c.estado === 'AUTORIZADA' ? numeroFiscal(c.puntoVenta, c.numero) : null,
      estado: c.estado,
      anulada: c.anulada,
      asociadoId: c.asociadoId,
      fecha: c.fecha,
      total: Number(c.total),
      receptorNombre: c.receptorNombre,
      cae: c.cae,
      caeVencimiento: c.caeVencimiento,
      mensaje: c.mensaje,
      dePrueba: c.entorno !== 'produccion',
    };
  }

  async listar(businessId: string, origen: Origen = 'pedido') {
    const filas = await this.prisma.arcaComprobante.findMany({
      where: { businessId, estado: { not: 'RECHAZADA' }, ...(origen === 'turno' ? { reservaId: { not: null } } : { orderId: { not: null } }) },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { order: { select: { orderNumber: true } }, reserva: { select: { clienteNombre: true, fecha: true, servicio: true } } },
    });
    return filas.map(({ order, reserva, ...f }) => ({
      ...this.publico(f),
      orderNumber: order?.orderNumber ?? null,
      turno: reserva ? { cliente: reserva.clienteNombre, fecha: reserva.fecha, servicio: itemsDelTurno(reserva.servicio, 0)[0].descripcion } : null,
    }));
  }

  /** De qué turno es un comprobante, para mirar si quien pide lo alcanza. 404 si no es de un turno de este negocio. */
  async turnoDe(businessId: string, comprobanteId: string): Promise<string> {
    const { reservaId } = await this.buscar(businessId, comprobanteId);
    if (!reservaId) throw new NotFoundException('Comprobante no encontrado');
    return reservaId;
  }

  private async turno(businessId: string, reservaId: string) {
    const r = await this.prisma.reserva.findFirst({
      where: { id: reservaId, businessId, modulo: 'TURNOS' },
      select: { id: true, estado: true, precio: true, servicio: true, fecha: true, clienteNombre: true },
    });
    if (!r) throw new NotFoundException('Ese turno no existe.');
    return r;
  }

  /** La factura de un turno: qué hay emitido y con qué saldría. */
  async delTurno(businessId: string, reservaId: string) {
    const estado = await this.estado(businessId);
    if (!estado.disponible || !estado.config) return { activa: false as const };
    const r = await this.turno(businessId, reservaId);
    return this.ficha(businessId, estado, { reservaId }, Number(r.precio), r.clienteNombre);
  }

  /** Por qué ese turno no se factura (todavía); null si se puede. */
  private porQueNo(r: { estado: string; precio: Prisma.Decimal }): string | null {
    if (r.estado === 'CANCELADA' || r.estado === 'VENCIDA') return 'Un turno cancelado no se factura.';
    if (r.estado === 'AUSENTE') return 'No se factura: no vino.';
    if (r.estado !== 'COMPLETADA') return 'Vas a poder facturarlo cuando lo marques atendido.';
    if (Number(r.precio) <= 0) return 'Este turno no tiene precio para facturar.';
    return null;
  }

  async emitirTurno(businessId: string, memberId: string, reservaId: string, dto: EmitirFacturaDto) {
    const { cred, config } = await this.listoParaEmitir(businessId);
    const r = await this.turno(businessId, reservaId);
    const motivo = this.porQueNo(r);
    if (motivo) throw new UnprocessableEntityException(motivo);
    const total = Number(r.precio);
    return this.facturar(cred, config, memberId, dto, {
      de: { reservaId: r.id },
      total,
      alicuota: config.ivaServicios === 'EXENTO' ? 'EXENTO' : Number(config.ivaServicios as Exclude<IvaServicios, 'EXENTO'>),
      items: itemsDelTurno(r.servicio, total),
      concepto: 2,
      fechaServicio: r.fecha,
    });
  }

  private async pedido(businessId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, businessId, deletedAt: null },
      include: {
        items: true,
        onlineOrderDetails: { select: { shippingCost: true, buyerName: true } },
        customer: { select: { firstName: true, lastName: true } },
      },
    });
    if (!order) throw new NotFoundException('Pedido no encontrado');
    return order;
  }

  async delPedido(businessId: string, orderId: string) {
    const estado = await this.estado(businessId);
    if (!estado.disponible || !estado.config) return { activa: false as const };
    const order = await this.pedido(businessId, orderId);
    const nombre = order.customer
      ? `${order.customer.firstName} ${order.customer.lastName ?? ''}`.trim()
      : (order.onlineOrderDetails?.buyerName ?? '');
    return this.ficha(businessId, estado, { orderId }, Number(order.total), nombre);
  }

  private async ficha(
    businessId: string,
    estado: { habilitada: boolean; topeConsumidorFinal: number; config: ArcaConfig | null },
    de: Venta['de'],
    total: number,
    nombreSugerido: string,
  ) {
    const comprobantes = await this.prisma.arcaComprobante.findMany({ where: { businessId, ...de }, orderBy: { createdAt: 'desc' } });
    return {
      activa: true as const,
      habilitada: estado.habilitada,
      condicionEmisor: estado.config!.condicionIva,
      topeConsumidorFinal: estado.topeConsumidorFinal,
      total,
      nombreSugerido,
      comprobantes: comprobantes.map((c) => this.publico(c)),
    };
  }

  private async listoParaEmitir(businessId: string) {
    const cred = this.credenciales();
    const config = await this.prisma.arcaConfig.findUnique({ where: { businessId } });
    if (!config?.habilitadaAt) throw new UnprocessableEntityException('La facturación de tu negocio todavía no está habilitada.');
    return { cred, config };
  }

  async emitir(businessId: string, memberId: string, orderId: string, dto: EmitirFacturaDto) {
    const { cred, config } = await this.listoParaEmitir(businessId);
    const order = await this.pedido(businessId, orderId);
    if (order.status === 'CANCELLED') throw new UnprocessableEntityException('No se factura un pedido cancelado.');
    const total = Number(order.total);
    if (total <= 0) throw new UnprocessableEntityException('El pedido no tiene importe para facturar.');

    const items = itemsDelPedido({
      total,
      envio: Number(order.onlineOrderDetails?.shippingCost ?? 0),
      items: order.items.map((i) => ({
        productName: i.productName,
        variantLabel: i.variantLabel,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
        editedPrice: i.editedPrice === null ? null : Number(i.editedPrice),
      })),
    });
    return this.facturar(cred, config, memberId, dto, { de: { orderId }, total, alicuota: Number(order.ivaRatePercent ?? 21), items });
  }

  /** Lo común a un pedido y a un turno: la letra, a quién, los importes, y pedirle el CAE a ARCA. */
  private async facturar(cred: CredencialesArca, config: ArcaConfig, memberId: string, dto: EmitirFacturaDto, v: Venta) {
    const { businessId } = config;
    let receptor, tipo, importes;
    try {
      receptor = validarReceptor(config.condicionIva, dto, v.total, topeConsumidorFinal());
      tipo = tipoDeFactura(config.condicionIva, receptor.condicion);
      importes = calcularImportes(v.total, tipo, v.alicuota);
    } catch (e) {
      if (e instanceof ReglaFiscal) throw new BadRequestException(e.message);
      throw e;
    }

    const creado = await this.crear({
      businessId,
      ...v.de,
      entorno: cred.entorno,
      cuit: config.cuit,
      puntoVenta: config.puntoVenta,
      tipo,
      fecha: fechaArgentina(new Date()),
      concepto: v.concepto ?? config.concepto,
      fechaServicio: v.fechaServicio ?? null,
      docTipo: receptor.docTipo,
      docNro: receptor.docNro,
      condicionReceptor: receptor.condicion,
      receptorNombre: receptor.nombre,
      total: importes.total,
      neto: importes.neto,
      iva: importes.iva,
      alicuotaId: importes.alicuotaId,
      emisor: this.fotoEmisor(config) as unknown as Prisma.InputJsonValue,
      items: v.items as unknown as Prisma.InputJsonValue,
      memberId,
    });
    return this.autorizar(creado.id, businessId);
  }

  /** Nota de crédito por el total: es la forma de anular una factura. */
  async anular(businessId: string, memberId: string, comprobanteId: string) {
    this.credenciales();
    const f = await this.buscar(businessId, comprobanteId);
    if (f.estado !== 'AUTORIZADA' || f.anulada || esNotaDeCredito(f.tipo)) {
      throw new UnprocessableEntityException('Solo se puede anular una factura autorizada que no esté anulada.');
    }
    const nota = await this.crear({
      businessId,
      orderId: f.orderId,
      reservaId: f.reservaId,
      entorno: f.entorno,
      cuit: f.cuit,
      puntoVenta: f.puntoVenta,
      tipo: notaDeCreditoDe(f.tipo),
      asociadoId: f.id,
      fecha: fechaArgentina(new Date()),
      concepto: f.concepto,
      fechaServicio: f.fechaServicio,
      docTipo: f.docTipo,
      docNro: f.docNro,
      condicionReceptor: f.condicionReceptor,
      receptorNombre: f.receptorNombre,
      total: f.total,
      neto: f.neto,
      iva: f.iva,
      alicuotaId: f.alicuotaId,
      emisor: f.emisor as Prisma.InputJsonValue,
      items: f.items as Prisma.InputJsonValue,
      memberId,
    });
    return this.autorizar(nota.id, businessId);
  }

  async reintentar(businessId: string, comprobanteId: string) {
    this.credenciales();
    const c = await this.buscar(businessId, comprobanteId);
    if (c.estado !== 'PENDIENTE') return this.publico(c);
    return this.autorizar(c.id, businessId);
  }

  async pdf(businessId: string, comprobanteId: string): Promise<{ nombre: string; contenido: Buffer }> {
    const c = await this.buscar(businessId, comprobanteId);
    if (c.estado !== 'AUTORIZADA' || !c.cae || !c.caeVencimiento || c.numero === null) {
      throw new UnprocessableEntityException('El comprobante todavía no está autorizado.');
    }
    const contenido = await pdfDeFactura({
      ...c,
      numero: c.numero,
      cae: c.cae,
      caeVencimiento: c.caeVencimiento,
      total: Number(c.total),
      neto: Number(c.neto),
      iva: Number(c.iva),
      emisor: c.emisor as unknown as EmisorFactura,
      items: c.items as unknown as ItemFactura[],
    });
    const prefijo = esNotaDeCredito(c.tipo) ? 'nota-de-credito' : 'factura';
    return { nombre: `${prefijo}-${letraDe(c.tipo)}-${numeroFiscal(c.puntoVenta, c.numero)}.pdf`, contenido };
  }

  // ── Emisión ────────────────────────────────────────────────────────────

  private fotoEmisor(c: ArcaConfig): EmisorFactura {
    return {
      razonSocial: c.razonSocial,
      domicilio: c.domicilio,
      condicionIva: c.condicionIva,
      ingresosBrutos: c.ingresosBrutos,
      inicioActividades: c.inicioActividades,
    };
  }

  private async buscar(businessId: string, id: string) {
    const c = await this.prisma.arcaComprobante.findFirst({ where: { id, businessId } });
    if (!c) throw new NotFoundException('Comprobante no encontrado');
    return c;
  }

  private async crear(data: Prisma.ArcaComprobanteUncheckedCreateInput) {
    try {
      return await this.prisma.arcaComprobante.create({ data });
    } catch (e) {
      // Índices parciales de la migración: una factura viva por pedido o turno, una nota por factura.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Ya tiene un comprobante emitido o pendiente.');
      }
      throw e;
    }
  }

  private async autorizar(id: string, businessId: string) {
    const cred = this.credenciales();
    const comp = await this.buscar(businessId, id);
    if (comp.entorno !== cred.entorno) throw new UnprocessableEntityException('Ese comprobante es de otro entorno de ARCA.');
    const clave: Secuencia = { entorno: comp.entorno, cuit: comp.cuit, puntoVenta: comp.puntoVenta, tipo: comp.tipo };
    await this.tomarCandado(clave);
    try {
      return this.publico(await this.pedirCae(cred, id, businessId, clave));
    } finally {
      await this.prisma.arcaSecuencia
        .update({ where: { entorno_cuit_puntoVenta_tipo: clave }, data: { bloqueadaHasta: null } })
        .catch((e) => this.logger.error(`No se pudo soltar el candado de numeración: ${(e as Error).message}`));
    }
  }

  private async tomarCandado(clave: Secuencia) {
    await this.prisma.arcaSecuencia.createMany({ data: [clave], skipDuplicates: true });
    for (let intento = 0; intento < 20; intento++) {
      const ahora = new Date();
      const { count } = await this.prisma.arcaSecuencia.updateMany({
        where: { ...clave, OR: [{ bloqueadaHasta: null }, { bloqueadaHasta: { lt: ahora } }] },
        data: { bloqueadaHasta: new Date(ahora.getTime() + DURACION_CANDADO_MS) },
      });
      if (count === 1) return;
      await esperar(500);
    }
    throw new ConflictException('Se está emitiendo otra factura. Probá de nuevo en un momento.');
  }

  /** Con el candado tomado. */
  private async pedirCae(cred: CredencialesArca, id: string, businessId: string, clave: Secuencia): Promise<ArcaComprobante> {
    const wsfe = new Wsfe(cred, this.transporte);
    let numeroEnviado = false;
    try {
      let auth = await this.auth(cred, clave.cuit);

      // Antes de dar un número: resolver lo que quedó a medias en la misma
      // secuencia (este comprobante u otro que ARCA puede haber autorizado sin
      // que llegara la respuesta). De paso es la primera llamada: si el ticket
      // venció, se renueva acá.
      const aMedias = await this.prisma.arcaComprobante.findMany({
        where: { ...clave, estado: 'PENDIENTE', numero: { not: null } },
      });
      let ultimo: number;
      try {
        for (const p of aMedias) await this.conciliar(wsfe, auth, p);
        ultimo = await wsfe.ultimoAutorizado(auth, clave.puntoVenta, clave.tipo);
      } catch (e) {
        if (!(e instanceof ArcaError) || !/expir|venc/i.test(e.message)) throw e;
        auth = await this.auth(cred, clave.cuit, true);
        for (const p of aMedias) await this.conciliar(wsfe, auth, p);
        ultimo = await wsfe.ultimoAutorizado(auth, clave.puntoVenta, clave.tipo);
      }

      let comp = await this.buscar(businessId, id);
      if (comp.estado !== 'PENDIENTE') return comp;

      // El número se guarda ANTES de pedir el CAE: si se corta, se sabe cuál consultar.
      const fecha = fechaArgentina(new Date());
      comp = await this.prisma.arcaComprobante.update({ where: { id }, data: { numero: ultimo + 1, fecha, mensaje: null } });
      const asociado = comp.asociadoId ? await this.buscar(businessId, comp.asociadoId) : null;
      numeroEnviado = true;

      const r = await wsfe.solicitarCae(auth, {
        puntoVenta: comp.puntoVenta,
        tipo: comp.tipo,
        numero: ultimo + 1,
        concepto: comp.concepto,
        docTipo: comp.docTipo,
        docNro: comp.docNro,
        fecha: aammdd(fecha),
        fechaServicio: comp.fechaServicio ? aammdd(comp.fechaServicio) : undefined,
        total: Number(comp.total),
        neto: Number(comp.neto),
        iva: Number(comp.iva),
        alicuotaId: comp.alicuotaId,
        condicionReceptor: comp.condicionReceptor,
        asociado: asociado
          ? { tipo: asociado.tipo, puntoVenta: asociado.puntoVenta, numero: asociado.numero!, cuit: asociado.cuit, fecha: aammdd(asociado.fecha) }
          : undefined,
      });

      if (!r.aprobado) {
        const [m] = r.mensajes;
        return this.rechazar(id, businessId, m ? explicarError(m.codigo, m.texto) : 'ARCA rechazó el comprobante.');
      }
      const observaciones = r.mensajes.map((m) => `${m.texto} (${m.codigo})`).join(' · ') || null;
      return this.marcarAutorizado(comp, r.cae!, r.caeVencimiento!, observaciones);
    } catch (e) {
      // 500 a 502 son fallas internas de ARCA: no dicen si procesó el pedido.
      const caida = e instanceof ArcaNoResponde || (e instanceof ArcaError && ['500', '501', '502'].includes(e.codigo));
      if (!caida) {
        if (e instanceof ArcaError) return this.rechazar(id, businessId, explicarError(e.codigo, e.message));
        throw e;
      }
      this.logger.warn(`ARCA sin respuesta (comprobante ${id}): ${(e as Error).message}`);
      // Si el número ya se había enviado, puede haberse autorizado igual.
      if (numeroEnviado) {
        try {
          await this.conciliar(wsfe, await this.auth(cred, clave.cuit), await this.buscar(businessId, id));
        } catch (otro) {
          this.logger.warn(`No se pudo consultar el comprobante ${id}: ${(otro as Error).message}`);
        }
      }
      const comp = await this.buscar(businessId, id);
      if (comp.estado !== 'PENDIENTE') return comp;
      return this.prisma.arcaComprobante.update({ where: { id }, data: { mensaje: SIN_RESPUESTA } });
    }
  }

  /** ¿ARCA tiene el número que se intentó? Si es este, se recupera el CAE; si no, se libera. */
  private async conciliar(wsfe: Wsfe, auth: AuthWsfe, p: ArcaComprobante): Promise<void> {
    if (p.numero === null || p.estado !== 'PENDIENTE') return;
    const enArca = await wsfe.consultar(auth, p.puntoVenta, p.tipo, p.numero);
    const esEste =
      enArca && Math.abs(enArca.total - Number(p.total)) < 0.005 && enArca.docTipo === p.docTipo && Number(enArca.docNro) === Number(p.docNro);
    if (esEste) {
      await this.marcarAutorizado({ ...p, fecha: conGuiones(enArca.fecha) }, enArca.cae, enArca.caeVencimiento, null);
    } else {
      await this.prisma.arcaComprobante.update({ where: { id: p.id, businessId: p.businessId }, data: { numero: null } });
    }
  }

  private rechazar(id: string, businessId: string, mensaje: string) {
    return this.prisma.arcaComprobante.update({ where: { id, businessId }, data: { estado: 'RECHAZADA', numero: null, mensaje } });
  }

  private async marcarAutorizado(comp: ArcaComprobante, cae: string, vence: string, mensaje: string | null) {
    const esNota = Boolean(comp.asociadoId);
    const autorizado = await this.prisma.arcaComprobante.update({
      where: { id: comp.id, businessId: comp.businessId },
      data: { estado: 'AUTORIZADA', cae, caeVencimiento: conGuiones(vence), fecha: comp.fecha, mensaje },
    });
    if (comp.orderId) {
      await this.prisma.order.update({
        where: { id: comp.orderId, businessId: comp.businessId },
        data: { fiscalNumber: esNota ? null : numeroFiscal(comp.puntoVenta, comp.numero!) },
      });
    }
    if (esNota) await this.prisma.arcaComprobante.update({ where: { id: comp.asociadoId!, businessId: comp.businessId }, data: { anulada: true } });
    await this.audit.registrar({
      businessId: comp.businessId,
      memberId: comp.memberId,
      entityType: 'factura',
      entityId: comp.id,
      action: 'CREATE',
      changes: [{ field: 'comprobante', before: null, after: `${letraDe(comp.tipo)} ${numeroFiscal(comp.puntoVenta, comp.numero!)}` }],
    });
    return autorizado;
  }

  // ── Ticket de acceso ───────────────────────────────────────────────────

  /** El ticket es de Órbita (un certificado) y sirve para todos los negocios que delegaron. */
  private async auth(cred: CredencialesArca, cuit: string, renovar = false): Promise<AuthWsfe> {
    return authDe(await this.ticket(cred, renovar), cuit);
  }

  private async ticket(cred: CredencialesArca, renovar: boolean): Promise<Ticket> {
    const where = { entorno_servicio: { entorno: cred.entorno, servicio: SERVICIO } };
    const guardado = await this.prisma.arcaTicket.findUnique({ where });
    if (!renovar && guardado && guardado.venceAt > new Date(Date.now() + 5 * 60 * 1000)) return guardado;
    try {
      const nuevo = await pedirTicket(cred, this.transporte);
      const datos = { token: nuevo.token, sign: nuevo.sign, venceAt: nuevo.venceAt };
      await this.prisma.arcaTicket.upsert({ where, create: { entorno: cred.entorno, servicio: SERVICIO, ...datos }, update: datos });
      return nuevo;
    } catch (e) {
      // Otra instancia lo pidió a la vez: ARCA no da dos, se usa el que guardó.
      if (e instanceof ArcaError && /alreadyAuthenticated/i.test(e.codigo)) {
        await esperar(2000);
        const otro = await this.prisma.arcaTicket.findUnique({ where });
        if (otro && otro.venceAt > new Date()) return otro;
        throw new ArcaNoResponde('ARCA ya entregó un acceso vigente; hay que esperar unos minutos.');
      }
      if (e instanceof ArcaError) {
        this.logger.error(`WSAA rechazó el certificado de Órbita: ${e.codigo} ${e.message}`);
        throw new ServiceUnavailableException('La facturación electrónica tiene un problema de configuración. Ya quedó registrado.');
      }
      throw e;
    }
  }

  // ── Superadmin ─────────────────────────────────────────────────────────

  async paraHabilitar() {
    const filas = await this.prisma.arcaConfig.findMany({
      orderBy: [{ habilitadaAt: { sort: 'asc', nulls: 'first' } }, { updatedAt: 'desc' }],
      include: { business: { select: { name: true, subdomain: true } } },
      take: 200,
    });
    return filas.map((f) => ({
      businessId: f.businessId,
      negocio: f.business.name,
      subdominio: f.business.subdomain,
      cuit: f.cuit,
      razonSocial: f.razonSocial,
      puntoVenta: f.puntoVenta,
      habilitadaAt: f.habilitadaAt,
    }));
  }

  /**
   * ¿ARCA ya deja facturar por este CUIT? Tira con el motivo si no. Devuelve un
   * aviso si la delegación está bien pero falta el punto de venta (eso lo
   * arregla el comercio, no frena la habilitación).
   */
  private async comprobarEnArca(config: ArcaConfig): Promise<string | null> {
    const cred = this.credenciales();
    let puntos: number[];
    try {
      puntos = await this.puntosEnArca(cred, config.cuit);
    } catch (e) {
      if (e instanceof ServiceUnavailableException) throw e; // certificado de Órbita
      if (e instanceof ArcaError) {
        throw new UnprocessableEntityException(
          `ARCA todavía no deja facturar por el CUIT ${config.cuit}. Revisá la aceptación y la Nueva Relación; si las acabás de hacer, esperá un rato y probá de nuevo. (ARCA ${e.codigo}: ${e.message})`,
        );
      }
      throw new ServiceUnavailableException('ARCA no respondió. Probá de nuevo en unos minutos.');
    }
    // En homologación ARCA no lista puntos de venta: cualquiera sirve.
    if (puntos.includes(config.puntoVenta) || (cred.entorno === 'homologacion' && puntos.length === 0)) return null;
    return `ARCA aceptó la delegación, pero no encuentra el punto de venta ${config.puntoVenta} de web services. Ya se lo avisamos al comercio.`;
  }

  async habilitar(adminId: string, businessId: string, habilitar: boolean) {
    const config = await this.prisma.arcaConfig.findUnique({ where: { businessId } });
    if (!config) throw new NotFoundException('Ese negocio no cargó sus datos fiscales');
    const primeraVez = habilitar && !config.habilitadaAt;
    const aviso = primeraVez ? await this.comprobarEnArca(config) : null;
    await this.prisma.arcaConfig.update({ where: { businessId }, data: { habilitadaAt: habilitar ? new Date() : null } });
    await this.prisma.platformAdminLog.create({
      data: { adminId, action: habilitar ? 'habilitar_arca' : 'deshabilitar_arca', targetType: 'business', targetId: businessId, details: { cuit: config.cuit } },
    });
    if (primeraVez) await this.avisarAlDueno(businessId, aviso !== null);
    return { ok: true, aviso };
  }
}
