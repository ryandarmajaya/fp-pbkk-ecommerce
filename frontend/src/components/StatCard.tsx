import type { ReactNode } from 'react';

export default function StatCard({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div>
      <div className="text-secondary small mb-1">{label}</div>
      <div className="figure">{value}</div>
      {hint && <div className="small text-secondary mt-1">{hint}</div>}
    </div>
  );
}
