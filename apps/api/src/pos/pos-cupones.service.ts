import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { codigoDeCupon } from './dominio/cupones';
import type { MiembroPos } from './dominio/sucursal';
import { PosService } from './pos.service';
import type { GuardarCuponDto } from './dto/pos.dto';

const MAXIMO = 200;
const dia = (v: string | null | undefined) => (v ? new Date(`${v}T00:00:00.000Z`) : null);

/** Los códigos de descuento del mostrador. Acá solo se cargan: los aplica la caja (dominio/cupones.ts). */
@Injectable()
export class PosCuponesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pos: PosService,
    private readonly audit: AuditService,
  ) {}

  async guardar({ businessId, memberId }: MiembroPos, id: string | null, dto: GuardarCuponDto) {
    await this.pos.contexto(businessId);
    const codigo = codigoDeCupon(dto.codigo);
    if (!!dto.porcentaje === !!dto.monto) throw new BadRequestException('Poné cuánto descuenta: un porcentaje o un importe.');
    const [desde, hasta] = [dia(dto.desde), dia(dto.hasta)];
    if (desde && hasta && hasta < desde) throw new BadRequestException('Termina antes de empezar.');
    if (!id && (await this.prisma.posCupon.count({ where: { businessId } })) >= MAXIMO) throw new BadRequestException(`Se pueden tener hasta ${MAXIMO} cupones. Borrá alguno que ya no uses.`);
    const data = { codigo, porcentaje: dto.porcentaje ?? null, monto: dto.monto ?? null, minimo: dto.minimo || null, desde, hasta, usosMax: dto.usosMax ?? null, activo: dto.activo };
    try {
      if (id) {
        const { count } = await this.prisma.posCupon.updateMany({ where: { id, businessId }, data });
        if (!count) throw new NotFoundException('No encontramos ese cupón.');
      }
      const quedo = id ?? (await this.prisma.posCupon.create({ data: { ...data, businessId }, select: { id: true } })).id;
      await this.audit.registrar({ businessId, memberId, entityType: 'pos_cupon', entityId: quedo, action: id ? 'UPDATE' : 'CREATE' });
      return { id: quedo };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new BadRequestException(`Ya hay un cupón «${codigo}».`);
      throw e;
    }
  }

  /** Las ventas que lo usaron guardan el código y lo que descontó: no pierden nada. */
  async borrar({ businessId, memberId }: MiembroPos, id: string) {
    const { count } = await this.prisma.posCupon.deleteMany({ where: { id, businessId } });
    if (!count) throw new NotFoundException('No encontramos ese cupón.');
    await this.audit.registrar({ businessId, memberId, entityType: 'pos_cupon', entityId: id, action: 'DELETE' });
    return { id };
  }
}
