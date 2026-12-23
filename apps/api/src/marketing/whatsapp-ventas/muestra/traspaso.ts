import type { PrismaService } from '../../../prisma/prisma.service';

/**
 * El alta terminó: los productos de la muestra pasan a la tienda nueva y la muestra se apaga. Devuelve cuántos pasaron (0 si
 * ya se había hecho). Es una transacción: o pasa todo o queda todo en la muestra.
 *
 * Las fotos no se mueven de lugar: ProductImage guarda la dirección completa.
 */
export async function pasarMuestraALaTienda(prisma: PrismaService, o: { empresaId: string; muestraId: string; tiendaId: string }): Promise<number> {
  return prisma.$transaction(
    async (tx) => {
      const muestra = await tx.muestraWhatsapp.findFirst({ where: { id: o.muestraId, businessId: o.empresaId, estado: { not: 'TIENDA' } }, select: { id: true, tiendaId: true } });
      if (!muestra?.tiendaId || muestra.tiendaId === o.tiendaId) return 0;
      const origen = muestra.tiendaId;
      // Se toma antes de mover: si dos altas a la vez llegaran acá, una sola pasa los productos.
      const { count } = await tx.muestraWhatsapp.updateMany({ where: { id: muestra.id, businessId: o.empresaId, estado: { not: 'TIENDA' } }, data: { estado: 'TIENDA' } });
      if (count === 0) return 0;
      const sucursal = await tx.branch.findFirst({ where: { businessId: o.tiendaId, isDefault: true }, select: { id: true } });
      if (!sucursal) throw new Error(`La tienda ${o.tiendaId} no tiene sucursal`);

      // La tienda nueva puede traer una categoría que se llama igual: ahí van a esa.
      const [suyas, existentes] = await Promise.all([
        tx.category.findMany({ where: { businessId: origen }, select: { id: true, slug: true } }),
        tx.category.findMany({ where: { businessId: o.tiendaId, parentId: null }, select: { id: true, slug: true } }),
      ]);
      for (const c of suyas) {
        const igual = existentes.find((e) => e.slug === c.slug);
        if (igual) await tx.product.updateMany({ where: { businessId: origen, categoryId: c.id }, data: { categoryId: igual.id } });
        else await tx.category.updateMany({ where: { id: c.id, businessId: origen }, data: { businessId: o.tiendaId } });
      }
      await tx.variantStock.updateMany({ where: { branch: { businessId: origen } }, data: { branchId: sucursal.id } });
      const { count: productos } = await tx.product.updateMany({ where: { businessId: origen, deletedAt: null }, data: { businessId: o.tiendaId } });
      await tx.business.update({ where: { id: origen }, data: { isActive: false } });
      return productos;
    },
    { timeout: 20_000 },
  );
}
