import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { paginate, skipTake } from '../common/paginate';
import { MAX_STOCK } from '../common/limits';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { LOW_STOCK_THRESHOLD } from './product-query';
import { ProductsService } from './products.service';

@Injectable()
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
    private readonly mail: MailService,
  ) {}

  async adjustStock(sellerId: string, id: string, dto: AdjustStockDto) {
    await this.products.findOwned(sellerId, id);

    await this.prisma.$transaction(async (tx) => {
      // Stok hanya berubah kalau hasilnya tidak negatif.
      const { count } = await tx.product.updateMany({
        where: {
          id,
          stock:
            dto.change < 0
              ? { gte: -dto.change }
              : { lte: MAX_STOCK - dto.change },
        },
        data: { stock: { increment: dto.change } },
      });
      if (count === 0) {
        throw new ConflictException(
          dto.change < 0
            ? 'Stok tidak boleh menjadi negatif'
            : 'Stok melebihi batas maksimal 1 miliar unit',
        );
      }
      const { stock } = await tx.product.findUniqueOrThrow({
        where: { id },
        select: { stock: true },
      });
      await tx.stockMovement.create({
        data: {
          productId: id,
          change: dto.change,
          stockAfter: stock,
          reason: dto.reason,
          note: dto.note,
          actorId: sellerId,
        },
      });
    });

    this.notifyLowStock([id]);
    return this.products.sellerDetail(sellerId, id);
  }

  async setAvailability(sellerId: string, id: string, isAvailable: boolean) {
    await this.products.findOwned(sellerId, id);
    await this.prisma.product.update({ where: { id }, data: { isAvailable } });
    return this.products.sellerDetail(sellerId, id);
  }

  async movements(sellerId: string, id: string, q: PaginationQueryDto) {
    await this.products.findOwned(sellerId, id);
    const where = { productId: id };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        include: { order: { select: { id: true, orderNumber: true } } },
        ...skipTake(q.page, q.limit),
      }),
      this.prisma.stockMovement.count({ where }),
    ]);
    return paginate(rows, total, q.page, q.limit);
  }

  // Mengirim email untuk produk yang baru turun di bawah batas stok.
  async checkLowStock(productIds?: string[]): Promise<number> {
    const scope = productIds ? { id: { in: productIds } } : {};

    await this.prisma.product.updateMany({
      where: {
        ...scope,
        stock: { gte: LOW_STOCK_THRESHOLD },
        lowStockAlertedAt: { not: null },
      },
      data: { lowStockAlertedAt: null },
    });

    const due = await this.prisma.product.findMany({
      where: {
        ...scope,
        deletedAt: null,
        stock: { lt: LOW_STOCK_THRESHOLD },
        lowStockAlertedAt: null,
      },
      include: { seller: true },
      orderBy: { stock: 'asc' },
    });
    if (due.length === 0) return 0;

    await this.prisma.product.updateMany({
      where: { id: { in: due.map((p) => p.id) }, lowStockAlertedAt: null },
      data: { lowStockAlertedAt: new Date() },
    });

    const bySeller = new Map<string, typeof due>();
    for (const p of due) {
      bySeller.set(p.sellerId, [...(bySeller.get(p.sellerId) ?? []), p]);
    }
    for (const products of bySeller.values()) {
      const seller = products[0].seller;
      if (!seller.emailNotifications) continue;
      try {
        await this.mail.sendLowStock(seller, products);
      } catch (err) {
        this.logger.warn(`Email stok menipis ke ${seller.email} gagal: ${err}`);
      }
    }
    return due.length;
  }

  // Dijalankan di belakang, tidak menahan response.
  notifyLowStock(productIds: string[]): void {
    this.checkLowStock(productIds).catch((err) =>
      this.logger.warn(`Cek stok menipis gagal: ${err}`),
    );
  }
}
