import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  buy,
  createCategory,
  createProduct,
  createTestApp,
  LoggedIn,
  mailMock,
  makeAdmin,
  resetDb,
  SHIPPING,
  signup,
  signupSeller,
  TestApp,
} from './helpers';

// Input ekstrem tidak boleh menghasilkan 500.
describe('Input ekstrem (e2e)', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let seller: LoggedIn;
  let customer: LoggedIn;
  let categoryId: string;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  beforeEach(async () => {
    await resetDb(prisma);
    jest.clearAllMocks();
    seller = await signupSeller(app, 'Toko A');
    customer = await signup(app);
    categoryId = (await createCategory(prisma)).id;
  });
  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  const luxury = () =>
    createProduct(app, seller, {
      categoryId,
      name: 'Jam mewah',
      price: 1_000_000_000,
      stock: 100,
    });

  describe('Nominal di atas batas integer 32-bit (Rp2,147 miliar)', () => {
    it('dashboard menjumlahkan total Rp4 miliar dengan benar', async () => {
      const p = await luxury();
      await buy(app, customer, [{ productId: p.id, quantity: 2 }]);
      await buy(app, customer, [{ productId: p.id, quantity: 2 }]);
      const get = (path: string) =>
        http().get(`/seller/dashboard/${path}`).set(seller.auth).expect(200);

      const summary = await get('summary');
      expect(summary.body.today).toEqual({ revenue: 4_000_000_000, orders: 2 });

      const sales = await get('sales?granularity=day');
      expect(sales.body.totalRevenue).toBe(4_000_000_000);
      expect(sales.body.totalOrders).toBe(2);

      const top = await get('top-products');
      expect(top.body).toEqual([
        expect.objectContaining({
          productId: p.id,
          quantity: 4,
          revenue: 4_000_000_000,
        }),
      ]);
    });

    it('laporan mingguan tetap terkirim untuk omzet Rp4 miliar', async () => {
      const p = await luxury();
      await buy(app, customer, [{ productId: p.id, quantity: 2 }]);
      await buy(app, customer, [{ productId: p.id, quantity: 2 }]);
      await prisma.order.updateMany({
        data: { createdAt: new Date(Date.now() - 2 * 86_400_000) },
      });
      const admin = await makeAdmin(app, prisma);

      const res = await http()
        .post('/admin/jobs/weekly-report')
        .set(admin.auth)
        .expect(200);
      expect(res.body.sellers).toBe(1);
      expect(mailMock.sendWeeklyReport).toHaveBeenCalledWith(
        expect.objectContaining({ email: seller.email }),
        expect.objectContaining({ revenue: 4_000_000_000, orders: 2 }),
      );
    });

    it('checkout: tepat Rp2 miliar per toko 201, di atasnya 400 tanpa mengubah stok & keranjang', async () => {
      const p = await luxury();
      await buy(app, customer, [{ productId: p.id, quantity: 2 }]);

      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: p.id, quantity: 3 })
        .expect(201);
      const res = await http()
        .post('/orders/checkout')
        .set(customer.auth)
        .send(SHIPPING)
        .expect(400);
      expect(res.body.message).toContain('Toko A');

      const after = await prisma.product.findUniqueOrThrow({
        where: { id: p.id },
      });
      expect(after.stock).toBe(98);
      expect(await prisma.order.count()).toBe(1);
      expect(await prisma.cartItem.count()).toBe(1);
    });

    it('batas berlaku per toko: dua toko masing-masing Rp2 miliar tetap bisa', async () => {
      const sellerB = await signupSeller(app, 'Toko B');
      const a = await luxury();
      const b = await createProduct(app, sellerB, {
        categoryId,
        price: 1_000_000_000,
      });
      const res = await buy(app, customer, [
        { productId: a.id, quantity: 2 },
        { productId: b.id, quantity: 2 },
      ]);
      expect(res.orders).toHaveLength(2);
      expect(res.total).toBe(4_000_000_000);
    });

    it('409: restock melewati batas stok, stok tidak berubah', async () => {
      const p = await createProduct(app, seller, { categoryId });
      await prisma.product.update({
        where: { id: p.id },
        data: { stock: 999_999_995 },
      });
      const restock = (change: number) =>
        http()
          .patch(`/seller/products/${p.id}/stock`)
          .set(seller.auth)
          .send({ change, reason: 'RESTOCK' });
      await restock(6).expect(409);
      const ok = await restock(5).expect(200);
      expect(ok.body.stock).toBe(1_000_000_000);
    });
  });

  describe('Tanggal tidak valid', () => {
    it.each([
      '2026-13-45',
      '2026-02-30',
      '2026-02-29',
      '0000-01-01',
      'kemarin',
    ])('400 untuk %s di semua filter tanggal', async (date) => {
      for (const key of ['from', 'to']) {
        const q = `${key}=${date}`;
        await http().get(`/orders?${q}`).set(customer.auth).expect(400);
        await http().get(`/seller/orders?${q}`).set(seller.auth).expect(400);
        await http()
          .get(`/seller/dashboard/sales?${q}`)
          .set(seller.auth)
          .expect(400);
      }
    });

    it('200 untuk 29 Februari di tahun kabisat', async () => {
      const q = 'from=2028-02-29&to=2028-02-29';
      await http().get(`/orders?${q}`).set(customer.auth).expect(200);
      await http()
        .get(`/seller/dashboard/sales?${q}`)
        .set(seller.auth)
        .expect(200);
    });
  });

  describe('Nilai null saat edit', () => {
    it.each(['name', 'description', 'price', 'categoryId'])(
      'produk: 400 untuk %s null, data tidak berubah',
      async (field) => {
        const p = await createProduct(app, seller, { categoryId });
        const before = await prisma.product.findUnique({ where: { id: p.id } });
        await http()
          .patch(`/seller/products/${p.id}`)
          .set(seller.auth)
          .send({ [field]: null })
          .expect(400);
        expect(
          await prisma.product.findUnique({ where: { id: p.id } }),
        ).toEqual(before);
      },
    );

    it.each(['name', 'storeName', 'emailNotifications'])(
      'profil: 400 untuk %s null',
      async (field) => {
        await http()
          .patch('/users/me')
          .set(seller.auth)
          .send({ [field]: null })
          .expect(400);
      },
    );

    it('profil: phone null menghapus nomor telepon (kolomnya memang opsional)', async () => {
      const patch = (phone: string | null) =>
        http().patch('/users/me').set(seller.auth).send({ phone }).expect(200);
      expect((await patch('081234567890')).body.phone).toBe('081234567890');
      expect((await patch(null)).body.phone).toBeNull();
    });

    it.each(['name', 'code'])('kategori: 400 untuk %s null', async (field) => {
      const admin = await makeAdmin(app, prisma);
      await http()
        .patch(`/categories/${categoryId}`)
        .set(admin.auth)
        .send({ [field]: null })
        .expect(400);
    });
  });

  describe('Angka raksasa & karakter NUL', () => {
    it.each([
      'page=99999999999999999999',
      'page=1000001',
      'minPrice=99999999999',
      'maxPrice=99999999999',
      'search=%00',
    ])('400: GET /products?%s', async (q) => {
      await http().get(`/products?${q}`).expect(400);
    });

    it('halaman jauh di luar data: 200 dengan daftar kosong', async () => {
      const res = await http().get('/products?page=1000000').expect(200);
      expect(res.body.data).toEqual([]);
    });

    it('400: karakter NUL di body, termasuk login', async () => {
      await http()
        .post('/auth/login')
        .send({ email: 'a\u0000@test.local', password: 'x' })
        .expect(400);
      await http()
        .post('/seller/products')
        .set(seller.auth)
        .send({
          name: 'Kopi\u0000',
          description: 'x',
          price: 1000,
          stock: 1,
          categoryId,
        })
        .expect(400);
    });
  });
});
