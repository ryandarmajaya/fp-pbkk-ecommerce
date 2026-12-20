import { useRouter } from 'next/router';
import { useCallback, useMemo, useSyncExternalStore } from 'react';

// Bernilai true setelah halaman aktif di browser.
const noSubscribe = () => () => {};
const useHydrated = () => useSyncExternalStore(noSubscribe, () => true, () => false);

// Menyimpan filter di URL.
export function useQueryParams() {
  const router = useRouter();
  const hydrated = useHydrated();
  const params = useMemo(() => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(router.query)) {
      if (typeof v === 'string') out[k] = v;
    }
    return out;
  }, [router.query]);

  const update = useCallback(
    (patch: Record<string, string | number | undefined>, resetPage = true) => {
      const next: Record<string, string> = { ...params };
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined || v === '') delete next[k];
        else next[k] = String(v);
      }
      if (resetPage && !('page' in patch)) delete next.page;
      void router.push({ pathname: router.pathname, query: { ...routeParams(router.query, router.pathname), ...next } }, undefined, {
        shallow: true,
      });
    },
    [params, router],
  );

  return { params, update, ready: hydrated && router.isReady };
}

// Mempertahankan parameter dinamis seperti [id].
function routeParams(query: Record<string, unknown>, pathname: string) {
  const out: Record<string, string> = {};
  for (const m of pathname.matchAll(/\[(\w+)\]/g)) {
    const v = query[m[1]];
    if (typeof v === 'string') out[m[1]] = v;
  }
  return out;
}
