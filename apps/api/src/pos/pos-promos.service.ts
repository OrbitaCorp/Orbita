import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { MemberContext } from '../common/types/auth-context.type';
import { PosService } from './pos.service';
import type { GuardarPromoDto } from './dto/pos.dto';

const MAXIMO = 100;
/** AAAA-MM-DD a la fecha de la columna. 31 de febrero no existe: JavaScript lo pasaría a marzo sin avisar. */
function dia(v: string | null | undefined): Date | null {
  if (!v) return null;
  const d = new Date(`${v}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw new BadRequestException('Esa fecha no es válida.');
  return d;
}

/** Las promociones por cantidad del mostrador. Acá solo se cargan: las aplica la caja (dominio/promos.ts). */
@Injectable()
export class PosPromosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pos: PosService,
    private readonly audit: AuditService,
  ) {}

  async guardar({ businessId, memberId }: MemberContext, id: string | null, dto: GuardarPromoDto) {
    await this.pos.contexto(businessId);
    if (dto.paga >= dto.lleva) throw new BadRequestException('Tiene que pagar menos de las que lleva.');
    const desde = dia(dto.desde);
    const hasta = dia(dto.hasta);
    if (desde && hasta && hasta < desde) throw new BadRequestException('Termina antes de empezar.');
    // Lo que se borró después de cargar la promoción (o no es de este negocio) se descarta sin hacer ruido.
    const [variantes, categorias, cuantas] = await Promise.all([
      this.prisma.productVariant.findMany({ where: { id: { in: dto.variantes }, deletedAt: null, product: { businessId, deletedAt: null } }, select: { id: true } }),
      this.prisma.category.findMany({ where: { id: { in: dto.categorias }, businessId }, select: { id: true } }),
      id ? 0 : this.prisma.posPromo.count({ where: { businessId } }),
    ]);
    if (!variantes.length && !categorias.length) throw new BadRequestException('Elegí en qué productos vale.');
    if (cuantas >= MAXIMO) throw new BadRequestException(`Se pueden tener hasta ${MAXIMO} promociones. Borrá alguna que ya no uses.`);
    const data = {
      nombre: dto.nombre, lleva: dto.lleva, paga: dto.paga, descuento: dto.descuento, combina: dto.combina, activa: dto.activa,
      variantes: variantes.map((v) => v.id), categorias: categorias.map((c) => c.id), desde, hasta, dias: [...dto.dias].sort(),
    };
    if (id) {
      const { count } = await this.prisma.posPromo.updateMany({ where: { id, businessId }, data });
      if (!count) throw new NotFoundException('No encontramos esa promoción.');
    }
    const quedo = id ?? (await this.prisma.posPromo.create({ data: { ...data, businessId }, select: { id: true } })).id;
    await this.audit.registrar({ businessId, memberId, entityType: 'pos_promo', entityId: quedo, action: id ? 'UPDATE' : 'CREATE' });
    return { id: quedo };
  }

  /** Las ventas que la usaron guardan su nombre y lo que descontó: no pierden nada. */
  async borrar({ businessId, memberId }: MemberContext, id: string) {
    const { count } = await this.prisma.posPromo.deleteMany({ where: { id, businessId } });
    if (!count) throw new NotFoundException('No encontramos esa promoción.');
    await this.audit.registrar({ businessId, memberId, entityType: 'pos_promo', entityId: id, action: 'DELETE' });
    return { id };
  }
}
