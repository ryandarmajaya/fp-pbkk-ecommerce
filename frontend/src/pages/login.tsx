import Link from 'next/link';
import { useRouter } from 'next/router';
import { useState } from 'react';
import type { FormEvent } from 'react';
import ErrorAlert from '@/components/ErrorAlert';
import { useAuth } from '@/context/AuthContext';

const HOME = { CUSTOMER: '/', SELLER: '/seller', ADMIN: '/admin' } as const;

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const user = await login(email, password);
      const next = typeof router.query.next === 'string' && router.query.next.startsWith('/') ? router.query.next : HOME[user.role];
      await router.replace(next);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="card auth-card mx-auto">
      <div className="card-body p-4">
        <h1 className="page-title mb-4">Masuk</h1>
        {router.query.expired && <div className="alert alert-warning">Sesi berakhir, silakan masuk lagi.</div>}
        {router.query.registered && <div className="alert alert-success">Akun berhasil dibuat. Silakan masuk.</div>}
        <ErrorAlert error={error} />
        <form onSubmit={submit} className="d-grid gap-3">
          <div>
            <label className="form-label" htmlFor="email">Email</label>
            <input id="email" type="email" className="form-control" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </div>
          <div>
            <label className="form-label" htmlFor="password">Password</label>
            <input id="password" type="password" className="form-control" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </div>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Memproses…' : 'Masuk'}</button>
        </form>
        <p className="mt-3 mb-0 small">
          Belum punya akun? <Link href="/register">Daftar</Link>
        </p>
      </div>
    </div>
  );
}
