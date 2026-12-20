import { Package } from 'lucide-react';
import { assetUrl } from '@/lib/api';

// Gambar produk, atau kotak pengganti kalau belum ada.
export default function ProductImage({ url, alt, className = '' }: { url?: string | null; alt: string; className?: string }) {
  const src = assetUrl(url);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={`product-img ${className}`} loading="lazy" />
  ) : (
    <div className={`product-img product-img-empty ${className}`} role="img" aria-label={`${alt}, belum ada gambar`}>
      <Package size={24} strokeWidth={1.5} aria-hidden />
      <span>Belum ada gambar</span>
    </div>
  );
}
