import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { env } from '../src/config/env';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  createTestApp,
  login,
  mailMock,
  PASSWORD,
  refreshCookie,
  resetDb,
  signup,
  TestApp,
} from './helpers';

describe('Auth (e2e)', () => {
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

  const customer = {
    email: 'Alice@Test.local',
    name: 'Alice',
    password: PASSWORD,
  };
  const seller = {
    email: 'toko@test.local',
    name: 'Budi',
    password: PASSWORD,
    role: 'SELLER',
    storeName: 'Toko Budi',
  };

  describe('POST /auth/register', () => {
    it('201 customer: role default CUSTOMER, password di-hash dan tidak ikut response', async () => {
      const res = await http()
        .post('/auth/register')
        .send(customer)
        .expect(201);
      expect(res.body).toMatchObject({
        email: 'alice@test.local',
        name: 'Alice',
        role: 'CUSTOMER',
        storeName: null,
      });
      expect(res.body).not.toHaveProperty('password');

      const row = await prisma.user.findUniqueOrThrow({
        where: { email: 'alice@test.local' },
      });
      expect(row.password).not.toBe(PASSWORD);
      expect(row.password).toMatch(/^\$2[aby]\$10\$/);
      expect(mailMock.sendWelcome).toHaveBeenCalledTimes(1);
    });

    it('201 seller dengan nama toko', async () => {
      const res = await http().post('/auth/register').send(seller).expect(201);
      expect(res.body).toMatchObject({
        role: 'SELLER',
        storeName: 'Toko Budi',
      });
    });

    it('register tetap 201 walaupun email gagal terkirim', async () => {
      mailMock.sendWelcome.mockRejectedValueOnce(new Error('SMTP mati'));
      await http().post('/auth/register').send(customer).expect(201);
    });

    it.each([
      ['email tidak valid', { email: 'bukan-email' }],
      ['password lemah', { password: 'password' }],
      ['password pendek', { password: 'Ab1' }],
      ['nama kosong', { name: '   ' }],
      ['daftar sebagai ADMIN', { role: 'ADMIN' }],
      ['seller tanpa nama toko', { role: 'SELLER' }],
      ['field asing', { isAdmin: true }],
    ])('400: %s', async (_label, patch) => {
      await http()
        .post('/auth/register')
        .send({ ...customer, ...patch })
        .expect(400);
    });

    it('409: email sudah dipakai (tidak peka huruf besar)', async () => {
      await http().post('/auth/register').send(customer).expect(201);
      await http()
        .post('/auth/register')
        .send({ ...customer, email: 'ALICE@test.local' })
        .expect(409);
    });
  });

  describe('POST /auth/login', () => {
    beforeEach(async () => {
      await http().post('/auth/register').send(customer).expect(201);
    });

    it('200: access token di body, refresh token di cookie httpOnly', async () => {
      const res = await http()
        .post('/auth/login')
        .send({ email: 'ALICE@test.local', password: PASSWORD })
        .expect(200);
      expect(res.body.accessToken).toEqual(expect.any(String));
      expect(res.body.user).not.toHaveProperty('password');
      expect(res.body).not.toHaveProperty('refreshToken');

      const cookie = (res.headers['set-cookie'] as unknown as string[]).join();
      expect(cookie).toMatch(/refresh_token=/);
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Lax/);
      expect(cookie).toMatch(/Path=\/auth/);

      const payload = new JwtService().decode<{
        role: string;
        exp: number;
        iat: number;
      }>(res.body.accessToken);
      expect(payload.role).toBe('CUSTOMER');
      expect(payload.exp - payload.iat).toBe(15 * 60);
    });

    it('401: password salah atau user tidak ada, pesan sama', async () => {
      const a = await http()
        .post('/auth/login')
        .send({ email: 'alice@test.local', password: 'Salah1234' })
        .expect(401);
      const b = await http()
        .post('/auth/login')
        .send({ email: 'nobody@test.local', password: PASSWORD })
        .expect(401);
      expect(a.body.message).toBe(b.body.message);
    });

    it('400: body kosong', async () => {
      await http().post('/auth/login').send({}).expect(400);
    });
  });

  describe('GET /auth/me', () => {
    it('401 tanpa token, token rusak, kedaluwarsa, atau ditandatangani secret lain', async () => {
      await http().get('/auth/me').expect(401);
      await http()
        .get('/auth/me')
        .set('Authorization', 'Bearer abc.def.ghi')
        .expect(401);

      const u = await signup(app);
      const expired = new JwtService({ secret: env.jwtAccessSecret }).sign({
        sub: u.id,
        email: u.email,
        role: 'CUSTOMER',
        exp: Math.floor(Date.now() / 1000) - 10,
      });
      await http()
        .get('/auth/me')
        .set('Authorization', `Bearer ${expired}`)
        .expect(401);

      const forged = new JwtService({ secret: 'secret-lain' }).sign({
        sub: u.id,
        email: u.email,
        role: 'ADMIN',
      });
      await http()
        .get('/auth/me')
        .set('Authorization', `Bearer ${forged}`)
        .expect(401);
    });

    it('200 dengan token', async () => {
      const u = await signup(app);
      const res = await http().get('/auth/me').set(u.auth).expect(200);
      expect(res.body).toMatchObject({ email: u.email, role: 'CUSTOMER' });
      expect(res.body).not.toHaveProperty('password');
    });

    it('401 kalau user sudah dihapus', async () => {
      const u = await signup(app);
      await prisma.user.delete({ where: { id: u.id } });
      await http().get('/auth/me').set(u.auth).expect(401);
    });
  });

  describe('refresh & logout', () => {
    it('refresh memberi token baru dan merotasi cookie; cookie lama ditolak', async () => {
      const u = await signup(app);
      const res = await http()
        .post('/auth/refresh')
        .set('Cookie', u.cookie)
        .expect(200);
      expect(res.body.accessToken).toEqual(expect.any(String));
      const next = refreshCookie(res.headers['set-cookie']);
      expect(next).not.toBe(u.cookie);

      await http().post('/auth/refresh').set('Cookie', u.cookie).expect(401);
      await http().post('/auth/refresh').set('Cookie', next).expect(200);
    });

    it('DB hanya menyimpan hash refresh token', async () => {
      const u = await signup(app);
      const raw = u.cookie.split('=')[1];
      const rows = await prisma.refreshToken.findMany({
        where: { userId: u.id },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0].tokenHash).not.toBe(raw);
      expect(rows[0].tokenHash).toHaveLength(64);
    });

    it('401 tanpa cookie atau dengan token kedaluwarsa', async () => {
      await http().post('/auth/refresh').expect(401);
      const u = await signup(app);
      await prisma.refreshToken.updateMany({
        where: { userId: u.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      await http().post('/auth/refresh').set('Cookie', u.cookie).expect(401);
    });

    it('logout mencabut refresh token', async () => {
      const u = await signup(app);
      await http().post('/auth/logout').set('Cookie', u.cookie).expect(204);
      await http().post('/auth/refresh').set('Cookie', u.cookie).expect(401);
      await http().post('/auth/logout').expect(204);
    });

    it('login dua kali = dua sesi terpisah', async () => {
      const u = await signup(app);
      const again = await login(app, u.email);
      await http().post('/auth/logout').set('Cookie', u.cookie).expect(204);
      await http()
        .post('/auth/refresh')
        .set('Cookie', again.cookie)
        .expect(200);
    });
  });

  describe('PATCH /users/me', () => {
    it('ubah nama, telepon, notifikasi; role/email ditolak', async () => {
      const u = await signup(app);
      const res = await http()
        .patch('/users/me')
        .set(u.auth)
        .send({
          name: 'Nama Baru',
          phone: '081234567890',
          emailNotifications: false,
        })
        .expect(200);
      expect(res.body).toMatchObject({
        name: 'Nama Baru',
        phone: '081234567890',
        emailNotifications: false,
      });
      await http()
        .patch('/users/me')
        .set(u.auth)
        .send({ role: 'ADMIN' })
        .expect(400);
      await http()
        .patch('/users/me')
        .set(u.auth)
        .send({ phone: '12' })
        .expect(400);
    });

    it('nama toko hanya untuk seller', async () => {
      const c = await signup(app);
      await http()
        .patch('/users/me')
        .set(c.auth)
        .send({ storeName: 'X' })
        .expect(400);
      const s = await signup(app, { role: 'SELLER' });
      const res = await http()
        .patch('/users/me')
        .set(s.auth)
        .send({ storeName: 'Toko Baru' })
        .expect(200);
      expect(res.body.storeName).toBe('Toko Baru');
    });

    it('401 tanpa token', async () => {
      await http().patch('/users/me').send({ name: 'x' }).expect(401);
    });
  });
});
