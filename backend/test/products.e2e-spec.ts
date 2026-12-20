import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  createCategory,
  createProduct,
  createTestApp,
  flush,
  LoggedIn,
  mailMock,
  makeAdmin,
  resetDb,
  signup,
  signupSeller,
  TestApp,
} from './helpers';

describe('Kategori & produk (e2e)', () => {
  let app: TestApp;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  beforeEach(async () => {
    await resetDb(prisma);
    jest.clearAllMocks();
  });
  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  describe('Kategori', () => {
    it('GET publik; POST/PATCH/DELETE hanya ADMIN', async () => {
      const admin = await makeAdmin(app, prisma);
      const seller = await signupSeller(app);

      await http()
        .post('/categories')
        .send({ name: 'Elektronik', code: 'ELC' })
        .expect(401);
      await http()
        .post('/categories')
        .set(seller.auth)
        .send({ name: 'Elektronik', code: 'ELC' })
        .expect(403);

      const created = await http()
        .post('/categories')
        .set(admin.auth)
        .send({ name: ' Elektronik ', code: 'elc' })
        .expect(201);
      expect(created.body).toMatchObject({ name: 'Elektronik', code: 'ELC' });

      const list = await http().get('/categories').expect(200);
      expect(list.body).toEqual([
        expect.objectContaining({
          name: 'Elektronik',
          _count: { products: 0 },
        }),
      ]);

      await http()
        .patch(`/categories/${created.body.id}`)
        .set(admin.auth)
        .send({ name: 'Gadget' })
        .expect(200);
      await http()
        .delete(`/categories/${created.body.id}`)
        .set(admin.auth)
        .expect(204);
    });

    it('400 kode bukan 3 huruf, 409 nama/kode kembar, 404 tidak ada', async () => {
      const admin = await makeAdmin(app, prisma);
      await http()
        .post('/categories')
        .set(admin.auth)
        .send({ name: 'A', code: 'AB1' })
        .expect(400);
      await http()
        .post('/categories')
        .set(admin.auth)
        .send({ name: 'A', code: 'AAA' })
        .expect(201);
      await http()
        .post('/categories')
        .set(admin.auth)
        .send({ name: 'A', code: 'BBB' })
        .expect(409);
      await http()
        .post('/categories')
        .set(admin.auth)
        .send({ name: 'B', code: 'AAA' })
        .expect(409);
      await http()
        .patch('/categories/00000000-0000-4000-8000-000000000000')
        .set(admin.auth)
        .send({ name: 'X' })
        .expect(404);
      await http()
        .delete('/categories/00000000-0000-4000-8000-000000000000')
        .set(admin.auth)
        .expect(404);
    });

    it('409 menghapus kategori yang masih dipakai produk', async () => {
      const admin = await makeAdmin(app, prisma);
      const seller = await signupSeller(app);
      const cat = await createCategory(prisma);
      await createProduct(app, seller, { categoryId: cat.id });
      await http().delete(`/categories/${cat.id}`).set(admin.auth).expect(409);
    });
  });

  describe('Produk seller (story 1, 9)', () => {
    let seller: LoggedIn;
    let other: LoggedIn;
    let categoryId: string;

    beforeEach(async () => {
      seller = await signupSeller(app, 'Toko A');
      other = await signupSeller(app, 'Toko B');
      categoryId = (await createCategory(prisma)).id;
    });

    it('201: SKU otomatis dari kode kategori + catatan stok awal', async () => {
      const cat = await prisma.category.findUniqueOrThrow({
        where: { id: categoryId },
      });
      const p = await createProduct(app, seller, {
        categoryId,
        stock: 15,
        price: 25_000,
      });
      expect(p.sku).toMatch(new RegExp(`^${cat.code}-[0-9A-Z]{6}$`));
      expect(p).toMatchObject({
        price: 25_000,
        stock: 15,
        isAvailable: true,
        soldCount: 0,
      });
      expect(p).not.toHaveProperty('deletedAt');

      const moves = await prisma.stockMovement.findMany({
        where: { productId: p.id },
      });
      expect(moves).toEqual([
        expect.objectContaining({
          change: 15,
          stockAfter: 15,
          reason: 'INITIAL',
        }),
      ]);
    });

    it('SKU unik untuk banyak produk', async () => {
      const skus = new Set<string>();
      for (let i = 0; i < 10; i++) {
        skus.add((await createProduct(app, seller, { categoryId })).sku);
      }
      expect(skus.size).toBe(10);
    });

    it.each([
      ['nama terlalu pendek', { name: 'ab' }],
      ['harga desimal', { price: 1500.5 }],
      ['harga negatif', { price: -1 }],
      ['stok negatif', { stock: -5 }],
      ['kategori bukan uuid', { categoryId: 'abc' }],
      ['SKU dari client', { sku: 'HACK-1' }],
    ])('400: %s', async (_label, patch) => {
      await http()
        .post('/seller/products')
        .set(seller.auth)
        .send({
          name: 'Produk',
          description: 'd',
          price: 1000,
          stock: 1,
          categoryId,
          ...patch,
        })
        .expect(400);
    });

    it('400 kategori tidak ada', async () => {
      await http()
        .post('/seller/products')
        .set(seller.auth)
        .send({
          name: 'Produk',
          description: 'd',
          price: 1000,
          stock: 1,
          categoryId: '00000000-0000-4000-8000-000000000000',
        })
        .expect(400);
    });

    it('401 tanpa token, 403 untuk CUSTOMER', async () => {
      const customer = await signup(app);
      await http().get('/seller/products').expect(401);
      await http().get('/seller/products').set(customer.auth).expect(403);
    });

    it('edit: pemilik 200, seller lain 403, tidak ada 404; stok tidak bisa diedit langsung', async () => {
      const p = await createProduct(app, seller, { categoryId });
      const res = await http()
        .patch(`/seller/products/${p.id}`)
        .set(seller.auth)
        .send({ name: 'Nama Baru', price: 99_000 })
        .expect(200);
      expect(res.body).toMatchObject({
        name: 'Nama Baru',
        price: 99_000,
        sku: p.sku,
      });

      await http()
        .patch(`/seller/products/${p.id}`)
        .set(other.auth)
        .send({ name: 'x123' })
        .expect(403);
      await http().get(`/seller/products/${p.id}`).set(other.auth).expect(403);
      await http()
        .patch(`/seller/products/${p.id}`)
        .set(seller.auth)
        .send({ stock: 999 })
        .expect(400);
      await http()
        .patch('/seller/products/00000000-0000-4000-8000-000000000000')
        .set(seller.auth)
        .send({ name: 'x123' })
        .expect(404);
      await http()
        .get('/seller/products/bukan-uuid')
        .set(seller.auth)
        .expect(400);
    });

    it('hapus = soft delete: hilang dari katalog & keranjang, baris tetap ada', async () => {
      const p = await createProduct(app, seller, { categoryId });
      const customer = await signup(app);
      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId: p.id, quantity: 1 })
        .expect(201);

      await http()
        .delete(`/seller/products/${p.id}`)
        .set(other.auth)
        .expect(403);
      await http()
        .delete(`/seller/products/${p.id}`)
        .set(seller.auth)
        .expect(204);

      await http().get(`/products/${p.id}`).expect(404);
      await http().get(`/seller/products/${p.id}`).set(seller.auth).expect(404);
      const cart = await http().get('/cart').set(customer.auth).expect(200);
      expect(cart.body.items).toHaveLength(0);
      const row = await prisma.product.findUniqueOrThrow({
        where: { id: p.id },
      });
      expect(row.deletedAt).not.toBeNull();
    });

    it('daftar produk seller hanya miliknya; filter lowStock', async () => {
      await createProduct(app, seller, {
        categoryId,
        stock: 50,
        name: 'Banyak',
      });
      await createProduct(app, seller, {
        categoryId,
        stock: 3,
        name: 'Sedikit',
      });
      await createProduct(app, other, {
        categoryId,
        stock: 1,
        name: 'Punya B',
      });

      const all = await http()
        .get('/seller/products')
        .set(seller.auth)
        .expect(200);
      expect(all.body.meta.total).toBe(2);
      const low = await http()
        .get('/seller/products?lowStock=true')
        .set(seller.auth)
        .expect(200);
      expect(low.body.data.map((p: { name: string }) => p.name)).toEqual([
        'Sedikit',
      ]);
    });
  });

  describe('Inventaris (story 8)', () => {
    let seller: LoggedIn;
    let productId: string;

    beforeEach(async () => {
      seller = await signupSeller(app);
      const cat = await createCategory(prisma);
      productId = (
        await createProduct(app, seller, { categoryId: cat.id, stock: 12 })
      ).id;
    });

    it('tambah & kurangi stok tercatat di riwayat', async () => {
      const a = await http()
        .patch(`/seller/products/${productId}/stock`)
        .set(seller.auth)
        .send({ change: 8, reason: 'RESTOCK', note: 'Kiriman supplier' })
        .expect(200);
      expect(a.body.stock).toBe(20);
      const b = await http()
        .patch(`/seller/products/${productId}/stock`)
        .set(seller.auth)
        .send({ change: -5, reason: 'ADJUSTMENT', note: 'Rusak' })
        .expect(200);
      expect(b.body.stock).toBe(15);

      const moves = await http()
        .get(`/seller/products/${productId}/stock-movements`)
        .set(seller.auth)
        .expect(200);
      expect(
        moves.body.data.map((m: { change: number; stockAfter: number }) => [
          m.change,
          m.stockAfter,
        ]),
      ).toEqual([
        [-5, 15],
        [8, 20],
        [12, 12],
      ]);
    });

    it('409 kalau stok menjadi negatif; 400 alasan sistem / change 0', async () => {
      await http()
        .patch(`/seller/products/${productId}/stock`)
        .set(seller.auth)
        .send({ change: -13, reason: 'ADJUSTMENT' })
        .expect(409);
      await http()
        .patch(`/seller/products/${productId}/stock`)
        .set(seller.auth)
        .send({ change: 5, reason: 'ORDER' })
        .expect(400);
      await http()
        .patch(`/seller/products/${productId}/stock`)
        .set(seller.auth)
        .send({ change: 0, reason: 'RESTOCK' })
        .expect(400);
      const row = await prisma.product.findUniqueOrThrow({
        where: { id: productId },
      });
      expect(row.stock).toBe(12);
    });

    it('email stok menipis sekali saat turun di bawah 10, aktif lagi setelah restock', async () => {
      const adjust = (change: number) =>
        http()
          .patch(`/seller/products/${productId}/stock`)
          .set(seller.auth)
          .send({ change, reason: 'ADJUSTMENT' })
          .expect(200);

      await adjust(-3);
      await flush();
      expect(mailMock.sendLowStock).toHaveBeenCalledTimes(1);
      expect(mailMock.sendLowStock.mock.calls[0][1]).toEqual([
        expect.objectContaining({ stock: 9 }),
      ]);

      await adjust(-1);
      await flush();
      expect(mailMock.sendLowStock).toHaveBeenCalledTimes(1);

      await adjust(10);
      await flush();
      expect(
        (await prisma.product.findUniqueOrThrow({ where: { id: productId } }))
          .lowStockAlertedAt,
      ).toBeNull();

      await adjust(-10);
      await flush();
      expect(mailMock.sendLowStock).toHaveBeenCalledTimes(2);
    });

    it('seller yang mematikan notifikasi tidak menerima email stok menipis', async () => {
      await prisma.user.update({
        where: { id: seller.id },
        data: { emailNotifications: false },
      });
      await http()
        .patch(`/seller/products/${productId}/stock`)
        .set(seller.auth)
        .send({ change: -5, reason: 'ADJUSTMENT' })
        .expect(200);
      await flush();
      expect(mailMock.sendLowStock).not.toHaveBeenCalled();
    });

    it('tandai habis: tetap tampil di katalog, tapi tidak bisa dibeli', async () => {
      const res = await http()
        .patch(`/seller/products/${productId}/availability`)
        .set(seller.auth)
        .send({ isAvailable: false })
        .expect(200);
      expect(res.body.isAvailable).toBe(false);

      await http().get(`/products/${productId}`).expect(200);
      const customer = await signup(app);
      await http()
        .post('/cart/items')
        .set(customer.auth)
        .send({ productId, quantity: 1 })
        .expect(409);
      await http()
        .patch(`/seller/products/${productId}/availability`)
        .set(seller.auth)
        .send({ isAvailable: 'tidak' })
        .expect(400);
    });
  });

  describe('Katalog publik (story 2)', () => {
    let elc: string;
    let fsh: string;
    let sellerA: LoggedIn;

    beforeEach(async () => {
      sellerA = await signupSeller(app, 'Toko A');
      const sellerB = await signupSeller(app, 'Toko B');
      elc = (await createCategory(prisma, 'Elektronik')).id;
      fsh = (await createCategory(prisma, 'Fashion')).id;

      const items = [
        {
          s: sellerA,
          name: 'Laptop Gaming',
          description: 'Prosesor cepat',
          price: 15_000_000,
          stock: 5,
          categoryId: elc,
        },
        {
          s: sellerA,
          name: 'Mouse Wireless',
          description: 'Cocok untuk laptop',
          price: 150_000,
          stock: 0,
          categoryId: elc,
        },
        {
          s: sellerB,
          name: 'Kaos Polos',
          description: 'Katun',
          price: 75_000,
          stock: 40,
          categoryId: fsh,
        },
        {
          s: sellerB,
          name: 'Jaket Hoodie',
          description: 'Hangat',
          price: 250_000,
          stock: 12,
          categoryId: fsh,
        },
      ];
      for (const i of items) {
        await createProduct(app, i.s, i);
        await new Promise((r) => setTimeout(r, 5));
      }
      await prisma.product.updateMany({
        where: { name: 'Kaos Polos' },
        data: { soldCount: 30 },
      });
      await prisma.product.updateMany({
        where: { name: 'Jaket Hoodie' },
        data: { soldCount: 10 },
      });
    });

    const names = (body: { data: { name: string }[] }) =>
      body.data.map((p) => p.name);

    it('tanpa login, default terbaru dulu, dengan paginasi', async () => {
      const res = await http().get('/products?limit=3').expect(200);
      expect(res.body.meta).toEqual({
        page: 1,
        limit: 3,
        total: 4,
        totalPages: 2,
      });
      expect(names(res.body)).toEqual([
        'Jaket Hoodie',
        'Kaos Polos',
        'Mouse Wireless',
      ]);
      expect(res.body.data[0]).toMatchObject({
        category: expect.objectContaining({ name: 'Fashion' }),
        seller: expect.objectContaining({ storeName: 'Toko B' }),
        images: [],
      });
      expect(res.body.data[0].seller).not.toHaveProperty('email');
      const page2 = await http().get('/products?limit=3&page=2').expect(200);
      expect(names(page2.body)).toEqual(['Laptop Gaming']);
    });

    it('search nama atau deskripsi, tidak peka huruf besar', async () => {
      const res = await http().get('/products?search=LAPTOP').expect(200);
      expect(names(res.body).sort()).toEqual([
        'Laptop Gaming',
        'Mouse Wireless',
      ]);
    });

    it('filter kategori, rentang harga, ketersediaan, seller', async () => {
      expect(
        names((await http().get(`/products?categoryId=${fsh}`)).body).sort(),
      ).toEqual(['Jaket Hoodie', 'Kaos Polos']);
      expect(
        names(
          (await http().get('/products?minPrice=100000&maxPrice=300000')).body,
        ).sort(),
      ).toEqual(['Jaket Hoodie', 'Mouse Wireless']);
      expect(
        names((await http().get('/products?inStock=true')).body),
      ).not.toContain('Mouse Wireless');
      expect(names((await http().get('/products?inStock=false')).body)).toEqual(
        ['Mouse Wireless'],
      );
      expect(
        (await http().get(`/products?sellerId=${sellerA.id}`)).body.meta.total,
      ).toBe(2);
    });

    it('sort harga, terpopuler', async () => {
      expect(names((await http().get('/products?sort=price')).body)).toEqual([
        'Kaos Polos',
        'Mouse Wireless',
        'Jaket Hoodie',
        'Laptop Gaming',
      ]);
      expect(
        names((await http().get('/products?sort=price&order=desc')).body)[0],
      ).toBe('Laptop Gaming');
      expect(
        names((await http().get('/products?sort=popular')).body).slice(0, 2),
      ).toEqual(['Kaos Polos', 'Jaket Hoodie']);
    });

    it.each([
      'minPrice=500&maxPrice=100',
      'sort=termahal',
      'limit=101',
      'categoryId=bukan-uuid',
      'inStock=ya',
      'hacker=1',
    ])('400: %s', async (qs) => {
      await http().get(`/products?${qs}`).expect(400);
    });

    it('detail produk: 200, 404 tidak ada', async () => {
      const p = await prisma.product.findFirstOrThrow({
        where: { name: 'Kaos Polos' },
      });
      const res = await http().get(`/products/${p.id}`).expect(200);
      expect(res.body).toMatchObject({ name: 'Kaos Polos', sku: p.sku });
      await http()
        .get('/products/00000000-0000-4000-8000-000000000000')
        .expect(404);
    });
  });
});
