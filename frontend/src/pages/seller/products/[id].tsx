import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useState } from 'react';
import type { FormEvent } from 'react';
import ErrorAlert from '@/components/ErrorAlert';
import ImageManager from '@/components/ImageManager';
import Pagination from '@/components/Pagination';
import ProductForm from '@/components/ProductForm';
import RequireAuth from '@/components/RequireAuth';
import { api, json, qs } from '@/lib/api';
import { formatDateTime, LOW_STOCK, REASON_LABEL } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { Paginated, Product, StockMovement } from '@/lib/types';

function StockPanel({ product, onChange }: { product: Product; onChange: (p: Product) => void }) {
  const [form, setForm] = useState({ change: '', reason: 'RESTOCK', note: '' });
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const moves = useApi<Paginated<StockMovement>>(`/seller/products/${product.id}/stock-movements${qs({ page, limit: 8 })}`);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const updated = await api<Product>(
        `/seller/products/${product.id}/stock`,
        json('PATCH', { change: Number(form.change), reason: form.reason, note: form.note || undefined }),
      );
      onChange(updated);
      setForm({ ...form, change: '', note: '' });
      setPage(1);
      await moves.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const toggle = async () => {
    setError(null);
    try {
      onChange(await api<Product>(`/seller/products/${product.id}/availability`, json('PATCH', { isAvailable: !product.isAvailable })));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="card">
      <div className="card-header fw-semibold">Stok & ketersediaan</div>
      <div className="card-body">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <div>
            Stok saat ini <span className={`fs-4 fw-bold ms-1 ${product.stock < LOW_STOCK ? 'text-danger' : ''}`}>{product.stock}</span>
            {product.stock < LOW_STOCK && <div className="small text-danger">Stok menipis</div>}
          </div>
          <div className="form-check form-switch">
            <input id="avail" className="form-check-input" type="checkbox" checked={product.isAvailable} onChange={() => void toggle()} />
            <label className="form-check-label" htmlFor="avail">{product.isAvailable ? 'Dijual' : 'Ditandai habis'}</label>
          </div>
        </div>
        <ErrorAlert error={error} />
        <form onSubmit={submit} className="row g-2 align-items-end">
          <div className="col-4">
            <label className="form-label small mb-1" htmlFor="chg">Perubahan</label>
            <input id="chg" type="number" className="form-control" placeholder="+10 / -2" value={form.change} onChange={(e) => setForm({ ...form, change: e.target.value })} required />
          </div>
          <div className="col-4">
            <label className="form-label small mb-1" htmlFor="rsn">Alasan</label>
            <select id="rsn" className="form-select" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} required>
              <option value="RESTOCK">Restock</option>
              <option value="ADJUSTMENT">Penyesuaian</option>
            </select>
          </div>
          <div className="col-4">
            <button className="btn btn-primary w-100">Simpan</button>
          </div>
          <div className="col-12">
            <input className="form-control form-control-sm" placeholder="Catatan (opsional), mis. barang rusak" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={200} aria-label="Catatan" />
          </div>
        </form>

        <h3 className="section-title mt-4 mb-2">Riwayat stok</h3>
        <table className="table table-sm table-fixed small">
          <thead><tr><th style={{ width: 112 }}>Waktu</th><th>Alasan</th><th className="text-end" style={{ width: 64 }}>Ubah</th><th className="text-end" style={{ width: 64 }}>Sisa</th></tr></thead>
          <tbody>
            {moves.data?.data.map((m) => (
              <tr key={m.id}>
                <td>{formatDateTime(m.createdAt)}</td>
                <td>
                  {REASON_LABEL[m.reason]}
                  {m.order && <> · <Link href={`/seller/orders/${m.order.id}`}>{m.order.orderNumber}</Link></>}
                  {m.note && <div className="text-secondary">{m.note}</div>}
                </td>
                <td className={`text-end ${m.change < 0 ? 'text-danger' : 'text-success'}`}>{m.change > 0 ? `+${m.change}` : m.change}</td>
                <td className="text-end">{m.stockAfter}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {moves.data && <Pagination meta={moves.data.meta} onPage={setPage} />}
      </div>
    </div>
  );
}

function EditProduct({ id }: { id: string }) {
  const router = useRouter();
  const { data: p, error, setData, reload } = useApi<Product>(`/seller/products/${id}`);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  if (error) return <ErrorAlert error={error} />;
  if (!p) return <div className="empty">Memuat…</div>;

  const remove = async () => {
    if (!confirm(`Hapus "${p.name}"? Produk hilang dari katalog, riwayat pesanan tetap tersimpan.`)) return;
    try {
      await api(`/seller/products/${id}`, json('DELETE'));
      await router.push('/seller/products');
    } catch (e) {
      setFormError((e as Error).message);
    }
  };

  return (
    <>
      <Link href="/seller/products" className="back-link"><ArrowLeft size={16} strokeWidth={1.5} aria-hidden />Produk</Link>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 my-3">
        <div>
          <h1 className="page-title mb-0">{p.name}</h1>
          <small className="text-secondary">SKU {p.sku} · {p.soldCount} terjual</small>
        </div>
        <div className="d-flex gap-2">
          <Link href={`/products/${p.id}`} className="btn btn-sm btn-outline-secondary">Lihat di katalog</Link>
          <button className="btn btn-sm btn-outline-danger" onClick={() => void remove()}>Hapus produk</button>
        </div>
      </div>
      {router.query.created && <div className="alert alert-success">Produk dibuat. Tambahkan gambar di bawah.</div>}
      <div className="row g-4">
        <div className="col-lg-7 d-grid gap-4 align-content-start">
          <div className="card">
            <div className="card-header fw-semibold">Gambar</div>
            <div className="card-body">
              <ImageManager productId={p.id} images={p.images} onChange={() => void reload()} />
            </div>
          </div>
          <div className="card">
            <div className="card-header fw-semibold">Detail produk</div>
            <div className="card-body">
              <ErrorAlert error={formError} />
              {saved && <div className="alert alert-success py-2">Perubahan disimpan.</div>}
              <ProductForm
                key={p.updatedAt}
                initial={p}
                submitLabel="Simpan perubahan"
                onSubmit={async (v) => {
                  setFormError(null);
                  setSaved(false);
                  try {
                    setData(await api<Product>(`/seller/products/${id}`, json('PATCH', v)));
                    setSaved(true);
                  } catch (e) {
                    setFormError((e as Error).message);
                  }
                }}
              />
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <StockPanel product={p} onChange={(u) => setData({ ...p, ...u })} />
        </div>
      </div>
    </>
  );
}

export default function EditProductPage() {
  const { query } = useRouter();
  return <RequireAuth role="SELLER">{typeof query.id === 'string' && <EditProduct id={query.id} />}</RequireAuth>;
}
