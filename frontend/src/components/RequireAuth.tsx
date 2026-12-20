import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import type { Role } from '@/lib/types';

// Membatasi halaman untuk user yang login dan role tertentu.
export default function RequireAuth({ children, role }: { children: ReactNode; role?: Role }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      void router.replace({ pathname: '/login', query: { next: router.asPath } });
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return <div className="empty">Memuat…</div>;
  }
  if (role && user.role !== role) {
    return <div className="alert alert-warning">Halaman ini hanya untuk {role}.</div>;
  }
  return <>{children}</>;
}
