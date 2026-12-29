import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma, type PosConfig } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { soloClientesReales } from '../customers/clientes-visibles';
import { buscarSucursalPrincipal } from '../common/utils/sucursal-principal';
import { fechaArgentina, inicioDeDiaArgentina } from '../common/utils/hora-argentina';
import type { MemberContext } from '../common/types/auth-context.type';
import { resumirCaja } from './dominio/caja';
import { sumar } from './dominio/plata';
import type { Promo, PromoHecha } from './dominio/promos';
import type { CambiarClienteDto, GuardarConfigDto, GuardarNegocioDto } from './dto/pos.dto';

const DIA = 24 * 60 * 60 * 1000;
const POR_PAGINA = 60;
const n = (d: Prisma.Decimal | null | undefined): number => Number(d ?? 0);

/** Lo que se lee y lo que se gestiona. Lo que hace la caja (vender, abrir, cobrar) entra por PosOperacionesService. */
@Injectable()
export class PosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** La configuración y la sucursal del negocio. 404 si no es de POS: el módulo no existe para los demás. */
  async contexto(businessId: string) {
    const [config, sucursal] = await Promise.all([
      this.prisma.posConfig.findUnique({ where: { businessId } }),
      buscarSucursalPrincipal(this.prisma, businessId),
    ]);
    if (!config) throw new NotFoundException('Este negocio no tiene el punto de venta.');
    if (!sucursal) throw new UnprocessableEntityException('El negocio no tiene una sucursal cargada.');
    return { config, branchId: sucursal.id };
  }

  /** Todo lo que la caja necesita para vender, también sin internet: lo guarda en el navegador y sigue con eso. */
  async arranque(m: MemberContext) {
    const { businessId } = m;
    const { config, branchId } = await this.contexto(businessId);
    const [negocio, sucursal, variantes, categorias, clientes, vendidos, caja, promos] = await Promise.all([
      this.prisma.business.findUniqueOrThrow({ where: { id: businessId }, select: { name: true, subrubros: true, businessConfig: { select: { cuit: true, legalName: true, whatsapp: true } } } }),
      this.prisma.branch.findUniqueOrThrow({ where: { id: branchId }, select: { address: true } }),
      this.prisma.productVariant.findMany({
        where: { deletedAt: null, isActive: true, product: { businessId, deletedAt: null }, ...(config.varianteLibreId ? { id: { not: config.varianteLibreId } } : {}) },
        select: {
          id: true, productId: true, barcode: true, price: true, cost: true,
          product: { select: { name: true, categoryId: true } },
          optionValues: { select: { optionValue: { select: { value: true } } } },
          stock: { where: { branchId }, select: { quantity: true, stockMin: true } },
        },
        orderBy: [{ product: { name: 'asc' } }, { createdAt: 'asc' }],
      }),
      this.prisma.category.findMany({ where: { businessId, isActive: true }, select: { id: true, name: true }, orderBy: [{ position: 'asc' }, { name: 'asc' }] }),
      this.clientes(businessId),
      this.prisma.orderItem.groupBy({
        by: ['variantId'],
        where: { isConcept: false, order: { businessId, channel: 'POS', status: 'COMPLETED', createdAt: { gte: new Date(Date.now() - 30 * DIA) } } },
        _count: { _all: true },
        orderBy: { _count: { variantId: 'desc' } },
        take: 16,
      }),
      this.cajaAbierta(businessId, branchId),
      this.promos(businessId),
    ]);
    const gestiona = this.puede(m, 'pos.manage');
    return {
      servidor: new Date().toISOString(),
      negocio: {
        nombre: negocio.name, razonSocial: negocio.businessConfig?.legalName ?? null, cuit: negocio.businessConfig?.cuit ?? null,
        direccion: sucursal.address, telefono: negocio.businessConfig?.whatsapp ?? null, subrubros: negocio.subrubros,
      },
      permisos: { gestiona },
      config: this.config(config),
      productos: variantes.map((v) => ({
        id: v.id, productoId: v.productId, nombre: v.product.name,
        detalle: v.optionValues.map((o) => o.optionValue.value).join(' / ') || null,
        codigo: v.barcode, precio: n(v.price), costo: gestiona && v.cost !== null ? n(v.cost) : null, categoriaId: v.product.categoryId,
        // null: no se le lleva el stock.
        stock: v.stock[0]?.quantity ?? null, stockMin: v.stock[0]?.stockMin ?? 0,
      })),
      categorias: categorias.map((c) => ({ id: c.id, nombre: c.name })),
      masVendidos: vendidos.map((v) => v.variantId),
      clientes,
      caja,
      promos,
    };
  }

  /** Todas, también las pausadas y las que no empezaron: la caja decide con su fecha, aunque pase la medianoche sin internet. */
  async promos(businessId: string): Promise<Promo[]> {
    const dia = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
    const filas = await this.prisma.posPromo.findMany({ where: { businessId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    return filas.map((p) => ({
      id: p.id, nombre: p.nombre, lleva: p.lleva, paga: p.paga, descuento: p.descuento, combina: p.combina, variantes: p.variantes, categorias: p.categorias,
      desde: dia(p.desde), hasta: dia(p.hasta), dias: p.dias, activa: p.activa,
    }));
  }

  puede(m: MemberContext, permiso: string): boolean {
    return m.roleName === 'owner' || m.permissions.includes(permiso);
  }

  // ─── Clientes y fiado ─────────────────────────────────────────────────────

  async clientes(businessId: string, soloId?: string) {
    const [clientes, saldos] = await Promise.all([
      this.prisma.customer.findMany({
        where: { businessId, deletedAt: null, ...(soloId ? { id: soloId } : { AND: [soloClientesReales] }) },
        select: { id: true, firstName: true, lastName: true, phone: true, posFiadoCuenta: { select: { limite: true } } },
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      }),
      this.prisma.posFiadoMovimiento.groupBy({ by: ['customerId'], where: { businessId, ...(soloId ? { customerId: soloId } : {}) }, _sum: { monto: true }, _max: { fecha: true } }),
    ]);
    const saldo = new Map(saldos.map((s) => [s.customerId, s]));
    return clientes.map((c) => ({
      id: c.id, nombre: [c.firstName, c.lastName].filter(Boolean).join(' '), telefono: c.phone,
      limite: c.posFiadoCuenta?.limite != null ? n(c.posFiadoCuenta.limite) : null,
      saldo: n(saldo.get(c.id)?._sum.monto), ultimo: saldo.get(c.id)?._max.fecha ?? null,
    }));
  }

  async cuenta(businessId: string, customerId: string) {
    await this.contexto(businessId);
    const [cliente] = await this.clientes(businessId, customerId);
    if (!cliente) throw new NotFoundException('No encontramos a ese cliente.');
    const movimientos = await this.prisma.posFiadoMovimiento.findMany({
      where: { businessId, customerId }, orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }], take: 200,
      select: { id: true, tipo: true, monto: true, metodo: true, nota: true, fecha: true, member: { select: { name: true } }, order: { select: { orderNumber: true, items: { select: { productName: true, quantity: true } } } } },
    });
    return {
      cliente,
      movimientos: movimientos.map((x) => ({
        id: x.id, tipo: x.tipo, monto: n(x.monto), metodo: x.metodo, nota: x.nota, fecha: x.fecha, quien: x.member?.name ?? null,
        venta: x.order ? { numero: x.order.orderNumber, detalle: x.order.items.map((i) => `${i.quantity} ${i.productName}`).join(', ') } : null,
      })),
    };
  }

  async cambiarCliente(m: MemberContext, customerId: string, dto: CambiarClienteDto) {
    const { businessId } = m;
    await this.contexto(businessId);
    const existe = await this.prisma.customer.findFirst({ where: { id: customerId, businessId, deletedAt: null }, select: { id: true } });
    if (!existe) throw new NotFoundException('No encontramos a ese cliente.');
    const limite = dto.limite ?? null;
    await this.prisma.$transaction([
      this.prisma.customer.update({ where: { id: customerId }, data: { firstName: dto.nombre, lastName: null, phone: dto.telefono?.trim() || null } }),
      this.prisma.posFiadoCuenta.upsert({ where: { customerId }, create: { customerId, businessId, limite }, update: { limite } }),
    ]);
    return (await this.clientes(businessId, customerId))[0];
  }

  // ─── Caja ─────────────────────────────────────────────────────────────────

  async cajaAbierta(businessId: string, branchId: string) {
    const caja = await this.prisma.posCaja.findFirst({ where: { businessId, branchId, cerradaEn: null }, select: { id: true } });
    return caja ? this.caja(businessId, caja.id) : null;
  }

  /** Una caja con su cuenta hecha. Lo que tendría que haber sale de las ventas y los movimientos, siempre. */
  async caja(businessId: string, id: string) {
    const c = await this.prisma.posCaja.findFirst({
      where: { id, businessId },
      include: {
        abiertaPor: { select: { name: true } }, cerradaPor: { select: { name: true } },
        movimientos: { orderBy: { fecha: 'desc' }, include: { member: { select: { name: true } } } },
      },
    });
    if (!c) throw new NotFoundException('No encontramos esa caja.');
    const [pagos, devoluciones, fiado, ventas, anuladas] = await Promise.all([
      this.prisma.payment.groupBy({ by: ['method'], where: { businessId, order: { posVenta: { cajaId: id } } }, _sum: { amount: true } }),
      this.prisma.payment.groupBy({ by: ['method'], where: { businessId, order: { posVenta: { anuladaEnCajaId: id } } }, _sum: { amount: true } }),
      this.prisma.posFiadoMovimiento.groupBy({ by: ['metodo'], where: { businessId, cajaId: id, tipo: 'PAGO' }, _sum: { monto: true } }),
      this.prisma.order.aggregate({ where: { businessId, posVenta: { cajaId: id, anuladaEn: null } }, _sum: { total: true }, _count: { _all: true } }),
      this.prisma.posVenta.count({ where: { businessId, cajaId: id, anuladaEn: { not: null } } }),
    ]);
    const fiadoVendido = await this.prisma.posVenta.aggregate({ where: { businessId, cajaId: id, anuladaEn: null }, _sum: { fiado: true } });
    const deTipo = (tipo: 'INGRESO' | 'RETIRO') => c.movimientos.filter((x) => x.tipo === tipo).map((x) => n(x.monto));
    const resumen = resumirCaja({
      montoInicial: n(c.montoInicial),
      pagos: pagos.map((p) => ({ metodo: p.method, monto: n(p._sum.amount) })),
      devoluciones: devoluciones.map((p) => ({ metodo: p.method, monto: n(p._sum.amount) })),
      // En la cuenta del cliente un pago resta: acá es plata que entró.
      cobrosFiado: fiado.map((p) => ({ metodo: p.metodo ?? 'CASH', monto: -n(p._sum.monto) })),
      ingresos: deTipo('INGRESO'), retiros: deTipo('RETIRO'),
    });
    const contado = c.contado !== null ? n(c.contado) : null;
    return {
      id: c.id, abiertaEn: c.abiertaEn, abiertaPor: c.abiertaPor?.name ?? null, cerradaEn: c.cerradaEn, cerradaPor: c.cerradaPor?.name ?? null,
      montoInicial: n(c.montoInicial), contado, nota: c.nota,
      diferencia: contado === null ? null : Math.round((contado - resumen.esperado) * 100) / 100,
      ventas: { cantidad: ventas._count._all, total: n(ventas._sum.total), fiado: n(fiadoVendido._sum.fiado), anuladas },
      ...resumen,
      movimientos: c.movimientos.map((x) => ({ id: x.id, clase: x.tipo, monto: n(x.monto), concepto: x.concepto, fecha: x.fecha, quien: x.member?.name ?? null })),
    };
  }

  async cierres(businessId: string) {
    await this.contexto(businessId);
    const cajas = await this.prisma.posCaja.findMany({ where: { businessId, cerradaEn: { not: null } }, orderBy: { abiertaEn: 'desc' }, take: 30, select: { id: true } });
    // De a cinco: cada caja son varias consultas y no hace falta ocupar todas las conexiones para una lista.
    const lista: Awaited<ReturnType<PosService['caja']>>[] = [];
    for (let i = 0; i < cajas.length; i += 5) lista.push(...(await Promise.all(cajas.slice(i, i + 5).map((c) => this.caja(businessId, c.id)))));
    return lista;
  }

  // ─── Ventas ───────────────────────────────────────────────────────────────

  async ventas(businessId: string, fecha = fechaArgentina(new Date()), pagina = 1) {
    await this.contexto(businessId);
    const desde = inicioDeDiaArgentina(fecha);
    const rango = { gte: desde, lt: new Date(desde.getTime() + DIA) };
    const where: Prisma.PosVentaWhereInput = { businessId, fecha: rango };
    const [filas, cantidad, vigentes, medios] = await Promise.all([
      this.prisma.posVenta.findMany({
        where, orderBy: [{ fecha: 'desc' }, { id: 'asc' }], skip: (pagina - 1) * POR_PAGINA, take: POR_PAGINA,
        include: {
          member: { select: { name: true } }, anuladaPor: { select: { name: true } },
          order: {
            select: {
              id: true, orderNumber: true, subtotal: true, discountTotal: true, total: true,
              customer: { select: { id: true, firstName: true, lastName: true } },
              items: { select: { variantId: true, productName: true, variantLabel: true, quantity: true, unitPrice: true, isConcept: true } },
              payments: { select: { method: true, amount: true } },
            },
          },
        },
      }),
      this.prisma.posVenta.count({ where }),
      this.prisma.order.aggregate({ where: { businessId, posVenta: { fecha: rango, anuladaEn: null } }, _sum: { total: true }, _count: { _all: true } }),
      this.prisma.payment.groupBy({ by: ['method'], where: { businessId, order: { posVenta: { fecha: rango, anuladaEn: null } } }, _sum: { amount: true } }),
    ]);
    const fiado = await this.prisma.posVenta.aggregate({ where: { ...where, anuladaEn: null }, _sum: { fiado: true } });
    return {
      fecha, pagina, paginas: Math.max(1, Math.ceil(cantidad / POR_PAGINA)), cantidad,
      resumen: {
        ventas: vigentes._count._all, total: n(vigentes._sum.total), fiado: n(fiado._sum.fiado),
        porMedio: medios.map((x) => ({ metodo: x.method, monto: n(x._sum.amount) })).sort((a, b) => b.monto - a.monto),
      },
      ventas: filas.map((v) => {
        const promos = v.promos as unknown as PromoHecha[];
        return {
          id: v.id, numero: v.order.orderNumber, fecha: v.fecha, quien: v.member?.name ?? null, sinConexion: v.sinConexion, avisos: v.avisos,
          cliente: v.order.customer ? { id: v.order.customer.id, nombre: [v.order.customer.firstName, v.order.customer.lastName].filter(Boolean).join(' ') } : null,
          subtotal: n(v.order.subtotal), promos, descuento: sumar(n(v.order.discountTotal), ...promos.map((p) => -p.monto)), total: n(v.order.total), fiado: n(v.fiado),
          recibido: v.recibido === null ? null : n(v.recibido),
          renglones: v.order.items.map((i) => ({ varianteId: i.isConcept ? null : i.variantId, nombre: i.productName, detalle: i.variantLabel, cantidad: i.quantity, precio: n(i.unitPrice) })),
          pagos: v.order.payments.map((p) => ({ metodo: p.method, monto: n(p.amount) })),
          anulada: v.anuladaEn ? { fecha: v.anuladaEn, quien: v.anuladaPor?.name ?? null } : null,
        };
      }),
    };
  }

  /** Deja la venta sin efecto: vuelve el stock, se devuelve la plata desde la caja abierta y se descuenta lo fiado. */
  async anular(m: MemberContext, id: string) {
    const { businessId, memberId } = m;
    const { branchId } = await this.contexto(businessId);
    const v = await this.prisma.posVenta.findFirst({
      where: { id, businessId },
      include: { order: { include: { payments: true, stockMovements: true, arcaComprobantes: { where: { estado: { not: 'RECHAZADA' }, anulada: false } } } } },
    });
    if (!v) throw new NotFoundException('No encontramos esa venta.');
    if (v.anuladaEn) return { id };
    if (v.order.arcaComprobantes.length) throw new UnprocessableEntityException('Esta venta tiene una factura. Hacé primero la nota de crédito.');
    const caja = await this.prisma.posCaja.findFirst({ where: { businessId, branchId, cerradaEn: null }, select: { id: true } });
    if (!caja && v.order.payments.some((p) => p.method === 'CASH')) throw new UnprocessableEntityException('Abrí la caja para poder devolver el efectivo.');

    await this.prisma.$transaction(async (tx) => {
      // El que llega primero la anula: dos clics (o dos personas) no devuelven dos veces.
      const gano = await tx.posVenta.updateMany({ where: { id, anuladaEn: null }, data: { anuladaEn: new Date(), anuladaPorId: memberId, anuladaEnCajaId: caja?.id ?? null } });
      if (!gano.count) return;
      await tx.order.update({ where: { id: v.orderId }, data: { status: 'CANCELLED', statusHistory: { create: { status: 'CANCELLED' } } } });
      await tx.payment.updateMany({ where: { orderId: v.orderId }, data: { status: 'REFUNDED' } });
      const salidas = v.order.stockMovements.filter((s) => s.type === 'SALIDA').sort((a, b) => a.variantId.localeCompare(b.variantId));
      for (const s of salidas) await tx.variantStock.updateMany({ where: { variantId: s.variantId, branchId: s.branchId }, data: { quantity: { increment: -s.quantity } } });
      if (salidas.length) {
        await tx.stockMovement.createMany({
          data: salidas.map((s) => ({ businessId, branchId: s.branchId, variantId: s.variantId, type: 'ENTRADA' as const, quantity: -s.quantity, reason: `Anulación de la venta #${v.order.orderNumber}`, orderId: v.orderId, createdBy: memberId })),
        });
      }
      if (n(v.fiado) > 0 && v.order.customerId) {
        await tx.posFiadoMovimiento.create({
          data: { id: crypto.randomUUID(), businessId, customerId: v.order.customerId, tipo: 'ANULACION', monto: v.fiado.negated(), orderId: v.orderId, cajaId: caja?.id ?? null, fecha: new Date(), memberId },
        });
      }
    }, { timeout: 15_000 });
    await this.audit.registrar({ businessId, memberId, entityType: 'pos_venta', entityId: id, action: 'UPDATE', changes: [{ field: 'anulada', before: false, after: true }] });
    return { id };
  }

  // ─── Configuración ────────────────────────────────────────────────────────

  async guardarConfig(m: MemberContext, dto: GuardarConfigDto) {
    const { businessId } = m;
    await this.contexto(businessId);
    const c = await this.prisma.$transaction(async (tx) => {
      if (dto.subrubros) await tx.business.update({ where: { id: businessId }, data: { subrubros: dto.subrubros } });
      return tx.posConfig.update({
        where: { businessId },
        // Un campo que no vino queda como estaba (undefined).
        data: { anchoTicket: dto.anchoTicket, leyendaTicket: dto.leyendaTicket?.trim() || null, modulos: dto.modulos, vista: dto.vista },
      });
    });
    return this.config(c);
  }

  /** El nombre, la dirección y el teléfono son los del negocio, no una copia del POS. */
  async guardarNegocio({ businessId }: MemberContext, dto: GuardarNegocioDto) {
    const { branchId } = await this.contexto(businessId);
    const whatsapp = dto.telefono || null;
    await this.prisma.$transaction([
      this.prisma.business.update({ where: { id: businessId }, data: { name: dto.nombre } }),
      this.prisma.storefrontConfig.updateMany({ where: { businessId }, data: { storeName: dto.nombre } }),
      this.prisma.branch.update({ where: { id: branchId }, data: { address: dto.direccion || null } }),
      this.prisma.businessConfig.upsert({ where: { businessId }, create: { businessId, whatsapp }, update: { whatsapp } }),
    ]);
    return { ok: true };
  }

  private config(c: PosConfig) {
    return { anchoTicket: c.anchoTicket, leyendaTicket: c.leyendaTicket, modulos: c.modulos, vista: c.vista };
  }
}
