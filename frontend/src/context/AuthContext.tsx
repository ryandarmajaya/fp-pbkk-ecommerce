import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/router';
import { api, json, refreshSession, setAccessToken, setSessionExpiredHandler } from '@/lib/api';
import type { User } from '@/lib/types';

export interface RegisterData {
  email: string;
  name: string;
  password: string;
  role: 'CUSTOMER' | 'SELLER';
  storeName?: string;
}

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (u: User) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  // Memulihkan sesi dari cookie saat aplikasi dibuka.
  useEffect(() => {
    let active = true;
    refreshSession().then((r) => {
      if (!active) return;
      setUser(r?.user ?? null);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setAccessToken(null);
      setUser(null);
      void router.replace({ pathname: '/login', query: { expired: 1 } });
    });
  }, [router]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api<{ accessToken: string; user: User }>('/auth/login', json('POST', { email, password }));
    setAccessToken(res.accessToken);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (data: RegisterData) => {
    await api('/auth/register', json('POST', data));
  }, []);

  const logout = useCallback(async () => {
    await api('/auth/logout', json('POST')).catch(() => undefined);
    setAccessToken(null);
    setUser(null);
    await router.push('/login');
  }, [router]);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, setUser }),
    [user, loading, login, register, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam <AuthProvider>');
  return ctx;
}
