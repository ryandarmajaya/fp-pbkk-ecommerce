import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api, json } from '@/lib/api';
import type { Cart } from '@/lib/types';
import { useAuth } from './AuthContext';

// Salinan keranjang dari server.
interface CartState {
  cart: Cart | null;
  reload: () => Promise<void>;
  add: (productId: string, quantity: number) => Promise<void>;
  setQuantity: (productId: string, quantity: number) => Promise<void>;
  remove: (productId: string) => Promise<void>;
}

const CartContext = createContext<CartState | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const isCustomer = user?.role === 'CUSTOMER';

  const reload = useCallback(async () => {
    if (isCustomer) setCart(await api<Cart>('/cart'));
  }, [isCustomer]);

  useEffect(() => {
    if (!isCustomer) return;
    api<Cart>('/cart').then(setCart, () => setCart(null));
  }, [isCustomer]);

  const add = useCallback(async (productId: string, quantity: number) => {
    setCart(await api<Cart>('/cart/items', json('POST', { productId, quantity })));
  }, []);
  const setQuantity = useCallback(async (productId: string, quantity: number) => {
    setCart(await api<Cart>(`/cart/items/${productId}`, json('PATCH', { quantity })));
  }, []);
  const remove = useCallback(async (productId: string) => {
    setCart(await api<Cart>(`/cart/items/${productId}`, json('DELETE')));
  }, []);

  const visible = isCustomer ? cart : null;
  const value = useMemo(() => ({ cart: visible, reload, add, setQuantity, remove }), [visible, reload, add, setQuantity, remove]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartState {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart harus dipakai di dalam <CartProvider>');
  return ctx;
}
