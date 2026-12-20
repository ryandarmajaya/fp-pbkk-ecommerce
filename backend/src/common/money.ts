export const rupiah = (value: number) =>
  'Rp' + value.toLocaleString('id-ID', { maximumFractionDigits: 0 });
