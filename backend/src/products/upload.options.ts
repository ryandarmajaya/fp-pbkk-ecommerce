import { BadRequestException } from '@nestjs/common';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { randomUUID } from 'node:crypto';
import { extname, resolve } from 'node:path';
import { diskStorage } from 'multer';
import { env } from '../config/env';

// Tipe file harus cocok dengan ekstensinya.
export const IMAGE_TYPES: Record<string, string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
};

export const MAX_IMAGES = 8;

export const imageUploadOptions = (): MulterOptions => ({
  storage: diskStorage({
    destination: (_req, _file, cb) => cb(null, resolve(env.uploadDir)),
    filename: (_req, file, cb) =>
      cb(null, randomUUID() + extname(file.originalname).toLowerCase()),
  }),
  fileFilter: (_req, file, cb) => {
    const ext = extname(file.originalname).toLowerCase();
    if (!IMAGE_TYPES[file.mimetype]?.includes(ext)) {
      return cb(
        new BadRequestException(
          `File "${file.originalname}" bukan gambar yang diizinkan (jpg, png, webp)`,
        ),
        false,
      );
    }
    cb(null, true);
  },
  limits: {
    fileSize: env.maxUploadSize,
    files: MAX_IMAGES,
  },
});
