import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { aGuardar } from './dominio/medida';
import { quedaDeCada } from './dominio/vencimientos';

/** Medio atado o medio paquete no existen: los decimales son solo de lo que va por kilo o por metro. */
export function guardable(cantidad: number, unidad: string | null): number {
  if (!unidad && !Number.isInteger(cantidad)) throw new BadRequestException('Tiene que ser un número entero.');
  return aGuardar(cantidad, unidad);
}

/**
 * Antes de que entre mercadería, los vencimientos quedan en lo que de verdad queda de cada uno. Si no, al subir el stock
 * volverían a aparecer los que ya se vendieron.
 */
export async function gastarLotes(tx: Prisma.TransactionClient, businessId: string, variantId: string, branchId: string): Promise<void> {
  const lotes = await tx.posLote.findMany({ where: { businessId, variantId }, select: { id: true, vence: true, cantidad: true } });
  if (!lotes.length) return;
  const stock = await tx.variantStock.findUnique({ where: { variantId_branchId: { variantId, branchId } }, select: { quantity: true } });
  if (!stock) return;
  for (const l of quedaDeCada(stock.quantity, lotes.map((x) => ({ id: x.id, vence: x.vence.toISOString().slice(0, 10), cantidad: x.cantidad })))) {
    if (l.queda === 0) await tx.posLote.deleteMany({ where: { id: l.id, businessId } });
    else if (l.queda !== l.cantidad) await tx.posLote.updateMany({ where: { id: l.id, businessId }, data: { cantidad: l.queda } });
  }
}

/** Suma (o resta, con `cantidad` negativa) y deja el movimiento. Si no se le llevaba el stock, al entrar algo se empieza. */
export async function moverStock(tx: Prisma.TransactionClient, x: {
  businessId: string; branchId: string; variantId: string; cantidad: number; tipo: 'ENTRADA' | 'AJUSTE'; motivo: string; supplierId?: string | null; memberId: string;
}): Promise<void> {
  const { variantId, branchId, cantidad } = x;
  if (cantidad > 0) {
    await gastarLotes(tx, x.businessId, variantId, branchId);
    await tx.variantStock.upsert({ where: { variantId_branchId: { variantId, branchId } }, create: { variantId, branchId, quantity: cantidad }, update: { quantity: { increment: cantidad } } });
  } else {
    const { count } = await tx.variantStock.updateMany({ where: { variantId, branchId }, data: { quantity: { increment: cantidad } } });
    if (!count) return;
  }
  await tx.stockMovement.create({ data: { businessId: x.businessId, branchId, variantId, type: x.tipo, quantity: cantidad, reason: x.motivo.slice(0, 160), supplierId: x.supplierId ?? null, createdBy: x.memberId } });
}
