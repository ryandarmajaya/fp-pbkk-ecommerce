import { generateOrderNumber, generateSku, randomCode } from './codes';

describe('codes', () => {
  it('randomCode hanya huruf besar dan angka dengan panjang tepat', () => {
    for (let i = 0; i < 50; i++) expect(randomCode(8)).toMatch(/^[0-9A-Z]{8}$/);
  });

  it('SKU memakai kode kategori', () => {
    expect(generateSku('elc')).toMatch(/^ELC-[0-9A-Z]{6}$/);
  });

  it('nomor order memakai tanggal WIB', () => {
    expect(generateOrderNumber(new Date('2026-12-18T20:00:00Z'))).toMatch(
      /^ORD-20261219-[0-9A-Z]{6}$/,
    );
    expect(generateOrderNumber(new Date('2026-12-18T10:00:00Z'))).toMatch(
      /^ORD-20261218-/,
    );
  });
});
