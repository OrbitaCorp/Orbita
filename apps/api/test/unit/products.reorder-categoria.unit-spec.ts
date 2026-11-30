import { BadRequestException } from '@nestjs/common';
import { ProductsService } from '../../src/products/products.service';

describe('ProductsService — orden por categoría', () => {
  function crearServicio(overrides?: {
    category?: { id: string } | null;
    productosEnCategoria?: { id: string }[];
  }) {
    const productFindMany = jest.fn().mockResolvedValue(
      overrides?.productosEnCategoria ?? [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }],
    );
    const productUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
    const productCount = jest.fn().mockResolvedValue(0);

    const prisma = {
      category: {
        findFirst: jest.fn().mockResolvedValue(
          overrides?.category !== undefined ? overrides.category : { id: 'cat-1' },
        ),
      },
      product: {
        findMany: productFindMany,
        updateMany: productUpdateMany,
        count: productCount,
      },
      $transaction: jest.fn(async (arg: unknown) => {
        if (typeof arg === 'function') {
          return (arg as (tx: unknown) => Promise<unknown>)({
            product: { updateMany: productUpdateMany },
          });
        }
        return Promise.all(arg as Promise<unknown>[]);
      }),
    };

    const svc = new ProductsService(prisma as never, {} as never, {} as never);
    return { svc, prisma, productFindMany, productUpdateMany };
  }

  it('persiste position = 0..N-1 en el orden recibido dentro de una transacción', async () => {
    const { svc, productUpdateMany } = crearServicio();

    const res = await svc.reorder('biz-1', {
      categoryId: 'cat-1',
      productIds: ['p3', 'p1', 'p2'],
    });

    expect(res).toEqual({ ok: true });
    expect(productUpdateMany).toHaveBeenCalledTimes(3);
    expect(productUpdateMany).toHaveBeenNthCalledWith(1, {
      where: { id: 'p3', businessId: 'biz-1', categoryId: 'cat-1', deletedAt: null },
      data: { position: 0 },
    });
    expect(productUpdateMany).toHaveBeenNthCalledWith(2, {
      where: { id: 'p1', businessId: 'biz-1', categoryId: 'cat-1', deletedAt: null },
      data: { position: 1 },
    });
    expect(productUpdateMany).toHaveBeenNthCalledWith(3, {
      where: { id: 'p2', businessId: 'biz-1', categoryId: 'cat-1', deletedAt: null },
      data: { position: 2 },
    });
  });

  it('rechaza con BadRequestException si algún producto no pertenece a la categoría', async () => {
    const { svc, productUpdateMany } = crearServicio({
      productosEnCategoria: [{ id: 'p1' }, { id: 'p2' }],
    });

    await expect(
      svc.reorder('biz-1', {
        categoryId: 'cat-1',
        productIds: ['p1', 'p-ajeno'],
      }),
    ).rejects.toThrow(BadRequestException);

    expect(productUpdateMany).not.toHaveBeenCalled();
  });

  it('ordena findAll por position asc (nulls first) + createdAt desc cuando hay categoryId', async () => {
    const { svc, productFindMany } = crearServicio();
    productFindMany.mockResolvedValueOnce([]);

    await svc.findAll('biz-1', { categoryId: 'cat-1' });

    const args = productFindMany.mock.calls[0][0];
    expect(args.orderBy).toEqual([
      { position: { sort: 'asc', nulls: 'first' } },
      { createdAt: 'desc' },
    ]);
  });

  it('mantiene findAll en createdAt desc cuando no se filtra por categoría', async () => {
    const { svc, productFindMany } = crearServicio();
    productFindMany.mockResolvedValueOnce([]);

    await svc.findAll('biz-1', {});

    const args = productFindMany.mock.calls[0][0];
    expect(args.orderBy).toEqual({ createdAt: 'desc' });
  });
});
