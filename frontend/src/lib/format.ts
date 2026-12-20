import type { OrderStatus, StockReason } from './types';

export const rupiah = (n: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);

// Contoh: 1,2 jt atau 350 rb
export const rupiahShort = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`
  : n >= 1_000 ? `${Math.round(n / 1_000)} rb`
  : String(n);

const WIB = { timeZone: 'Asia/Jakarta' } as const;

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', ...WIB });

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('id-ID', { dateStyle: 'medium', ...WIB });

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: 'Menunggu diproses',
  PROCESSING: 'Diproses',
  SHIPPED: 'Dikirim',
  DELIVERED: 'Selesai',
  CANCELLED: 'Dibatalkan',
};

export const STATUS_COLOR: Record<OrderStatus, string> = {
  PENDING: 'var(--st-pending)',
  PROCESSING: 'var(--st-processing)',
  SHIPPED: 'var(--st-shipped)',
  DELIVERED: 'var(--st-delivered)',
  CANCELLED: 'var(--st-cancelled)',
};

// Label tombol aksi seller.
export const STATUS_ACTION: Partial<Record<OrderStatus, string>> = {
  PROCESSING: 'Proses pesanan',
  SHIPPED: 'Tandai dikirim',
  DELIVERED: 'Tandai diterima',
  CANCELLED: 'Batalkan',
};

export const REASON_LABEL: Record<StockReason, string> = {
  INITIAL: 'Stok awal',
  RESTOCK: 'Restock',
  ADJUSTMENT: 'Penyesuaian',
  ORDER: 'Pesanan',
  CANCEL: 'Pesanan batal',
};

export const LOW_STOCK = 10;

export const IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp';
export const MAX_IMAGES = 8;
export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

// Pemeriksaan awal di browser, server tetap memeriksa ulang.
export function checkImages(files: File[], existing: number): string | null {
  if (files.length + existing > MAX_IMAGES) return `Maksimal ${MAX_IMAGES} gambar per produk`;
  const big = files.find((f) => f.size > MAX_IMAGE_SIZE);
  if (big) return `"${big.name}" lebih dari 5 MB`;
  return null;
}

// Tanggal WIB sebagai YYYY-MM-DD.
export const todayWib = () =>
  new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
export const daysAgoWib = (n: number) =>
  new Date(Date.now() + 7 * 3_600_000 - n * 86_400_000).toISOString().slice(0, 10);
