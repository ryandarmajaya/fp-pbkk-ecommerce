import Link from 'next/link';
import ErrorAlert from '@/components/ErrorAlert';
import OrderFilters from '@/components/OrderFilters';
import OrderStatusBadge from '@/components/OrderStatusBadge';
import Pagination from '@/components/Pagination';
import RequireAuth from '@/components/RequireAuth';
import { qs } from '@/lib/api';
import { formatDateTime, rupiah } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import { useQueryParams } from '@/lib/useQueryParams';
import type { Order, Paginated } from '@/lib/types';

function SellerOrderList() {
  const { params, update, ready } = useQueryParams();
  const { data, error } = useApi<Paginated<Order>>(
    ready
      ? `/seller/orders${qs({ status: params.status, from: params.from, to: params.to, search: params.search, page: params.page, limit: 15 })}`
      : null,
  );

  return (
    <>
      <h1 className="page-title mb-4">Pesanan masuk</h1>
      <OrderFilters params={params} update={update} withSearch />
      <ErrorAlert error={error} />
      <div className="card mb-3">
        <div className="table-responsive">
          <table className="table table-hover table-fixed mb-0" style={{ minWidth: 900 }}>
            <thead>
              <tr><th style={{ width: 220 }}>No. order</th><th style={{ width: 170 }}>Waktu</th><th>Pembeli</th><th style={{ width: 100 }}>Barang</th><th className="text-end" style={{ width: 150 }}>Total</th><th style={{ width: 200 }}>Status</th></tr>
            </thead>
            <tbody>
              {data?.data.map((o) => (
                <tr key={o.id}>
                  <td><Link href={`/seller/orders/${o.id}`} className="fw-medium">{o.orderNumber}</Link></td>
                  <td className="small">{formatDateTime(o.createdAt)}</td>
                  <td>{o.customer.name}<div className="small text-secondary">{o.shippingCity}</div></td>
                  <td className="small">{o.items.reduce((s, i) => s + i.quantity, 0)} barang</td>
                  <td className="text-end">{rupiah(o.total)}</td>
                  <td><OrderStatusBadge status={o.status} /></td>
                </tr>
              ))}
              {data?.data.length === 0 && <tr><td colSpan={6} className="text-center text-secondary py-4">Tidak ada pesanan.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {data && <Pagination meta={data.meta} onPage={(page) => update({ page }, false)} />}
    </>
  );
}

export default function SellerOrdersPage() {
  return (
    <RequireAuth role="SELLER">
      <SellerOrderList />
    </RequireAuth>
  );
}
