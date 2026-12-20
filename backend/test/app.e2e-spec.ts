import request from 'supertest';
import { createTestApp, TestApp } from './helpers';

describe('App (e2e)', () => {
  let app: TestApp;

  beforeAll(async () => {
    ({ app } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET / -> 200 health check', async () => {
    const res = await request(app.getHttpServer()).get('/').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('memakai database tes, bukan dev', () => {
    expect(process.env.DATABASE_URL).toMatch(/\/ecommerce_test$/);
  });

  it('CORS hanya mengizinkan origin frontend', async () => {
    const ok = await request(app.getHttpServer())
      .options('/')
      .set('Origin', 'http://localhost:3001')
      .set('Access-Control-Request-Method', 'POST');
    expect(ok.headers['access-control-allow-origin']).toBe(
      'http://localhost:3001',
    );
    expect(ok.headers['access-control-allow-credentials']).toBe('true');

    const evil = await request(app.getHttpServer())
      .options('/')
      .set('Origin', 'http://evil.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('header keamanan dari helmet', async () => {
    const res = await request(app.getHttpServer()).get('/');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});
