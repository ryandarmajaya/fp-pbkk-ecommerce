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
import { formatDateTime } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { Order } from '@/lib/types';

function OrderDetail({ id }: { id: string }) {
  const { data: o, error, setData } = useApi<Order>(`/orders/${id}`);
  const [actionError, setActionError] = useState<string | null>(null);

  const cancel = async () => {
    const reason = window.prompt('Alasan pembatalan (opsional):');
    if (reason === null) return;
    setActionError(null);
    try {
      setData(await api<Order>(`/orders/${id}/cancel`, json('POST', { reason: reason || undefined })));
    } catch (e) {
      setActionError((e as Error).message);
    }
  };

  if (error) return <ErrorAlert error={error} />;
  if (!o) return <div className="empty">Memuat…</div>;

  return (
    <>
      <Link href="/orders" className="back-link"><ArrowLeft size={16} strokeWidth={1.5} aria-hidden />Pesanan saya</Link>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 my-3">
        <div>
          <h1 className="page-title mb-0">{o.orderNumber}</h1>
          <small className="text-secondary">{formatDateTime(o.createdAt)} · {o.seller.storeName}</small>
        </div>
        <div className="d-flex align-items-center gap-2">
          <OrderStatusBadge status={o.status} />
          {o.allowedStatuses?.includes('CANCELLED') && (
            <button className="btn btn-sm btn-outline-danger" onClick={() => void cancel()}>Batalkan pesanan</button>
          )}
        </div>
      </div>
      <ErrorAlert error={actionError} />
      <div className="row g-4">
        <div className="col-lg-8">
          <div className="card card-body">
            <OrderItems items={o.items} total={o.total} />
          </div>
        </div>
        <div className="col-lg-4 d-grid gap-3 align-content-start">
          <div className="card card-body">
            <h2 className="section-title mb-2">Dikirim ke</h2>
            <div>{o.shippingName} · {o.shippingPhone}</div>
            <div className="small text-secondary">
              {o.shippingAddress}, {o.shippingCity} {o.shippingPostalCode}
            </div>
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

export default function OrderDetailPage() {
  const { query } = useRouter();
  return <RequireAuth role="CUSTOMER">{typeof query.id === 'string' && <OrderDetail id={query.id} />}</RequireAuth>;
}
