import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Product } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PRODUCT_CARD, toProductView } from '../products/product.mapper';
import { AddCartItemDto } from './dto/add-cart-item.dto';

// Alasan item tidak bisa di-checkout (null = aman).
export function cartItemProblem(
  product: Pick<Product, 'deletedAt' | 'isAvailable' | 'stock'>,
  quantity: number,
): string | null {
  if (product.deletedAt) return 'Produk sudah tidak dijual';
  if (!product.isAvailable || product.stock <= 0) return 'Stok habis';
  if (quantity > product.stock) return `Stok tersisa ${product.stock}`;
  return null;
}

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  // Total dihitung server dari harga terbaru.
  async get(userId: string) {
    const rows = await this.prisma.cartItem.findMany({
      where: { userId },
      include: { product: { include: PRODUCT_CARD } },
      orderBy: { createdAt: 'asc' },
    });
    const items = rows.map((row) => ({
      id: row.id,
      productId: row.productId,
      quantity: row.quantity,
      subtotal: row.product.price * row.quantity,
      problem: cartItemProblem(row.product, row.quantity),
      product: toProductView(row.product),
    }));
    return {
      items,
      totalQuantity: items.reduce((s, i) => s + i.quantity, 0),
      total: items.reduce((s, i) => s + i.subtotal, 0),
      canCheckout: items.length > 0 && items.every((i) => !i.problem),
    };
  }

  async add(userId: string, dto: AddCartItemDto) {
    const product = await this.prisma.product.findFirst({
      where: { id: dto.productId, deletedAt: null },
    });
    if (!product) throw new NotFoundException('Produk tidak ditemukan');

    const existing = await this.prisma.cartItem.findUnique({
      where: { userId_productId: { userId, productId: dto.productId } },
    });
    const quantity = (existing?.quantity ?? 0) + dto.quantity;
    this.assertStock(product, quantity);

    await this.prisma.cartItem.upsert({
      where: { userId_productId: { userId, productId: dto.productId } },
      create: { userId, productId: dto.productId, quantity },
      update: { quantity },
    });
    return this.get(userId);
  }

  async setQuantity(userId: string, productId: string, quantity: number) {
    const item = await this.prisma.cartItem.findUnique({
      where: { userId_productId: { userId, productId } },
      include: { product: true },
    });
    if (!item) throw new NotFoundException('Produk tidak ada di keranjang');
    this.assertStock(item.product, quantity);
    await this.prisma.cartItem.update({
      where: { id: item.id },
      data: { quantity },
    });
    return this.get(userId);
  }

  async remove(userId: string, productId: string) {
    const { count } = await this.prisma.cartItem.deleteMany({
      where: { userId, productId },
    });
    if (count === 0)
      throw new NotFoundException('Produk tidak ada di keranjang');
    return this.get(userId);
  }

  async clear(userId: string) {
    await this.prisma.cartItem.deleteMany({ where: { userId } });
    return this.get(userId);
  }

  private assertStock(product: Product, quantity: number) {
    const problem = cartItemProblem(product, quantity);
    if (problem) throw new ConflictException(problem);
  }
}
