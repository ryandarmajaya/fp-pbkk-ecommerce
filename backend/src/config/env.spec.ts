import { assertEnv, env } from './env';

describe('env (unit)', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('membaca nilai dari process.env', () => {
    process.env.PORT = '4000';
    process.env.MAX_UPLOAD_SIZE = '10';
    expect(env.port).toBe(4000);
    expect(env.maxUploadSize).toBe(10);
  });

  it('memakai default kalau opsional kosong', () => {
    for (const k of [
      'PORT',
      'NODE_ENV',
      'FRONTEND_URL',
      'JWT_ACCESS_EXPIRES_IN',
      'REFRESH_TOKEN_TTL_DAYS',
      'UPLOAD_DIR',
      'MAX_UPLOAD_SIZE',
      'SMTP_HOST',
      'SMTP_PORT',
      'MAIL_FROM',
    ]) {
      delete process.env[k];
    }
    expect(env.port).toBe(3000);
    expect(env.nodeEnv).toBe('development');
    expect(env.frontendUrl).toBe('http://localhost:3001');
    expect(env.jwtAccessExpiresIn).toBe('15m');
    expect(env.refreshTokenTtlDays).toBe(7);
    expect(env.uploadDir).toBe('./uploads');
    expect(env.maxUploadSize).toBe(5 * 1024 * 1024);
    expect(env.smtpHost).toBe('localhost');
    expect(env.smtpPort).toBe(1025);
    expect(env.mailFrom).toContain('Tokoloka');
  });

  it('assertEnv gagal kalau secret JWT kosong', () => {
    expect(() => assertEnv()).not.toThrow();
    delete process.env.JWT_ACCESS_SECRET;
    expect(() => assertEnv()).toThrow(/JWT_ACCESS_SECRET/);
  });
});
