import request from 'supertest';
import { startOfWibDay } from '../src/common/time';
import { OrderStatus } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  createCategory,
  createProduct,
  createTestApp,
  LoggedIn,
  resetDb,
  SHIPPING,
  signup,
  signupSeller,
  TestApp,
} from './helpers';

describe('Dashboard seller (e2e, story 7)', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let seller: LoggedIn;
  let other: LoggedIn;
  let customer: LoggedIn;
  let p1: { id: string; name: string; sku: string };
  let p2: { id: string; name: string; sku: string };
  const http = () => request(app.getHttpServer());
  let seq = 0;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  beforeEach(async () => {
    await resetDb(prisma);
    seller = await signupSeller(app, 'Toko A');
    other = await signupSeller(app, 'Toko B');
    customer = await signup(app);
    const cat = await createCategory(prisma);
    p1 = await createProduct(app, seller, {
      categoryId: cat.id,
      name: 'Kopi',
      price: 50_000,
      stock: 100,
    });
    p2 = await createProduct(app, seller, {
      categoryId: cat.id,
      name: 'Teh',
      price: 20_000,
      stock: 5,
    });
  });
  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  async function order(
    createdAt: Date,
    lines: {
      product: { id: string; name: string; sku: string };
      qty: number;
      price: number;
    }[],
    status: OrderStatus = 'DELIVERED',
    sellerId = seller.id,
  ) {
    return prisma.order.create({
      data: {
        orderNumber: `ORD-TEST-${++seq}`,
        checkoutId: `c${seq}`,
        customerId: customer.id,
        sellerId,
        status,
        total: lines.reduce((s, l) => s + l.qty * l.price, 0),
        createdAt,
        ...SHIPPING,
        items: {
          create: lines.map((l) => ({
            productId: l.product.id,
            productName: l.product.name,
            sku: l.product.sku,
            unitPrice: l.price,
            quantity: l.qty,
            subtotal: l.qty * l.price,
          })),
        },
      },
    });
  }

  it('summary: hari ini / 7 hari / 30 hari; order batal tidak dihitung', async () => {
    const today = startOfWibDay(new Date());
    const daysAgo = (d: number) =>
      new Date(today.getTime() - d * 86_400_000 + 3_600_000);
    await order(
      new Date(today.getTime() + 1000),
      [{ product: p1, qty: 1, price: 50_000 }],
      'PENDING',
    );
    await order(daysAgo(3), [{ product: p1, qty: 2, price: 50_000 }]);
    await order(daysAgo(20), [{ product: p2, qty: 5, price: 20_000 }]);
    await order(daysAgo(40), [{ product: p2, qty: 1, price: 20_000 }]);
    await order(
      daysAgo(1),
      [{ product: p1, qty: 9, price: 50_000 }],
      'CANCELLED',
    );

    const res = await http()
      .get('/seller/dashboard/summary')
      .set(seller.auth)
      .expect(200);
    expect(res.body).toEqual({
      today: { revenue: 50_000, orders: 1 },
      last7Days: { revenue: 150_000, orders: 2 },
      last30Days: { revenue: 250_000, orders: 3 },
      ordersNeedingAction: 1,
      activeProducts: 2,
      lowStockProducts: 1,
    });
  });

  it('sales per hari mengikuti zona WIB dan mengisi hari kosong dengan 0', async () => {
    await order(new Date('2026-02-28T23:30:00Z'), [
      { product: p1, qty: 1, price: 50_000 },
    ]);
    await order(new Date('2026-03-03T16:30:00Z'), [
      { product: p2, qty: 2, price: 20_000 },
    ]);
    await order(new Date('2026-03-03T02:00:00Z'), [
      { product: p1, qty: 1, price: 50_000 },
    ]);
    await order(
      new Date('2026-03-03T17:30:00Z'),
      [{ product: p1, qty: 1, price: 50_000 }],
      'CANCELLED',
    );
    await order(
      new Date('2026-03-02T05:00:00Z'),
      [{ product: p1, qty: 1, price: 50_000 }],
      'DELIVERED',
      other.id,
    );

    const res = await http()
      .get(
        '/seller/dashboard/sales?granularity=day&from=2026-03-01&to=2026-03-04',
      )
      .set(seller.auth)
      .expect(200);
    expect(res.body.points).toEqual([
      { bucket: '2026-03-01', revenue: 50_000, orders: 1 },
      { bucket: '2026-03-02', revenue: 0, orders: 0 },
      { bucket: '2026-03-03', revenue: 90_000, orders: 2 },
      { bucket: '2026-03-04', revenue: 0, orders: 0 },
    ]);
    expect(res.body).toMatchObject({ totalRevenue: 140_000, totalOrders: 3 });
  });

  it('sales per minggu (mulai Senin) dan per bulan', async () => {
    await order(new Date('2026-03-01T05:00:00Z'), [
      { product: p1, qty: 1, price: 50_000 },
    ]);
    await order(new Date('2026-03-02T05:00:00Z'), [
      { product: p1, qty: 2, price: 50_000 },
    ]);
    await order(new Date('2026-04-10T05:00:00Z'), [
      { product: p2, qty: 1, price: 20_000 },
    ]);

    const weeks = await http()
      .get(
        '/seller/dashboard/sales?granularity=week&from=2026-02-23&to=2026-03-08',
      )
      .set(seller.auth)
      .expect(200);
    expect(weeks.body.points).toEqual([
      { bucket: '2026-02-23', revenue: 50_000, orders: 1 },
      { bucket: '2026-03-02', revenue: 100_000, orders: 1 },
    ]);

    const months = await http()
      .get(
        '/seller/dashboard/sales?granularity=month&from=2026-02-01&to=2026-04-30',
      )
      .set(seller.auth)
      .expect(200);
    expect(months.body.points).toEqual([
      { bucket: '2026-02-01', revenue: 0, orders: 0 },
      { bucket: '2026-03-01', revenue: 150_000, orders: 2 },
      { bucket: '2026-04-01', revenue: 20_000, orders: 1 },
    ]);
  });

  it('sales default 30 hari terakhir; 400 rentang tidak valid', async () => {
    const res = await http()
      .get('/seller/dashboard/sales')
      .set(seller.auth)
      .expect(200);
    expect(res.body.points).toHaveLength(30);
    const monthly = await http()
      .get('/seller/dashboard/sales?granularity=month')
      .set(seller.auth)
      .expect(200);
    expect(monthly.body.points.length).toBeGreaterThanOrEqual(12);
    await http()
      .get('/seller/dashboard/sales?granularity=year')
      .set(seller.auth)
      .expect(400);
    await http()
      .get('/seller/dashboard/sales?from=2026-03-05&to=2026-03-01')
      .set(seller.auth)
      .expect(400);
    await http()
      .get('/seller/dashboard/sales?from=2020-01-01&to=2026-01-01')
      .set(seller.auth)
      .expect(400);
  });

  it('produk terlaris berdasarkan unit terjual, tanpa order batal', async () => {
    await order(new Date(), [
      { product: p1, qty: 2, price: 50_000 },
      { product: p2, qty: 3, price: 20_000 },
    ]);
    await order(new Date(), [{ product: p1, qty: 4, price: 45_000 }]);
    await order(
      new Date(),
      [{ product: p2, qty: 10, price: 20_000 }],
      'CANCELLED',
    );

    const res = await http()
      .get('/seller/dashboard/top-products')
      .set(seller.auth)
      .expect(200);
    expect(res.body).toEqual([
      {
        productId: p1.id,
        name: 'Kopi',
        sku: p1.sku,
        quantity: 6,
        revenue: 280_000,
      },
      {
        productId: p2.id,
        name: 'Teh',
        sku: p2.sku,
        quantity: 3,
        revenue: 60_000,
      },
    ]);
    const limited = await http()
      .get('/seller/dashboard/top-products?limit=1&days=7')
      .set(seller.auth)
      .expect(200);
    expect(limited.body).toHaveLength(1);
    await http()
      .get('/seller/dashboard/top-products?limit=0')
      .set(seller.auth)
      .expect(400);
  });

  it('status breakdown lengkap (termasuk 0) dan daftar stok menipis', async () => {
    await order(
      new Date(),
      [{ product: p1, qty: 1, price: 50_000 }],
      'PENDING',
    );
    await order(
      new Date(),
      [{ product: p1, qty: 1, price: 50_000 }],
      'PENDING',
    );
    await order(
      new Date(),
      [{ product: p1, qty: 1, price: 50_000 }],
      'SHIPPED',
    );

    const res = await http()
      .get('/seller/dashboard/status-breakdown')
      .set(seller.auth)
      .expect(200);
    expect(res.body).toEqual([
      { status: 'PENDING', count: 2 },
      { status: 'PROCESSING', count: 0 },
      { status: 'SHIPPED', count: 1 },
      { status: 'DELIVERED', count: 0 },
      { status: 'CANCELLED', count: 0 },
    ]);

    const low = await http()
      .get('/seller/dashboard/low-stock')
      .set(seller.auth)
      .expect(200);
    expect(low.body).toEqual([
      expect.objectContaining({ name: 'Teh', stock: 5 }),
    ]);
  });

  it('401 tanpa token, 403 untuk customer', async () => {
    await http().get('/seller/dashboard/summary').expect(401);
    await http()
      .get('/seller/dashboard/summary')
      .set(customer.auth)
      .expect(403);
  });
});
