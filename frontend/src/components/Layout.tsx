import { Moon, ShoppingCart, Sun } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { toggleTheme } from '@/lib/theme';
import type { Role } from '@/lib/types';

const NAV: Record<Role | 'GUEST', { href: string; label: string }[]> = {
  GUEST: [{ href: '/', label: 'Katalog' }],
  CUSTOMER: [
    { href: '/', label: 'Katalog' },
    { href: '/orders', label: 'Pesanan saya' },
  ],
  SELLER: [
    { href: '/seller', label: 'Dashboard' },
    { href: '/seller/products', label: 'Produk' },
    { href: '/seller/orders', label: 'Pesanan' },
    { href: '/', label: 'Lihat katalog' },
  ],
  ADMIN: [
    { href: '/admin', label: 'User' },
    { href: '/admin/categories', label: 'Kategori' },
    { href: '/admin/jobs', label: 'Job email' },
    { href: '/', label: 'Katalog' },
  ],
};

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { cart } = useCart();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const links = NAV[user?.role ?? 'GUEST'];
  const active = (href: string) =>
    href === '/' || href === '/seller' || href === '/admin'
      ? router.pathname === href
      : router.pathname.startsWith(href);
  const close = () => setOpen(false);

  return (
    <>
      <nav className="navbar navbar-expand-md site-nav sticky-top">
        <div className="container">
          <Link className="navbar-brand brand" href="/">
            Toko<span>loka</span>
          </Link>
          <button className="btn btn-icon theme-toggle ms-auto ms-md-2 order-md-last" type="button" aria-label="Ganti mode terang atau gelap" title="Ganti mode terang atau gelap" onClick={toggleTheme}>
            <Moon className="moon" size={18} strokeWidth={1.5} aria-hidden />
            <Sun className="sun" size={18} strokeWidth={1.5} aria-hidden />
          </button>
          <button className="navbar-toggler" type="button" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className="navbar-toggler-icon" />
          </button>
          <div className={`collapse navbar-collapse ${open ? 'show' : ''}`}>
            <ul className="navbar-nav me-auto gap-1">
              {links.map((l) => (
                <li className="nav-item" key={l.href}>
                  <Link className={`nav-link ${active(l.href) ? 'active' : ''}`} aria-current={active(l.href) ? 'page' : undefined} href={l.href} onClick={close}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
            {user ? (
              <div className="d-flex align-items-center gap-1 flex-wrap py-3 py-md-0">
                {user.role === 'CUSTOMER' && (
                  <Link className={`nav-link d-inline-flex align-items-center gap-2 ${active('/cart') ? 'active' : ''}`} href="/cart" onClick={close}>
                    <ShoppingCart size={18} strokeWidth={1.5} aria-hidden />
                    Keranjang
                    {!!cart?.totalQuantity && <span className="count" key={cart.totalQuantity}>{cart.totalQuantity}</span>}
                  </Link>
                )}
                <Link className={`nav-link ${active('/profile') ? 'active' : ''}`} href="/profile" onClick={close}>
                  {user.role === 'SELLER' ? user.storeName : user.name}
                  {user.role === 'ADMIN' && <span className="text-secondary small ms-2">admin</span>}
                </Link>
                <button className="btn btn-sm btn-outline-secondary ms-2" onClick={() => void logout()}>
                  Keluar
                </button>
              </div>
            ) : (
              <div className="d-flex align-items-center gap-2 py-3 py-md-0">
                <Link className="nav-link" href="/login">Masuk</Link>
                <Link className="btn btn-sm btn-primary" href="/register">Daftar</Link>
              </div>
            )}
          </div>
        </div>
      </nav>
      <main className="container">
        <div className="page-enter" key={router.pathname}>{children}</div>
      </main>
    </>
  );
}
