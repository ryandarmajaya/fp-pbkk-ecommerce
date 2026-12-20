import type { OrderStatus } from '../generated/prisma/client';

export const ORDER_STATUSES = [
  'PENDING',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
] as const satisfies OrderStatus[];

export type OrderActor = 'CUSTOMER' | 'SELLER';

// Langkah status yang boleh dilakukan seller.
const SELLER_NEXT: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

// Customer hanya boleh membatalkan order PENDING.
const CUSTOMER_NEXT: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CANCELLED'],
  PROCESSING: [],
  SHIPPED: [],
  DELIVERED: [],
  CANCELLED: [],
};

export function allowedNext(
  from: OrderStatus,
  actor: OrderActor,
): OrderStatus[] {
  return (actor === 'SELLER' ? SELLER_NEXT : CUSTOMER_NEXT)[from];
}

export function canTransition(
  from: OrderStatus,
  to: OrderStatus,
  actor: OrderActor,
): boolean {
  return allowedNext(from, actor).includes(to);
}

// Kolom waktu yang diisi saat status tercapai.
export const STATUS_TIMESTAMP: Partial<
  Record<
    OrderStatus,
    'processingAt' | 'shippedAt' | 'deliveredAt' | 'cancelledAt'
  >
> = {
  PROCESSING: 'processingAt',
  SHIPPED: 'shippedAt',
  DELIVERED: 'deliveredAt',
  CANCELLED: 'cancelledAt',
};
