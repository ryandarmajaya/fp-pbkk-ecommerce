import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { mkdirSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { env } from '../config/env';

// Mengelola file di folder upload.
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);

  get dir(): string {
    return resolve(env.uploadDir);
  }

  onModuleInit() {
    mkdirSync(this.dir, { recursive: true });
  }

  // Mencegah nama file keluar dari folder upload.
  pathOf(filename: string): string {
    return join(this.dir, basename(filename));
  }

  async removeMany(filenames: string[]): Promise<void> {
    await Promise.all(
      filenames.map((name) =>
        unlink(this.pathOf(name)).catch((err: NodeJS.ErrnoException) => {
          if (err.code !== 'ENOENT') {
            this.logger.warn(`Gagal menghapus ${name}: ${err.message}`);
          }
        }),
      ),
    );
  }
}
