import { BadRequestException, Injectable } from '@nestjs/common';
import {
  bucketRange,
  DAY_MS,
  Granularity,
  startOfWibDay,
} from '../common/time';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ORDER_STATUSES } from '../orders/order-status';
import { LOW_STOCK_THRESHOLD } from '../products/product-query';

// Order yang dibatalkan tidak dihitung.
const COUNTED = { not: 'CANCELLED' } as const;

export interface PeriodStats {
  revenue: number;
  orders: number;
}

const DEFAULT_SPAN: Record<Granularity, (to: Date) => Date> = {
  day: (to) => new Date(to.getTime() - 30 * DAY_MS),
  week: (to) => new Date(to.getTime() - 12 * 7 * DAY_MS),
  month: (to) => {
    const d = new Date(to);
    d.setUTCMonth(d.getUTCMonth() - 12);
    return d;
  },
};

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async periodStats(
    sellerId: string,
    from: Date,
    to?: Date,
  ): Promise<PeriodStats> {
    const agg = await this.prisma.order.aggregate({
      where: { sellerId, status: COUNTED, createdAt: { gte: from, lt: to } },
      _sum: { total: true },
      _count: { _all: true },
    });
    return { revenue: agg._sum.total ?? 0, orders: agg._count._all };
  }

  // Ringkasan penjualan dan kondisi toko.
  async summary(sellerId: string, now = new Date()) {
    const today = startOfWibDay(now);
    const [day, week, month, needsAction, products, lowStock] =
      await Promise.all([
        this.periodStats(sellerId, today),
        this.periodStats(sellerId, new Date(today.getTime() - 6 * DAY_MS)),
        this.periodStats(sellerId, new Date(today.getTime() - 29 * DAY_MS)),
        this.prisma.order.count({
          where: { sellerId, status: { in: ['PENDING', 'PROCESSING'] } },
        }),
        this.prisma.product.count({ where: { sellerId, deletedAt: null } }),
        this.prisma.product.count({
          where: {
            sellerId,
            deletedAt: null,
            stock: { lt: LOW_STOCK_THRESHOLD },
          },
        }),
      ]);
    return {
      today: day,
      last7Days: week,
      last30Days: month,
      ordersNeedingAction: needsAction,
      activeProducts: products,
      lowStockProducts: lowStock,
    };
  }

  // Tren penjualan per hari, minggu, atau bulan dalam WIB.
  async sales(
    sellerId: string,
    granularity: Granularity,
    fromDate?: string,
    toDate?: string,
    now = new Date(),
  ) {
    const to = toDate
      ? new Date(new Date(`${toDate}T00:00:00+07:00`).getTime() + DAY_MS)
      : new Date(startOfWibDay(now).getTime() + DAY_MS);
    const from = fromDate
      ? new Date(`${fromDate}T00:00:00+07:00`)
      : startOfWibDay(DEFAULT_SPAN[granularity](to));
    if (from >= to) {
      throw new BadRequestException('Tanggal from harus sebelum to');
    }
    if (to.getTime() - from.getTime() > 3 * 366 * DAY_MS) {
      throw new BadRequestException('Rentang maksimal 3 tahun');
    }

    const rows = await this.prisma.$queryRaw<
      { bucket: string; revenue: number; orders: number }[]
    >(Prisma.sql`
      SELECT to_char(
               date_trunc(${granularity}, "createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Jakarta'),
               'YYYY-MM-DD') AS bucket,
             SUM(total)::float8 AS revenue,
             COUNT(*)::int   AS orders
      FROM orders
      WHERE "sellerId" = ${sellerId}
        AND status <> 'CANCELLED'
        AND "createdAt" >= (${from}::timestamptz AT TIME ZONE 'UTC')
        AND "createdAt" <  (${to}::timestamptz AT TIME ZONE 'UTC')
      GROUP BY 1
      ORDER BY 1`);

    const found = new Map(rows.map((r) => [r.bucket, r]));
    const points = bucketRange(
      from,
      new Date(to.getTime() - 1),
      granularity,
    ).map((bucket) => ({
      bucket,
      revenue: found.get(bucket)?.revenue ?? 0,
      orders: found.get(bucket)?.orders ?? 0,
    }));
    return {
      granularity,
      from: from.toISOString(),
      to: to.toISOString(),
      totalRevenue: points.reduce((s, p) => s + p.revenue, 0),
      totalOrders: points.reduce((s, p) => s + p.orders, 0),
      points,
    };
  }

  // Produk terlaris berdasarkan unit terjual.
  async topProducts(sellerId: string, limit: number, from?: Date, to?: Date) {
    const fromSql = from
      ? Prisma.sql`AND o."createdAt" >= (${from}::timestamptz AT TIME ZONE 'UTC')`
      : Prisma.empty;
    const toSql = to
      ? Prisma.sql`AND o."createdAt" < (${to}::timestamptz AT TIME ZONE 'UTC')`
      : Prisma.empty;
    return this.prisma.$queryRaw<
      {
        productId: string;
        name: string;
        sku: string;
        quantity: number;
        revenue: number;
      }[]
    >(Prisma.sql`
      SELECT oi."productId", p.name, p.sku,
             SUM(oi.quantity)::float8 AS quantity,
             SUM(oi.subtotal)::float8 AS revenue
      FROM order_items oi
      JOIN orders o   ON o.id = oi."orderId"
      JOIN products p ON p.id = oi."productId"
      WHERE o."sellerId" = ${sellerId} AND o.status <> 'CANCELLED' ${fromSql} ${toSql}
      GROUP BY oi."productId", p.name, p.sku
      ORDER BY quantity DESC, revenue DESC, p.name ASC
      LIMIT ${limit}`);
  }

  async statusBreakdown(sellerId: string) {
    const groups = await this.prisma.order.groupBy({
      by: ['status'],
      where: { sellerId },
      _count: { _all: true },
    });
    const counts = new Map(groups.map((g) => [g.status, g._count._all]));
    return ORDER_STATUSES.map((status) => ({
      status,
      count: counts.get(status) ?? 0,
    }));
  }

  lowStock(sellerId: string) {
    return this.prisma.product.findMany({
      where: { sellerId, deletedAt: null, stock: { lt: LOW_STOCK_THRESHOLD } },
      select: {
        id: true,
        name: true,
        sku: true,
        stock: true,
        isAvailable: true,
      },
      orderBy: [{ stock: 'asc' }, { name: 'asc' }],
      take: 50,
    });
  }
}
