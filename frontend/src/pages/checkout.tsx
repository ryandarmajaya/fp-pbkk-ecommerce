import { Check } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { FormEvent } from 'react';
import ProductImage from '@/components/ProductImage';
import ErrorAlert from '@/components/ErrorAlert';
import RequireAuth from '@/components/RequireAuth';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { api, json } from '@/lib/api';
import { rupiah } from '@/lib/format';
import type { CheckoutResult } from '@/lib/types';

function CheckoutForm() {
  const { user } = useAuth();
  const { cart, reload } = useCart();
  const [form, setForm] = useState({
    shippingName: user?.name ?? '',
    shippingPhone: user?.phone ?? '',
    shippingAddress: '',
    shippingCity: '',
    shippingPostalCode: '',
    note: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CheckoutResult | null>(null);
  const field = (k: keyof typeof form) => ({
    id: k,
    value: form[k],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value }),
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<CheckoutResult>('/orders/checkout', json('POST', { ...form, note: form.note || undefined }));
      setResult(res);
      await reload();
    } catch (err) {
      setError((err as Error).message);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <div className="card mx-auto" style={{ maxWidth: 620 }}>
        <div className="card-body p-4 text-center">
          <div className="done-mark"><Check size={28} strokeWidth={2} className="check-draw" aria-hidden /></div>
          <h1 className="page-title mb-2">Pesanan berhasil dibuat</h1>
          <p>Total pembayaran <b>{rupiah(result.total)}</b>. Konfirmasi sudah dikirim ke email kamu.</p>
          <ul className="list-group text-start mb-3">
            {result.orders.map((o) => (
              <li key={o.id} className="list-group-item d-flex justify-content-between">
                <Link href={`/orders/${o.id}`}>{o.orderNumber}</Link>
                <span>{rupiah(o.total)}</span>
              </li>
            ))}
          </ul>
          <Link href="/orders" className="btn btn-primary">Lihat pesanan saya</Link>
        </div>
      </div>
    );
  }

  if (!cart) return <div className="empty">Memuat…</div>;
  if (cart.items.length === 0) {
    return <div className="empty">Keranjang kosong. <Link href="/">Belanja dulu</Link></div>;
  }

  return (
    <div className="row g-4">
      <div className="col-lg-7">
        <h1 className="page-title mb-4">Alamat pengiriman</h1>
        <ErrorAlert error={error} />
        <form onSubmit={submit} className="card card-body d-grid gap-3">
          <div className="row g-3">
            <div className="col-md-6">
              <label className="form-label" htmlFor="shippingName">Nama penerima</label>
              <input className="form-control" required maxLength={100} {...field('shippingName')} />
            </div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="shippingPhone">No. telepon</label>
              <input className="form-control" required pattern="\+?[0-9]{8,15}" placeholder="081234567890" {...field('shippingPhone')} />
            </div>
          </div>
          <div>
            <label className="form-label" htmlFor="shippingAddress">Alamat</label>
            <textarea className="form-control" rows={2} required maxLength={300} {...field('shippingAddress')} />
          </div>
          <div className="row g-3">
            <div className="col-md-8">
              <label className="form-label" htmlFor="shippingCity">Kota</label>
              <input className="form-control" required maxLength={60} {...field('shippingCity')} />
            </div>
            <div className="col-md-4">
              <label className="form-label" htmlFor="shippingPostalCode">Kode pos</label>
              <input className="form-control" required pattern="[0-9]{5}" {...field('shippingPostalCode')} />
            </div>
          </div>
          <div>
            <label className="form-label" htmlFor="note">Catatan (opsional)</label>
            <input className="form-control" maxLength={300} {...field('note')} />
          </div>
          <button className="btn btn-primary" disabled={busy || !cart.canCheckout}>
            {busy ? 'Memproses…' : `Buat pesanan · ${rupiah(cart.total)}`}
          </button>
        </form>
      </div>
      <div className="col-lg-5">
        <h2 className="section-title mb-3 mt-lg-2">Ringkasan</h2>
        <div className="card card-body">
          {cart.items.map((i) => (
            <div key={i.id} className="d-flex justify-content-between align-items-center gap-3 mb-3">
              <ProductImage url={i.product.images[0]?.url} alt={i.product.name} className="thumb" />
              <span className="flex-grow-1">
                {i.quantity} × {i.product.name}
                {i.problem && <span className="text-danger"> ({i.problem})</span>}
              </span>
              <span>{rupiah(i.subtotal)}</span>
            </div>
          ))}
          <hr />
          <div className="d-flex justify-content-between fw-bold">
            <span>Total</span>
            <span>{rupiah(cart.total)}</span>
          </div>
          <div className="small text-secondary mt-2">Tanpa ongkos kirim. <Link href="/cart">Ubah keranjang</Link></div>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <RequireAuth role="CUSTOMER">
      <CheckoutForm />
    </RequireAuth>
  );
}
