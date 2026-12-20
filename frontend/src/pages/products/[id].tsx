import { Check, ShoppingCart } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useState } from 'react';
import ErrorAlert from '@/components/ErrorAlert';
import PriceTag from '@/components/PriceTag';
import ProductImage from '@/components/ProductImage';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { assetUrl } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import type { Product } from '@/lib/types';

export default function ProductDetailPage() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : null;
  const { data: p, error } = useApi<Product>(id ? `/products/${id}` : null);
  const { user } = useAuth();
  const { add, cart } = useCart();
  const [active, setActive] = useState(0);
  const [qty, setQty] = useState(1);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (error) return <ErrorAlert error={error} />;
  if (!p) return <div className="empty">Memuat…</div>;

  const purchasable = p.isAvailable && p.stock > 0;
  const inCart = cart?.items.find((i) => i.productId === p.id)?.quantity ?? 0;

  const addToCart = async () => {
    if (!user) return router.push({ pathname: '/login', query: { next: router.asPath } });
    setMsg(null);
    try {
      await add(p.id, qty);
      setMsg({ ok: true, text: `${qty} barang ditambahkan ke keranjang` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  };

  return (
    <>
      <nav aria-label="breadcrumb">
        <ol className="breadcrumb small">
          <li className="breadcrumb-item"><Link href="/">Katalog</Link></li>
          <li className="breadcrumb-item"><Link href={`/?categoryId=${p.categoryId}`}>{p.category.name}</Link></li>
          <li className="breadcrumb-item active">{p.name}</li>
        </ol>
      </nav>
      <div className="row g-4 gx-lg-5">
        <div className="col-md-6">
          <ProductImage key={active} url={p.images[active]?.url} alt={p.name} className="rounded-3 fade-in" />
          {p.images.length > 1 && (
            <div className="d-flex gap-2 mt-3">
              {p.images.map((img, i) => (
                <button key={img.id} className={`gallery-thumb ${i === active ? 'active' : ''}`} onClick={() => setActive(i)} aria-label={`Gambar ${i + 1}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={assetUrl(img.url)!} alt="" className="product-img" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="col-md-6">
          <h1 className="page-title mb-2">{p.name}</h1>
          <p className="text-secondary mb-4">
            {p.soldCount} terjual oleh <Link href={`/?sellerId=${p.sellerId}`}>{p.seller.storeName}</Link>
          </p>
          <div className="mb-4"><PriceTag value={p.price} large /></div>
          <p style={{ whiteSpace: 'pre-line' }}>{p.description}</p>
          <p className="small text-secondary mb-4">SKU {p.sku}</p>

          <div className="card">
            <div className="card-body">
              {purchasable ? (
                <>
                  <div className="mb-3">
                    Stok: <b>{p.stock}</b>
                    {p.stock < 10 && <span className="text-danger"> · tinggal sedikit</span>}
                    {inCart > 0 && <span className="text-secondary"> · {inCart} di keranjang</span>}
                  </div>
                  {user && user.role !== 'CUSTOMER' ? (
                    <div className="text-secondary small">Masuk sebagai pembeli untuk berbelanja.</div>
                  ) : (
                    <div className="d-flex gap-2">
                      <input type="number" className="form-control" style={{ width: 80 }} min={1} max={p.stock} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(p.stock, Number(e.target.value) || 1)))} aria-label="Jumlah" />
                      <button className="btn btn-primary flex-grow-1" onClick={() => void addToCart()}><ShoppingCart size={18} strokeWidth={1.5} aria-hidden />Tambah ke keranjang</button>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-danger fw-medium">Stok habis</div>
              )}
              {msg && (
                <div className={`small mt-3 rise ${msg.ok ? 'text-success' : 'text-danger'}`}>
                  {msg.ok && <Check size={16} strokeWidth={2} className="me-1 check-draw" aria-hidden />}
                  {msg.text} {msg.ok && <Link href="/cart">Lihat keranjang</Link>}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
