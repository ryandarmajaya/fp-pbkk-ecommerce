import Link from 'next/link';
import { useState } from 'react';
import ErrorAlert from '@/components/ErrorAlert';
import OrderStatusBadge from '@/components/OrderStatusBadge';
import RequireAuth from '@/components/RequireAuth';
import SalesCharts from '@/components/SalesCharts';
import StatCard from '@/components/StatCard';
import { qs } from '@/lib/api';
import { daysAgoWib, rupiah, STATUS_COLOR, todayWib } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import type { DashboardSummary, Granularity, OrderStatus, SalesReport, TopProduct } from '@/lib/types';

const RANGES: { label: string; granularity: Granularity; days: number }[] = [
  { label: '7 hari', granularity: 'day', days: 6 },
  { label: '30 hari', granularity: 'day', days: 29 },
  { label: '12 minggu', granularity: 'week', days: 83 },
  { label: '12 bulan', granularity: 'month', days: 364 },
];

function Dashboard() {
  const [range, setRange] = useState(1);
  const r = RANGES[range];
  const summary = useApi<DashboardSummary>('/seller/dashboard/summary');
  const sales = useApi<SalesReport>(`/seller/dashboard/sales${qs({ granularity: r.granularity, from: daysAgoWib(r.days), to: todayWib() })}`);
  const top = useApi<TopProduct[]>(`/seller/dashboard/top-products${qs({ limit: 5, days: r.days + 1 })}`);
  const status = useApi<{ status: OrderStatus; count: number }[]>('/seller/dashboard/status-breakdown');
  const low = useApi<{ id: string; name: string; sku: string; stock: number; isAvailable: boolean }[]>('/seller/dashboard/low-stock');
  const s = summary.data;
  const maxStatus = Math.max(1, ...(status.data ?? []).map((x) => x.count));

  const maxTop = Math.max(1, ...(top.data ?? []).map((x) => x.quantity));

  return (
    <>
      <h1 className="page-title mb-4">Dashboard penjualan</h1>
      <ErrorAlert error={summary.error ?? sales.error} />
      {s && (
        <div className="card mb-5">
          <div className="stat-strip">
            <StatCard label="Hari ini" value={rupiah(s.today.revenue)} hint={`${s.today.orders} pesanan`} />
            <StatCard label="7 hari terakhir" value={rupiah(s.last7Days.revenue)} hint={`${s.last7Days.orders} pesanan`} />
            <StatCard label="30 hari terakhir" value={rupiah(s.last30Days.revenue)} hint={`${s.last30Days.orders} pesanan`} />
          </div>
        </div>
      )}

      <section aria-labelledby="tren" className="mb-5">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
          <h2 id="tren" className="section-title fs-5">Tren penjualan</h2>
          <div className="segment" role="group" aria-label="Rentang waktu">
            {RANGES.map((x, i) => (
              <button key={x.label} className={i === range ? 'active' : ''} aria-pressed={i === range} onClick={() => setRange(i)}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
        <div className="row g-4">
          <div className="col-lg-8">{sales.data && <SalesCharts report={sales.data} />}</div>
          <div className="col-lg-4">
            <div className="card card-body h-100">
              <h3 className="section-title mb-4">Produk terlaris</h3>
              <div className="rank">
                {top.data?.map((p) => (
                  <div key={p.productId}>
                    <Link href={`/seller/products/${p.productId}`} className="fw-medium">{p.name}</Link>
                    <div className="d-flex justify-content-between small text-secondary mt-1">
                      <span>{p.quantity} terjual</span>
                      <span>{rupiah(p.revenue)}</span>
                    </div>
                    <div className="bar"><div style={{ width: `${(p.quantity / maxTop) * 100}%` }} /></div>
                  </div>
                ))}
                {top.data?.length === 0 && <div className="text-secondary">Belum ada penjualan di rentang ini</div>}
              </div>
            </div>
          </div>
        </div>
      </section>

      <h2 className="section-title fs-5 mb-3">Kondisi saat ini</h2>
      {s && (
        <div className="card mb-4">
          <div className="stat-strip compact">
            <Link href="/seller/orders"><b>{s.ordersNeedingAction}</b> perlu diproses</Link>
            <Link href="/seller/products?lowStock=true" className={s.lowStockProducts ? 'warn' : ''}><b>{s.lowStockProducts}</b> stok menipis</Link>
            <Link href="/seller/products"><b>{s.activeProducts}</b> produk aktif</Link>
          </div>
        </div>
      )}
      <div className="row g-4">
        <div className="col-lg-6">
          <div className="card card-body h-100">
            <h3 className="section-title mb-4">Status pesanan</h3>
            <div className="rank">
              {status.data?.map((x) => (
                <Link key={x.status} href={`/seller/orders?status=${x.status}`}>
                  <div className="d-flex justify-content-between">
                    <OrderStatusBadge status={x.status} />
                    <span>{x.count}</span>
                  </div>
                  <div className="bar"><div style={{ width: `${(x.count / maxStatus) * 100}%`, background: STATUS_COLOR[x.status] }} /></div>
                </Link>
              ))}
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-body pb-2 d-flex justify-content-between flex-grow-0">
              <h3 className="section-title">Stok menipis</h3>
              <Link href="/seller/products?lowStock=true" className="small">Kelola</Link>
            </div>
            <ul className="list-group list-group-flush" style={{ maxHeight: 280, overflowY: 'auto' }}>
              {low.data?.map((p) => (
                <li key={p.id} className="list-group-item d-flex justify-content-between gap-3">
                  <Link href={`/seller/products/${p.id}`} className="text-reset">{p.name}</Link>
                  <span className={`text-nowrap ${p.stock === 0 ? 'text-danger fw-medium' : 'text-secondary'}`}>{p.stock === 0 ? 'Habis' : `${p.stock} unit`}</span>
                </li>
              ))}
              {low.data?.length === 0 && <li className="list-group-item text-secondary">Semua stok aman</li>}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}

export default function SellerDashboardPage() {
  return (
    <RequireAuth role="SELLER">
      <Dashboard />
    </RequireAuth>
  );
}
