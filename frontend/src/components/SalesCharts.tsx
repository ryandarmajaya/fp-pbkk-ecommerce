import { memo, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { rupiah, rupiahShort } from '@/lib/format';
import { useCountUp } from '@/lib/useCountUp';
import type { Granularity, SalesReport } from '@/lib/types';

const INK = 'var(--brand)';
const AXIS = { fontSize: 12, fill: 'var(--ink-3)' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function bucketLabel(bucket: string, g: Granularity) {
  const [y, m, d] = bucket.split('-').map(Number);
  if (g === 'month') return `${MONTHS[m - 1]} ${String(y).slice(2)}`;
  return `${d} ${MONTHS[m - 1]}`;
}

const METRICS = {
  revenue: { label: 'Pendapatan', value: rupiah, tick: rupiahShort },
  orders: { label: 'Pesanan', value: (n: number) => `${n} pesanan`, tick: String },
};

type Metric = keyof typeof METRICS;

// Angka yang bergerak saat nilainya berubah.
function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  return <>{format(useCountUp(value))}</>;
}

// Digambar ulang hanya kalau data atau metriknya berganti.
const SalesBars = memo(function SalesBars({ report, metric }: { report: SalesReport; metric: Metric }) {
  const m = METRICS[metric];
  const data = useMemo(
    () =>
      report.points.map((p) => ({
        ...p,
        label: (report.granularity === 'week' ? 'Minggu ' : '') + bucketLabel(p.bucket, report.granularity),
      })),
    [report],
  );
  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: 'var(--line-2)' }} minTickGap={24} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={m.tick} width={56} allowDecimals={false} />
          <Tooltip
            cursor={false}
            formatter={(v) => [m.value(Number(v)), m.label]}
            labelStyle={{ fontWeight: 600 }}
            itemStyle={{ color: 'var(--ink)' }}
            contentStyle={{ borderRadius: 8, borderColor: 'var(--line-2)', background: 'var(--surface)', fontSize: 13 }}
          />
          <Bar key={`${metric}-${report.granularity}-${report.points[0]?.bucket}`} dataKey={metric} fill={INK} radius={[4, 4, 0, 0]} maxBarSize={32} activeBar={{ fill: 'var(--accent-ink)' }} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
});

// Grafik penjualan dengan pilihan pendapatan atau pesanan.
export default function SalesCharts({ report }: { report: SalesReport }) {
  const [metric, setMetric] = useState<Metric>('revenue');
  const m = METRICS[metric];
  return (
    <div className="card card-body h-100">
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-4">
        <div>
          <div className="small text-secondary">{m.label} pada rentang ini</div>
          <div className="figure"><CountUp value={metric === 'revenue' ? report.totalRevenue : report.totalOrders} format={m.value} /></div>
        </div>
        <div className="segment" role="group" aria-label="Metrik grafik">
          {(Object.keys(METRICS) as Metric[]).map((k) => (
            <button key={k} className={k === metric ? 'active' : ''} aria-pressed={k === metric} onClick={() => setMetric(k)}>
              {METRICS[k].label}
            </button>
          ))}
        </div>
      </div>
      <SalesBars report={report} metric={metric} />
      <p className="small text-secondary mt-3 mb-0">Pesanan dibatalkan tidak dihitung. Waktu dalam WIB.</p>
    </div>
  );
}
