import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useState } from 'react';
import ErrorAlert from '@/components/ErrorAlert';
import OrderItems from '@/components/OrderItems';
import OrderStatusBadge from '@/components/OrderStatusBadge';
import RequireAuth from '@/components/RequireAuth';
import StatusTimeline from '@/components/StatusTimeline';
import { api, json } from '@/lib/api';
import { formatDateTime, STATUS_ACTION } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { Order, OrderStatus } from '@/lib/types';

function SellerOrderDetail({ id }: { id: string }) {
  const { data: o, error, setData } = useApi<Order>(`/seller/orders/${id}`);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const change = async (status: OrderStatus) => {
    let reason: string | undefined;
    if (status === 'CANCELLED') {
      const r = window.prompt('Alasan pembatalan (dikirim ke pembeli):');
      if (r === null) return;
      reason = r || undefined;
    }
    setBusy(true);
    setActionError(null);
    try {
      setData(await api<Order>(`/seller/orders/${id}/status`, json('PATCH', { status, reason })));
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (error) return <ErrorAlert error={error} />;
  if (!o) return <div className="empty">Memuat…</div>;

  return (
    <>
      <Link href="/seller/orders" className="back-link"><ArrowLeft size={16} strokeWidth={1.5} aria-hidden />Pesanan masuk</Link>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 my-3">
        <div>
          <h1 className="page-title mb-0">{o.orderNumber}</h1>
          <small className="text-secondary">{formatDateTime(o.createdAt)}</small>
        </div>
        <OrderStatusBadge status={o.status} />
      </div>
      <ErrorAlert error={actionError} />
      {!!o.allowedStatuses?.length && (
        <div className="card card-body mb-3 d-flex flex-row flex-wrap gap-2 align-items-center">
          <span className="me-2 small text-secondary">Langkah berikutnya:</span>
          {o.allowedStatuses.map((s) => (
            <button key={s} disabled={busy} className={`btn btn-sm ${s === 'CANCELLED' ? 'btn-outline-danger' : 'btn-primary'}`} onClick={() => void change(s)}>
              {STATUS_ACTION[s]}
            </button>
          ))}
        </div>
      )}
      <div className="row g-4">
        <div className="col-lg-8">
          <div className="card card-body">
            <OrderItems items={o.items} total={o.total} />
          </div>
        </div>
        <div className="col-lg-4 d-grid gap-3 align-content-start">
          <div className="card card-body">
            <h2 className="section-title mb-2">Pembeli</h2>
            <div>{o.customer.name}</div>
            <div className="small text-secondary">{o.customer.email}</div>
            <h2 className="section-title mt-3 mb-2">Kirim ke</h2>
            <div>{o.shippingName} · {o.shippingPhone}</div>
            <div className="small text-secondary">{o.shippingAddress}, {o.shippingCity} {o.shippingPostalCode}</div>
            {o.note && <div className="small mt-2">Catatan: {o.note}</div>}
          </div>
          <div className="card card-body">
            <h2 className="section-title mb-2">Riwayat status</h2>
            {o.cancelReason && <div className="small text-danger mb-2">Alasan batal: {o.cancelReason}</div>}
            <StatusTimeline history={o.history ?? []} />
          </div>
        </div>
      </div>
    </>
  );
}

export default function SellerOrderDetailPage() {
  const { query } = useRouter();
  return <RequireAuth role="SELLER">{typeof query.id === 'string' && <SellerOrderDetail id={query.id} />}</RequireAuth>;
}
