import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { MailService } from '../src/mail/mail.service';
import { PrismaService } from '../src/prisma/prisma.service';

export type TestApp = NestExpressApplication;

// Pengganti MailService, supaya tes tidak mengirim email.
export const mailMock = {
  send: jest.fn().mockResolvedValue(undefined),
  sendWelcome: jest.fn().mockResolvedValue(undefined),
  sendOrderConfirmation: jest.fn().mockResolvedValue(undefined),
  sendNewOrder: jest.fn().mockResolvedValue(undefined),
  sendOrderStatus: jest.fn().mockResolvedValue(undefined),
  sendLowStock: jest.fn().mockResolvedValue(undefined),
  sendWeeklyReport: jest.fn().mockResolvedValue(undefined),
};

export async function createTestApp(): Promise<{
  app: TestApp;
  prisma: PrismaService;
}> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailService)
    .useValue(mailMock)
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>();
  setupApp(app);
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

// Mengosongkan semua tabel, hanya di database tes.
export async function resetDb(prisma: PrismaService) {
  if (!process.env.DATABASE_URL?.includes('_test')) {
    throw new Error('resetDb hanya boleh dijalankan di database tes');
  }
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE order_status_history, stock_movements, order_items, orders,
      cart_items, product_images, products, categories, refresh_tokens, users
    RESTART IDENTITY CASCADE`);
}

// Menunggu pekerjaan setelah response selesai.
export const flush = () => new Promise((r) => setTimeout(r, 150));

export const PASSWORD = 'Rahasia123';

export interface LoggedIn {
  id: string;
  email: string;
  token: string;
  cookie: string;
  auth: { Authorization: string };
}

let counter = 0;
const nextEmail = (prefix: string) => `${prefix}${++counter}@test.local`;

export async function signup(
  app: TestApp,
  opts: {
    role?: 'CUSTOMER' | 'SELLER';
    email?: string;
    storeName?: string;
  } = {},
): Promise<LoggedIn> {
  const role = opts.role ?? 'CUSTOMER';
  const email = opts.email ?? nextEmail(role.toLowerCase());
  await request(app.getHttpServer())
    .post('/auth/register')
    .send({
      email,
      name: `User ${email}`,
      password: PASSWORD,
      role,
      ...(role === 'SELLER'
        ? { storeName: opts.storeName ?? `Toko ${counter}` }
        : {}),
    })
    .expect(201);
  return login(app, email);
}

export const signupSeller = (app: TestApp, storeName?: string) =>
  signup(app, { role: 'SELLER', storeName });

export async function login(app: TestApp, email: string): Promise<LoggedIn> {
  const res = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  const body = res.body as { accessToken: string; user: { id: string } };
  return {
    id: body.user.id,
    email,
    token: body.accessToken,
    cookie: refreshCookie(res.headers['set-cookie']),
    auth: { Authorization: `Bearer ${body.accessToken}` },
  };
}

export function refreshCookie(header: string | string[] | undefined): string {
  const list = Array.isArray(header) ? header : header ? [header] : [];
  const found = list.find((c) => c.startsWith('refresh_token='));
  return found ? found.split(';')[0] : '';
}

export async function makeAdmin(
  app: TestApp,
  prisma: PrismaService,
): Promise<LoggedIn> {
  const u = await signup(app);
  await prisma.user.update({ where: { id: u.id }, data: { role: 'ADMIN' } });
  return login(app, u.email);
}

// Kode 3 huruf unik untuk kategori.
const letters = (n: number) => {
  let s = '';
  for (let i = 0; i < 3; i++) {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26);
  }
  return s;
};

export async function createCategory(prisma: PrismaService, name?: string) {
  const n = ++counter;
  return prisma.category.create({
    data: { name: name ?? `Kategori ${n}`, code: letters(n) },
  });
}

export async function createProduct(
  app: TestApp,
  seller: LoggedIn,
  data: Partial<{
    name: string;
    description: string;
    price: number;
    stock: number;
    categoryId: string;
  }> & {
    categoryId: string;
  },
) {
  const res = await request(app.getHttpServer())
    .post('/seller/products')
    .set(seller.auth)
    .send({
      name: data.name ?? `Produk ${++counter}`,
      description: data.description ?? 'Deskripsi produk',
      price: data.price ?? 10_000,
      stock: data.stock ?? 20,
      categoryId: data.categoryId,
    })
    .expect(201);
  return res.body as {
    id: string;
    sku: string;
    price: number;
    stock: number;
    name: string;
  };
}

export const SHIPPING = {
  shippingName: 'Budi Santoso',
  shippingPhone: '081234567890',
  shippingAddress: 'Jl. Teknik Kimia, Keputih',
  shippingCity: 'Surabaya',
  shippingPostalCode: '60111',
};

// Mengisi keranjang lalu checkout.
export async function buy(
  app: TestApp,
  customer: LoggedIn,
  items: { productId: string; quantity: number }[],
) {
  for (const item of items) {
    await request(app.getHttpServer())
      .post('/cart/items')
      .set(customer.auth)
      .send(item)
      .expect(201);
  }
  const res = await request(app.getHttpServer())
    .post('/orders/checkout')
    .set(customer.auth)
    .send(SHIPPING)
    .expect(201);
  return res.body as {
    checkoutId: string;
    total: number;
    orders: {
      id: string;
      orderNumber: string;
      sellerId: string;
      total: number;
      status: string;
    }[];
  };
}

// Gambar PNG 1x1 yang valid.
export const PNG_1PX = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010806000000' +
    '1f15c4890000000d49444154789c626001000000ffff03000006000557bfabd40000000049454e44ae426082',
  'hex',
);
export const JPEG_HEADER = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.alloc(100, 1),
]);
