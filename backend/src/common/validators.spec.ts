import { isCalendarDate } from './validators';

describe('isCalendarDate', () => {
  it.each(['2026-12-19', '2028-02-29', '2000-01-01', '2099-12-31'])(
    'menerima %s',
    (d) => expect(isCalendarDate(d)).toBe(true),
  );

  it.each([
    '2026-13-45',
    '2026-02-30',
    '2026-02-29',
    '1999-12-31',
    '2026-1-1',
    '2026-12-19T00:00:00Z',
    '',
    20261219,
    undefined,
  ])('menolak %s', (d) => expect(isCalendarDate(d)).toBe(false));
});
