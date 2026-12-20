import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import request from 'supertest';
import { env } from '../src/config/env';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  createCategory,
  createProduct,
  createTestApp,
  JPEG_HEADER,
  LoggedIn,
  PNG_1PX,
  resetDb,
  signup,
  signupSeller,
  TestApp,
} from './helpers';

describe('Gambar produk (e2e)', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let seller: LoggedIn;
  let productId: string;
  const http = () => request(app.getHttpServer());
  const uploadDir = () => resolve(env.uploadDir);
  const filesOnDisk = () => readdirSync(uploadDir());

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
  });
  beforeEach(async () => {
    await resetDb(prisma);
    for (const f of filesOnDisk()) {
      await import('node:fs/promises').then((fs) =>
        fs.unlink(join(uploadDir(), f)),
      );
    }
    seller = await signupSeller(app);
    const cat = await createCategory(prisma);
    productId = (await createProduct(app, seller, { categoryId: cat.id })).id;
  });
  afterAll(async () => {
    await resetDb(prisma);
    await app.close();
  });

  const upload = (
    who: LoggedIn,
    files: [Buffer, string, string?][],
    id = productId,
  ) => {
    let req = http().post(`/seller/products/${id}/images`).set(who.auth);
    for (const [buf, name, type] of files) {
      req = req.attach('images', buf, {
        filename: name,
        contentType: type ?? 'image/png',
      });
    }
    return req;
  };

  it('201: beberapa gambar sekaligus, nama file UUID, bisa diakses publik', async () => {
    const res = await upload(seller, [
      [PNG_1PX, 'depan.png'],
      [JPEG_HEADER, 'samping.JPG', 'image/jpeg'],
      [PNG_1PX, 'belakang.png'],
    ]).expect(201);

    expect(res.body).toHaveLength(3);
    expect(res.body.map((i: { position: number }) => i.position)).toEqual([
      0, 1, 2,
    ]);
    expect(res.body[0]).toMatchObject({
      originalName: 'depan.png',
      mimeType: 'image/png',
    });
    expect(res.body[0].filename).toMatch(/^[0-9a-f-]{36}\.png$/);
    expect(res.body[1].filename).toMatch(/\.jpg$/);

    const img = await http().get(res.body[0].url).expect(200);
    expect(img.headers['content-type']).toBe('image/png');
    expect(img.headers['x-content-type-options']).toBe('nosniff');

    const detail = await http().get(`/products/${productId}`).expect(200);
    expect(detail.body.images).toHaveLength(3);
    const list = await http().get('/products').expect(200);
    expect(
      list.body.data[0].images.map((i: { position: number }) => i.position),
    ).toEqual([0, 1]);
  });

  it('400: tipe salah, isi palsu, tanpa file; folder tetap bersih', async () => {
    await upload(seller, [
      [Buffer.from('%PDF-1.4'), 'doc.pdf', 'application/pdf'],
    ]).expect(400);
    const fake = await upload(seller, [
      [PNG_1PX, 'asli.png'],
      [Buffer.from('bukan gambar'), 'palsu.png'],
    ]).expect(400);
    expect(fake.body.message).toMatch(/palsu\.png/);
    await upload(seller, [[PNG_1PX, 'gambar.png', 'image/jpeg']]).expect(400);
    await http()
      .post(`/seller/products/${productId}/images`)
      .set(seller.auth)
      .expect(400);

    expect(filesOnDisk()).toEqual([]);
    expect(await prisma.productImage.count()).toBe(0);
  });

  it('413: file lebih dari 5 MB', async () => {
    const big = Buffer.concat([PNG_1PX, Buffer.alloc(env.maxUploadSize + 1)]);
    await upload(seller, [[big, 'besar.png']]).expect(413);
    expect(filesOnDisk()).toEqual([]);
  });

  it('400: lebih dari 8 gambar per produk', async () => {
    await upload(
      seller,
      Array.from(
        { length: 6 },
        (_, i) => [PNG_1PX, `${i}.png`] as [Buffer, string],
      ),
    ).expect(201);
    await upload(
      seller,
      Array.from(
        { length: 3 },
        (_, i) => [PNG_1PX, `x${i}.png`] as [Buffer, string],
      ),
    ).expect(400);
    expect(filesOnDisk()).toHaveLength(6);
    await upload(
      seller,
      Array.from(
        { length: 9 },
        (_, i) => [PNG_1PX, `y${i}.png`] as [Buffer, string],
      ),
    ).expect(400);
  });

  it('401 tanpa token, 403 seller lain / customer; file ditolak tidak tersimpan', async () => {
    const other = await signupSeller(app);
    const customer = await signup(app);
    await http()
      .post(`/seller/products/${productId}/images`)
      .attach('images', PNG_1PX, 'a.png')
      .expect(401);
    await upload(other, [[PNG_1PX, 'a.png']]).expect(403);
    await upload(customer, [[PNG_1PX, 'a.png']]).expect(403);
    await upload(
      seller,
      [[PNG_1PX, 'a.png']],
      '00000000-0000-4000-8000-000000000000',
    ).expect(404);
    expect(filesOnDisk()).toEqual([]);
  });

  it('ubah urutan (jadikan gambar utama) dan hapus gambar', async () => {
    const res = await upload(seller, [
      [PNG_1PX, 'a.png'],
      [PNG_1PX, 'b.png'],
      [PNG_1PX, 'c.png'],
    ]).expect(201);
    const [a, b, c] = res.body as { id: string; filename: string }[];

    const moved = await http()
      .patch(`/seller/products/${productId}/images/${c.id}`)
      .set(seller.auth)
      .send({ position: 0 })
      .expect(200);
    expect(
      moved.body.map((i: { originalName: string }) => i.originalName),
    ).toEqual(['c.png', 'a.png', 'b.png']);

    const after = await http()
      .delete(`/seller/products/${productId}/images/${a.id}`)
      .set(seller.auth)
      .expect(200);
    expect(
      after.body.map((i: { originalName: string; position: number }) => [
        i.originalName,
        i.position,
      ]),
    ).toEqual([
      ['c.png', 0],
      ['b.png', 1],
    ]);
    expect(existsSync(join(uploadDir(), a.filename))).toBe(false);
    expect(existsSync(join(uploadDir(), b.filename))).toBe(true);

    await http()
      .delete(`/seller/products/${productId}/images/${a.id}`)
      .set(seller.auth)
      .expect(404);
    await http()
      .patch(`/seller/products/${productId}/images/${b.id}`)
      .set(seller.auth)
      .send({ position: 9 })
      .expect(400);
  });

  it('hapus produk menghapus file gambarnya', async () => {
    await upload(seller, [[PNG_1PX, 'a.png']]).expect(201);
    expect(filesOnDisk()).toHaveLength(1);
    await http()
      .delete(`/seller/products/${productId}`)
      .set(seller.auth)
      .expect(204);
    expect(filesOnDisk()).toEqual([]);
  });
});
