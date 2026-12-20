import { rupiah } from '@/lib/format';

// Label harga berbentuk tag kertas.
export default function PriceTag({ value, large }: { value: number; large?: boolean }) {
  return <span className={`price-tag ${large ? 'lg' : ''}`}>{rupiah(value)}</span>;
}
