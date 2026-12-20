import ErrorAlert from '@/components/ErrorAlert';
import Pagination from '@/components/Pagination';
import ProductCard from '@/components/ProductCard';
import SearchBox from '@/components/SearchBox';
import { qs } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useQueryParams } from '@/lib/useQueryParams';
import type { Category, Paginated, Product } from '@/lib/types';
import { SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';

const SORTS = [
  { value: 'newest', label: 'Terbaru' },
  { value: 'popular', label: 'Terlaris' },
  { value: 'price:asc', label: 'Harga terendah' },
  { value: 'price:desc', label: 'Harga tertinggi' },
];

function PriceFilter({ min, max, onApply }: { min?: string; max?: string; onApply: (min?: string, max?: string) => void }) {
  const [lo, setLo] = useState(min ?? '');
  const [hi, setHi] = useState(max ?? '');
  return (
    <form
      className="d-grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onApply(lo || undefined, hi || undefined);
      }}
    >
      <div className="d-flex gap-2">
      <input className="form-control form-control-sm" type="number" min={0} placeholder="Minimum" value={lo} onChange={(e) => setLo(e.target.value)} aria-label="Harga minimum" />
      <input className="form-control form-control-sm" type="number" min={0} placeholder="Maksimum" value={hi} onChange={(e) => setHi(e.target.value)} aria-label="Harga maksimum" />
      </div>
      <button className="btn btn-sm btn-outline-secondary">Terapkan harga</button>
    </form>
  );
}

export default function CatalogPage() {
  const { params, update, ready } = useQueryParams();
  const { data: categories } = useApi<Category[]>('/categories');
  const sortValue = params.sort === 'price' ? `price:${params.order ?? 'asc'}` : (params.sort ?? 'newest');
  const { data, error, loading } = useApi<Paginated<Product>>(
    ready
      ? `/products${qs({
          search: params.search,
          categoryId: params.categoryId,
          sellerId: params.sellerId,
          minPrice: params.minPrice,
          maxPrice: params.maxPrice,
          inStock: params.inStock,
          sort: params.sort,
          order: params.order,
          page: params.page,
          limit: 12,
        })}`
      : null,
  );

  const [showFilter, setShowFilter] = useState(false);
  const category = categories?.find((c) => c.id === params.categoryId);
  const title = params.search ? `Hasil untuk “${params.search}”` : (category?.name ?? 'Semua produk');
  const store = params.sellerId ? (data?.data.find((p) => p.sellerId === params.sellerId)?.seller.storeName ?? 'dipilih') : null;

  return (
    <div className="row g-4 gx-lg-5">
      <aside className="col-lg-3">
        <button className="btn btn-outline-secondary w-100 d-lg-none" aria-expanded={showFilter} onClick={() => setShowFilter(!showFilter)}>
          <SlidersHorizontal size={16} strokeWidth={1.5} aria-hidden />
          Kategori dan filter
        </button>
        <div className={`${showFilter ? 'd-grid mt-4 rise' : 'd-none'} d-lg-grid gap-4`}>
          <div>
            <h2 className="section-title mb-2">Kategori</h2>
            <div className="filter-list">
              <button className={!params.categoryId ? 'active' : ''} onClick={() => update({ categoryId: undefined })}>
                Semua kategori
              </button>
              {categories?.map((c) => (
                <button key={c.id} className={params.categoryId === c.id ? 'active' : ''} onClick={() => update({ categoryId: c.id })}>
                  {c.name}
                  <span className="num">{c._count?.products}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <h2 className="section-title mb-3">Harga</h2>
            <PriceFilter key={`${params.minPrice}-${params.maxPrice}`} min={params.minPrice} max={params.maxPrice} onApply={(minPrice, maxPrice) => update({ minPrice, maxPrice })} />
          </div>
          <div className="form-check mb-0">
            <input id="instock" className="form-check-input" type="checkbox" checked={params.inStock === 'true'} onChange={(e) => update({ inStock: e.target.checked ? 'true' : undefined })} />
            <label className="form-check-label" htmlFor="instock">Hanya yang tersedia</label>
          </div>
        </div>
      </aside>

      <section className="col-lg-9">
        <div className="d-flex flex-wrap align-items-baseline gap-2 mb-3">
          <h1 className="page-title">{title}</h1>
          {data && <span className="text-secondary">{data.meta.total} produk</span>}
        </div>
        <div className="d-flex flex-wrap gap-2 mb-4">
          <div className="flex-fill" style={{ flexBasis: 0, minWidth: 0 }}>
            <SearchBox key={params.search ?? ''} initial={params.search ?? ''} label="Cari produk" placeholder="Cari produk" onSearch={(search) => update({ search })} />
          </div>
          <select
            className="form-select w-auto"
            aria-label="Urutkan"
            value={sortValue}
            onChange={(e) => {
              const [sort, order] = e.target.value.split(':');
              update({ sort: sort === 'newest' ? undefined : sort, order });
            }}
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
        {store && (
          <button className="btn btn-sm btn-outline-secondary mb-4" onClick={() => update({ sellerId: undefined })}>
            Toko: {store}
            <X size={16} strokeWidth={1.5} aria-label="Hapus filter toko" />
          </button>
        )}

        <ErrorAlert error={error} />
        {data && (
          <>
            {data.data.length === 0 ? (
              <div className="empty">Tidak ada produk yang cocok dengan filter</div>
            ) : (
              <div className={`row row-cols-2 row-cols-md-3 row-cols-xl-4 gx-3 gx-md-4 gy-4 gy-md-5 mb-5 product-grid ${loading ? 'opacity-50' : ''}`}>
                {data.data.map((p) => (
                  <div className="col" key={p.id}>
                    <ProductCard product={p} />
                  </div>
                ))}
              </div>
            )}
            <Pagination meta={data.meta} onPage={(page) => update({ page })} />
          </>
        )}
        {!data && loading && (
          <div className="row row-cols-2 row-cols-md-3 row-cols-xl-4 gx-3 gx-md-4 gy-4 gy-md-5" role="status" aria-label="Memuat produk">
            {Array.from({ length: 8 }, (_, i) => (
              <div className="col" key={i}>
                <div className="skeleton" style={{ aspectRatio: '1 / 1', borderRadius: 12 }} />
                <div className="skeleton mt-3" style={{ height: 16, width: '80%' }} />
                <div className="skeleton mt-2" style={{ height: 12, width: '50%' }} />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
