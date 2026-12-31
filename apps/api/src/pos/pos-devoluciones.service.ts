import { BadRequestException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { comoSeDevuelve, repartir, type RenglonDevuelto } from './dominio/devolucion';
import { aCentavos, aPesos, sumar } from './dominio/plata';
import type { MiembroPos } from './dominio/sucursal';
import { gastarLotes } from './pos-stock';
import { PosService } from './pos.service';
import type { DevolverVentaDto } from './dto/pos.dto';

/** Devolver una parte de una venta. Si vuelve todo sin haber devuelto nada antes, se anula (PosService.anular). */
@Injectable()
export class PosDevolucionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pos: PosService,
    private readonly audit: AuditService,
  ) {}

  /**
   * El importe lo propone la caja y lo puede cambiar quien atiende: con promociones o descuentos, cuánto vale lo que
   * vuelve es una decisión del negocio. Acá se cuida que nunca pase de lo que queda sin devolver de esa venta.
   */
  async devolver(m: MiembroPos, ventaId: string, dto: DevolverVentaDto) {
    const { businessId, memberId } = m;
    const { branchId } = await this.pos.contexto(m);
    const quedo = await this.prisma.$transaction(async (tx) => {
      // La venta queda tomada: dos personas no devuelven lo mismo a la vez, y repetir el pedido encuentra lo ya hecho.
      const [tomada] = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "pos_ventas" WHERE "id" = ${ventaId} AND "business_id" = ${businessId} FOR UPDATE`;
      if (!tomada) throw new NotFoundException('No encontramos esa venta.');
      const v = await tx.posVenta.findFirstOrThrow({
        where: { id: ventaId, businessId },
        include: {
          devoluciones: true,
          order: { select: { id: true, orderNumber: true, total: true, customerId: true, items: true, arcaComprobantes: { where: { estado: { not: 'RECHAZADA' }, anulada: false }, select: { id: true } } } },
        },
      });
      if (v.devoluciones.some((d) => d.id === dto.id)) return null;
      if (v.anuladaEn) throw new UnprocessableEntityException('Esa venta está anulada: ya se devolvió entera.');
      if (v.order.arcaComprobantes.length) throw new UnprocessableEntityException('Esta venta tiene una factura. Hacé primero la nota de crédito.');

      const devueltas = v.devoluciones.flatMap((d) => d.renglones as unknown as RenglonDevuelto[]);
      const vuelven = dto.renglones.map(({ itemId, cantidad }) => {
        const item = v.order.items.find((i) => i.id === itemId);
        if (!item) throw new BadRequestException('Uno de los productos no es de esa venta.');
        const quedan = item.quantity - devueltas.reduce((t, d) => t + (d.itemId === itemId ? d.cantidad : 0), 0);
        if (cantidad > quedan) throw new BadRequestException(quedan > 0 ? `De «${item.productName}» quedan ${quedan} sin devolver.` : `«${item.productName}» ya se devolvió.`);
        return { item, cantidad };
      });
      const sinDevolver = sumar(Number(v.order.total), ...v.devoluciones.map((d) => -Number(d.monto)));
      if (aCentavos(dto.monto) > aCentavos(sinDevolver)) throw new BadRequestException(`De esta venta quedan $ ${sinDevolver.toLocaleString('es-AR')} sin devolver.`);

      const { fiado, enMano } = comoSeDevuelve(dto.monto, sumar(Number(v.fiado), ...v.devoluciones.map((d) => -Number(d.fiado))));
      const caja = await tx.posCaja.findFirst({ where: { businessId, branchId, puesto: dto.puesto ?? '', cerradaEn: null }, select: { id: true } });
      if (!caja && enMano > 0 && dto.metodo === 'CASH') throw new UnprocessableEntityException('Abrí la caja para poder devolver el efectivo.');

      const importes = repartir(dto.monto, vuelven.map((x) => aCentavos(Number(x.item.unitPrice)) * x.cantidad));
      const renglones: RenglonDevuelto[] = vuelven.map(({ item, cantidad }, i) => ({
        itemId: item.id, varianteId: item.isConcept ? null : item.variantId, nombre: item.productName, detalle: item.variantLabel, cantidad, importe: importes[i], milesimas: item.medidaUnidad ? item.medidaMilesimas : null,
      }));
      await tx.posDevolucion.create({
        data: { id: dto.id, businessId, ventaId, cajaId: caja?.id ?? null, memberId, renglones: renglones as unknown as Prisma.InputJsonValue, monto: dto.monto, metodo: enMano > 0 ? dto.metodo : null, fiado, repone: dto.repone },
      });
      if (fiado > 0 && v.order.customerId) {
        await tx.posFiadoMovimiento.create({
          data: { id: crypto.randomUUID(), businessId, customerId: v.order.customerId, tipo: 'ANULACION', monto: -fiado, nota: 'Devolución', orderId: v.order.id, cajaId: caja?.id ?? null, fecha: new Date(), memberId },
        });
      }
      await this.reponer(tx, m, branchId, v.order, vuelven, dto.repone);
      return { numero: v.order.orderNumber, enMano, fiado };
    }, { timeout: 20_000 });
    if (quedo) await this.audit.registrar({ businessId, memberId, entityType: 'pos_venta', entityId: ventaId, action: 'UPDATE', changes: [{ field: 'devuelto', before: null, after: aPesos(aCentavos(dto.monto)) }] });
    return { id: dto.id };
  }

  /**
   * Lo que vuelve entra al stock de la sucursal donde se devuelve, si ahí se le lleva. Si está roto o vencido entra y
   * sale como merma: así la venta queda bien y se sabe cuánto se perdió.
   */
  private async reponer(tx: Prisma.TransactionClient, { businessId, memberId }: MiembroPos, branchId: string, orden: { id: string; orderNumber: number }, vuelven: { item: { variantId: string; isConcept: boolean; medidaMilesimas: number | null; medidaUnidad: string | null }; cantidad: number }[], repone: boolean) {
    const suma = new Map<string, { cantidad: number; porMedida: boolean }>();
    for (const { item, cantidad } of vuelven) {
      if (item.isConcept) continue;
      const antes = suma.get(item.variantId)?.cantidad ?? 0;
      suma.set(item.variantId, { cantidad: antes + (item.medidaUnidad ? (item.medidaMilesimas ?? 0) : cantidad), porMedida: !!item.medidaUnidad });
    }
    // Siempre en el mismo orden, como las ventas: dos pedidos a la vez no se traban entre ellos.
    for (const [variantId, { cantidad, porMedida }] of [...suma].sort(([a], [b]) => a.localeCompare(b))) {
      const v = await tx.productVariant.findFirst({ where: { id: variantId, product: { businessId }, stock: { some: { branchId } } }, select: { product: { select: { unidadMedida: true } } } });
      if (!v) continue;
      // Si después de venderlo pasó de unidad a kilo (o al revés), vuelve en lo que se cuenta hoy.
      const vuelve = Math.round((cantidad * (v.product.unidadMedida ? 1000 : 1)) / (porMedida ? 1000 : 1));
      if (!vuelve) continue;
      const base = { businessId, branchId, variantId, createdBy: memberId };
      if (repone) {
        await gastarLotes(tx, businessId, variantId, branchId);
        await tx.variantStock.updateMany({ where: { variantId, branchId }, data: { quantity: { increment: vuelve } } });
      }
      await tx.stockMovement.create({ data: { ...base, type: 'ENTRADA', quantity: vuelve, reason: `Devolución de la venta #${orden.orderNumber}`, orderId: orden.id } });
      if (!repone) await tx.stockMovement.create({ data: { ...base, type: 'AJUSTE', quantity: -vuelve, reason: `Merma: devolución de la venta #${orden.orderNumber}` } });
    }
  }
}
