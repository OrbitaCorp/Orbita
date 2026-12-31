import { ConflictException, HttpException, Injectable, Logger, NotFoundException, ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common';
import * as QRCode from 'qrcode';
import { Prisma, type PosCobro, type PosCobroEstado, type PosCobroProveedor } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { MemberContext } from '../common/types/auth-context.type';
import type { Aviso, Novedad, Procesador } from './cobro';
import { CloverProcesador } from './clover.procesador';
import { MercadopagoProcesador } from './mercadopago.procesador';
import { NaveProcesador } from './nave.procesador';
import { PaywayProcesador } from './payway.procesador';
import type { CrearCobroDto } from './dto/pos-cobros.dto';

const UN_DIA = 24 * 60 * 60 * 1000;
/** Lo que puede tardar, como mucho, un pedido al proveedor con sus reintentos. Mientras tanto nadie más pide el mismo cobro. */
const EN_VUELO_MS = 60_000;

/** Lo que ve la caja. `imagen`: el QR, mientras se espera. `dudoso`: no se sabe si llegó al posnet; si lo pagan, lo cuenta el aviso. */
export interface CobroVisible { id: string; proveedor: PosCobroProveedor; monto: number; medio: string; estado: PosCobroEstado; vence: Date; enPosnet: boolean; aprobado: boolean; devolviendo: boolean; dudoso: boolean; motivo: string | null; imagen: string | null }
type Visto = PosCobro & Pick<Novedad, 'enPosnet' | 'aprobado' | 'noDevuelto'>;

/**
 * Cobrar desde la caja del punto de venta: el QR con el importe en la pantalla, o el importe mandado a un posnet. Es igual para todos
 * los proveedores; lo propio de cada uno está en su procesador. La plata va directo a la cuenta del negocio, y quien dice si se pagó
 * es el proveedor, preguntándole: nunca lo que mande la caja.
 */
@Injectable()
export class PosCobrosService {
  private readonly logger = new Logger(PosCobrosService.name);
  private readonly procesadores: Record<PosCobroProveedor, Procesador>;

  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, mercadopago: MercadopagoProcesador, payway: PaywayProcesador, nave: NaveProcesador, clover: CloverProcesador) {
    this.procesadores = { MERCADOPAGO: mercadopago, PAYWAY: payway, NAVE: nave, CLOVER: clover };
  }

  async crear(m: MemberContext, dto: CrearCobroDto): Promise<CobroVisible> {
    const { businessId } = m;
    const id = dto.id.toLowerCase();
    let c = await this.prisma.posCobro.findUnique({ where: { id } });
    const otraVez = !!c;
    if (c) {
      const sirve = c.businessId === businessId && Number(c.monto) === dto.monto && (c.ordenId || c.estado === 'PENDIENTE');
      if (!sirve) throw new ConflictException('Ese cobro ya no sirve. Probá de nuevo.');
      if (c.ordenId) return this.mostrar(await this.alDia(c));
      // Lo está pidiendo otro intento en este momento: pedirlo a la vez lo podría cobrar dos veces. La caja sigue preguntando.
      const { count } = await this.prisma.posCobro.updateMany({ where: { id, businessId, ordenId: null, estado: 'PENDIENTE', OR: [{ pedidoEn: null }, { pedidoEn: { lt: new Date(Date.now() - EN_VUELO_MS) } }] }, data: { pedidoEn: new Date() } });
      if (!count) return this.mostrar(await this.cobro(businessId, id));
    } else {
      const { puesto = '', medio = 'QR', proveedor = 'MERCADOPAGO' } = dto;
      const { posnet, minutos } = await this.procesadores[proveedor].destino(businessId, puesto, medio);
      // Primero la fila: si la orden se crea y se corta la respuesta, el cobro no queda sin rastro.
      c = await this.prisma.posCobro.create({ data: { id, businessId, puesto, proveedor, monto: dto.monto, medio, cuotas: dto.cuotas, posnet, vence: new Date(Date.now() + minutos * 60_000), pedidoEn: new Date(), memberId: m.memberId } })
        .catch((e: unknown) => { if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return null; throw e; });
      // Se pidió dos veces a la vez: sigue como el segundo pedido de un cobro que ya está.
      if (!c) return this.crear(m, dto);
    }
    try {
      const { ordenId, qr } = await this.procesadores[c.proveedor].pedir(c, otraVez);
      if (ordenId) return this.mostrar(await this.prisma.posCobro.update({ where: { id, businessId }, data: { ordenId, qr } }));
      // Sin tocar la orden: el aviso del proveedor pudo ponerla en el medio.
      await this.prisma.posCobro.updateMany({ where: { id, businessId, ordenId: null }, data: { pedidoEn: null } });
      return this.mostrar(await this.cobro(businessId, id));
    } catch (e) {
      // Si no contestó no se sabe si llegó (y puede estar en el posnet): queda pendiente, y pedirlo de nuevo con el mismo id sigue
      // ese mismo. Si dijo que no, el cobro no existe.
      const dijoQueNo = e instanceof HttpException && !(e instanceof ServiceUnavailableException);
      await this.prisma.posCobro.updateMany({ where: { id, businessId, ordenId: null }, data: dijoQueNo ? { estado: 'CANCELADO' } : { pedidoEn: null } });
      throw e;
    }
  }

  async ver(businessId: string, id: string) {
    return this.mostrar(await this.alDia(await this.cobro(businessId, id)));
  }

  /** Deja de esperar el pago. Si justo se pagó, vuelve como pagado: la caja lo suma igual. */
  async cancelar(businessId: string, id: string) {
    const c = await this.cobro(businessId, id);
    if (c.estado !== 'PENDIENTE' || !this.sePuedeVer(c)) return this.mostrar(c);
    return this.mostrar(await this.anotar(c, await this.procesadores[c.proveedor].cancelar(c)));
  }

  /** Lo que se pagó y no quedó en ninguna venta (se cerró la caja antes de tiempo, o el pago entró tarde). */
  async sueltos(businessId: string, puesto = '') {
    const filas = await this.prisma.posCobro.findMany({
      where: { businessId, puesto, ventaId: null, estado: { in: ['PENDIENTE', 'PAGADO'] }, createdAt: { gte: new Date(Date.now() - UN_DIA) } },
      orderBy: { createdAt: 'desc' }, take: 10,
    });
    const alDia = await Promise.all(filas.map((c) => this.alDia(c)));
    return alDia.filter((c) => c.estado === 'PAGADO' && !c.devolviendo).map((c) => ({ id: c.id, proveedor: c.proveedor, monto: Number(c.monto), medio: c.medio, pagadoEn: c.pagadoEn }));
  }

  /** Le devuelve la plata al cliente. Solo de una venta anulada, o de un pago que no quedó en ninguna. */
  async devolver(m: MemberContext, id: string) {
    const { businessId } = m;
    const c = await this.alDia(await this.cobro(businessId, id));
    if (c.estado === 'DEVUELTO') return this.mostrar(c);
    if (c.estado !== 'PAGADO' || !c.ordenId) throw new UnprocessableEntityException('Ese cobro no se pagó: no hay nada para devolver.');
    if (c.ventaId) {
      const venta = await this.prisma.posVenta.findFirst({ where: { id: c.ventaId, businessId }, select: { anuladaEn: true } });
      if (venta && !venta.anuladaEn) throw new UnprocessableEntityException('Para devolverlo, primero anulá la venta.');
    }
    // De a uno: pedirlo dos veces a la vez podría devolver dos veces.
    const { count } = await this.prisma.posCobro.updateMany({ where: { id: c.id, businessId, estado: 'PAGADO', devolviendo: false }, data: { devolviendo: true } });
    if (!count) return this.mostrar(await this.cobro(businessId, id));
    let n: Novedad;
    try { n = await this.procesadores[c.proveedor].devolver(c); } catch (e) {
      await this.prisma.posCobro.updateMany({ where: { id: c.id, businessId }, data: { devolviendo: false } });
      throw e;
    }
    await this.audit.registrar({ businessId, memberId: m.memberId, entityType: 'pos_cobro', entityId: c.id, action: 'UPDATE', changes: [{ field: n.estado === 'DEVUELTO' ? 'devuelto' : 'devolución en el posnet', before: null, after: Number(c.monto) }] });
    return this.mostrar(await this.anotar({ ...c, devolviendo: true }, n));
  }

  /** El aviso de un proveedor, que llega de afuera y sin sesión: solo sirve para ir a preguntarle. Si no contesta, que avise de nuevo. */
  async avisado(proveedor: PosCobroProveedor, aviso: Aviso): Promise<void> {
    const c = await this.prisma.posCobro.findFirst({ where: { id: aviso.cobro, proveedor, estado: 'PENDIENTE' } });
    if (!c) return;
    const p = this.procesadores[proveedor];
    try {
      const n = c.ordenId ? await p.ver(c) : await p.reconocer?.(c, aviso);
      if (n) await this.anotar(c, n);
    } catch (e) {
      if (!(e instanceof HttpException)) throw e;
      this.logger.warn(`No se pudo ver el aviso del cobro ${c.id} de ${proveedor}: ${e.message}`);
      throw new ServiceUnavailableException();
    }
  }

  private async cobro(businessId: string, id: string): Promise<PosCobro> {
    const c = await this.prisma.posCobro.findFirst({ where: { id, businessId } });
    if (!c) throw new NotFoundException('No encontramos ese cobro.');
    return c;
  }
  private sePuedeVer(c: PosCobro) { return !!c.ordenId || this.procesadores[c.proveedor].recuperaSinOrden; }

  /** Le pregunta al proveedor cómo va. Si no contesta queda como estaba, y la caja vuelve a preguntar. */
  private async alDia(c: PosCobro): Promise<Visto> {
    if ((c.estado !== 'PENDIENTE' && !(c.estado === 'PAGADO' && c.devolviendo)) || !this.sePuedeVer(c)) return c;
    try { return await this.anotar(c, await this.procesadores[c.proveedor].ver(c)); } catch (e) {
      if (!(e instanceof HttpException)) throw e;
      this.logger.warn(`No se pudo ver el cobro ${c.id} de ${c.proveedor}: ${e.message}`);
      return c;
    }
  }
  private async anotar(c: PosCobro, n: Novedad): Promise<Visto> {
    const suyo = { id: c.id, businessId: c.businessId };
    const { enPosnet, aprobado, noDevuelto } = n;
    // Siempre desde como estaba: dos preguntas a la vez no se pisan.
    if (c.devolviendo) {
      if (n.estado === 'DEVUELTO' || noDevuelto) await this.prisma.posCobro.updateMany({ where: { ...suyo, estado: 'PAGADO', devolviendo: true }, data: { devolviendo: false, ...(n.estado === 'DEVUELTO' && { estado: 'DEVUELTO' }) } });
    } else if (n.estado !== 'PENDIENTE') {
      await this.prisma.posCobro.updateMany({ where: { ...suyo, estado: 'PENDIENTE' }, data: { estado: n.estado, detalle: n.detalle?.slice(0, 60), ...(!c.ordenId && n.ordenId && { ordenId: n.ordenId }), ...(n.estado === 'PAGADO' && { pagadoEn: new Date(), medio: n.medio ?? c.medio }) } });
    } else {
      if (!c.ordenId && n.ordenId) await this.prisma.posCobro.updateMany({ where: { ...suyo, ordenId: null }, data: { ordenId: n.ordenId } });
      return { ...c, enPosnet, aprobado };
    }
    return { ...(await this.cobro(c.businessId, c.id)), enPosnet, noDevuelto };
  }

  private async mostrar(c: Visto): Promise<CobroVisible> {
    return {
      id: c.id, proveedor: c.proveedor, monto: Number(c.monto), medio: c.medio, estado: c.estado, vence: c.vence, enPosnet: !!c.enPosnet, aprobado: !!c.aprobado, devolviendo: c.devolviendo,
      dudoso: c.estado === 'PENDIENTE' && !c.ordenId && !c.pedidoEn && !!this.procesadores[c.proveedor].reconocer,
      motivo: c.noDevuelto ?? ((c.estado === 'CANCELADO' && c.detalle && this.procesadores[c.proveedor].motivo(c.detalle)) || null),
      imagen: c.estado === 'PENDIENTE' && c.qr ? await QRCode.toDataURL(c.qr, { margin: 2, width: 560, errorCorrectionLevel: 'M' }) : null,
    };
  }
}
