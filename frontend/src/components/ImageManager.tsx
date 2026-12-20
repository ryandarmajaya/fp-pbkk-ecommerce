import { useRef, useState } from 'react';
import { api, assetUrl, json } from '@/lib/api';
import { checkImages, formatSize, IMAGE_ACCEPT, MAX_IMAGES } from '@/lib/format';
import type { ProductImage } from '@/lib/types';

// Upload, pilih gambar utama, dan hapus gambar produk.
export default function ImageManager({ productId, images, onChange }: { productId: string; images: ProductImage[]; onChange: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const upload = (files: File[]) => {
    const problem = checkImages(files, images.length);
    if (problem) return setError(problem);
    const body = new FormData();
    files.forEach((f) => body.append('images', f));
    void run(() => api(`/seller/products/${productId}/images`, { method: 'POST', body }));
    if (input.current) input.current.value = '';
  };

  return (
    <div>
      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      <div className="row row-cols-2 row-cols-md-3 g-2 mb-3">
        {images.map((img, i) => (
          <div className="col" key={img.id}>
            <div className="card position-relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={assetUrl(img.url)!} alt={img.originalName} className="product-img" />
              {i === 0 && <span className="sold-out-note">Utama</span>}
              <div className="d-flex justify-content-between px-2 py-1 small" title={`${img.originalName} · ${formatSize(img.size)}`}>
                {i > 0 ? (
                  <button className="btn btn-sm btn-link p-0" disabled={busy} onClick={() => void run(() => api(`/seller/products/${productId}/images/${img.id}`, json('PATCH', { position: 0 })))}>
                    Jadikan utama
                  </button>
                ) : (
                  <span className="text-secondary">{formatSize(img.size)}</span>
                )}
                <button
                  className="btn btn-sm btn-link text-danger p-0"
                  disabled={busy}
                  aria-label={`Hapus ${img.originalName}`}
                  onClick={() => confirm('Hapus gambar ini?') && void run(() => api(`/seller/products/${productId}/images/${img.id}`, json('DELETE')))}
                >
                  Hapus
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {images.length < MAX_IMAGES ? (
        <div>
          <input ref={input} type="file" className="form-control" accept={IMAGE_ACCEPT} multiple disabled={busy} onChange={(e) => upload(Array.from(e.target.files ?? []))} aria-label="Pilih gambar" />
          <div className="form-text">JPG, PNG, atau WebP. Maks 5 MB per file, {MAX_IMAGES} gambar per produk ({images.length} terpakai).</div>
        </div>
      ) : (
        <div className="small text-secondary">Sudah {MAX_IMAGES} gambar (maksimum).</div>
      )}
    </div>
  );
}
