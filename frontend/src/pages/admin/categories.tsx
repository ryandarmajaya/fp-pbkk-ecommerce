import { useState } from 'react';
import type { FormEvent } from 'react';
import ErrorAlert from '@/components/ErrorAlert';
import RequireAuth from '@/components/RequireAuth';
import { api, json } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import type { Category } from '@/lib/types';

function CategoryRow({ c, onDone, onError }: { c: Category; onDone: () => void; onError: (m: string) => void }) {
  const [name, setName] = useState(c.name);
  const save = async () => {
    try {
      await api(`/categories/${c.id}`, json('PATCH', { name }));
      onDone();
    } catch (e) {
      onError((e as Error).message);
    }
  };
  const remove = async () => {
    if (!confirm(`Hapus kategori ${c.name}?`)) return;
    try {
      await api(`/categories/${c.id}`, json('DELETE'));
      onDone();
    } catch (e) {
      onError((e as Error).message);
    }
  };
  return (
    <tr>
      <td><code>{c.code}</code></td>
      <td><input className="form-control form-control-sm" value={name} onChange={(e) => setName(e.target.value)} aria-label={`Nama ${c.code}`} /></td>
      <td className="text-end">{c._count?.products ?? 0}</td>
      <td className="text-end text-nowrap">
        <button className="btn btn-sm btn-outline-primary me-1" disabled={name === c.name} onClick={() => void save()}>Simpan</button>
        <button className="btn btn-sm btn-outline-danger" onClick={() => void remove()}>Hapus</button>
      </td>
    </tr>
  );
}

function CategoryAdmin() {
  const { data, reload } = useApi<Category[]>('/categories');
  const [form, setForm] = useState({ name: '', code: '' });
  const [error, setError] = useState<string | null>(null);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api('/categories', json('POST', form));
      setForm({ name: '', code: '' });
      await reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div style={{ maxWidth: 760 }}>
      <h1 className="page-title mb-4">Kategori</h1>
      <ErrorAlert error={error} onClose={() => setError(null)} />
      <form onSubmit={create} className="card card-body mb-3 row g-2 mx-0 flex-row align-items-end">
        <div className="col-md-6">
          <label className="form-label small mb-1" htmlFor="cname">Nama</label>
          <input id="cname" className="form-control" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={50} />
        </div>
        <div className="col-md-3">
          <label className="form-label small mb-1" htmlFor="ccode">Kode SKU (3 huruf)</label>
          <input id="ccode" className="form-control text-uppercase" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required pattern="[A-Za-z]{3}" maxLength={3} />
        </div>
        <div className="col-md-3"><button className="btn btn-primary w-100">Tambah</button></div>
      </form>
      <div className="card">
        <table className="table mb-0">
          <thead><tr><th>Kode</th><th>Nama</th><th className="text-end">Produk</th><th /></tr></thead>
          <tbody>
            {data?.map((c) => <CategoryRow key={`${c.id}-${c.name}`} c={c} onDone={() => void reload()} onError={setError} />)}
          </tbody>
        </table>
      </div>
      <p className="small text-secondary mt-2">Kategori yang masih dipakai produk tidak bisa dihapus.</p>
    </div>
  );
}

export default function AdminCategoriesPage() {
  return (
    <RequireAuth role="ADMIN">
      <CategoryAdmin />
    </RequireAuth>
  );
}
