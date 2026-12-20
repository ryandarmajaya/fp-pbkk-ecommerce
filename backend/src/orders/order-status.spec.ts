import { allowedNext, canTransition, ORDER_STATUSES } from './order-status';

describe('order-status (state machine)', () => {
  it('alur maju seller', () => {
    expect(canTransition('PENDING', 'PROCESSING', 'SELLER')).toBe(true);
    expect(canTransition('PROCESSING', 'SHIPPED', 'SELLER')).toBe(true);
    expect(canTransition('SHIPPED', 'DELIVERED', 'SELLER')).toBe(true);
  });

  it('tidak bisa lompat atau mundur', () => {
    expect(canTransition('PENDING', 'SHIPPED', 'SELLER')).toBe(false);
    expect(canTransition('PENDING', 'DELIVERED', 'SELLER')).toBe(false);
    expect(canTransition('SHIPPED', 'PROCESSING', 'SELLER')).toBe(false);
    expect(canTransition('SHIPPED', 'CANCELLED', 'SELLER')).toBe(false);
  });

  it('status akhir tidak punya langkah lanjutan', () => {
    for (const actor of ['SELLER', 'CUSTOMER'] as const) {
      expect(allowedNext('DELIVERED', actor)).toEqual([]);
      expect(allowedNext('CANCELLED', actor)).toEqual([]);
    }
  });

  it('customer hanya boleh membatalkan order PENDING', () => {
    expect(allowedNext('PENDING', 'CUSTOMER')).toEqual(['CANCELLED']);
    for (const s of ORDER_STATUSES.filter((s) => s !== 'PENDING')) {
      expect(canTransition(s, 'CANCELLED', 'CUSTOMER')).toBe(false);
    }
    expect(canTransition('PENDING', 'PROCESSING', 'CUSTOMER')).toBe(false);
  });
});
