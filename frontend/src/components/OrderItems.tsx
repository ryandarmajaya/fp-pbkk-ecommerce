import { rupiah } from '@/lib/format';
import type { OrderItem } from '@/lib/types';
import ProductImage from './ProductImage';

export default function OrderItems({ items, total }: { items: OrderItem[]; total: number }) {
  return (
    <ul className="list-group list-group-flush">
      {items.map((i) => (
        <li key={i.id} className="list-group-item d-flex gap-3 align-items-center px-0 py-3">
          <ProductImage url={i.imageUrl} alt={i.productName} className="thumb" />
          <div className="flex-grow-1">
            <div className="fw-medium">{i.productName}</div>
            <small className="text-secondary">
              {i.sku} · {i.quantity} × {rupiah(i.unitPrice)}
              {i.productAvailable === false && ' · produk sudah tidak dijual'}
            </small>
          </div>
          <div className="fw-medium">{rupiah(i.subtotal)}</div>
        </li>
      ))}
      <li className="list-group-item d-flex justify-content-between px-0 pb-0 pt-3 fw-semibold">
        <span>Total</span>
        <span>{rupiah(total)}</span>
      </li>
    </ul>
  );
}
