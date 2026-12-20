import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { generateSku } from '../common/codes';
import { paginate, skipTake } from '../common/paginate';
import { Product } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { CatalogQueryDto } from './dto/catalog-query.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { SellerProductQueryDto } from './dto/seller-product-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import {
  buildCatalogQuery,
  LOW_STOCK_THRESHOLD,
  searchWhere,
} from './product-query';
import { PRODUCT_CARD, PRODUCT_DETAIL, toProductView } from './product.mapper';

const SKU_ATTEMPTS = 5;

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async catalog(q: CatalogQueryDto) {
    const { where, orderBy } = buildCatalogQuery(q);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        orderBy,
        include: PRODUCT_CARD,
        ...skipTake(q.page, q.limit),
      }),
      this.prisma.product.count({ where }),
    ]);
    return paginate(rows.map(toProductView), total, q.page, q.limit);
  }

  async findPublic(id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, deletedAt: null },
      include: PRODUCT_DETAIL,
    });
    if (!product) throw new NotFoundException('Produk tidak ditemukan');
    return toProductView(product);
  }

  async sellerList(sellerId: string, q: SellerProductQueryDto) {
    const where = {
      AND: [
        { sellerId, deletedAt: null },
        searchWhere(q.search),
        q.lowStock ? { stock: { lt: LOW_STOCK_THRESHOLD } } : {},
      ],
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        orderBy: q.lowStock
          ? [{ stock: 'asc' }, { id: 'asc' }]
          : [{ createdAt: 'desc' }, { id: 'asc' }],
        include: PRODUCT_CARD,
        ...skipTake(q.page, q.limit),
      }),
      this.prisma.product.count({ where }),
    ]);
    return paginate(rows.map(toProductView), total, q.page, q.limit);
  }

  // 404 kalau tidak ada, 403 kalau milik seller lain.
  async findOwned(sellerId: string, id: string): Promise<Product> {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product || product.deletedAt) {
      throw new NotFoundException('Produk tidak ditemukan');
    }
    if (product.sellerId !== sellerId) {
      throw new ForbiddenException('Produk ini milik seller lain');
    }
    return product;
  }

  async sellerDetail(sellerId: string, id: string) {
    await this.findOwned(sellerId, id);
    const product = await this.prisma.product.findUniqueOrThrow({
      where: { id },
      include: PRODUCT_DETAIL,
    });
    return toProductView(product);
  }

  async create(sellerId: string, dto: CreateProductDto) {
    const category = await this.categoryOrFail(dto.categoryId);
    const sku = await this.uniqueSku(category.code);

    // Produk dan catatan stok awal dalam satu transaksi.
    const product = await this.prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: { ...dto, sku, sellerId },
      });
      await tx.stockMovement.create({
        data: {
          productId: created.id,
          change: dto.stock,
          stockAfter: dto.stock,
          reason: 'INITIAL',
          actorId: sellerId,
        },
      });
      return created;
    });
    return this.sellerDetail(sellerId, product.id);
  }

  async update(sellerId: string, id: string, dto: UpdateProductDto) {
    await this.findOwned(sellerId, id);
    if (dto.categoryId) await this.categoryOrFail(dto.categoryId);
    await this.prisma.product.update({ where: { id }, data: dto });
    return this.sellerDetail(sellerId, id);
  }

  // Soft delete: baris tetap ada untuk riwayat order.
  async remove(sellerId: string, id: string): Promise<void> {
    await this.findOwned(sellerId, id);
    const images = await this.prisma.productImage.findMany({
      where: { productId: id },
    });
    await this.prisma.$transaction([
      this.prisma.product.update({
        where: { id },
        data: { deletedAt: new Date() },
      }),
      this.prisma.cartItem.deleteMany({ where: { productId: id } }),
      this.prisma.productImage.deleteMany({ where: { productId: id } }),
    ]);
    await this.storage.removeMany(images.map((i) => i.filename));
  }

  private async categoryOrFail(categoryId: string) {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
    });
    if (!category) throw new BadRequestException('Kategori tidak ditemukan');
    return category;
  }

  // Mencoba beberapa kali sampai SKU belum dipakai.
  private async uniqueSku(code: string): Promise<string> {
    for (let i = 0; i < SKU_ATTEMPTS; i++) {
      const sku = generateSku(code);
      const exists = await this.prisma.product.count({ where: { sku } });
      if (!exists) return sku;
    }
    throw new ConflictException('Gagal membuat SKU unik, coba lagi');
  }
}
