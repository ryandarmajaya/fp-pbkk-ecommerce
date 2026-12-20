import Link from 'next/link';
import { useRouter } from 'next/router';
import { useState } from 'react';
import type { FormEvent } from 'react';
import ErrorAlert from '@/components/ErrorAlert';
import { useAuth } from '@/context/AuthContext';

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ email: '', name: '', password: '', role: 'CUSTOMER' as 'CUSTOMER' | 'SELLER', storeName: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await register({
        email: form.email,
        name: form.name,
        password: form.password,
        role: form.role,
        storeName: form.role === 'SELLER' ? form.storeName : undefined,
      });
      await router.push({ pathname: '/login', query: { registered: 1 } });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="card auth-card mx-auto">
      <div className="card-body p-4">
        <h1 className="page-title mb-4">Daftar</h1>
        <ErrorAlert error={error} />
        <form onSubmit={submit} className="d-grid gap-3">
          <div className="segment" role="group" aria-label="Jenis akun">
            {(['CUSTOMER', 'SELLER'] as const).map((r) => (
              <button key={r} type="button" className={`flex-fill ${form.role === r ? 'active' : ''}`} aria-pressed={form.role === r} onClick={() => setForm({ ...form, role: r })}>
                {r === 'CUSTOMER' ? 'Saya pembeli' : 'Saya penjual'}
              </button>
            ))}
          </div>
          <div>
            <label className="form-label" htmlFor="name">Nama</label>
            <input id="name" className="form-control" value={form.name} onChange={set('name')} required maxLength={100} />
          </div>
          {form.role === 'SELLER' && (
            <div>
              <label className="form-label" htmlFor="store">Nama toko</label>
              <input id="store" className="form-control" value={form.storeName} onChange={set('storeName')} required maxLength={80} />
            </div>
          )}
          <div>
            <label className="form-label" htmlFor="email">Email</label>
            <input id="email" type="email" className="form-control" value={form.email} onChange={set('email')} required autoComplete="email" />
          </div>
          <div>
            <label className="form-label" htmlFor="password">Password</label>
            <input id="password" type="password" className="form-control" value={form.password} onChange={set('password')} required minLength={8} maxLength={72} autoComplete="new-password" />
            <div className="form-text">Minimal 8 karakter, berisi huruf besar, huruf kecil, dan angka.</div>
          </div>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Memproses…' : 'Buat akun'}</button>
        </form>
        <p className="mt-3 mb-0 small">
          Sudah punya akun? <Link href="/login">Masuk</Link>
        </p>
      </div>
    </div>
  );
}
