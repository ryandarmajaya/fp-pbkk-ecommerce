import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

interface Result<T> {
  path: string;
  data: T | null;
  error: string | null;
}

// Mengambil data dari API setiap kali path berubah.
export function useApi<T>(path: string | null) {
  const [result, setResult] = useState<Result<T> | null>(null);

  const fetchInto = useCallback(
    (p: string) =>
      api<T>(p).then(
        (data) => ({ path: p, data, error: null }),
        (e: Error) => ({ path: p, data: null, error: e.message }),
      ),
    [],
  );

  useEffect(() => {
    if (!path) return;
    let active = true;
    void fetchInto(path).then((r) => {
      if (active) setResult((prev) => ({ ...r, data: r.data ?? prev?.data ?? null }));
    });
    return () => {
      active = false;
    };
  }, [path, fetchInto]);

  const reload = useCallback(async () => {
    if (path) setResult(await fetchInto(path));
  }, [path, fetchInto]);

  const setData = useCallback((data: T) => path && setResult({ path, data, error: null }), [path]);

  return {
    data: result?.data ?? null,
    error: result?.error ?? null,
    loading: !!path && result?.path !== path,
    reload,
    setData,
  };
}
