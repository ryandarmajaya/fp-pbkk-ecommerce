const KEY = 'theme';

// Dijalankan sebelum halaman tampil agar tidak berkedip.
export const THEME_SCRIPT = `(function () {
  var mq = matchMedia('(prefers-color-scheme: dark)');
  function apply() {
    var saved = null;
    try { saved = localStorage.getItem('${KEY}'); } catch (e) {}
    document.documentElement.dataset.bsTheme = saved || (mq.matches ? 'dark' : 'light');
  }
  apply();
  mq.addEventListener('change', apply);
  addEventListener('storage', apply);
})()`;

export function toggleTheme() {
  const root = document.documentElement;
  const next = root.dataset.bsTheme === 'dark' ? 'light' : 'dark';
  root.dataset.bsTheme = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Pilihan tidak tersimpan.
  }
}
