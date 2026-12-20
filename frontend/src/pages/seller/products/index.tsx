import { Plus } from 'lucide-react';
import Link from 'next/link';
import ErrorAlert from '@/components/ErrorAlert';
import Pagination from '@/components/Pagination';
import ProductImage from '@/components/ProductImage';
import RequireAuth from '@/components/RequireAuth';
import SearchBox from '@/components/SearchBox';
import { qs } from '@/lib/api';
import { LOW_STOCK, rupiah } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import { useQueryParams } from '@/lib/useQueryParams';
import type { Paginated, Product } from '@/lib/types';

function ProductList() {
  const { params, update, ready } = useQueryParams();
  const { data, error } = useApi<Paginated<Product>>(
    ready ? `/seller/products${qs({ search: params.search, lowStock: params.lowStock, page: params.page, limit: 15 })}` : null,
  );

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1 className="page-title mb-0">Produk saya</h1>
        <Link href="/seller/products/new" className="btn btn-primary"><Plus size={16} strokeWidth={1.5} aria-hidden />Tambah produk</Link>
      </div>
      <div className="d-flex flex-wrap gap-3 align-items-center mb-3">
        <div style={{ minWidth: 280 }}>
          <SearchBox key={params.search ?? ''} initial={params.search ?? ''} label="Cari produk" placeholder="Nama atau deskripsi" onSearch={(search) => update({ search })} />
        </div>
        <div className="form-check">
          <input id="low" className="form-check-input" type="checkbox" checked={params.lowStock === 'true'} onChange={(e) => update({ lowStock: e.target.checked ? 'true' : undefined })} />
          <label className="form-check-label" htmlFor="low">Stok di bawah {LOW_STOCK}</label>
        </div>
      </div>
      <ErrorAlert error={error} />
      <div className="card mb-3">
        <div className="table-responsive">
          <table className="table table-hover table-fixed mb-0" style={{ minWidth: 800 }}>
            <thead>
              <tr><th>Produk</th><th style={{ width: 180 }}>Kategori</th><th className="text-end" style={{ width: 140 }}>Harga</th><th className="text-end" style={{ width: 100 }}>Stok</th><th className="text-end" style={{ width: 90 }}>Terjual</th><th style={{ width: 160 }}>Status</th></tr>
            </thead>
            <tbody>
              {data?.data.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/seller/products/${p.id}`} className="d-flex gap-3 align-items-center text-reset">
                      <ProductImage url={p.images[0]?.url} alt={p.name} className="thumb" />
                      <span>
                        <span className="fw-medium d-block">{p.name}</span>
                        <small className="text-secondary">{p.sku}</small>
                      </span>
                    </Link>
                  </td>
                  <td>{p.category.name}</td>
                  <td className="text-end">{rupiah(p.price)}</td>
                  <td className={`text-end ${p.stock < LOW_STOCK ? 'text-danger fw-semibold' : ''}`}>{p.stock}</td>
                  <td className="text-end">{p.soldCount}</td>
                  <td>{p.isAvailable ? 'Dijual' : <span className="text-secondary">Ditandai habis</span>}</td>
                </tr>
              ))}
              {data?.data.length === 0 && (
                <tr><td colSpan={6} className="text-center text-secondary py-4">Belum ada produk.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {data && <Pagination meta={data.meta} onPage={(page) => update({ page }, false)} />}
    </>
  );
}

export default function SellerProductsPage() {
  return (
    <RequireAuth role="SELLER">
      <ProductList />
    </RequireAuth>
  );
}
