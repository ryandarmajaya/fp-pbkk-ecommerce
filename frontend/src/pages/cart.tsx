import { Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import ErrorAlert from '@/components/ErrorAlert';
import ProductImage from '@/components/ProductImage';
import RequireAuth from '@/components/RequireAuth';
import { useCart } from '@/context/CartContext';
import { rupiah } from '@/lib/format';

function CartView() {
  const { cart, setQuantity, remove } = useCart();
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<void>) => {
    setError(null);
    fn().catch((e: Error) => setError(e.message));
  };

  if (!cart) return <div className="empty">Memuat…</div>;
  if (cart.items.length === 0) {
    return (
      <div className="empty">
        <p>Keranjang masih kosong</p>
        <Link href="/" className="btn btn-primary">Mulai belanja</Link>
      </div>
    );
  }

  // Kelompokkan per toko.
  const groups = new Map<string, typeof cart.items>();
  for (const item of cart.items) {
    const key = item.product.seller.storeName ?? item.product.seller.name;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  return (
    <div className="row g-4">
      <div className="col-lg-8">
        <h1 className="page-title mb-4">Keranjang</h1>
        <ErrorAlert error={error} onClose={() => setError(null)} />
        {[...groups.entries()].map(([store, items]) => (
          <div className="card mb-3" key={store}>
            <div className="card-header fw-semibold">{store}</div>
            <ul className="list-group list-group-flush">
              {items.map((i) => (
                <li key={i.id} className="list-group-item d-flex flex-wrap flex-sm-nowrap gap-3 align-items-center py-3">
                  <ProductImage url={i.product.images[0]?.url} alt={i.product.name} className="thumb" />
                  <div className="flex-grow-1" style={{ flexBasis: 160 }}>
                    <Link href={`/products/${i.productId}`} className="fw-medium text-reset">{i.product.name}</Link>
                    <div className="small text-secondary">{rupiah(i.product.price)}</div>
                    {i.problem && <div className="small text-danger">{i.problem}</div>}
                  </div>
                  <input
                    type="number"
                    className="form-control form-control-sm"
                    style={{ width: 80 }}
                    min={1}
                    value={i.quantity}
                    aria-label={`Jumlah ${i.product.name}`}
                    onChange={(e) => {
                      const q = Number(e.target.value);
                      if (q >= 1) run(() => setQuantity(i.productId, q));
                    }}
                  />
                  <div className="fw-medium text-end ms-auto" style={{ minWidth: 100 }}>{rupiah(i.subtotal)}</div>
                  <button className="btn btn-icon" onClick={() => run(() => remove(i.productId))} aria-label={`Hapus ${i.product.name}`}>
                    <Trash2 size={18} strokeWidth={1.5} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="col-lg-4">
        <div className="card sticky-lg-top" style={{ top: 88 }}>
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-baseline mb-1">
              <span>Total {cart.totalQuantity} barang</span>
              <span className="fs-5 fw-semibold">{rupiah(cart.total)}</span>
            </div>
            <div className="small text-secondary mb-3">{groups.size > 1 ? `Dipisah menjadi ${groups.size} pesanan, satu per toko` : 'Satu toko, satu pesanan'}</div>
            {!cart.canCheckout && <div className="small text-danger mb-2">Perbaiki item bertanda merah sebelum checkout.</div>}
            <Link href="/checkout" className={`btn btn-primary w-100 ${cart.canCheckout ? '' : 'disabled'}`} aria-disabled={!cart.canCheckout}>
              Checkout
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CartPage() {
  return (
    <RequireAuth role="CUSTOMER">
      <CartView />
    </RequireAuth>
  );
}
