import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { CatalogQueryDto } from './dto/catalog-query.dto';

export const LOW_STOCK_THRESHOLD = 10;

// Syarat produk yang bisa dibeli.
export const PURCHASABLE: Prisma.ProductWhereInput = {
  deletedAt: null,
  isAvailable: true,
  stock: { gt: 0 },
};

export const searchWhere = (search?: string): Prisma.ProductWhereInput =>
  search?.trim()
    ? {
        OR: [
          { name: { contains: search.trim(), mode: 'insensitive' } },
          { description: { contains: search.trim(), mode: 'insensitive' } },
        ],
      }
    : {};

// Mengubah filter katalog menjadi query Prisma.
export function buildCatalogQuery(q: CatalogQueryDto): {
  where: Prisma.ProductWhereInput;
  orderBy: Prisma.ProductOrderByWithRelationInput[];
} {
  if (
    q.minPrice !== undefined &&
    q.maxPrice !== undefined &&
    q.minPrice > q.maxPrice
  ) {
    throw new BadRequestException(
      'minPrice tidak boleh lebih besar dari maxPrice',
    );
  }

  const and: Prisma.ProductWhereInput[] = [
    { deletedAt: null },
    searchWhere(q.search),
  ];
  if (q.categoryId) and.push({ categoryId: q.categoryId });
  if (q.sellerId) and.push({ sellerId: q.sellerId });
  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    and.push({ price: { gte: q.minPrice, lte: q.maxPrice } });
  }
  if (q.inStock === true) and.push(PURCHASABLE);
  if (q.inStock === false) {
    and.push({ OR: [{ isAvailable: false }, { stock: { lte: 0 } }] });
  }

  const sort = q.sort ?? 'newest';
  const order = q.order ?? (sort === 'price' ? 'asc' : 'desc');
  const primary: Prisma.ProductOrderByWithRelationInput[] =
    sort === 'price'
      ? [{ price: order }]
      : sort === 'popular'
        ? [{ soldCount: order }, { createdAt: 'desc' }]
        : [{ createdAt: order }];

  return {
    where: { AND: and.filter((w) => Object.keys(w).length > 0) },
    orderBy: [...primary, { id: 'asc' }],
  };
}
