// Membaca variabel wajib, gagal kalau kosong.

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Environment variable ${name} wajib diisi (lihat .env.example)`,
    );
  }
  return value;
}

export const env = {
  get port() {
    return Number(process.env.PORT ?? 3000);
  },
  get nodeEnv() {
    return process.env.NODE_ENV ?? 'development';
  },
  get databaseUrl() {
    return required('DATABASE_URL');
  },
  get frontendUrl() {
    return process.env.FRONTEND_URL ?? 'http://localhost:3001';
  },
  get jwtAccessSecret() {
    return required('JWT_ACCESS_SECRET');
  },
  get jwtAccessExpiresIn() {
    return process.env.JWT_ACCESS_EXPIRES_IN ?? '15m';
  },
  get refreshTokenTtlDays() {
    return Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 7);
  },
  get uploadDir() {
    return process.env.UPLOAD_DIR ?? './uploads';
  },
  get maxUploadSize() {
    return Number(process.env.MAX_UPLOAD_SIZE ?? 5 * 1024 * 1024);
  },
  get smtpHost() {
    return process.env.SMTP_HOST ?? 'localhost';
  },
  get smtpPort() {
    return Number(process.env.SMTP_PORT ?? 1025);
  },
  get mailFrom() {
    return process.env.MAIL_FROM ?? 'Tokoloka <no-reply@tokoloka.local>';
  },
};

// Dipanggil saat start agar konfigurasi yang kurang langsung ketahuan.
export function assertEnv(): void {
  void env.databaseUrl;
  void env.jwtAccessSecret;
}
