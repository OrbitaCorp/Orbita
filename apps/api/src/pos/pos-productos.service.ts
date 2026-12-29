import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { MemberContext } from '../common/types/auth-context.type';
import { PosService } from './pos.service';
import type { AjustarStockDto, GuardarProductoDto } from './dto/pos.dto';

const slugDe = (nombre: string) => nombre.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-+|-+$)/g, '');

/**
 * Los productos del mostrador: nombre, precio, código de barras y stock. Son los mismos Product de Tienda, cargados en
 * borrador: así no aparecen en ninguna vidriera pública. El día que un negocio tenga las dos cosas, publicar un producto
 * del mostrador será cambiarle el estado.
 */
@Injectable()
export class PosProductosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pos: PosService,
    private readonly audit: AuditService,
  ) {}

  async crear(m: MemberContext, dto: GuardarProductoDto) {
    const { businessId, memberId } = m;
    const { branchId } = await this.pos.contexto(businessId);
    const codigo = await this.codigoLibre(businessId, dto.codigo);
    const categoryId = await this.categoria(businessId, dto.categoria);
    const stock = dto.stock ?? null;
    const p = await this.prisma.product.create({
      data: {
        businessId, name: dto.nombre, basePrice: dto.precio, cost: dto.costo ?? null, status: 'DRAFT', categoryId,
        variants: {
          create: {
            price: dto.precio, cost: dto.costo ?? null, barcode: codigo, isDefault: true,
            ...(stock !== null ? { stock: { create: { branchId, quantity: stock, stockMin: dto.stockMin ?? 0 } } } : {}),
            ...(stock ? { stockMovements: { create: { businessId, branchId, type: 'ENTRADA' as const, quantity: stock, reason: 'Carga inicial', createdBy: memberId } } } : {}),
          },
        },
      },
      select: { id: true, variants: { select: { id: true } } },
    });
    await this.audit.registrar({ businessId, memberId, entityType: 'product', entityId: p.id, action: 'CREATE' });
    return { id: p.variants[0].id, productoId: p.id };
  }

  async cambiar(m: MemberContext, id: string, dto: GuardarProductoDto) {
    const { businessId, memberId } = m;
    const { branchId } = await this.pos.contexto(businessId);
    const v = await this.buscar(businessId, id);
    const codigo = await this.codigoLibre(businessId, dto.codigo, id);
    const categoryId = await this.categoria(businessId, dto.categoria);
    const unica = v.product._count.variants === 1;
    await this.prisma.$transaction(async (tx) => {
      await tx.product.update({ where: { id: v.productId }, data: { name: dto.nombre, categoryId, ...(unica ? { basePrice: dto.precio, cost: dto.costo ?? null } : {}) } });
      await tx.productVariant.update({ where: { id }, data: { price: dto.precio, cost: dto.costo ?? null, barcode: codigo } });
      // El mínimo se guarda si se le lleva el stock; la cantidad se cambia aparte, para que quede el movimiento.
      await tx.variantStock.updateMany({ where: { variantId: id, branchId }, data: { stockMin: dto.stockMin ?? 0 } });
    });
    await this.audit.registrar({
      businessId, memberId, entityType: 'product', entityId: v.productId, action: 'UPDATE',
      changes: [
        ...(v.product.name !== dto.nombre ? [{ field: 'name', before: v.product.name, after: dto.nombre }] : []),
        ...(Number(v.price) !== dto.precio ? [{ field: 'price', before: Number(v.price), after: dto.precio }] : []),
        ...(v.barcode !== codigo ? [{ field: 'barcode', before: v.barcode, after: codigo }] : []),
      ],
    });
    return { id, productoId: v.productId };
  }

  /** `sumar`: llegó mercadería. `contar`: se contó y hay tanto. `dejar`: no se le lleva más el stock. */
  async ajustarStock(m: MemberContext, id: string, dto: AjustarStockDto) {
    const { businessId, memberId } = m;
    const { branchId } = await this.pos.contexto(businessId);
    await this.buscar(businessId, id);
    if (dto.accion === 'dejar') {
      await this.prisma.variantStock.deleteMany({ where: { variantId: id, branchId } });
      return { id, stock: null };
    }
    if (dto.cantidad === undefined) throw new BadRequestException('Falta la cantidad.');
    const cantidad = dto.cantidad;
    if (dto.accion === 'sumar' && cantidad === 0) throw new BadRequestException('La cantidad no puede ser cero.');
    return this.prisma.$transaction(async (tx) => {
      const clave = { variantId_branchId: { variantId: id, branchId } };
      let diferencia = cantidad;
      let stock: number;
      if (dto.accion === 'sumar') {
        stock = (await tx.variantStock.upsert({ where: clave, create: { variantId: id, branchId, quantity: cantidad }, update: { quantity: { increment: cantidad } } })).quantity;
      } else {
        // La fila queda tomada hasta el final: una venta en el medio espera y se descuenta de lo contado.
        const [fila] = await tx.$queryRaw<{ quantity: number }[]>`SELECT "quantity" FROM "variant_stock" WHERE "variant_id" = ${id} AND "branch_id" = ${branchId} FOR UPDATE`;
        diferencia = cantidad - (fila?.quantity ?? 0);
        stock = (await tx.variantStock.upsert({ where: clave, create: { variantId: id, branchId, quantity: cantidad }, update: { quantity: cantidad } })).quantity;
      }
      if (diferencia) {
        await tx.stockMovement.create({
          data: { businessId, branchId, variantId: id, type: dto.accion === 'sumar' && cantidad > 0 ? 'ENTRADA' : 'AJUSTE', quantity: diferencia, reason: dto.accion === 'sumar' ? 'Entrada de mercadería' : 'Conteo', createdBy: memberId },
        });
      }
      return { id, stock };
    });
  }

  async borrar(m: MemberContext, id: string) {
    const { businessId, memberId } = m;
    await this.pos.contexto(businessId);
    const v = await this.buscar(businessId, id);
    const ahora = new Date();
    await this.prisma.$transaction([
      this.prisma.productVariant.update({ where: { id }, data: { deletedAt: ahora, isActive: false } }),
      ...(v.product._count.variants === 1 ? [this.prisma.product.update({ where: { id: v.productId }, data: { deletedAt: ahora } })] : []),
    ]);
    await this.audit.registrar({ businessId, memberId, entityType: 'product', entityId: v.productId, action: 'DELETE' });
    return { id };
  }

  private async buscar(businessId: string, id: string) {
    const v = await this.prisma.productVariant.findFirst({
      where: { id, deletedAt: null, product: { businessId, deletedAt: null } },
      select: { id: true, productId: true, price: true, barcode: true, product: { select: { name: true, _count: { select: { variants: { where: { deletedAt: null } } } } } } },
    });
    if (!v) throw new NotFoundException('No encontramos ese producto.');
    return v;
  }

  /** Dos productos con el mismo código harían que el lector traiga cualquiera de los dos. */
  private async codigoLibre(businessId: string, crudo: string | null | undefined, salvo?: string): Promise<string | null> {
    const codigo = crudo?.replace(/\s+/g, '') || null;
    if (!codigo) return null;
    const otro = await this.prisma.productVariant.findFirst({
      where: { barcode: codigo, deletedAt: null, product: { businessId, deletedAt: null }, ...(salvo ? { id: { not: salvo } } : {}) },
      select: { product: { select: { name: true } } },
    });
    if (otro) throw new BadRequestException(`Ese código ya lo tiene «${otro.product.name}».`);
    return codigo;
  }

  /** La categoría se escribe: si no existe, se crea. */
  private async categoria(businessId: string, nombre: string | null | undefined): Promise<string | null> {
    const limpio = nombre?.trim().replace(/\s+/g, ' ');
    if (!limpio) return null;
    const slug = slugDe(limpio);
    if (!slug) throw new BadRequestException('El nombre de la categoría tiene que tener al menos una letra o un número.');
    const buscar = () => this.prisma.category.findFirst({ where: { businessId, slug }, select: { id: true } });
    const existe = await buscar();
    if (existe) return existe.id;
    try {
      return (await this.prisma.category.create({ data: { businessId, name: limpio, slug }, select: { id: true } })).id;
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      return (await buscar())?.id ?? null;
    }
  }
}
