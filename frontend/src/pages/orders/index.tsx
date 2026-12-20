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

function OrderList() {
  const { params, update, ready } = useQueryParams();
  const { data, error } = useApi<Paginated<Order>>(
    ready ? `/orders${qs({ status: params.status, from: params.from, to: params.to, page: params.page, limit: 10 })}` : null,
  );

  return (
    <>
      <h1 className="page-title mb-4">Pesanan saya</h1>
      <OrderFilters params={params} update={update} />
      <ErrorAlert error={error} />
      {data?.data.length === 0 && <div className="empty">Belum ada pesanan.</div>}
      <div className="d-grid gap-3 mb-3">
        {data?.data.map((o) => (
          <Link key={o.id} href={`/orders/${o.id}`} className="card card-body order-card">
            <div className="d-flex flex-wrap justify-content-between gap-2 mb-2">
              <div>
                <span className="fw-medium">{o.seller.storeName}</span>
                <span className="text-secondary small ms-2">{o.orderNumber} · {formatDateTime(o.createdAt)}</span>
              </div>
              <OrderStatusBadge status={o.status} />
            </div>
            <div className="small text-secondary">
              {o.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ')}
            </div>
            <div className="fw-semibold mt-2">{rupiah(o.total)}</div>
          </Link>
        ))}
      </div>
      {data && <Pagination meta={data.meta} onPage={(page) => update({ page }, false)} />}
    </>
  );
}

export default function OrdersPage() {
  return (
    <RequireAuth role="CUSTOMER">
      <OrderList />
    </RequireAuth>
  );
}
