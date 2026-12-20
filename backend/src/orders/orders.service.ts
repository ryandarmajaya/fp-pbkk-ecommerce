import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuthUser } from '../auth/auth-user';
import { cartItemProblem } from '../cart/cart.service';
import { generateOrderNumber } from '../common/codes';
import { MAX_ORDER_TOTAL } from '../common/limits';
import { rupiah } from '../common/money';
import { paginate, skipTake } from '../common/paginate';
import { SELLER_SUMMARY } from '../common/public-user';
import { DAY_MS } from '../common/time';
import { OrderStatus, Prisma } from '../generated/prisma/client';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { InventoryService } from '../products/inventory.service';
import { imageUrl } from '../products/product.mapper';
import { CheckoutDto } from './dto/checkout.dto';
import { OrderQueryDto, SellerOrderQueryDto } from './dto/order-query.dto';
import {
  allowedNext,
  canTransition,
  OrderActor,
  STATUS_TIMESTAMP,
} from './order-status';

type Tx = Prisma.TransactionClient;

const ORDER_LIST = {
  seller: SELLER_SUMMARY,
  customer: { select: { id: true, name: true, email: true } },
  items: true,
} satisfies Prisma.OrderInclude;

const ORDER_DETAIL = {
  ...ORDER_LIST,
  items: {
    include: {
      product: {
        select: {
          id: true,
          deletedAt: true,
          images: { orderBy: { position: 'asc' }, take: 1 },
        },
      },
    },
  },
  history: {
    orderBy: { createdAt: 'asc' },
    include: { changedBy: { select: { id: true, name: true, role: true } } },
  },
} satisfies Prisma.OrderInclude;

type OrderDetail = Prisma.OrderGetPayload<{ include: typeof ORDER_DETAIL }>;
type OrderWithParties = Prisma.OrderGetPayload<{ include: typeof ORDER_LIST }>;

// Mengubah tanggal WIB menjadi rentang waktu.
export function dateRangeWhere(from?: string, to?: string) {
  if (!from && !to) return {};
  const gte = from ? new Date(`${from}T00:00:00+07:00`) : undefined;
  const lt = to
    ? new Date(new Date(`${to}T00:00:00+07:00`).getTime() + DAY_MS)
    : undefined;
  if (gte && lt && gte >= lt) {
    throw new BadRequestException(
      'Tanggal from harus sebelum atau sama dengan to',
    );
  }
  return { createdAt: { gte, lt } };
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly inventory: InventoryService,
  ) {}

  // Checkout dalam satu transaksi: stok, order per seller, riwayat, keranjang.
  async checkout(customerId: string, dto: CheckoutDto) {
    const orders = await this.prisma.$transaction(
      async (tx) => {
        const cart = await tx.cartItem.findMany({
          where: { userId: customerId },
          include: { product: { include: { seller: SELLER_SUMMARY } } },
        });
        if (cart.length === 0) {
          throw new BadRequestException('Keranjang masih kosong');
        }
        for (const item of cart) {
          const problem = cartItemProblem(item.product, item.quantity);
          if (problem) {
            throw new ConflictException(`${item.product.name}: ${problem}`);
          }
        }

        const bySeller = new Map<string, typeof cart>();
        for (const item of cart) {
          const key = item.product.sellerId;
          bySeller.set(key, [...(bySeller.get(key) ?? []), item]);
        }
        for (const items of bySeller.values()) {
          const total = items.reduce(
            (s, i) => s + i.product.price * i.quantity,
            0,
          );
          if (total > MAX_ORDER_TOTAL) {
            throw new BadRequestException(
              `Total pesanan dari ${items[0].product.seller.storeName} melebihi batas ${rupiah(MAX_ORDER_TOTAL)}, kurangi jumlah barang`,
            );
          }
        }

        // Urutan tetap mencegah deadlock antar checkout.
        const sorted = [...cart].sort((a, b) =>
          a.productId.localeCompare(b.productId),
        );
        const stockAfter = new Map<string, number>();
        for (const item of sorted) {
          const { count } = await tx.product.updateMany({
            where: {
              id: item.productId,
              deletedAt: null,
              isAvailable: true,
              stock: { gte: item.quantity },
            },
            data: {
              stock: { decrement: item.quantity },
              soldCount: { increment: item.quantity },
            },
          });
          if (count === 0) {
            throw new ConflictException(
              `Stok ${item.product.name} tidak cukup, perbarui keranjang`,
            );
          }
          const { stock } = await tx.product.findUniqueOrThrow({
            where: { id: item.productId },
            select: { stock: true },
          });
          stockAfter.set(item.productId, stock);
        }

        const checkoutId = randomUUID();
        const created: OrderWithParties[] = [];
        for (const [sellerId, items] of bySeller) {
          const lines = items.map((i) => ({
            productId: i.productId,
            productName: i.product.name,
            sku: i.product.sku,
            unitPrice: i.product.price,
            quantity: i.quantity,
            subtotal: i.product.price * i.quantity,
          }));
          const order = await tx.order.create({
            data: {
              orderNumber: await this.uniqueOrderNumber(tx),
              checkoutId,
              customerId,
              sellerId,
              total: lines.reduce((s, l) => s + l.subtotal, 0),
              ...dto,
              items: { create: lines },
              history: {
                create: { toStatus: 'PENDING', changedById: customerId },
              },
            },
            include: ORDER_LIST,
          });
          await tx.stockMovement.createMany({
            data: lines.map((l) => ({
              productId: l.productId,
              change: -l.quantity,
              stockAfter: stockAfter.get(l.productId)!,
              reason: 'ORDER' as const,
              orderId: order.id,
              actorId: customerId,
            })),
          });
          created.push(order);
        }

        await tx.cartItem.deleteMany({ where: { userId: customerId } });
        return created;
      },
      { timeout: 15_000 },
    );

    this.afterCheckout(orders);
    return {
      checkoutId: orders[0].checkoutId,
      total: orders.reduce((s, o) => s + o.total, 0),
      orders,
    };
  }

  async customerList(customerId: string, q: OrderQueryDto) {
    const where: Prisma.OrderWhereInput = {
      customerId,
      status: q.status,
      ...dateRangeWhere(q.from, q.to),
    };
    return this.list(where, q);
  }

  async customerDetail(customerId: string, id: string) {
    const order = await this.detail(id);
    if (order.customerId !== customerId) {
      throw new ForbiddenException('Order ini milik pelanggan lain');
    }
    return this.view(order, 'CUSTOMER');
  }

  async cancelByCustomer(customerId: string, id: string, reason?: string) {
    const order = await this.detail(id);
    if (order.customerId !== customerId) {
      throw new ForbiddenException('Order ini milik pelanggan lain');
    }
    this.assertTransition(order.status, 'CANCELLED', 'CUSTOMER');
    await this.transition(
      order,
      'CANCELLED',
      customerId,
      reason ?? 'Dibatalkan pelanggan',
    );
    return this.view(await this.detail(id), 'CUSTOMER');
  }

  async sellerList(sellerId: string, q: SellerOrderQueryDto) {
    const search = q.search?.trim();
    const where: Prisma.OrderWhereInput = {
      sellerId,
      status: q.status,
      ...dateRangeWhere(q.from, q.to),
      ...(search
        ? {
            OR: [
              { orderNumber: { contains: search, mode: 'insensitive' } },
              { customer: { name: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    return this.list(where, q);
  }

  async sellerDetail(sellerId: string, id: string) {
    const order = await this.detail(id);
    if (order.sellerId !== sellerId) {
      throw new ForbiddenException('Order ini milik seller lain');
    }
    return this.view(order, 'SELLER');
  }

  async updateStatusBySeller(
    seller: AuthUser,
    id: string,
    status: OrderStatus,
    reason?: string,
  ) {
    const order = await this.detail(id);
    if (order.sellerId !== seller.id) {
      throw new ForbiddenException('Order ini milik seller lain');
    }
    this.assertTransition(order.status, status, 'SELLER');
    await this.transition(order, status, seller.id, reason);

    if (status !== 'PROCESSING') {
      const updated = await this.detail(id);
      this.fire(
        this.mail.sendOrderStatus(
          updated.customer,
          { ...updated, storeName: updated.seller.storeName },
          status,
        ),
        'status order',
      );
    }
    return this.view(await this.detail(id), 'SELLER');
  }

  private assertTransition(
    from: OrderStatus,
    to: OrderStatus,
    actor: OrderActor,
  ) {
    if (!canTransition(from, to, actor)) {
      const next = allowedNext(from, actor);
      throw new ConflictException(
        `Status ${from} tidak bisa diubah menjadi ${to}` +
          (next.length ? ` (yang boleh: ${next.join(', ')})` : ''),
      );
    }
  }

  // Mengubah status secara atomik. Pembatalan mengembalikan stok.
  private async transition(
    order: OrderDetail,
    to: OrderStatus,
    actorId: string,
    reason?: string,
  ) {
    const now = new Date();
    const stampField = STATUS_TIMESTAMP[to];
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.order.updateMany({
        where: { id: order.id, status: order.status },
        data: {
          status: to,
          ...(stampField ? { [stampField]: now } : {}),
          ...(to === 'CANCELLED' ? { cancelReason: reason ?? null } : {}),
        },
      });
      if (count === 0) {
        throw new ConflictException(
          'Status order baru saja berubah, muat ulang',
        );
      }
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: to,
          note: reason,
          changedById: actorId,
        },
      });
      if (to === 'CANCELLED') {
        for (const item of [...order.items].sort((a, b) =>
          a.productId.localeCompare(b.productId),
        )) {
          const product = await tx.product.update({
            where: { id: item.productId },
            data: {
              stock: { increment: item.quantity },
              soldCount: { decrement: item.quantity },
            },
            select: { stock: true },
          });
          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              change: item.quantity,
              stockAfter: product.stock,
              reason: 'CANCEL',
              orderId: order.id,
              actorId,
            },
          });
        }
      }
    });
    if (to === 'CANCELLED') {
      this.inventory.notifyLowStock(order.items.map((i) => i.productId));
    }
  }

  private async list(where: Prisma.OrderWhereInput, q: OrderQueryDto) {
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        include: ORDER_LIST,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        ...skipTake(q.page, q.limit),
      }),
      this.prisma.order.count({ where }),
    ]);
    return paginate(rows, total, q.page, q.limit);
  }

  private async detail(id: string): Promise<OrderDetail> {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: ORDER_DETAIL,
    });
    if (!order) throw new NotFoundException('Order tidak ditemukan');
    return order;
  }

  // Menambahkan URL gambar dan status berikutnya yang boleh dipilih.
  private view(order: OrderDetail, actor: OrderActor) {
    return {
      ...order,
      items: order.items.map(({ product, ...item }) => ({
        ...item,
        productAvailable: !product.deletedAt,
        imageUrl: product.images[0]
          ? imageUrl(product.images[0].filename)
          : null,
      })),
      allowedStatuses: allowedNext(order.status, actor),
    };
  }

  private async uniqueOrderNumber(tx: Tx): Promise<string> {
    for (let i = 0; i < 5; i++) {
      const orderNumber = generateOrderNumber();
      if (!(await tx.order.count({ where: { orderNumber } })))
        return orderNumber;
    }
    throw new ConflictException('Gagal membuat nomor order, coba lagi');
  }

  private afterCheckout(orders: OrderWithParties[]) {
    const customer = orders[0].customer;
    this.fire(
      this.mail.sendOrderConfirmation(
        customer,
        orders.map((o) => ({ ...o, storeName: o.seller.storeName })),
      ),
      'konfirmasi order',
    );
    for (const order of orders) {
      this.fire(
        this.prisma.user
          .findUniqueOrThrow({ where: { id: order.sellerId } })
          .then((seller) =>
            this.mail.sendNewOrder(seller, {
              ...order,
              customerName: customer.name,
            }),
          ),
        'order baru ke seller',
      );
    }
    this.inventory.notifyLowStock(
      orders.flatMap((o) => o.items.map((i) => i.productId)),
    );
  }

  // Kegagalan email hanya dicatat, tidak menggagalkan request.
  private fire(promise: Promise<unknown>, label: string) {
    promise.catch((err) => this.logger.warn(`Email ${label} gagal: ${err}`));
  }
}
