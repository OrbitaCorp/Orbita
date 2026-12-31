import { BadRequestException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { aMostrar } from './dominio/medida';
import type { MiembroPos } from './dominio/sucursal';
import { bajarLote, gastarLotes, guardable, moverStock } from './pos-stock';
import { PosService } from './pos.service';
import type { GuardarSucursalDto, PaseDto } from './dto/pos.dto';

const MAXIMO = 30;
const PASES = 60;
const TX = { timeout: 30_000, maxWait: 15_000 };

/** Lo que pasó de un lugar a otro, como queda guardado. `cantidad` y los lotes van como el stock: en milésimas si es por kilo. */
interface RenglonPase { varianteId: string; nombre: string; unidad: string | null; cantidad: number; lotes: { vence: string; cantidad: number }[] }
const comoFecha = (v: string) => new Date(`${v}T00:00:00.000Z`);

/** Las sucursales y los depósitos del negocio, y la mercadería que pasa de uno a otro. */
@Injectable()
export class PosSucursalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pos: PosService,
    private readonly audit: AuditService,
  ) {}

  async lista(businessId: string) {
    const { principalId } = await this.pos.contexto(businessId);
    const [filas, valor] = await Promise.all([
      this.prisma.branch.findMany({ where: { businessId, isActive: true }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }], select: { id: true, name: true, address: true, esDeposito: true, _count: { select: { posCajas: { where: { cerradaEn: null } } } } } }),
      this.prisma.$queryRaw<{ id: string; productos: number; costo: number }[]>`
        SELECT s."branch_id" AS id, count(*) FILTER (WHERE s."quantity" > 0)::int AS productos,
          coalesce(sum(greatest(s."quantity", 0) / (CASE WHEN p."unidad_medida" IS NULL THEN 1 ELSE 1000.0 END) * coalesce(v."cost", p."cost", 0)), 0)::float8 AS costo
        FROM "variant_stock" s JOIN "product_variants" v ON v."id" = s."variant_id" AND v."deleted_at" IS NULL JOIN "products" p ON p."id" = v."product_id" AND p."deleted_at" IS NULL
        WHERE p."business_id" = ${businessId} GROUP BY 1`,
    ]);
    const suyo = new Map(valor.map((v) => [v.id, v]));
    return filas.map((s) => ({
      id: s.id, nombre: s.name, direccion: s.address, deposito: s.esDeposito, principal: s.id === principalId, cajasAbiertas: s._count.posCajas,
      productos: suyo.get(s.id)?.productos ?? 0, costo: Math.round((suyo.get(s.id)?.costo ?? 0) * 100) / 100,
    }));
  }

  async guardar(m: MiembroPos, id: string | null, dto: GuardarSucursalDto) {
    const { businessId, memberId } = m;
    const { principalId } = await this.pos.contexto(businessId);
    if (dto.deposito && id === principalId) throw new BadRequestException('La principal vende: no puede ser un depósito.');
    const [repetida, cuantas, abierta] = await Promise.all([
      this.prisma.branch.findFirst({ where: { businessId, isActive: true, name: { equals: dto.nombre, mode: 'insensitive' }, ...(id ? { id: { not: id } } : {}) }, select: { id: true } }),
      id ? 0 : this.prisma.branch.count({ where: { businessId, isActive: true } }),
      id && dto.deposito ? this.prisma.posCaja.findFirst({ where: { businessId, branchId: id, cerradaEn: null }, select: { id: true } }) : null,
    ]);
    if (repetida) throw new BadRequestException('Ya tenés una con ese nombre.');
    if (cuantas >= MAXIMO) throw new BadRequestException(`Se pueden tener hasta ${MAXIMO} sucursales.`);
    if (abierta) throw new UnprocessableEntityException('Tiene una caja abierta. Cerrala antes de pasarla a depósito.');
    const data = { name: dto.nombre, address: dto.direccion || null, esDeposito: dto.deposito };
    if (id) {
      const { count } = await this.prisma.branch.updateMany({ where: { id, businessId, isActive: true }, data });
      if (!count) throw new NotFoundException('No encontramos esa sucursal.');
    }
    const quedo = id ?? (await this.prisma.branch.create({ data: { ...data, businessId }, select: { id: true } })).id;
    await this.audit.registrar({ businessId, memberId, entityType: 'branch', entityId: quedo, action: id ? 'UPDATE' : 'CREATE' });
    return { id: quedo };
  }

  /** No se borra: sus ventas y sus cajas siguen en los reportes. */
  async cerrar(m: MiembroPos, id: string) {
    const { businessId, memberId } = m;
    const { principalId } = await this.pos.contexto(businessId);
    if (id === principalId) throw new BadRequestException('La principal no se puede cerrar.');
    const [abierta, conStock] = await Promise.all([
      this.prisma.posCaja.findFirst({ where: { businessId, branchId: id, cerradaEn: null }, select: { id: true } }),
      this.prisma.variantStock.count({ where: { branchId: id, quantity: { gt: 0 }, variant: { deletedAt: null, product: { businessId, deletedAt: null } } } }),
    ]);
    if (abierta) throw new UnprocessableEntityException('Tiene una caja abierta. Cerrala primero.');
    if (conStock) throw new UnprocessableEntityException(`Todavía tiene mercadería (${conStock} ${conStock === 1 ? 'producto' : 'productos'}). Pasala a otra sucursal antes de cerrarla.`);
    const { count } = await this.prisma.branch.updateMany({ where: { id, businessId, isActive: true, isDefault: false }, data: { isActive: false } });
    if (!count) throw new NotFoundException('No encontramos esa sucursal.');
    await this.audit.registrar({ businessId, memberId, entityType: 'branch', entityId: id, action: 'DELETE' });
    return { id };
  }

  /** Cuánto hay ahí de cada producto al que se le lleva la cuenta. */
  async stock(businessId: string, id: string) {
    await this.propia(businessId, id);
    const filas = await this.prisma.variantStock.findMany({
      where: { branchId: id, variant: { deletedAt: null, product: { businessId, deletedAt: null } } },
      select: { variantId: true, quantity: true, variant: { select: { product: { select: { unidadMedida: true } } } } },
    });
    return filas.map((s) => ({ varianteId: s.variantId, stock: aMostrar(s.quantity, s.variant.product.unidadMedida) }));
  }

  /** De un producto, cuánto hay en cada lugar: para decirle al cliente dónde queda. */
  async deUnProducto(businessId: string, varianteId: string) {
    await this.pos.contexto(businessId);
    const filas = await this.prisma.branch.findMany({
      where: { businessId, isActive: true }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      select: { id: true, name: true, variantStock: { where: { variantId: varianteId, variant: { product: { businessId } } }, select: { quantity: true, variant: { select: { product: { select: { unidadMedida: true } } } } } } },
    });
    return filas.map((s) => ({ id: s.id, nombre: s.name, stock: s.variantStock[0] ? aMostrar(s.variantStock[0].quantity, s.variantStock[0].variant.product.unidadMedida) : null }));
  }

  // ─── Pases ────────────────────────────────────────────────────────────────

  async pases(businessId: string) {
    await this.pos.contexto(businessId);
    const filas = await this.prisma.posPase.findMany({
      where: { businessId }, orderBy: { createdAt: 'desc' }, take: PASES,
      include: { desde: { select: { name: true } }, hasta: { select: { name: true } }, member: { select: { name: true } } },
    });
    return filas.map((p) => ({
      id: p.id, fecha: p.createdAt, desde: p.desde.name, hasta: p.hasta.name, nota: p.nota, quien: p.member?.name ?? null, deshecho: p.deshechoEn,
      renglones: (p.renglones as unknown as RenglonPase[]).map((r) => ({ varianteId: r.varianteId, nombre: r.nombre, unidad: r.unidad, cantidad: aMostrar(r.cantidad, r.unidad) })),
    }));
  }

  async pasar(m: MiembroPos, dto: PaseDto) {
    const { businessId, memberId } = m;
    if (dto.desde === dto.hasta) throw new BadRequestException('Elegí dos lugares distintos.');
    const [desde, hasta] = await Promise.all([this.propia(businessId, dto.desde), this.propia(businessId, dto.hasta)]);
    const ids = dto.renglones.map((r) => r.varianteId);
    const variantes = new Map((await this.prisma.productVariant.findMany({
      where: { id: { in: ids }, deletedAt: null, product: { businessId, deletedAt: null } },
      select: { id: true, product: { select: { name: true, unidadMedida: true } }, optionValues: { select: { optionValue: { select: { value: true } } }, orderBy: { optionValue: { option: { position: 'asc' } } } } },
    })).map((v) => [v.id, { nombre: [v.product.name, v.optionValues.map((o) => o.optionValue.value).join(' / ')].filter(Boolean).join(' '), unidad: v.product.unidadMedida }]));
    if (variantes.size !== ids.length) throw new NotFoundException('Uno de los productos ya no está.');
    const pedidos = dto.renglones.map((r) => ({ varianteId: r.varianteId, ...variantes.get(r.varianteId)!, cantidad: guardable(r.cantidad, variantes.get(r.varianteId)!.unidad) }));

    const id = await this.prisma.$transaction(async (tx) => {
      const hay = await this.tomar(tx, ids, [desde.id, hasta.id]);
      const renglones: RenglonPase[] = [];
      for (const r of pedidos.sort((a, b) => a.varianteId.localeCompare(b.varianteId))) {
        const tiene = hay.get(`${r.varianteId}:${desde.id}`);
        if (tiene === undefined) throw new UnprocessableEntityException(`A «${r.nombre}» no se le lleva el stock en ${desde.nombre}. Contá primero cuánto hay.`);
        if (tiene < r.cantidad) throw new UnprocessableEntityException(`En ${desde.nombre} hay ${aMostrar(Math.max(0, tiene), r.unidad)} de «${r.nombre}».`);
        const lotes = await this.lotesQueSalen(tx, businessId, desde.id, r.varianteId, tiene, r.cantidad);
        await this.mover(tx, m, r, desde, hasta, lotes, 'Pase');
        renglones.push({ ...r, lotes });
      }
      return (await tx.posPase.create({ data: { businessId, desdeId: desde.id, hastaId: hasta.id, nota: dto.nota || null, memberId, renglones: renglones as unknown as Prisma.InputJsonValue }, select: { id: true } })).id;
    }, TX);
    await this.audit.registrar({ businessId, memberId, entityType: 'pos_pase', entityId: id, action: 'CREATE' });
    return { id };
  }

  /** Se cargó mal: la mercadería vuelve. Si allá ya se vendió una parte no se puede: el stock quedaría en menos que cero. */
  async deshacer(m: MiembroPos, id: string) {
    const { businessId, memberId } = m;
    await this.pos.contexto(businessId);
    const p = await this.prisma.posPase.findFirst({ where: { id, businessId }, include: { desde: { select: { id: true, name: true, isActive: true } }, hasta: { select: { id: true, name: true } } } });
    if (!p) throw new NotFoundException('No encontramos ese pase.');
    if (!p.desde.isActive) throw new UnprocessableEntityException(`${p.desde.name} está cerrada.`);
    const desde = { id: p.desde.id, nombre: p.desde.name };
    const hasta = { id: p.hasta.id, nombre: p.hasta.name };
    const renglones = p.renglones as unknown as RenglonPase[];
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.posPase.updateMany({ where: { id, businessId, deshechoEn: null }, data: { deshechoEn: new Date() } });
      if (!count) return; // ya lo deshizo otro
      const hay = await this.tomar(tx, renglones.map((r) => r.varianteId), [desde.id, hasta.id]);
      for (const r of renglones) {
        const tiene = hay.get(`${r.varianteId}:${hasta.id}`) ?? 0;
        if (tiene < r.cantidad) throw new UnprocessableEntityException(`En ${hasta.nombre} quedan ${aMostrar(Math.max(0, tiene), r.unidad)} de «${r.nombre}»: ya se usó una parte. Hacé un pase con lo que quede.`);
        await this.mover(tx, m, r, hasta, desde, r.lotes, 'Pase deshecho');
      }
    }, TX);
    await this.audit.registrar({ businessId, memberId, entityType: 'pos_pase', entityId: id, action: 'DELETE' });
    return { id };
  }

  /** Toma las filas de los dos lugares, siempre en el mismo orden: dos pases cruzados no se traban. */
  private async tomar(tx: Prisma.TransactionClient, ids: string[], lugares: string[]): Promise<Map<string, number>> {
    const filas = await tx.$queryRaw<{ variante: string; lugar: string; cantidad: number }[]>`
      SELECT "variant_id" AS variante, "branch_id" AS lugar, "quantity" AS cantidad FROM "variant_stock"
      WHERE "variant_id" = ANY(${ids}::text[]) AND "branch_id" = ANY(${lugares}::text[]) ORDER BY "variant_id", "branch_id" FOR UPDATE`;
    return new Map(filas.map((f) => [`${f.variante}:${f.lugar}`, f.cantidad]));
  }

  /** Sale primero lo que no tiene fecha y después lo que vence antes: lo mismo que se supone al vender (dominio/vencimientos.ts). */
  private async lotesQueSalen(tx: Prisma.TransactionClient, businessId: string, branchId: string, variantId: string, hay: number, cantidad: number) {
    await gastarLotes(tx, businessId, variantId, branchId);
    const lotes = await tx.posLote.findMany({ where: { businessId, variantId, branchId }, orderBy: { vence: 'asc' }, select: { vence: true, cantidad: true } });
    let faltan = cantidad - (hay - lotes.reduce((t, l) => t + l.cantidad, 0));
    const salen: { vence: string; cantidad: number }[] = [];
    for (const l of lotes) {
      if (faltan <= 0) break;
      const parte = Math.min(faltan, l.cantidad);
      salen.push({ vence: l.vence.toISOString().slice(0, 10), cantidad: parte });
      faltan -= parte;
    }
    return salen;
  }

  private async mover(tx: Prisma.TransactionClient, { businessId, memberId }: MiembroPos, r: { varianteId: string; cantidad: number }, de: { id: string; nombre: string }, a: { id: string; nombre: string }, lotes: { vence: string; cantidad: number }[], que: string) {
    const base = { businessId, variantId: r.varianteId, memberId };
    await moverStock(tx, { ...base, branchId: de.id, cantidad: -r.cantidad, tipo: 'AJUSTE', motivo: `${que} a ${a.nombre}` });
    await moverStock(tx, { ...base, branchId: a.id, cantidad: r.cantidad, tipo: 'ENTRADA', motivo: `${que} desde ${de.nombre}` });
    for (const l of lotes) {
      await bajarLote(tx, { businessId, branchId: de.id, variantId: r.varianteId, vence: comoFecha(l.vence), cantidad: l.cantidad });
      await tx.posLote.create({ data: { businessId, branchId: a.id, variantId: r.varianteId, vence: comoFecha(l.vence), cantidad: l.cantidad } });
    }
  }

  private async propia(businessId: string, id: string): Promise<{ id: string; nombre: string }> {
    const s = await this.prisma.branch.findFirst({ where: { id, businessId, isActive: true }, select: { id: true, name: true } });
    if (!s) throw new NotFoundException('No encontramos esa sucursal.');
    return { id: s.id, nombre: s.name };
  }
}
