import { bucketKey, bucketRange, startOfWibDay, wibDateKey } from './time';

describe('time (WIB)', () => {
  it('wibDateKey dan startOfWibDay di sekitar tengah malam WIB', () => {
    const lateUtc = new Date('2026-03-03T17:30:00Z');
    expect(wibDateKey(lateUtc)).toBe('2026-03-04');
    expect(startOfWibDay(lateUtc).toISOString()).toBe(
      '2026-03-03T17:00:00.000Z',
    );
    expect(startOfWibDay(new Date('2026-03-03T16:59:59Z')).toISOString()).toBe(
      '2026-03-02T17:00:00.000Z',
    );
  });

  it('bucketKey: minggu mulai Senin, bulan mulai tanggal 1', () => {
    const sun = new Date('2026-03-01T05:00:00Z');
    const mon = new Date('2026-03-02T05:00:00Z');
    expect(bucketKey(sun, 'week')).toBe('2026-02-23');
    expect(bucketKey(mon, 'week')).toBe('2026-03-02');
    expect(bucketKey(mon, 'month')).toBe('2026-03-01');
    expect(bucketKey(new Date('2026-02-28T23:30:00Z'), 'month')).toBe(
      '2026-03-01',
    );
  });

  it('bucketRange mengisi semua bucket termasuk yang kosong', () => {
    const from = new Date('2026-01-30T00:00:00+07:00');
    const to = new Date('2026-02-02T00:00:00+07:00');
    expect(bucketRange(from, to, 'day')).toEqual([
      '2026-01-30',
      '2026-01-31',
      '2026-02-01',
      '2026-02-02',
    ]);
    expect(bucketRange(from, to, 'week')).toEqual(['2026-01-26', '2026-02-02']);
    expect(
      bucketRange(
        new Date('2025-11-15T00:00:00Z'),
        new Date('2026-02-10T00:00:00Z'),
        'month',
      ),
    ).toEqual(['2025-11-01', '2025-12-01', '2026-01-01', '2026-02-01']);
  });
});
