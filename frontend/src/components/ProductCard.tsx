import Link from 'next/link';
import type { Product } from '@/lib/types';
import PriceTag from './PriceTag';
import ProductImage from './ProductImage';

export default function ProductCard({ product }: { product: Product }) {
  const soldOut = !product.isAvailable || product.stock <= 0;
  return (
    <Link href={`/products/${product.id}`} className={`product-card ${soldOut ? 'sold-out' : ''}`}>
      <div className="position-relative photo">
        <ProductImage url={product.images[0]?.url} alt={product.name} />
        {product.images[1] && (
          <div className="second" aria-hidden>
            <ProductImage url={product.images[1].url} alt="" />
          </div>
        )}
        {soldOut && <span className="sold-out-note">Habis</span>}
      </div>
      <div className="name line-clamp-2">{product.name}</div>
      <small className="text-secondary text-truncate mt-1 mb-2">{product.seller.storeName}</small>
      <div className="mt-auto d-flex flex-wrap align-items-center justify-content-between gap-1">
        <PriceTag value={product.price} />
        <small className="text-secondary">{product.soldCount} terjual</small>
      </div>
    </Link>
  );
}
