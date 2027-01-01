import { BadRequestException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { MiembroPos } from './dominio/sucursal';
import { costosPorKilo } from './dominio/desposte';
import { aMostrar } from './dominio/medida';
import { aCentavos, aPesos, sumar } from './dominio/plata';
import { quedaDeCada } from './dominio/vencimientos';
import { PosService } from './pos.service';
import { bajarLote, guardable, moverStock } from './pos-stock';
import type { AbrirBolsaDto, CompraDto, DesposteDto, DevolverCompraDto, LoteDto, MermaDto } from './dto/pos.dto';

const MERMA = 'Merma: ';
/** Los días que se muestran de merma y las entradas que se listan. */
const DIAS_MERMA = 30;
const ENTRADAS = 60;
const MOVIMIENTOS = 60;
const TX = { timeout: 30_000, maxWait: 15_000 };

export interface RenglonEntrada { varianteId: string; nombre: string; unidad: string | null; cantidad: number; costo: number; vence?: string | null; /** Cuánto se le devolvió al proveedor. */ devuelta?: number }

/** 31 de febrero no existe: JavaScript lo pasaría a marzo sin avisar. */
export function dia(v: string): Date {
  const d = new Date(`${v}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw new BadRequestException('Esa fecha no es válida.');
  return d;
}

const vale = (costo: number, cantidad: number): number => aPesos(Math.round(aCentavos(costo) * cantidad));

/** Lo que quedó pagado de más por una devolución cubre las otras compras a ese proveedor, primero las más viejas. */
export async function repartirAFavor(tx: Prisma.TransactionClient, businessId: string, supplierId: string): Promise<void> {
  const compras = await tx.$queryRaw<{ id: string; falta: string }[]>`
    SELECT "id", ("total" - "devuelto" - "pagado")::text AS falta FROM "pos_entradas"
    WHERE "business_id" = ${businessId} AND "supplier_id" = ${supplierId} AND "tipo" = 'COMPRA' AND "pagado" <> "total" - "devuelto"
    ORDER BY "fecha", "created_at", "id" FOR UPDATE`;
  const deben = compras.filter((c) => Number(c.falta) > 0).map((c) => ({ id: c.id, falta: Number(c.falta) }));
  for (const c of compras.filter((x) => Number(x.falta) < 0)) {
    let queda = -Number(c.falta);
    for (const d of deben) {
      const parte = Math.min(queda, d.falta);
      if (parte <= 0) continue;
      await tx.posEntrada.updateMany({ where: { id: d.id, businessId }, data: { pagado: { increment: parte } } });
      await tx.posEntrada.updateMany({ where: { id: c.id, businessId }, data: { pagado: { decrement: parte } } });
      d.falta = sumar(d.falta, -parte);
      queda = sumar(queda, -parte);
    }
  }
}

/** Todo lo que entra y lo que se pierde sin ser una venta: compras, desposte, bolsas que se abren, vencimientos y merma. */
@Injectable()
export class PosMercaderiaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pos: PosService,
    private readonly audit: AuditService,
  ) {}

  // ─── Merma ────────────────────────────────────────────────────────────────

  async merma(m: MiembroPos) {
    const { businessId } = m;
    const { branchId } = await this.pos.contexto(m);
    const filas = await this.prisma.stockMovement.findMany({
      where: { businessId, branchId, reason: { startsWith: MERMA }, createdAt: { gte: new Date(Date.now() - DIAS_MERMA * 86_400_000) } },
      orderBy: { createdAt: 'desc' }, take: 500,
      select: { id: true, quantity: true, reason: true, createdAt: true, creator: { select: { name: true } }, variant: { select: { cost: true, product: { select: { name: true, cost: true, unidadMedida: true } }, optionValues: { select: { optionValue: { select: { value: true } } } } } } },
    });
    return filas.map((f) => {
      const { product } = f.variant;
      const cantidad = aMostrar(-f.quantity, product.unidadMedida);
      const costo = Number(f.variant.cost ?? product.cost ?? 0);
      return {
        id: f.id, fecha: f.createdAt, quien: f.creator?.name ?? null, motivo: f.reason.slice(MERMA.length), cantidad, unidad: product.unidadMedida,
        nombre: [product.name, ...f.variant.optionValues.map((o) => o.optionValue.value)].join(' '), costo: aPesos(Math.round(aCentavos(costo) * cantidad)),
      };
    });
  }

  async anotarMerma(m: MiembroPos, dto: MermaDto) {
    const { branchId } = await this.pos.contexto(m);
    const v = (await this.variantes(m.businessId, [dto.varianteId])).get(dto.varianteId)!;
    await this.prisma.$transaction((tx) => this.tirar(tx, m, branchId, v, guardable(dto.cantidad, v.unidad), dto.motivo));
    return { id: dto.varianteId };
  }

  /** Baja lo que haya: si no se le lleva el stock, igual queda anotado lo que se perdió. */
  private async tirar(tx: Prisma.TransactionClient, m: MiembroPos, branchId: string, v: { id: string }, cantidad: number, motivo: string) {
    await tx.variantStock.updateMany({ where: { variantId: v.id, branchId }, data: { quantity: { decrement: cantidad } } });
    await tx.stockMovement.create({ data: { businessId: m.businessId, branchId, variantId: v.id, type: 'AJUSTE', quantity: -cantidad, reason: `${MERMA}${motivo}`, createdBy: m.memberId } });
  }

  // ─── Vencimientos ─────────────────────────────────────────────────────────

  /** Lo que queda con fecha, primero lo que vence antes. */
  async vencimientos(m: Pick<MiembroPos, 'businessId' | 'sucursalId'>) {
    const { businessId } = m;
    const { branchId } = await this.pos.contexto(m);
    const lotes = await this.prisma.posLote.findMany({
      where: { businessId, branchId, variant: { deletedAt: null } }, orderBy: { vence: 'asc' },
      select: { id: true, variantId: true, vence: true, cantidad: true, variant: { select: { product: { select: { name: true, unidadMedida: true } }, stock: { where: { branchId }, select: { quantity: true } } } } },
    });
    const porProducto = new Map<string, typeof lotes>();
    for (const l of lotes) porProducto.set(l.variantId, [...(porProducto.get(l.variantId) ?? []), l]);
    return [...porProducto].flatMap(([varianteId, suyos]) => {
      const { product, stock } = suyos[0].variant;
      return quedaDeCada(stock[0]?.quantity ?? null, suyos.map((l) => ({ id: l.id, vence: l.vence.toISOString().slice(0, 10), cantidad: l.cantidad })))
        .filter((l) => l.queda > 0)
        .map((l) => ({ id: l.id, varianteId, nombre: product.name, unidad: product.unidadMedida, vence: l.vence, queda: aMostrar(l.queda, product.unidadMedida) }));
    }).sort((a, b) => a.vence.localeCompare(b.vence) || a.nombre.localeCompare(b.nombre, 'es'));
  }

  /** Anotar la fecha de algo que ya está en el local: no cambia el stock. */
  async anotarLote(m: MiembroPos, dto: LoteDto) {
    const { branchId } = await this.pos.contexto(m);
    const v = (await this.variantes(m.businessId, [dto.varianteId])).get(dto.varianteId)!;
    return this.prisma.posLote.create({ data: { businessId: m.businessId, branchId, variantId: v.id, vence: dia(dto.vence), cantidad: guardable(dto.cantidad, v.unidad) }, select: { id: true } });
  }

  /** `tirar`: lo que quedaba se da de baja del stock como merma. Si no, solo se saca de la lista (ya se vendió). */
  async sacarLote(m: MiembroPos, id: string, tirar: boolean) {
    const { businessId } = m;
    const { branchId } = await this.pos.contexto(m);
    const lote = (await this.vencimientos(m)).find((l) => l.id === id);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.posLote.deleteMany({ where: { id, businessId } });
      if (!count) throw new NotFoundException('Ese vencimiento ya no está.');
      if (tirar && lote) await this.tirar(tx, m, branchId, { id: lote.varianteId }, guardable(lote.queda, lote.unidad), 'Vencido');
    });
    return { id };
  }

  // ─── Compras y desposte ───────────────────────────────────────────────────

  /** Con `supplierId`, solo las de ese proveedor. */
  async entradas(businessId: string, tipo: 'COMPRA' | 'DESPOSTE', supplierId?: string) {
    await this.pos.contexto(businessId);
    const [filas, proveedores, deudas] = await Promise.all([
      this.prisma.posEntrada.findMany({ where: { businessId, tipo, supplierId }, orderBy: [{ fecha: 'desc' }, { createdAt: 'desc' }], take: ENTRADAS, include: { supplier: { select: { name: true } }, member: { select: { name: true } }, branch: { select: { name: true } } } }),
      this.prisma.supplier.findMany({ where: { businessId }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      this.prisma.posEntrada.groupBy({ by: ['supplierId'], where: { businessId, tipo: 'COMPRA' }, _sum: { total: true, pagado: true, devuelto: true } }),
    ]);
    const debe = new Map(deudas.map((d) => [d.supplierId, sumar(Number(d._sum.total ?? 0), -Number(d._sum.devuelto ?? 0), -Number(d._sum.pagado ?? 0))]));
    return {
      entradas: filas.map((e) => ({
        id: e.id, fecha: e.fecha.toISOString().slice(0, 10), nombre: e.nombre, proveedor: e.supplier?.name ?? null, comprobante: e.comprobante, quien: e.member?.name ?? null,
        total: Number(e.total), pagado: Number(e.pagado), devuelto: Number(e.devuelto), sucursal: e.branch.name, kilos: e.milesimas === null ? null : e.milesimas / 1000, renglones: e.renglones as unknown as RenglonEntrada[],
      })),
      proveedores: proveedores.map((p) => ({ id: p.id, nombre: p.name, debe: debe.get(p.id) ?? 0 })),
    };
  }

  async comprar(m: MiembroPos, dto: CompraDto) {
    const { businessId, memberId } = m;
    const { branchId } = await this.pos.contexto(m);
    const variantes = await this.variantes(businessId, dto.renglones.map((r) => r.varianteId));
    const total = sumar(...dto.renglones.map((r) => aPesos(Math.round(aCentavos(r.costo) * r.cantidad))));
    const fecha = dia(dto.fecha);
    const id = await this.prisma.$transaction(async (tx) => {
      const supplierId = dto.proveedor ? await this.proveedor(tx, businessId, dto.proveedor) : null;
      // En orden de id, como las ventas: así no se traban entre ellas.
      for (const r of [...dto.renglones].sort((a, b) => a.varianteId.localeCompare(b.varianteId))) {
        const v = variantes.get(r.varianteId)!;
        const cantidad = guardable(r.cantidad, v.unidad);
        await moverStock(tx, { businessId, branchId, variantId: v.id, cantidad, tipo: 'ENTRADA', motivo: dto.proveedor ? `Compra a ${dto.proveedor}` : 'Compra', supplierId, memberId });
        await this.ponerCosto(tx, businessId, v, r.costo, r.precio ?? undefined);
        if (r.vence) await tx.posLote.create({ data: { businessId, branchId, variantId: v.id, vence: dia(r.vence), cantidad } });
      }
      const entrada = await tx.posEntrada.create({
        data: {
          businessId, branchId, tipo: 'COMPRA', supplierId, comprobante: dto.comprobante || null, fecha, total, pagado: dto.pagada ? total : 0, memberId,
          renglones: dto.renglones.map((r) => ({ varianteId: r.varianteId, nombre: variantes.get(r.varianteId)!.nombre, unidad: variantes.get(r.varianteId)!.unidad, cantidad: r.cantidad, costo: r.costo, vence: r.vence ?? null })),
        },
        select: { id: true },
      });
      // Si quedaba plata a favor de una devolución, cubre esta compra.
      if (supplierId && !dto.pagada) await repartirAFavor(tx, businessId, supplierId);
      return entrada.id;
    }, TX);
    await this.audit.registrar({ businessId, memberId, entityType: 'pos_entrada', entityId: id, action: 'CREATE' });
    return { id, total };
  }

  async despostar(m: MiembroPos, dto: DesposteDto) {
    const { businessId, memberId } = m;
    const { branchId } = await this.pos.contexto(m);
    const variantes = await this.variantes(businessId, dto.cortes.map((c) => c.varianteId));
    if ([...variantes.values()].some((v) => v.unidad !== 'KG')) throw new BadRequestException('Los cortes tienen que ser productos que se venden por kilo.');
    const cortes = dto.cortes.map((c) => ({ ...c, v: variantes.get(c.varianteId)!, milesimas: Math.round(c.cantidad * 1000) }));
    const kilos = Math.round(dto.kilos * 1000);
    if (cortes.reduce((t, c) => t + c.milesimas, 0) > kilos) throw new BadRequestException('Los cortes pesan más que lo que se despostó.');
    const costos = costosPorKilo(dto.costo, cortes.map((c) => ({ milesimas: c.milesimas, precio: c.v.precio })));
    const renglones = cortes.map((c, i) => ({ varianteId: c.v.id, nombre: c.v.nombre, unidad: c.v.unidad, cantidad: c.cantidad, costo: costos[i] }));
    const fecha = dia(dto.fecha);
    const id = await this.prisma.$transaction(async (tx) => {
      for (const [c, costo] of cortes.map((c, i) => [c, costos[i]] as const).sort(([a], [b]) => a.v.id.localeCompare(b.v.id))) {
        await moverStock(tx, { businessId, branchId, variantId: c.v.id, cantidad: c.milesimas, tipo: 'ENTRADA', motivo: `Desposte: ${dto.nombre}`, memberId });
        await this.ponerCosto(tx, businessId, c.v, costo);
      }
      return (await tx.posEntrada.create({ data: { businessId, branchId, tipo: 'DESPOSTE', nombre: dto.nombre, fecha, total: dto.costo, pagado: dto.costo, milesimas: kilos, renglones, memberId }, select: { id: true } })).id;
    }, TX);
    await this.audit.registrar({ businessId, memberId, entityType: 'pos_entrada', entityId: id, action: 'CREATE' });
    return { id };
  }

  /**
   * Parte de una compra vuelve al proveedor: baja del stock de donde entró y se debe menos. Si ya estaba paga, o devolvió
   * la plata (`reembolso`) o queda a favor y cubre lo que se le deba de otras compras.
   */
  async devolverCompra(m: MiembroPos, id: string, dto: DevolverCompraDto) {
    const { businessId, memberId } = m;
    await this.pos.contexto(businessId);
    const valor = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "pos_entradas" WHERE "id" = ${id} AND "business_id" = ${businessId} FOR UPDATE`;
      const e = await tx.posEntrada.findFirst({ where: { id, businessId, tipo: 'COMPRA' }, include: { supplier: { select: { name: true } } } });
      if (!e) throw new NotFoundException('No encontramos esa compra.');
      const renglones = (e.renglones as unknown as RenglonEntrada[]).map((r) => ({ ...r }));
      const hoy = new Map((await tx.productVariant.findMany({ where: { id: { in: dto.renglones.map((r) => r.varianteId) }, product: { businessId } }, select: { id: true, product: { select: { unidadMedida: true } } } })).map((v) => [v.id, v.product.unidadMedida]));
      let valor = 0;
      for (const { varianteId, cantidad } of [...dto.renglones].sort((a, b) => a.varianteId.localeCompare(b.varianteId))) {
        const r = renglones.find((x) => x.varianteId === varianteId);
        if (!r) throw new BadRequestException('Uno de los productos no es de esa compra.');
        guardable(cantidad, r.unidad);
        const devuelta = Math.round(((r.devuelta ?? 0) + cantidad) * 1000) / 1000;
        if (devuelta > r.cantidad) throw new BadRequestException(`De «${r.nombre}» compraste ${r.cantidad}${r.devuelta ? ` y ya devolviste ${r.devuelta}` : ''}.`);
        // La diferencia entre lo devuelto antes y ahora: así, devolver todo de a partes da justo lo que costó.
        valor = sumar(valor, vale(r.costo, devuelta), -vale(r.costo, r.devuelta ?? 0));
        r.devuelta = devuelta;
        if (!hoy.has(varianteId)) continue;
        const sale = Math.round(cantidad * (hoy.get(varianteId) ? 1000 : 1));
        await moverStock(tx, { businessId, branchId: e.branchId, variantId: varianteId, cantidad: -sale, tipo: 'AJUSTE', motivo: e.supplier ? `Devolución a ${e.supplier.name}` : 'Devolución de una compra', supplierId: e.supplierId, memberId });
        if (r.vence) await bajarLote(tx, { businessId, branchId: e.branchId, variantId: varianteId, vence: dia(r.vence), cantidad: sale });
      }
      const devuelto = sumar(Number(e.devuelto), valor);
      const sobra = Math.max(0, sumar(Number(e.pagado), devuelto, -Number(e.total)));
      // Sin proveedor no hay a favor de quién dejarlo.
      const vuelve = dto.reembolso || !e.supplierId ? sobra : 0;
      await tx.posEntrada.updateMany({ where: { id, businessId }, data: { devuelto, renglones: renglones as unknown as Prisma.InputJsonValue, pagado: { decrement: vuelve } } });
      if (e.supplierId) await repartirAFavor(tx, businessId, e.supplierId);
      return valor;
    }, TX);
    await this.audit.registrar({ businessId, memberId, entityType: 'pos_entrada', entityId: id, action: 'UPDATE', changes: [{ field: 'devuelto', before: null, after: valor }] });
    return { id, valor };
  }

  /** Se cargó mal: lo que había entrado sale del stock. El costo de los productos queda como está. */
  async borrarEntrada(m: MiembroPos, id: string) {
    const { businessId, memberId } = m;
    await this.pos.contexto(businessId);
    const e = await this.prisma.posEntrada.findFirst({ where: { id, businessId }, select: { renglones: true, branchId: true } });
    if (!e) throw new NotFoundException('No encontramos esa entrada.');
    const { branchId } = e;
    const renglones = e.renglones as unknown as RenglonEntrada[];
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.posEntrada.deleteMany({ where: { id, businessId } });
      if (!count) return;
      const hoy = new Map((await tx.productVariant.findMany({ where: { id: { in: renglones.map((r) => r.varianteId) }, product: { businessId } }, select: { id: true, product: { select: { unidadMedida: true } } } })).map((v) => [v.id, v.product.unidadMedida]));
      for (const r of [...renglones].sort((a, b) => a.varianteId.localeCompare(b.varianteId))) {
        if (!hoy.has(r.varianteId)) continue;
        // Lo que ya se le devolvió al proveedor no sale otra vez.
        const sale = Math.round((r.cantidad - (r.devuelta ?? 0)) * (hoy.get(r.varianteId) ? 1000 : 1));
        if (!sale) continue;
        await moverStock(tx, { businessId, branchId, variantId: r.varianteId, cantidad: -sale, tipo: 'AJUSTE', motivo: 'Se borró la entrada', memberId });
        if (r.vence) {
          const lote = await tx.posLote.findFirst({ where: { businessId, branchId, variantId: r.varianteId, vence: dia(r.vence) }, orderBy: { createdAt: 'desc' }, select: { id: true } });
          if (lote) await tx.posLote.delete({ where: { id: lote.id } });
        }
      }
    }, TX);
    await this.audit.registrar({ businessId, memberId, entityType: 'pos_entrada', entityId: id, action: 'DELETE' });
    return { id };
  }

  async pagarCompra(m: MiembroPos, id: string, monto: number) {
    await this.pos.contexto(m.businessId);
    // En una sola consulta: dos pagos a la vez no pasan de lo que se debe.
    const filas = await this.prisma.$executeRaw`UPDATE "pos_entradas" SET "pagado" = "pagado" + ${monto}::numeric WHERE "id" = ${id} AND "business_id" = ${m.businessId} AND "pagado" + ${monto}::numeric <= "total" - "devuelto"`;
    if (!filas) throw new UnprocessableEntityException('Es más de lo que se debe de esa compra.');
    await this.audit.registrar({ businessId: m.businessId, memberId: m.memberId, entityType: 'pos_entrada', entityId: id, action: 'UPDATE', changes: [{ field: 'pago', before: null, after: monto }] });
    return { id };
  }

  // ─── Bolsa y suelto ───────────────────────────────────────────────────────

  /** Abrir una bolsa: baja una cerrada y sus kilos pasan al producto suelto. */
  async abrirBolsa(m: MiembroPos, id: string, dto: AbrirBolsaDto) {
    const { businessId, memberId } = m;
    const { branchId } = await this.pos.contexto(m);
    const bolsa = (await this.variantes(businessId, [id])).get(id)!;
    const pos = await this.prisma.posVariante.findUnique({ where: { variantId: id }, select: { sueltoId: true, sueltoMilesimas: true } });
    if (!pos?.sueltoId || !pos.sueltoMilesimas) throw new BadRequestException('Elegí primero a qué producto pasa cuando se abre.');
    const suelto = (await this.variantes(businessId, [pos.sueltoId])).get(pos.sueltoId)!;
    const trae = suelto.unidad ? pos.sueltoMilesimas : Math.max(1, Math.round(pos.sueltoMilesimas / 1000));
    await this.prisma.$transaction(async (tx) => {
      const hay = await tx.variantStock.findUnique({ where: { variantId_branchId: { variantId: id, branchId } }, select: { quantity: true } });
      if (hay && hay.quantity < dto.cantidad) throw new UnprocessableEntityException('No quedan bolsas cerradas para abrir.');
      if (hay) await moverStock(tx, { businessId, branchId, variantId: id, cantidad: -dto.cantidad, tipo: 'AJUSTE', motivo: 'Se abrió para vender suelto', memberId });
      await moverStock(tx, { businessId, branchId, variantId: suelto.id, cantidad: trae * dto.cantidad, tipo: 'ENTRADA', motivo: `Se abrió: ${bolsa.nombre}`, memberId });
    });
    return { id };
  }

  // ─── Movimientos del stock ────────────────────────────────────────────────

  /** Por qué el stock de un producto está como está: lo último que entró y salió. */
  async movimientos(m: MiembroPos, id: string) {
    const { businessId } = m;
    const { branchId } = await this.pos.contexto(m);
    const { unidad } = (await this.variantes(businessId, [id])).get(id)!;
    const filas = await this.prisma.stockMovement.findMany({
      where: { businessId, branchId, variantId: id }, orderBy: { createdAt: 'desc' }, take: MOVIMIENTOS,
      select: { id: true, quantity: true, reason: true, createdAt: true, creator: { select: { name: true } } },
    });
    return filas.map((f) => ({ id: f.id, fecha: f.createdAt, motivo: f.reason, cantidad: aMostrar(f.quantity, unidad), quien: f.creator?.name ?? null }));
  }

  // ─── Compartido ───────────────────────────────────────────────────────────

  private async variantes(businessId: string, ids: string[]) {
    const filas = await this.prisma.productVariant.findMany({
      where: { id: { in: ids }, deletedAt: null, product: { businessId, deletedAt: null } },
      select: { id: true, productId: true, price: true, optionValues: { select: { optionValue: { select: { value: true } } } }, product: { select: { name: true, unidadMedida: true, _count: { select: { variants: { where: { deletedAt: null } } } } } } },
    });
    if (filas.length !== new Set(ids).size) throw new NotFoundException('Uno de los productos ya no está.');
    return new Map(filas.map((v) => [v.id, {
      id: v.id, productId: v.productId, precio: Number(v.price), unidad: v.product.unidadMedida, unica: v.product._count.variants === 1,
      nombre: [v.product.name, ...v.optionValues.map((o) => o.optionValue.value)].join(' '),
    }]));
  }

  private async ponerCosto(tx: Prisma.TransactionClient, businessId: string, v: { id: string; productId: string; unica: boolean }, costo: number, precio?: number) {
    await tx.productVariant.update({ where: { id: v.id }, data: { cost: costo, price: precio } });
    if (v.unica) await tx.product.updateMany({ where: { id: v.productId, businessId }, data: { cost: costo, basePrice: precio } });
  }

  /** El proveedor se escribe: si no existe, se crea. */
  private async proveedor(tx: Prisma.TransactionClient, businessId: string, nombre: string): Promise<string> {
    const existe = await tx.supplier.findFirst({ where: { businessId, name: { equals: nombre, mode: 'insensitive' } }, select: { id: true } });
    return existe?.id ?? (await tx.supplier.create({ data: { businessId, name: nombre }, select: { id: true } })).id;
  }
}
