import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { matchesSignature } from './file-signature';
import { withUrl } from './product.mapper';
import { ProductsService } from './products.service';
import { MAX_IMAGES } from './upload.options';

@Injectable()
export class ProductImagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
    private readonly storage: StorageService,
  ) {}

  list(productId: string) {
    return this.prisma.productImage
      .findMany({ where: { productId }, orderBy: { position: 'asc' } })
      .then((rows) => rows.map(withUrl));
  }

  async upload(
    sellerId: string,
    productId: string,
    files: Express.Multer.File[],
  ) {
    try {
      if (!files?.length) {
        throw new BadRequestException(
          'Pilih minimal satu gambar (field "images")',
        );
      }
      await this.products.findOwned(sellerId, productId);

      const existing = await this.prisma.productImage.count({
        where: { productId },
      });
      if (existing + files.length > MAX_IMAGES) {
        throw new BadRequestException(
          `Maksimal ${MAX_IMAGES} gambar per produk (sudah ada ${existing})`,
        );
      }
      for (const f of files) {
        if (!(await matchesSignature(f.path, f.mimetype))) {
          throw new BadRequestException(
            `Isi file "${f.originalname}" tidak sesuai dengan tipe ${f.mimetype}`,
          );
        }
      }

      await this.prisma.productImage.createMany({
        data: files.map((f, i) => ({
          productId,
          filename: f.filename,
          originalName: f.originalname,
          mimeType: f.mimetype,
          size: f.size,
          position: existing + i,
        })),
      });
      return this.list(productId);
    } catch (err) {
      // Request ditolak: hapus file yang sudah ditulis Multer.
      await this.storage.removeMany((files ?? []).map((f) => f.filename));
      throw err;
    }
  }

  // Memindahkan gambar dan menggeser posisi lainnya.
  async reorder(
    sellerId: string,
    productId: string,
    imageId: string,
    position: number,
  ) {
    await this.products.findOwned(sellerId, productId);
    const images = await this.prisma.productImage.findMany({
      where: { productId },
      orderBy: { position: 'asc' },
    });
    const moving = images.find((i) => i.id === imageId);
    if (!moving) throw new NotFoundException('Gambar tidak ditemukan');

    const order = images.filter((i) => i.id !== imageId);
    order.splice(Math.min(position, order.length), 0, moving);
    await this.prisma.$transaction(
      order.map((img, idx) =>
        this.prisma.productImage.update({
          where: { id: img.id },
          data: { position: idx },
        }),
      ),
    );
    return this.list(productId);
  }

  async remove(sellerId: string, productId: string, imageId: string) {
    await this.products.findOwned(sellerId, productId);
    const image = await this.prisma.productImage.findFirst({
      where: { id: imageId, productId },
    });
    if (!image) throw new NotFoundException('Gambar tidak ditemukan');

    await this.prisma.$transaction([
      this.prisma.productImage.delete({ where: { id: imageId } }),
      this.prisma.productImage.updateMany({
        where: { productId, position: { gt: image.position } },
        data: { position: { decrement: 1 } },
      }),
    ]);
    await this.storage.removeMany([image.filename]);
    return this.list(productId);
  }
}
