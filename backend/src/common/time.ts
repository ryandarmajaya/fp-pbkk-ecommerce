// Semua laporan memakai zona waktu WIB.
export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

export type Granularity = 'day' | 'week' | 'month';

// Tanggal WIB sebagai YYYY-MM-DD.
export function wibDateKey(date: Date): string {
  return new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

// Pukul 00.00 WIB pada hari yang sama.
export function startOfWibDay(date: Date): Date {
  const shifted = date.getTime() + WIB_OFFSET_MS;
  return new Date(shifted - (shifted % DAY_MS) - WIB_OFFSET_MS);
}

// Awal hari, minggu (Senin), atau bulan dalam WIB.
export function bucketKey(date: Date, granularity: Granularity): string {
  const local = new Date(date.getTime() + WIB_OFFSET_MS);
  if (granularity === 'week') {
    const dow = (local.getUTCDay() + 6) % 7;
    local.setUTCDate(local.getUTCDate() - dow);
  } else if (granularity === 'month') {
    local.setUTCDate(1);
  }
  return local.toISOString().slice(0, 10);
}

// Semua bucket dalam rentang, termasuk yang tanpa penjualan.
export function bucketRange(
  from: Date,
  to: Date,
  granularity: Granularity,
): string[] {
  const keys: string[] = [];
  const cursor = new Date(`${bucketKey(from, granularity)}T00:00:00Z`);
  const last = bucketKey(to, granularity);
  for (let i = 0; i < 1000; i++) {
    const key = cursor.toISOString().slice(0, 10);
    if (key > last) break;
    keys.push(key);
    if (granularity === 'day') cursor.setUTCDate(cursor.getUTCDate() + 1);
    else if (granularity === 'week') cursor.setUTCDate(cursor.getUTCDate() + 7);
    else cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return keys;
}
