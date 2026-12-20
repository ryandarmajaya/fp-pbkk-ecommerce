// Mengisi data demo. Semua data lama di database dev dihapus.
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { generateOrderNumber, generateSku } from '../src/common/codes';
import { env } from '../src/config/env';
import { OrderStatus, PrismaClient } from '../src/generated/prisma/client';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.databaseUrl }),
});
const PASSWORD = 'Password123';
const DAY = 86_400_000;

// Random dengan seed tetap, supaya data demo selalu sama.
let state = 20261218;
const rand = () => {
  state = (state * 1_103_515_245 + 12_345) % 2 ** 31;
  return state / 2 ** 31;
};
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
const between = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));

const SEED_IMAGES = join(__dirname, 'seed-images');
const slug = (name: string) =>
  name.toLowerCase().replace(/\./g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const CATEGORIES = [
  { code: 'ELC', name: 'Elektronik' },
  { code: 'FSH', name: 'Fashion' },
  { code: 'FOD', name: 'Makanan & Minuman' },
  { code: 'HOM', name: 'Rumah Tangga' },
  { code: 'BOK', name: 'Buku' },
] as const;

type Seed = [code: string, name: string, price: number, stock: number];
const SELLER_PRODUCTS: Record<'jaya' | 'nusantara', Seed[]> = {
  jaya: [
    ['ELC', 'Earphone Bluetooth TWS', 189_000, 45],
    ['ELC', 'Power Bank 10.000 mAh', 159_000, 30],
    ['ELC', 'Mouse Wireless Silent', 85_000, 60],
    ['ELC', 'Keyboard Mekanikal 87 Key', 425_000, 7],
    ['ELC', 'Kabel USB-C 1 Meter', 35_000, 120],
    ['ELC', 'Lampu Meja LED', 129_000, 0],
    ['ELC', 'Webcam Full HD', 315_000, 18],
    ['HOM', 'Rice Cooker Mini 1L', 249_000, 15],
    ['HOM', 'Blender Portable', 175_000, 4],
    ['HOM', 'Setrika Uap Lipat', 210_000, 22],
    ['HOM', 'Kipas Angin Meja', 145_000, 35],
    ['BOK', 'Belajar TypeScript dari Nol', 98_000, 40],
    ['BOK', 'Arsitektur Aplikasi Web', 135_000, 9],
    ['BOK', 'Kumpulan Soal Algoritma', 79_000, 25],
    ['BOK', 'Panduan Basis Data PostgreSQL', 120_000, 16],
  ],
  nusantara: [
    ['FSH', 'Kemeja Batik Lengan Panjang', 225_000, 28],
    ['FSH', 'Kaos Polos Katun Combed', 65_000, 150],
    ['FSH', 'Hoodie Fleece Hitam', 189_000, 32],
    ['FSH', 'Celana Chino Slim Fit', 175_000, 6],
    ['FSH', 'Topi Baseball Bordir', 55_000, 48],
    ['FSH', 'Tas Ransel Kanvas', 199_000, 20],
    ['FOD', 'Kopi Arabika Gayo 250 g', 85_000, 70],
    ['FOD', 'Teh Hijau Melati 100 g', 32_000, 90],
    ['FOD', 'Keripik Tempe Pedas', 18_000, 3],
    ['FOD', 'Sambal Bawang Botol', 27_000, 55],
    ['FOD', 'Madu Hutan 500 ml', 110_000, 24],
    ['HOM', 'Set Toples Kaca 3 pcs', 89_000, 26],
    ['HOM', 'Sprei Katun Motif', 165_000, 12],
    ['HOM', 'Keset Serabut Kelapa', 45_000, 40],
    ['BOK', 'Resep Masakan Nusantara', 95_000, 14],
  ],
};

async function main() {
  if (env.databaseUrl.includes('_test')) throw new Error('Jangan seed database tes');

  console.log('Mengosongkan database dan folder upload…');
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE order_status_history, stock_movements, order_items, orders,
      cart_items, product_images, products, categories, refresh_tokens, users
    RESTART IDENTITY CASCADE`);
  const uploadDir = resolve(env.uploadDir);
  mkdirSync(uploadDir, { recursive: true });
  for (const f of readdirSync(uploadDir)) unlinkSync(join(uploadDir, f));

  // User
  const hash = await bcrypt.hash(PASSWORD, 10);
  const mk = (email: string, name: string, role: 'ADMIN' | 'SELLER' | 'CUSTOMER', storeName?: string) =>
    prisma.user.create({
      data: { email, name, role, storeName, password: hash, phone: '081234567890' },
    });
  await mk('admin@tokoloka.local', 'Admin Tokoloka', 'ADMIN');
  const jaya = await mk('jaya@tokoloka.local', 'Rudi Hartono', 'SELLER', 'Jaya Elektronik');
  const nusantara = await mk('nusantara@tokoloka.local', 'Sari Wulandari', 'SELLER', 'Dapur & Busana Nusantara');
  const customers = [
    await mk('andi@tokoloka.local', 'Andi Pratama', 'CUSTOMER'),
    await mk('bunga@tokoloka.local', 'Bunga Lestari', 'CUSTOMER'),
  ];

  // Kategori
  const cats = new Map<string, { id: string }>();
  for (const c of CATEGORIES) {
    const row = await prisma.category.create({ data: { name: c.name, code: c.code } });
    cats.set(c.code, { id: row.id });
  }

  // Produk dan gambar
  type P = { id: string; name: string; sku: string; price: number; sellerId: string; finalStock: number };
  const products: P[] = [];
  const created = new Date(Date.now() - 75 * DAY);
  for (const [key, seller] of [['jaya', jaya], ['nusantara', nusantara]] as const) {
    for (const [code, name, price, stock] of SELLER_PRODUCTS[key]) {
      const cat = cats.get(code)!;
      const imgs = [1, 2].map((n, position) => {
        const originalName = `${slug(name)}-${n}.webp`;
        const filename = `${randomUUID()}.webp`;
        const buf = readFileSync(join(SEED_IMAGES, originalName));
        writeFileSync(join(uploadDir, filename), buf);
        return { filename, originalName, mimeType: 'image/webp', size: buf.length, position };
      });
      const p = await prisma.product.create({
        data: {
          sku: generateSku(code),
          name,
          description: `${name} pilihan ${seller.storeName}. Kualitas terjamin, dikirim dari Surabaya.`,
          price,
          stock,
          categoryId: cat.id,
          sellerId: seller.id,
          createdAt: created,
          isAvailable: name !== 'Webcam Full HD',
          images: { create: imgs },
        },
      });
      products.push({ id: p.id, name, sku: p.sku, price, sellerId: seller.id, finalStock: stock });
    }
  }

  // Rencana order 60 hari terakhir
  type Line = { p: P; qty: number };
  type Plan = { at: Date; customer: (typeof customers)[number]; sellerId: string; lines: Line[]; status: OrderStatus };
  const plans: Plan[] = [];
  const now = Date.now();
  for (let d = 60; d >= 0; d--) {
    const count = between(0, d < 7 ? 4 : 3);
    for (let i = 0; i < count; i++) {
      const sellerId = pick([jaya.id, nusantara.id]);
      const mine = products.filter((p) => p.sellerId === sellerId);
      const lines = new Map<string, Line>();
      for (let j = 0; j < between(1, 3); j++) {
        const p = pick(mine);
        const l = lines.get(p.id) ?? { p, qty: 0 };
        l.qty += between(1, 3);
        lines.set(p.id, l);
      }
      const at = new Date(now - d * DAY - between(0, 10) * 3_600_000);
      const status: OrderStatus =
        rand() < 0.08
          ? 'CANCELLED'
          : d > 7
            ? 'DELIVERED'
            : d > 3
              ? pick(['SHIPPED', 'DELIVERED'] as const)
              : pick(['PENDING', 'PENDING', 'PROCESSING', 'SHIPPED'] as const);
      plans.push({ at, customer: pick(customers), sellerId, lines: [...lines.values()], status });
    }
  }
  plans.sort((a, b) => a.at.getTime() - b.at.getTime());

  // Stok awal dihitung dari total yang terjual
  const sold = new Map<string, number>();
  for (const plan of plans) {
    if (plan.status === 'CANCELLED') continue;
    for (const l of plan.lines) sold.set(l.p.id, (sold.get(l.p.id) ?? 0) + l.qty);
  }
  const running = new Map<string, number>();
  for (const p of products) {
    const initial = p.finalStock + (sold.get(p.id) ?? 0);
    running.set(p.id, initial);
    await prisma.stockMovement.create({
      data: { productId: p.id, change: initial, stockAfter: initial, reason: 'INITIAL', actorId: p.sellerId, createdAt: created },
    });
  }

  const STEPS: OrderStatus[] = ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED'];
  const STAMP = { PROCESSING: 'processingAt', SHIPPED: 'shippedAt', DELIVERED: 'deliveredAt', CANCELLED: 'cancelledAt' } as const;
  const sellerName = new Map([[jaya.id, jaya], [nusantara.id, nusantara]]);

  for (const plan of plans) {
    // Simpan order beserta riwayat status dan stoknya
    const path: OrderStatus[] =
      plan.status === 'CANCELLED'
        ? ['PENDING', ...(rand() < 0.5 ? (['PROCESSING'] as OrderStatus[]) : []), 'CANCELLED']
        : STEPS.slice(0, STEPS.indexOf(plan.status) + 1);
    const times = path.map((_, i) => new Date(Math.min(now, plan.at.getTime() + i * 6 * 3_600_000)));
    const stamps: Record<string, Date> = {};
    path.forEach((s, i) => {
      if (s !== 'PENDING') stamps[STAMP[s]] = times[i];
    });
    const total = plan.lines.reduce((s, l) => s + l.qty * l.p.price, 0);
    const seller = sellerName.get(plan.sellerId)!;

    const order = await prisma.order.create({
      data: {
        orderNumber: generateOrderNumber(plan.at),
        checkoutId: randomUUID(),
        customerId: plan.customer.id,
        sellerId: plan.sellerId,
        status: plan.status,
        total,
        shippingName: plan.customer.name,
        shippingPhone: '081234567890',
        shippingAddress: 'Jl. Teknik Kimia No. 1, Keputih, Sukolilo',
        shippingCity: 'Surabaya',
        shippingPostalCode: '60111',
        cancelReason: plan.status === 'CANCELLED' ? 'Berubah pikiran' : null,
        createdAt: plan.at,
        updatedAt: times.at(-1),
        ...stamps,
        items: {
          create: plan.lines.map((l) => ({
            productId: l.p.id,
            productName: l.p.name,
            sku: l.p.sku,
            unitPrice: l.p.price,
            quantity: l.qty,
            subtotal: l.qty * l.p.price,
          })),
        },
        history: {
          create: path.map((s, i) => ({
            fromStatus: i === 0 ? null : path[i - 1],
            toStatus: s,
            changedById: s === 'PENDING' || (s === 'CANCELLED' && path.length === 2) ? plan.customer.id : seller.id,
            createdAt: times[i],
          })),
        },
      },
    });

    for (const l of plan.lines) {
      const after = running.get(l.p.id)! - l.qty;
      running.set(l.p.id, after);
      await prisma.stockMovement.create({
        data: { productId: l.p.id, change: -l.qty, stockAfter: after, reason: 'ORDER', orderId: order.id, actorId: plan.customer.id, createdAt: plan.at },
      });
      if (plan.status === 'CANCELLED') {
        running.set(l.p.id, after + l.qty);
        await prisma.stockMovement.create({
          data: { productId: l.p.id, change: l.qty, stockAfter: after + l.qty, reason: 'CANCEL', orderId: order.id, createdAt: times.at(-1)! },
        });
      }
    }
  }

  for (const p of products) {
    await prisma.product.update({ where: { id: p.id }, data: { soldCount: sold.get(p.id) ?? 0 } });
  }

  // Keranjang contoh
  await prisma.cartItem.createMany({
    data: [
      { userId: customers[0].id, productId: products[1].id, quantity: 1 },
      { userId: customers[0].id, productId: products[22].id, quantity: 2 },
    ],
  });

  console.log(`Selesai: ${products.length} produk, ${plans.length} order.`);
  console.log(`Akun demo (password ${PASSWORD}):`);
  console.log('  admin@tokoloka.local      ADMIN');
  console.log('  jaya@tokoloka.local       SELLER  Jaya Elektronik');
  console.log('  nusantara@tokoloka.local  SELLER  Dapur & Busana Nusantara');
  console.log('  andi@tokoloka.local       CUSTOMER');
  console.log('  bunga@tokoloka.local      CUSTOMER');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
