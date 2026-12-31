import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { MiembroPos } from './dominio/sucursal';
import { sumar } from './dominio/plata';
import { PosService } from './pos.service';
import { dia } from './pos-mercaderia.service';
import type { GuardarGastoDto } from './dto/pos.dto';

const TOPE = 500;

/** Lo que cuesta tener abierto (alquiler, luz, sueldos). La mercadería no va acá: es una compra. */
@Injectable()
export class PosGastosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pos: PosService,
    private readonly audit: AuditService,
  ) {}

  async lista(businessId: string, desde: string, hasta: string) {
    await this.pos.contexto(businessId);
    if (desde > hasta) throw new BadRequestException('Elegí primero el día en que empieza.');
    const where = { businessId, fecha: { gte: dia(desde), lte: dia(hasta) } };
    const [filas, categorias] = await Promise.all([
      this.prisma.posGasto.findMany({ where, orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }], take: TOPE, include: { member: { select: { name: true } } } }),
      this.prisma.posGasto.groupBy({ by: ['categoria'], where, _sum: { monto: true } }),
    ]);
    const porCategoria = categorias.map((c) => ({ nombre: c.categoria, total: Number(c._sum.monto ?? 0) })).sort((a, b) => b.total - a.total);
    return {
      total: sumar(...porCategoria.map((c) => c.total)),
      porCategoria,
      gastos: filas.map((g) => ({ id: g.id, fecha: g.fecha.toISOString().slice(0, 10), categoria: g.categoria, detalle: g.detalle, monto: Number(g.monto), quien: g.member?.name ?? null })),
    };
  }

  async guardar(m: MiembroPos, id: string | null, dto: GuardarGastoDto) {
    const { businessId, memberId } = m;
    await this.pos.contexto(businessId);
    // «luz» y «Luz» son lo mismo: queda como se escribió la primera vez.
    const igual = await this.prisma.posGasto.findFirst({ where: { businessId, categoria: { equals: dto.categoria, mode: 'insensitive' }, ...(id ? { id: { not: id } } : {}) }, select: { categoria: true } });
    const data = { fecha: dia(dto.fecha), categoria: igual?.categoria ?? dto.categoria, detalle: dto.detalle || null, monto: dto.monto };
    if (id) {
      const { count } = await this.prisma.posGasto.updateMany({ where: { id, businessId }, data });
      if (!count) throw new NotFoundException('Ese gasto ya no está.');
    }
    const guardado = id ?? (await this.prisma.posGasto.create({ data: { businessId, memberId, ...data }, select: { id: true } })).id;
    await this.audit.registrar({ businessId, memberId, entityType: 'pos_gasto', entityId: guardado, action: id ? 'UPDATE' : 'CREATE' });
    return { id: guardado };
  }

  async borrar(m: MiembroPos, id: string) {
    const { businessId, memberId } = m;
    await this.pos.contexto(businessId);
    const { count } = await this.prisma.posGasto.deleteMany({ where: { id, businessId } });
    if (!count) throw new NotFoundException('Ese gasto ya no está.');
    await this.audit.registrar({ businessId, memberId, entityType: 'pos_gasto', entityId: id, action: 'DELETE' });
    return { id };
  }
}
