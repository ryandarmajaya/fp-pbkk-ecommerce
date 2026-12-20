import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Paginated } from '@/lib/types';

// Jumlah slot tetap supaya tombol tidak bergeser.
export function pageSlots(page: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, null, total];
  if (page >= total - 3) return [1, null, total - 4, total - 3, total - 2, total - 1, total];
  return [1, null, page - 1, page, page + 1, null, total];
}

export default function Pagination({
  meta,
  onPage,
}: {
  meta: Paginated<unknown>['meta'];
  onPage: (page: number) => void;
}) {
  if (meta.totalPages <= 1) return null;
  return (
    <nav aria-label="Halaman" className="d-flex justify-content-between align-items-center flex-wrap gap-2">
      <small className="text-secondary">
        Halaman {meta.page} dari {meta.totalPages}
      </small>
      <ul className="pagination mb-0">
        <li className={`page-item ${meta.page <= 1 ? 'disabled' : ''}`}>
          <button className="page-link" aria-label="Sebelumnya" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}><ChevronLeft size={16} strokeWidth={1.5} /></button>
        </li>
        {pageSlots(meta.page, meta.totalPages).map((p, i) => (
          <li key={p ?? `gap-${i}`} className={`page-item ${p === meta.page ? 'active' : ''} ${p === null ? 'disabled' : ''}`}>
            {p === null ? (
              <span className="page-link">…</span>
            ) : (
              <button className="page-link" aria-current={p === meta.page ? 'page' : undefined} onClick={() => onPage(p)}>{p}</button>
            )}
          </li>
        ))}
        <li className={`page-item ${meta.page >= meta.totalPages ? 'disabled' : ''}`}>
          <button className="page-link" aria-label="Berikutnya" disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}><ChevronRight size={16} strokeWidth={1.5} /></button>
        </li>
      </ul>
    </nav>
  );
}
