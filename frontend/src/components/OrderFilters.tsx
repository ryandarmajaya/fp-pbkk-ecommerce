import { STATUS_LABEL } from '@/lib/format';
import type { OrderStatus } from '@/lib/types';
import SearchBox from './SearchBox';

// Filter daftar order.
export default function OrderFilters({
  params,
  update,
  withSearch,
}: {
  params: Record<string, string>;
  update: (p: Record<string, string | undefined>) => void;
  withSearch?: boolean;
}) {
  return (
    <div className="row g-2 align-items-end mb-4">
      {withSearch && (
        <div className="col-md-4">
          <label className="form-label small mb-1">Cari</label>
          <SearchBox
            key={params.search ?? ''}
            initial={params.search ?? ''}
            label="Cari order"
            placeholder="Nomor order atau pembeli"
            onSearch={(search) => update({ search })}
          />
        </div>
      )}
      <div className="col-6 col-md-2">
        <label className="form-label small mb-1" htmlFor="f-from">Dari</label>
        <input id="f-from" type="date" className="form-control" value={params.from ?? ''} onChange={(e) => update({ from: e.target.value })} />
      </div>
      <div className="col-6 col-md-2">
        <label className="form-label small mb-1" htmlFor="f-to">Sampai</label>
        <input id="f-to" type="date" className="form-control" value={params.to ?? ''} onChange={(e) => update({ to: e.target.value })} />
      </div>
      <div className="col-md-auto">
        {(params.from || params.to || params.search || params.status) && (
          <button className="btn btn-link" onClick={() => update({ from: undefined, to: undefined, search: undefined, status: undefined })}>
            Reset filter
          </button>
        )}
      </div>
      <div className="col-12">
        <div className="segment mt-2" role="group" aria-label="Status pesanan">
          {[undefined, ...(Object.keys(STATUS_LABEL) as OrderStatus[])].map((s) => (
            <button
              key={s ?? 'all'}
              className={params.status === s || (!s && !params.status) ? 'active' : ''}
              onClick={() => update({ status: s })}
            >
              {s ? STATUS_LABEL[s] : 'Semua'}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
