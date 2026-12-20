import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  buy,
  createCategory,
  createProduct,
  createTestApp,
  flush,
  LoggedIn,
  mailMock,
  resetDb,
  SHIPPING,
  signup,
  signupSeller,
  TestApp,
} from './helpers';

describe('Keranjang & order (e2e)', () => {
  let app: TestApp;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());

  let sellerA: LoggedIn;
  let sellerB: LoggedIn;
  let customer: LoggedIn;
  let laptop: { id: string; price: number };
  let mouse: { id: string; price: number };
  let kaos: { id: string; price: number };

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  beforeEach(async () => {
    await resetDb(prisma);
    jest.clearAllMocks();
    sellerA = await signupSeller(app, 'Toko A');
    sellerB = await signupSeller(app, 'Toko B');
    customer = await signup(app);
    const cat = await createCategory(prisma);
    laptop = await createProduct(app, sellerA, {
      categoryId: cat.id,
      name: 'Laptop',
      price: 5_000_000,
      stock: 3,
    });
    mouse = await createProduct(app, sellerA, {
      categoryId: cat.id,
      name: 'Mouse',
      price: 100_000,
      stock: 20,
    });
    kaos = await createProduct(app, sellerB, {
      categoryId: cat.id,
      name: 'Kaos',
      price: 50_000,
      stock: 11,
    });
  });
  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  const stockOf = async (id: string) =>
    (await prisma.product.findUniqueOrThrow({ where: { id } })).stock;

  describe('Keranjang (story 3)', () => {
    it('tambah, gabung jumlah, ubah, hapus; total dihitung server', async () => {
      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: mouse.id, quantity: 2 })
        .expect(201);
      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: mouse.id, quantity: 1 })
        .expect(201);
      const res = await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: kaos.id })
        .expect(201);
      expect(res.body).toMatchObject({
        totalQuantity: 4,
        total: 350_000,
        canCheckout: true,
      });
      expect(
        res.body.items.find(
          (i: { productId: string }) => i.productId === mouse.id,
        ),
      ).toMatchObject({
        quantity: 3,
        subtotal: 300_000,
        problem: null,
      });

      const upd = await http()
        .patch(`/cart/items/${mouse.id}`)
        .set(customer.auth)
        .send({ quantity: 1 })
        .expect(200);
      expect(upd.body.total).toBe(150_000);

      const del = await http()
        .delete(`/cart/items/${kaos.id}`)
        .set(customer.auth)
        .expect(200);
      expect(del.body.items).toHaveLength(1);
      await http()
        .delete(`/cart/items/${kaos.id}`)
        .set(customer.auth)
        .expect(404);

      const cleared = await http()
        .delete('/cart')
        .set(customer.auth)
        .expect(200);
      expect(cleared.body).toMatchObject({
        items: [],
        total: 0,
        canCheckout: false,
      });
    });

    it('409 melebihi stok; 404 produk tidak ada; 400 jumlah tidak valid', async () => {
      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: laptop.id, quantity: 4 })
        .expect(409);
      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: laptop.id, quantity: 2 })
        .expect(201);
      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: laptop.id, quantity: 2 })
        .expect(409);
      await http()
        .patch(`/cart/items/${laptop.id}`)
        .set(customer.auth)
        .send({ quantity: 4 })
        .expect(409);
      await http()
        .patch(`/cart/items/${mouse.id}`)
        .set(customer.auth)
        .send({ quantity: 1 })
        .expect(404);
      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: '00000000-0000-4000-8000-000000000000' })
        .expect(404);
      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: mouse.id, quantity: 0 })
        .expect(400);
      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: mouse.id, quantity: 1.5 })
        .expect(400);
    });

    it('item bermasalah ditandai kalau stok berubah setelah masuk keranjang', async () => {
      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: laptop.id, quantity: 3 })
        .expect(201);
      await prisma.product.update({
        where: { id: laptop.id },
        data: { stock: 1 },
      });
      const res = await http().get('/cart').set(customer.auth).expect(200);
      expect(res.body.canCheckout).toBe(false);
      expect(res.body.items[0].problem).toBe('Stok tersisa 1');
    });

    it('401 tanpa token, 403 untuk seller', async () => {
      await http().get('/cart').expect(401);
      await http().get('/cart').set(sellerA.auth).expect(403);
    });
  });

  describe('Checkout (story 4)', () => {
    it('satu checkout dipecah per seller; stok berkurang; keranjang kosong; email terkirim', async () => {
      const res = await buy(app, customer, [
        { productId: laptop.id, quantity: 1 },
        { productId: mouse.id, quantity: 2 },
        { productId: kaos.id, quantity: 3 },
      ]);

      expect(res.total).toBe(5_000_000 + 200_000 + 150_000);
      expect(res.orders).toHaveLength(2);
      const a = res.orders.find((o) => o.sellerId === sellerA.id)!;
      const b = res.orders.find((o) => o.sellerId === sellerB.id)!;
      expect(a).toMatchObject({ total: 5_200_000, status: 'PENDING' });
      expect(b).toMatchObject({ total: 150_000, status: 'PENDING' });
      expect(a.orderNumber).toMatch(/^ORD-\d{8}-[0-9A-Z]{6}$/);
      expect(a.orderNumber).not.toBe(b.orderNumber);

      expect(await stockOf(laptop.id)).toBe(2);
      expect(await stockOf(mouse.id)).toBe(18);
      expect(await stockOf(kaos.id)).toBe(8);
      expect(
        (await prisma.product.findUniqueOrThrow({ where: { id: kaos.id } }))
          .soldCount,
      ).toBe(3);

      const cart = await http().get('/cart').set(customer.auth).expect(200);
      expect(cart.body.items).toEqual([]);

      const moves = await prisma.stockMovement.findMany({
        where: { reason: 'ORDER' },
      });
      expect(moves).toHaveLength(3);

      await flush();
      expect(mailMock.sendOrderConfirmation).toHaveBeenCalledTimes(1);
      expect(mailMock.sendOrderConfirmation.mock.calls[0][1]).toHaveLength(2);
      expect(mailMock.sendNewOrder).toHaveBeenCalledTimes(2);
      const lowStock = mailMock.sendLowStock.mock.calls.map((c) => [
        c[0].email,
        c[1].map((p: { name: string }) => p.name),
      ]);
      expect(lowStock).toEqual(
        expect.arrayContaining([
          [sellerA.email, ['Laptop']],
          [sellerB.email, ['Kaos']],
        ]),
      );
      expect(lowStock).toHaveLength(2);
    });

    it('harga di order adalah salinan: tidak berubah saat produk diedit', async () => {
      const res = await buy(app, customer, [
        { productId: mouse.id, quantity: 1 },
      ]);
      await http()
        .patch(`/seller/products/${mouse.id}`)
        .set(sellerA.auth)
        .send({ price: 999_000, name: 'Mouse Baru' })
        .expect(200);
      const order = await http()
        .get(`/orders/${res.orders[0].id}`)
        .set(customer.auth)
        .expect(200);
      expect(order.body.items[0]).toMatchObject({
        productName: 'Mouse',
        unitPrice: 100_000,
        subtotal: 100_000,
      });
      expect(order.body.total).toBe(100_000);
    });

    it('400 keranjang kosong / alamat tidak valid', async () => {
      await http()
        .post('/orders/checkout')
        .set(customer.auth)
        .send(SHIPPING)
        .expect(400);
      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: mouse.id })
        .expect(201);
      await http()
        .post('/orders/checkout')
        .set(customer.auth)
        .send({ ...SHIPPING, shippingPostalCode: '123' })
        .expect(400);
      await http()
        .post('/orders/checkout')
        .set(customer.auth)
        .send({ ...SHIPPING, total: 1 })
        .expect(400);
    });

    it('409 kalau stok berubah sebelum checkout; semua di-rollback', async () => {
      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: mouse.id, quantity: 2 })
        .expect(201);
      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: laptop.id, quantity: 3 })
        .expect(201);
      await prisma.product.update({
        where: { id: laptop.id },
        data: { stock: 2 },
      });

      await http()
        .post('/orders/checkout')
        .set(customer.auth)
        .send(SHIPPING)
        .expect(409);
      expect(await stockOf(mouse.id)).toBe(20);
      expect(await prisma.order.count()).toBe(0);
      const cart = await http().get('/cart').set(customer.auth).expect(200);
      expect(cart.body.items).toHaveLength(2);
    });

    it('dua checkout BERSAMAAN untuk stok terakhir: satu 201, satu 409, stok tidak minus', async () => {
      const other = await signup(app);
      for (const c of [customer, other]) {
        await http()
          .post('/cart/items')
          .set(c.auth)
          .send({ productId: laptop.id, quantity: 3 })
          .expect(201);
      }
      const results = await Promise.all(
        [customer, other].map((c) =>
          http().post('/orders/checkout').set(c.auth).send(SHIPPING),
        ),
      );
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await stockOf(laptop.id)).toBe(0);
      expect(await prisma.order.count()).toBe(1);
    });

    it('401 tanpa token, 403 seller tidak bisa checkout', async () => {
      await http().post('/orders/checkout').send(SHIPPING).expect(401);
      await http()
        .post('/orders/checkout')
        .set(sellerA.auth)
        .send(SHIPPING)
        .expect(403);
    });
  });

  describe('Riwayat order pelanggan (story 6) & pembatalan (story 9)', () => {
    it('daftar milik sendiri dengan paginasi + filter status & tanggal', async () => {
      const first = await buy(app, customer, [
        { productId: mouse.id, quantity: 1 },
      ]);
      await buy(app, customer, [{ productId: kaos.id, quantity: 1 }]);
      const other = await signup(app);
      await buy(app, other, [{ productId: mouse.id, quantity: 1 }]);

      const all = await http()
        .get('/orders?limit=1')
        .set(customer.auth)
        .expect(200);
      expect(all.body.meta).toMatchObject({ total: 2, totalPages: 2 });
      expect(all.body.data[0].seller.storeName).toBe('Toko B');

      await prisma.order.update({
        where: { id: first.orders[0].id },
        data: { createdAt: new Date('2026-01-15T05:00:00Z') },
      });
      const jan = await http()
        .get('/orders?from=2026-01-01&to=2026-01-31')
        .set(customer.auth)
        .expect(200);
      expect(jan.body.data.map((o: { id: string }) => o.id)).toEqual([
        first.orders[0].id,
      ]);
      const pending = await http()
        .get('/orders?status=PENDING')
        .set(customer.auth)
        .expect(200);
      expect(pending.body.meta.total).toBe(2);

      await http().get('/orders?status=LUNAS').set(customer.auth).expect(400);
      await http()
        .get('/orders?from=15-01-2026')
        .set(customer.auth)
        .expect(400);
      await http()
        .get('/orders?from=2026-02-01&to=2026-01-01')
        .set(customer.auth)
        .expect(400);
    });

    it('detail: pemilik 200 dengan riwayat status, pelanggan lain 403, tidak ada 404', async () => {
      const res = await buy(app, customer, [
        { productId: mouse.id, quantity: 2 },
      ]);
      const id = res.orders[0].id;
      const detail = await http()
        .get(`/orders/${id}`)
        .set(customer.auth)
        .expect(200);
      expect(detail.body).toMatchObject({
        status: 'PENDING',
        shippingCity: 'Surabaya',
        allowedStatuses: ['CANCELLED'],
        history: [
          expect.objectContaining({ fromStatus: null, toStatus: 'PENDING' }),
        ],
      });
      const other = await signup(app);
      await http().get(`/orders/${id}`).set(other.auth).expect(403);
      await http()
        .get('/orders/00000000-0000-4000-8000-000000000000')
        .set(customer.auth)
        .expect(404);
    });

    it('batalkan order PENDING: stok & soldCount kembali; tidak bisa dua kali', async () => {
      const res = await buy(app, customer, [
        { productId: laptop.id, quantity: 2 },
      ]);
      const id = res.orders[0].id;
      expect(await stockOf(laptop.id)).toBe(1);

      const cancelled = await http()
        .post(`/orders/${id}/cancel`)
        .set(customer.auth)
        .send({ reason: 'Salah pilih' })
        .expect(200);
      expect(cancelled.body).toMatchObject({
        status: 'CANCELLED',
        cancelReason: 'Salah pilih',
        allowedStatuses: [],
      });
      expect(cancelled.body.cancelledAt).not.toBeNull();
      expect(await stockOf(laptop.id)).toBe(3);
      expect(
        (await prisma.product.findUniqueOrThrow({ where: { id: laptop.id } }))
          .soldCount,
      ).toBe(0);
      expect(
        await prisma.stockMovement.count({
          where: { reason: 'CANCEL', orderId: id },
        }),
      ).toBe(1);

      await http().post(`/orders/${id}/cancel`).set(customer.auth).expect(409);
    });

    it('pelanggan tidak bisa membatalkan order yang sudah diproses; orang lain 403', async () => {
      const res = await buy(app, customer, [
        { productId: mouse.id, quantity: 1 },
      ]);
      const id = res.orders[0].id;
      const other = await signup(app);
      await http().post(`/orders/${id}/cancel`).set(other.auth).expect(403);
      await http()
        .patch(`/seller/orders/${id}/status`)
        .set(sellerA.auth)
        .send({ status: 'PROCESSING' })
        .expect(200);
      const res409 = await http()
        .post(`/orders/${id}/cancel`)
        .set(customer.auth)
        .expect(409);
      expect(res409.body.message).toMatch(/PROCESSING/);
    });
  });

  describe('Order di sisi seller (story 5)', () => {
    let orderA: string;
    let orderB: string;

    beforeEach(async () => {
      const res = await buy(app, customer, [
        { productId: mouse.id, quantity: 1 },
        { productId: kaos.id, quantity: 1 },
      ]);
      orderA = res.orders.find((o) => o.sellerId === sellerA.id)!.id;
      orderB = res.orders.find((o) => o.sellerId === sellerB.id)!.id;
      jest.clearAllMocks();
    });

    it('seller hanya melihat order tokonya; detail berisi pelanggan & item', async () => {
      const list = await http()
        .get('/seller/orders')
        .set(sellerA.auth)
        .expect(200);
      expect(list.body.data.map((o: { id: string }) => o.id)).toEqual([orderA]);
      const detail = await http()
        .get(`/seller/orders/${orderA}`)
        .set(sellerA.auth)
        .expect(200);
      expect(detail.body).toMatchObject({
        customer: expect.objectContaining({ email: customer.email }),
        items: [expect.objectContaining({ productName: 'Mouse', quantity: 1 })],
        allowedStatuses: ['PROCESSING', 'CANCELLED'],
      });
      await http()
        .get(`/seller/orders/${orderB}`)
        .set(sellerA.auth)
        .expect(403);
      await http().get('/seller/orders').set(customer.auth).expect(403);
    });

    it('search nomor order / nama pelanggan, filter status', async () => {
      const order = await prisma.order.findUniqueOrThrow({
        where: { id: orderA },
      });
      const byNumber = await http()
        .get(
          `/seller/orders?search=${order.orderNumber.slice(-6).toLowerCase()}`,
        )
        .set(sellerA.auth)
        .expect(200);
      expect(byNumber.body.meta.total).toBe(1);
      const byName = await http()
        .get('/seller/orders?search=user')
        .set(sellerA.auth)
        .expect(200);
      expect(byName.body.meta.total).toBe(1);
      const none = await http()
        .get('/seller/orders?status=SHIPPED')
        .set(sellerA.auth)
        .expect(200);
      expect(none.body.meta.total).toBe(0);
    });

    it('alur lengkap PENDING → PROCESSING → SHIPPED → DELIVERED dengan email ke pelanggan', async () => {
      const step = (status: string) =>
        http()
          .patch(`/seller/orders/${orderA}/status`)
          .set(sellerA.auth)
          .send({ status });

      expect(
        (await step('PROCESSING').expect(200)).body.processingAt,
      ).not.toBeNull();
      expect((await step('SHIPPED').expect(200)).body.shippedAt).not.toBeNull();
      const done = await step('DELIVERED').expect(200);
      expect(done.body).toMatchObject({
        status: 'DELIVERED',
        allowedStatuses: [],
      });
      expect(
        done.body.history.map((h: { toStatus: string }) => h.toStatus),
      ).toEqual(['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED']);

      await flush();
      expect(mailMock.sendOrderStatus.mock.calls.map((c) => c[2])).toEqual([
        'SHIPPED',
        'DELIVERED',
      ]);
    });

    it.each([
      ['PENDING', 'SHIPPED'],
      ['PENDING', 'DELIVERED'],
    ])('409 lompat status %s → %s', async (_from, to) => {
      await http()
        .patch(`/seller/orders/${orderA}/status`)
        .set(sellerA.auth)
        .send({ status: to })
        .expect(409);
    });

    it('409 setelah DELIVERED tidak bisa dibatalkan; 400 status tidak dikenal', async () => {
      for (const s of ['PROCESSING', 'SHIPPED', 'DELIVERED']) {
        await http()
          .patch(`/seller/orders/${orderA}/status`)
          .set(sellerA.auth)
          .send({ status: s })
          .expect(200);
      }
      await http()
        .patch(`/seller/orders/${orderA}/status`)
        .set(sellerA.auth)
        .send({ status: 'CANCELLED' })
        .expect(409);
      await http()
        .patch(`/seller/orders/${orderA}/status`)
        .set(sellerA.auth)
        .send({ status: 'PENDING' })
        .expect(400);
      await http()
        .patch(`/seller/orders/${orderA}/status`)
        .set(sellerA.auth)
        .send({ status: 'LUNAS' })
        .expect(400);
    });

    it('seller membatalkan order PROCESSING: stok kembali, pelanggan diberi tahu alasannya', async () => {
      await http()
        .patch(`/seller/orders/${orderA}/status`)
        .set(sellerA.auth)
        .send({ status: 'PROCESSING' })
        .expect(200);
      const res = await http()
        .patch(`/seller/orders/${orderA}/status`)
        .set(sellerA.auth)
        .send({ status: 'CANCELLED', reason: 'Barang rusak' })
        .expect(200);
      expect(res.body.cancelReason).toBe('Barang rusak');
      expect(await stockOf(mouse.id)).toBe(20);
      await flush();
      expect(mailMock.sendOrderStatus).toHaveBeenCalledWith(
        expect.objectContaining({ email: customer.email }),
        expect.objectContaining({ cancelReason: 'Barang rusak' }),
        'CANCELLED',
      );
    });

    it('seller lain 403 mengubah status', async () => {
      await http()
        .patch(`/seller/orders/${orderA}/status`)
        .set(sellerB.auth)
        .send({ status: 'PROCESSING' })
        .expect(403);
    });

    it('perubahan bersamaan (seller memproses, pelanggan membatalkan): hanya satu menang', async () => {
      const [a, b] = await Promise.all([
        http()
          .patch(`/seller/orders/${orderA}/status`)
          .set(sellerA.auth)
          .send({ status: 'PROCESSING' }),
        http().post(`/orders/${orderA}/cancel`).set(customer.auth),
      ]);
      expect([a.status, b.status].sort()).toEqual([200, 409]);
      const history = await prisma.orderStatusHistory.count({
        where: { orderId: orderA },
      });
      expect(history).toBe(2);
    });

    it('produk yang sudah dihapus tetap tampil di riwayat order', async () => {
      await http()
        .delete(`/seller/products/${mouse.id}`)
        .set(sellerA.auth)
        .expect(204);
      const res = await http()
        .get(`/orders/${orderA}`)
        .set(customer.auth)
        .expect(200);
      expect(res.body.items[0]).toMatchObject({
        productName: 'Mouse',
        productAvailable: false,
      });
    });
  });
});
