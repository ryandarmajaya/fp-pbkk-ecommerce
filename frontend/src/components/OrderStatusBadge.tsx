import type { CSSProperties } from 'react';
import { STATUS_COLOR, STATUS_LABEL } from '@/lib/format';
import type { OrderStatus } from '@/lib/types';

export default function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className="status" style={{ '--dot': STATUS_COLOR[status] } as CSSProperties}>
      <i aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}
