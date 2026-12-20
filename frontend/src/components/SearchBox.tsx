import { Search } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';

// Pencarian dikirim saat Enter ditekan.
export default function SearchBox({
  initial,
  placeholder,
  label,
  onSearch,
}: {
  initial: string;
  placeholder: string;
  label: string;
  onSearch: (value: string | undefined) => void;
}) {
  const [value, setValue] = useState(initial);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSearch(value.trim() || undefined);
  };
  return (
    <form onSubmit={submit} className="search" role="search">
      <Search size={16} strokeWidth={1.5} aria-hidden />
      <input type="search" className="form-control" value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} aria-label={label} />
    </form>
  );
}
