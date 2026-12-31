import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { MiembroPos } from './dominio/sucursal';
import { sumar } from './dominio/plata';
import { PosService } from './pos.service';
import type { GuardarProveedorDto } from './dto/pos.dto';

/** A quién se le compra: sus datos, lo que se le compró y lo que se le debe. La deuda sale de las compras, no se guarda. */
@Injectable()
export class PosProveedoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pos: PosService,
    private readonly audit: AuditService,
  ) {}

  async lista(businessId: string) {
    await this.pos.contexto(businessId);
    const [proveedores, sumas] = await Promise.all([
      this.prisma.supplier.findMany({ where: { businessId }, orderBy: { name: 'asc' }, select: { id: true, name: true, contact: true, phone: true, email: true } }),
      this.prisma.posEntrada.groupBy({ by: ['supplierId'], where: { businessId, tipo: 'COMPRA', supplierId: { not: null } }, _count: true, _sum: { total: true, pagado: true, devuelto: true }, _max: { fecha: true } }),
    ]);
    const suma = new Map(sumas.map((s) => [s.supplierId, s]));
    return proveedores.map((p) => {
      const s = suma.get(p.id);
      const total = sumar(Number(s?._sum.total ?? 0), -Number(s?._sum.devuelto ?? 0));
      return {
        id: p.id, nombre: p.name, contacto: p.contact, telefono: p.phone, email: p.email,
        compras: s?._count ?? 0, total, /** Negativo: quedó plata a favor por algo que se le devolvió. */ debe: sumar(total, -Number(s?._sum.pagado ?? 0)), ultima: s?._max.fecha?.toISOString().slice(0, 10) ?? null,
      };
    });
  }

  async guardar(m: MiembroPos, id: string | null, dto: GuardarProveedorDto) {
    const { businessId, memberId } = m;
    await this.pos.contexto(businessId);
    // Al anotar una compra se busca por el nombre: dos iguales mezclarían las deudas.
    if (await this.prisma.supplier.findFirst({ where: { businessId, name: { equals: dto.nombre, mode: 'insensitive' }, ...(id ? { id: { not: id } } : {}) }, select: { id: true } })) {
      throw new ConflictException('Ya tenés un proveedor con ese nombre.');
    }
    const data = { name: dto.nombre, contact: dto.contacto || null, phone: dto.telefono || null, email: dto.email || null };
    if (id) {
      const { count } = await this.prisma.supplier.updateMany({ where: { id, businessId }, data });
      if (!count) throw new NotFoundException('No encontramos a ese proveedor.');
    }
    const guardado = id ?? (await this.prisma.supplier.create({ data: { businessId, ...data }, select: { id: true } })).id;
    await this.audit.registrar({ businessId, memberId, entityType: 'supplier', entityId: guardado, action: id ? 'UPDATE' : 'CREATE' });
    return { id: guardado };
  }

  /** Va cubriendo las compras más viejas. No se le puede pagar más de lo que se le debe. */
  async pagar(m: MiembroPos, id: string, monto: number) {
    const { businessId, memberId } = m;
    await this.pos.contexto(businessId);
    if (!(await this.prisma.supplier.findFirst({ where: { id, businessId }, select: { id: true } }))) throw new NotFoundException('No encontramos a ese proveedor.');
    await this.prisma.$transaction(async (tx) => {
      // Se traban sus compras: dos pagos a la vez no cubren dos veces la misma.
      const compras = await tx.$queryRaw<{ id: string; falta: string }[]>`
        SELECT "id", ("total" - "devuelto" - "pagado")::text AS falta FROM "pos_entradas"
        WHERE "business_id" = ${businessId} AND "supplier_id" = ${id} AND "tipo" = 'COMPRA' AND "pagado" < "total" - "devuelto" ORDER BY "fecha", "created_at", "id" FOR UPDATE`;
      if (monto > sumar(...compras.map((c) => Number(c.falta)))) throw new UnprocessableEntityException('Es más de lo que le debés.');
      let queda = monto;
      for (const c of compras) {
        if (queda <= 0) break;
        const parte = Math.min(queda, Number(c.falta));
        await tx.posEntrada.updateMany({ where: { id: c.id, businessId }, data: { pagado: { increment: parte } } });
        queda = sumar(queda, -parte);
      }
    });
    await this.audit.registrar({ businessId, memberId, entityType: 'supplier', entityId: id, action: 'UPDATE', changes: [{ field: 'pago', before: null, after: monto }] });
    return { id };
  }

  async borrar(m: MiembroPos, id: string) {
    const { businessId, memberId } = m;
    await this.pos.contexto(businessId);
    const p = await this.prisma.supplier.findFirst({ where: { id, businessId }, select: { _count: { select: { posEntradas: true, stockMovements: true } } } });
    if (!p) throw new NotFoundException('No encontramos a ese proveedor.');
    if (p._count.posEntradas || p._count.stockMovements) throw new UnprocessableEntityException('Ya le compraste: se queda para no perder esas compras.');
    await this.prisma.supplier.deleteMany({ where: { id, businessId } });
    await this.audit.registrar({ businessId, memberId, entityType: 'supplier', entityId: id, action: 'DELETE' });
    return { id };
  }
}
