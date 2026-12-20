import { formatDateTime, STATUS_LABEL } from '@/lib/format';
import type { StatusHistory } from '@/lib/types';

export default function StatusTimeline({ history }: { history: StatusHistory[] }) {
  return (
    <ol className="timeline list-unstyled mb-0">
      {history.map((h) => (
        <li key={h.id} className={h.toStatus === 'CANCELLED' ? 'cancelled' : ''}>
          <div className="fw-medium">{STATUS_LABEL[h.toStatus]}</div>
          <small className="text-secondary">
            {formatDateTime(h.createdAt)}
            {h.changedBy && ` · oleh ${h.changedBy.role === 'CUSTOMER' ? 'pembeli' : 'penjual'}`}
          </small>
          {h.note && <div className="small">{h.note}</div>}
        </li>
      ))}
    </ol>
  );
}
