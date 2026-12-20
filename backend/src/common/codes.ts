import { randomInt } from 'node:crypto';
import { wibDateKey } from './time';

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// Kode acak huruf besar dan angka.
export function randomCode(length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

// Contoh: ELC-7K2Q9M
export const generateSku = (categoryCode: string) =>
  `${categoryCode.toUpperCase()}-${randomCode(6)}`;

// Contoh: ORD-20261218-4F7K2Q
export const generateOrderNumber = (now = new Date()) =>
  `ORD-${wibDateKey(now).replace(/-/g, '')}-${randomCode(6)}`;
