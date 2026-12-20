import { BadRequestException } from '@nestjs/common';
import { buildCatalogQuery, PURCHASABLE } from './product-query';
import { CatalogQueryDto } from './dto/catalog-query.dto';

const q = (o: Partial<CatalogQueryDto>) =>
  ({ sort: 'newest', ...o }) as CatalogQueryDto;

describe('buildCatalogQuery', () => {
  it('default: produk aktif, terbaru dulu, id sebagai pemutus seri', () => {
    expect(buildCatalogQuery(q({ page: 1, limit: 10 }))).toEqual({
      where: { AND: [{ deletedAt: null }] },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
  });

  it('gabungan filter', () => {
    const { where } = buildCatalogQuery(
      q({
        page: 1,
        limit: 10,
        search: ' kopi ',
        categoryId: 'c1',
        sellerId: 's1',
        minPrice: 1000,
        inStock: true,
      }),
    );
    expect(where.AND).toEqual([
      { deletedAt: null },
      {
        OR: [
          { name: { contains: 'kopi', mode: 'insensitive' } },
          { description: { contains: 'kopi', mode: 'insensitive' } },
        ],
      },
      { categoryId: 'c1' },
      { sellerId: 's1' },
      { price: { gte: 1000, lte: undefined } },
      PURCHASABLE,
    ]);
  });

  it('inStock=false: tidak tersedia atau stok habis', () => {
    const { where } = buildCatalogQuery(
      q({ page: 1, limit: 10, inStock: false }),
    );
    expect(where.AND).toContainEqual({
      OR: [{ isAvailable: false }, { stock: { lte: 0 } }],
    });
  });

  it('sort harga naik secara default; popular memakai soldCount', () => {
    expect(
      buildCatalogQuery(q({ page: 1, limit: 10, sort: 'price' })).orderBy[0],
    ).toEqual({ price: 'asc' });
    expect(
      buildCatalogQuery(q({ page: 1, limit: 10, sort: 'price', order: 'desc' }))
        .orderBy[0],
    ).toEqual({
      price: 'desc',
    });
    expect(
      buildCatalogQuery(
        q({ page: 1, limit: 10, sort: 'popular' }),
      ).orderBy.slice(0, 2),
    ).toEqual([{ soldCount: 'desc' }, { createdAt: 'desc' }]);
  });

  it('400 kalau minPrice > maxPrice', () => {
    expect(() =>
      buildCatalogQuery(
        q({ page: 1, limit: 10, minPrice: 500, maxPrice: 100 }),
      ),
    ).toThrow(BadRequestException);
  });
});
