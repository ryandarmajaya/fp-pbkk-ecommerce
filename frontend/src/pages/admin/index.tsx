import { useState } from 'react';
import ErrorAlert from '@/components/ErrorAlert';
import Pagination from '@/components/Pagination';
import RequireAuth from '@/components/RequireAuth';
import SearchBox from '@/components/SearchBox';
import { useAuth } from '@/context/AuthContext';
import { api, json, qs } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import { useQueryParams } from '@/lib/useQueryParams';
import type { AdminUser, Paginated, Role } from '@/lib/types';

const ROLES: Role[] = ['CUSTOMER', 'SELLER', 'ADMIN'];

function UserAdmin() {
  const { user: me } = useAuth();
  const { params, update, ready } = useQueryParams();
  const { data, error, reload } = useApi<Paginated<AdminUser>>(
    ready ? `/admin/users${qs({ search: params.search, role: params.role, page: params.page, limit: 15 })}` : null,
  );
  const [actionError, setActionError] = useState<string | null>(null);

  const act = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await fn();
      await reload();
    } catch (e) {
      setActionError((e as Error).message);
    }
  };

  return (
    <>
      <h1 className="page-title mb-4">Kelola user</h1>
      <div className="d-flex flex-wrap gap-2 mb-3">
        <div style={{ minWidth: 300 }}>
          <SearchBox key={params.search ?? ''} initial={params.search ?? ''} label="Cari user" placeholder="Nama, email, atau toko" onSearch={(search) => update({ search })} />
        </div>
        <select className="form-select w-auto" value={params.role ?? ''} onChange={(e) => update({ role: e.target.value })} aria-label="Filter role">
          <option value="">Semua role</option>
          {ROLES.map((r) => <option key={r}>{r}</option>)}
        </select>
      </div>
      <ErrorAlert error={error ?? actionError} onClose={() => setActionError(null)} />
      <div className="card mb-3">
        <div className="table-responsive">
          <table className="table table-fixed mb-0" style={{ minWidth: 960 }}>
            <thead>
              <tr><th>User</th><th style={{ width: 210 }}>Toko</th><th className="text-end" style={{ width: 80 }}>Produk</th><th className="text-end" style={{ width: 150 }}>Order (beli / jual)</th><th style={{ width: 130 }}>Bergabung</th><th style={{ width: 160 }}>Role</th><th style={{ width: 110 }} /></tr>
            </thead>
            <tbody>
              {data?.data.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}<div className="small text-secondary">{u.email}</div></td>
                  <td>{u.storeName ?? '—'}</td>
                  <td className="text-end">{u._count.products}</td>
                  <td className="text-end">{u._count.ordersPlaced} / {u._count.ordersReceived}</td>
                  <td className="small">{formatDate(u.createdAt)}</td>
                  <td>
                    <select
                      className="form-select form-select-sm"
                      value={u.role}
                      disabled={u.id === me?.id}
                      aria-label={`Role ${u.name}`}
                      onChange={(e) => void act(() => api(`/admin/users/${u.id}/role`, json('PATCH', { role: e.target.value })))}
                    >
                      {ROLES.map((r) => <option key={r}>{r}</option>)}
                    </select>
                  </td>
                  <td>
                    {u.id !== me?.id && (
                      <button className="btn btn-sm btn-outline-danger" onClick={() => confirm(`Hapus ${u.email}?`) && void act(() => api(`/admin/users/${u.id}`, json('DELETE')))}>
                        Hapus
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="small text-secondary">User yang punya pesanan tidak bisa dihapus agar catatan transaksi tetap utuh.</p>
      {data && <Pagination meta={data.meta} onPage={(page) => update({ page }, false)} />}
    </>
  );
}

export default function AdminUsersPage() {
  return (
    <RequireAuth role="ADMIN">
      <UserAdmin />
    </RequireAuth>
  );
}
