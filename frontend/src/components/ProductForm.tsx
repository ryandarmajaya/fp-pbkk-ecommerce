import { useState } from 'react';
import type { FormEvent } from 'react';
import { useApi } from '@/lib/useApi';
import type { Category, Product } from '@/lib/types';

export interface ProductFormValue {
  name: string;
  description: string;
  price: number;
  categoryId: string;
  stock?: number;
}

// Formulir tambah dan edit produk.
export default function ProductForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial?: Product;
  submitLabel: string;
  onSubmit: (v: ProductFormValue) => Promise<void>;
}) {
  const { data: categories } = useApi<Category[]>('/categories');
  const [form, setForm] = useState({
    name: initial?.name ?? '',
    description: initial?.description ?? '',
    price: initial ? String(initial.price) : '',
    categoryId: initial?.categoryId ?? '',
    stock: '0',
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit({
        name: form.name,
        description: form.description,
        price: Number(form.price),
        categoryId: form.categoryId,
        ...(initial ? {} : { stock: Number(form.stock) }),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="d-grid gap-3">
      <div>
        <label className="form-label" htmlFor="name">Nama produk</label>
        <input id="name" className="form-control" value={form.name} onChange={set('name')} required minLength={3} maxLength={120} />
      </div>
      <div>
        <label className="form-label" htmlFor="desc">Deskripsi</label>
        <textarea id="desc" className="form-control" rows={4} value={form.description} onChange={set('description')} required maxLength={2000} />
      </div>
      <div className="row g-3">
        <div className="col-md-4">
          <label className="form-label" htmlFor="price">Harga (Rp)</label>
          <input id="price" type="number" className="form-control" min={100} step={1} value={form.price} onChange={set('price')} required />
        </div>
        <div className="col-md-4">
          <label className="form-label" htmlFor="cat">Kategori</label>
          <select id="cat" className="form-select" value={form.categoryId} onChange={set('categoryId')} required>
            <option value="">Pilih…</option>
            {categories?.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.code})</option>
            ))}
          </select>
          <div className="form-text">Kode kategori menjadi awalan SKU.</div>
        </div>
        {!initial && (
          <div className="col-md-4">
            <label className="form-label" htmlFor="stock">Stok awal</label>
            <input id="stock" type="number" className="form-control" min={0} step={1} value={form.stock} onChange={set('stock')} required />
          </div>
        )}
      </div>
      <div>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : submitLabel}</button>
      </div>
    </form>
  );
}
