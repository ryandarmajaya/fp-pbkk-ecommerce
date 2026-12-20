import { useState } from 'react';
import RequireAuth from '@/components/RequireAuth';
import { api, json } from '@/lib/api';

const JOBS = [
  {
    path: '/admin/jobs/weekly-report',
    title: 'Laporan penjualan mingguan',
    schedule: 'Otomatis setiap Senin 08.00 WIB',
    desc: 'Mengirim ringkasan 7 hari terakhir (pendapatan, jumlah pesanan, produk terlaris, stok menipis) ke setiap seller yang mengaktifkan notifikasi email.',
    result: (r: Record<string, number>) => `Terkirim ke ${r.sellers} seller.`,
  },
  {
    path: '/admin/jobs/low-stock',
    title: 'Pemeriksaan stok menipis',
    schedule: 'Otomatis setiap hari 07.00 WIB, juga langsung setelah stok berubah',
    desc: 'Memberi tahu seller tentang produk yang stoknya di bawah 10 unit. Produk yang sudah diberitahu tidak dikirim ulang sampai stoknya naik lagi.',
    result: (r: Record<string, number>) => `${r.products} produk baru dilaporkan.`,
  },
];

function Jobs() {
  const [msg, setMsg] = useState<Record<string, { ok: boolean; text: string }>>({});
  const run = async (job: (typeof JOBS)[number]) => {
    try {
      const r = await api<Record<string, number>>(job.path, json('POST'));
      setMsg({ ...msg, [job.path]: { ok: true, text: job.result(r) } });
    } catch (e) {
      setMsg({ ...msg, [job.path]: { ok: false, text: (e as Error).message } });
    }
  };
  return (
    <div style={{ maxWidth: 760 }}>
      <h1 className="page-title mb-1">Job email</h1>
      <p className="text-secondary">Job berjalan otomatis lewat cron. Tombol di bawah menjalankannya sekarang (untuk demo). Email bisa dilihat di Mailpit: http://localhost:8025</p>
      <div className="d-grid gap-3">
        {JOBS.map((j) => (
          <div className="card card-body" key={j.path}>
            <div className="d-flex justify-content-between align-items-start gap-3">
              <div>
                <h2 className="section-title mb-1">{j.title}</h2>
                <div className="small text-secondary mb-2">{j.schedule}</div>
                <p className="small mb-0">{j.desc}</p>
              </div>
              <button className="btn btn-primary text-nowrap" onClick={() => void run(j)}>Jalankan sekarang</button>
            </div>
            {msg[j.path] && <div className={`small mt-2 ${msg[j.path].ok ? 'text-success' : 'text-danger'}`}>{msg[j.path].text}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AdminJobsPage() {
  return (
    <RequireAuth role="ADMIN">
      <Jobs />
    </RequireAuth>
  );
}
