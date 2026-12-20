import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useState } from 'react';
import ErrorAlert from '@/components/ErrorAlert';
import ProductForm from '@/components/ProductForm';
import RequireAuth from '@/components/RequireAuth';
import { api, json } from '@/lib/api';
import type { Product } from '@/lib/types';

export default function NewProductPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <RequireAuth role="SELLER">
      <Link href="/seller/products" className="back-link"><ArrowLeft size={16} strokeWidth={1.5} aria-hidden />Produk</Link>
      <h1 className="h4 my-3">Tambah produk</h1>
      <ErrorAlert error={error} />
      <div className="card card-body">
        <ProductForm
          submitLabel="Simpan & lanjut tambah gambar"
          onSubmit={async (v) => {
            setError(null);
            try {
              const p = await api<Product>('/seller/products', json('POST', v));
              await router.push(`/seller/products/${p.id}?created=1`);
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        />
      </div>
    </RequireAuth>
  );
}
