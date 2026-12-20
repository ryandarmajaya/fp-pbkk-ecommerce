export default function ErrorAlert({ error, onClose }: { error: string | null; onClose?: () => void }) {
  if (!error) return null;
  return (
    <div className="alert alert-danger rise d-flex justify-content-between align-items-start" role="alert">
      <span>{error}</span>
      {onClose && <button type="button" className="btn-close" aria-label="Tutup" onClick={onClose} />}
    </div>
  );
}
