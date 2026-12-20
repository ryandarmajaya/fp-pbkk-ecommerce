import request from 'supertest';
import { startOfWibDay } from '../src/common/time';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  buy,
  createCategory,
  createProduct,
  createTestApp,
  LoggedIn,
  login,
  mailMock,
  makeAdmin,
  resetDb,
  signup,
  signupSeller,
  TestApp,
} from './helpers';

describe('Admin & job email (e2e, story 10)', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let admin: LoggedIn;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  beforeEach(async () => {
    await resetDb(prisma);
    jest.clearAllMocks();
    admin = await makeAdmin(app, prisma);
  });
  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  describe('Kelola user', () => {
    it('daftar user dengan search & filter role, tanpa password; 403 non-admin', async () => {
      await signupSeller(app, 'Toko Kopi Nusantara');
      const c = await signup(app);

      const all = await http().get('/admin/users').set(admin.auth).expect(200);
      expect(all.body.meta.total).toBe(3);
      expect(all.body.data[0]).not.toHaveProperty('password');
      expect(all.body.data[0]._count).toEqual(
        expect.objectContaining({
          products: 0,
          ordersPlaced: 0,
          ordersReceived: 0,
        }),
      );

      const sellers = await http()
        .get('/admin/users?role=SELLER')
        .set(admin.auth)
        .expect(200);
      expect(sellers.body.meta.total).toBe(1);
      const byStore = await http()
        .get('/admin/users?search=kopi')
        .set(admin.auth)
        .expect(200);
      expect(byStore.body.data[0].storeName).toBe('Toko Kopi Nusantara');

      await http().get('/admin/users').set(c.auth).expect(403);
      await http().get('/admin/users?role=BOSS').set(admin.auth).expect(400);
    });

    it('ubah role langsung berlaku tanpa login ulang; jadi SELLER diberi nama toko', async () => {
      const c = await signup(app);
      await http().get('/seller/products').set(c.auth).expect(403);

      const res = await http()
        .patch(`/admin/users/${c.id}/role`)
        .set(admin.auth)
        .send({ role: 'SELLER' })
        .expect(200);
      expect(res.body.role).toBe('SELLER');
      expect(res.body.storeName).toMatch(/^Toko /);

      await http().get('/seller/products').set(c.auth).expect(200);
    });

    it('400 mengubah role sendiri / role tidak dikenal, 404 user tidak ada', async () => {
      await http()
        .patch(`/admin/users/${admin.id}/role`)
        .set(admin.auth)
        .send({ role: 'CUSTOMER' })
        .expect(400);
      const c = await signup(app);
      await http()
        .patch(`/admin/users/${c.id}/role`)
        .set(admin.auth)
        .send({ role: 'ROOT' })
        .expect(400);
      await http()
        .patch('/admin/users/00000000-0000-4000-8000-000000000000/role')
        .set(admin.auth)
        .send({ role: 'SELLER' })
        .expect(404);
    });

    it('hapus user: 204 tanpa order (produk ikut terhapus), 409 kalau punya order, 400 diri sendiri', async () => {
      const seller = await signupSeller(app);
      const cat = await createCategory(prisma);
      await createProduct(app, seller, { categoryId: cat.id });
      await http()
        .delete(`/admin/users/${seller.id}`)
        .set(admin.auth)
        .expect(204);
      expect(await prisma.product.count()).toBe(0);

      const s2 = await signupSeller(app);
      const p = await createProduct(app, s2, { categoryId: cat.id });
      const buyer = await signup(app);
      await buy(app, buyer, [{ productId: p.id, quantity: 1 }]);
      await http().delete(`/admin/users/${s2.id}`).set(admin.auth).expect(409);
      await http()
        .delete(`/admin/users/${buyer.id}`)
        .set(admin.auth)
        .expect(409);

      await http()
        .delete(`/admin/users/${admin.id}`)
        .set(admin.auth)
        .expect(400);
      await http()
        .delete('/admin/users/00000000-0000-4000-8000-000000000000')
        .set(admin.auth)
        .expect(404);
    });
  });

  describe('Job email', () => {
    it('laporan mingguan: angka 7 hari terakhir per seller; seller tanpa notifikasi dilewati', async () => {
      const seller = await signupSeller(app, 'Toko A');
      const quiet = await signupSeller(app, 'Toko Sepi');
      await prisma.user.update({
        where: { id: quiet.id },
        data: { emailNotifications: false },
      });
      const cat = await createCategory(prisma);
      const kopi = await createProduct(app, seller, {
        categoryId: cat.id,
        name: 'Kopi',
        price: 30_000,
        stock: 50,
      });
      const buyer = await signup(app);

      const first = await buy(app, buyer, [
        { productId: kopi.id, quantity: 2 },
      ]);
      const second = await buy(app, buyer, [
        { productId: kopi.id, quantity: 1 },
      ]);
      await buy(app, buyer, [{ productId: kopi.id, quantity: 5 }]);

      const lastWeek = new Date(
        startOfWibDay(new Date()).getTime() - 2 * 86_400_000,
      );
      await prisma.order.updateMany({
        where: { id: { in: [first.orders[0].id, second.orders[0].id] } },
        data: { createdAt: lastWeek },
      });
      await prisma.order.update({
        where: { id: second.orders[0].id },
        data: { status: 'CANCELLED' },
      });
      jest.clearAllMocks();

      const res = await http()
        .post('/admin/jobs/weekly-report')
        .set(admin.auth)
        .expect(200);
      expect(res.body).toEqual({ sellers: 1 });
      expect(mailMock.sendWeeklyReport).toHaveBeenCalledTimes(1);
      const [to, report] = mailMock.sendWeeklyReport.mock.calls[0];
      expect(to.email).toBe(seller.email);
      expect(report).toMatchObject({
        revenue: 60_000,
        orders: 1,
        cancelled: 1,
        topProducts: [{ name: 'Kopi', quantity: 2 }],
      });
    });

    it('job stok menipis memeriksa semua produk dan tidak mengirim ulang', async () => {
      const seller = await signupSeller(app);
      const cat = await createCategory(prisma);
      await createProduct(app, seller, { categoryId: cat.id, stock: 3 });
      await createProduct(app, seller, { categoryId: cat.id, stock: 4 });
      await createProduct(app, seller, { categoryId: cat.id, stock: 40 });

      const first = await http()
        .post('/admin/jobs/low-stock')
        .set(admin.auth)
        .expect(200);
      expect(first.body).toEqual({ products: 2 });
      expect(mailMock.sendLowStock).toHaveBeenCalledTimes(1);
      expect(mailMock.sendLowStock.mock.calls[0][1]).toHaveLength(2);

      const again = await http()
        .post('/admin/jobs/low-stock')
        .set(admin.auth)
        .expect(200);
      expect(again.body).toEqual({ products: 0 });
      expect(mailMock.sendLowStock).toHaveBeenCalledTimes(1);
    });

    it('email gagal tidak menghentikan job', async () => {
      await signupSeller(app);
      await signupSeller(app);
      mailMock.sendWeeklyReport.mockRejectedValueOnce(new Error('SMTP mati'));
      const res = await http()
        .post('/admin/jobs/weekly-report')
        .set(admin.auth)
        .expect(200);
      expect(res.body).toEqual({ sellers: 1 });
    });

    it('403 untuk seller', async () => {
      const seller = await signupSeller(app);
      await http()
        .post('/admin/jobs/weekly-report')
        .set(seller.auth)
        .expect(403);
    });
  });

  it('alur lengkap: register seller → produk → customer checkout → seller kirim → customer lihat DELIVERED', async () => {
    const seller = await signupSeller(app, 'Toko Lengkap');
    const cat = await createCategory(prisma);
    const product = await createProduct(app, seller, {
      categoryId: cat.id,
      price: 12_500,
      stock: 30,
    });
    const customer = await signup(app);

    const checkout = await buy(app, customer, [
      { productId: product.id, quantity: 4 },
    ]);
    const orderId = checkout.orders[0].id;
    for (const status of ['PROCESSING', 'SHIPPED', 'DELIVERED']) {
      await http()
        .patch(`/seller/orders/${orderId}/status`)
        .set(seller.auth)
        .send({ status })
        .expect(200);
    }
    const fresh = await login(app, customer.email);
    const mine = await http()
      .get('/orders?status=DELIVERED')
      .set(fresh.auth)
      .expect(200);
    expect(mine.body.data[0]).toMatchObject({ id: orderId, total: 50_000 });

    const summary = await http()
      .get('/seller/dashboard/summary')
      .set(seller.auth)
      .expect(200);
    expect(summary.body.today).toEqual({ revenue: 50_000, orders: 1 });
  });
});
