import { useState } from 'react';
import type { FormEvent } from 'react';
import ErrorAlert from '@/components/ErrorAlert';
import RequireAuth from '@/components/RequireAuth';
import { useAuth } from '@/context/AuthContext';
import { api, json } from '@/lib/api';
import { formatDate } from '@/lib/format';
import type { User } from '@/lib/types';

function ProfileForm({ user }: { user: User }) {
  const { setUser } = useAuth();
  const [form, setForm] = useState({
    name: user.name,
    phone: user.phone ?? '',
    storeName: user.storeName ?? '',
    emailNotifications: user.emailNotifications,
  });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    try {
      const updated = await api<User>(
        '/users/me',
        json('PATCH', {
          name: form.name,
          phone: form.phone || undefined,
          emailNotifications: form.emailNotifications,
          ...(user.role === 'SELLER' ? { storeName: form.storeName } : {}),
        }),
      );
      setUser(updated);
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="card mx-auto" style={{ maxWidth: 560 }}>
      <div className="card-body p-4">
        <h1 className="page-title">Profil</h1>
        <p className="text-secondary small">
          {user.email} · {user.role} · bergabung {formatDate(user.createdAt)}
        </p>
        <ErrorAlert error={error} />
        {saved && <div className="alert alert-success">Profil disimpan.</div>}
        <form onSubmit={submit} className="d-grid gap-3">
          <div>
            <label className="form-label" htmlFor="name">Nama</label>
            <input id="name" className="form-control" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          {user.role === 'SELLER' && (
            <div>
              <label className="form-label" htmlFor="store">Nama toko</label>
              <input id="store" className="form-control" value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} required />
            </div>
          )}
          <div>
            <label className="form-label" htmlFor="phone">No. telepon</label>
            <input id="phone" className="form-control" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="08123456789" />
          </div>
          <div className="form-check form-switch">
            <input id="notif" className="form-check-input" type="checkbox" checked={form.emailNotifications} onChange={(e) => setForm({ ...form, emailNotifications: e.target.checked })} />
            <label className="form-check-label" htmlFor="notif">
              {user.role === 'SELLER' ? 'Kirim email stok menipis dan laporan mingguan' : 'Terima email notifikasi'}
            </label>
          </div>
          <button className="btn btn-primary">Simpan</button>
        </form>
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const { user } = useAuth();
  return <RequireAuth>{user && <ProfileForm user={user} />}</RequireAuth>;
}
