import { Prisma, ProductImage } from '../generated/prisma/client';
import { SELLER_SUMMARY } from '../common/public-user';

// URL publik gambar.
export const imageUrl = (filename: string) => `/uploads/${filename}`;

export const withUrl = (img: ProductImage) => ({
  ...img,
  url: imageUrl(img.filename),
});

export const PRODUCT_DETAIL = {
  category: true,
  seller: SELLER_SUMMARY,
  images: { orderBy: { position: 'asc' } },
} satisfies Prisma.ProductInclude;

// Dua gambar pertama untuk kartu produk.
export const PRODUCT_CARD = {
  category: true,
  seller: SELLER_SUMMARY,
  images: { orderBy: { position: 'asc' }, take: 2 },
} satisfies Prisma.ProductInclude;

type WithImages = {
  images: ProductImage[];
  deletedAt?: Date | null;
  lowStockAlertedAt?: Date | null;
};

// Membuang kolom internal dan menambahkan URL gambar.
export function toProductView<T extends WithImages>(p: T) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { deletedAt, lowStockAlertedAt, ...rest } = p;
  return { ...rest, images: p.images.map(withUrl) };
}
