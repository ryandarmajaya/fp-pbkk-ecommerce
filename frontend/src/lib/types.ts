// Bentuk data dari API backend.
export type Role = 'CUSTOMER' | 'SELLER' | 'ADMIN';
export type OrderStatus = 'PENDING' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
export type StockReason = 'INITIAL' | 'RESTOCK' | 'ADJUSTMENT' | 'ORDER' | 'CANCEL';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  storeName: string | null;
  phone: string | null;
  emailNotifications: boolean;
  createdAt: string;
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface Category {
  id: string;
  name: string;
  code: string;
  _count?: { products: number };
}

export interface ProductImage {
  id: string;
  filename: string;
  originalName: string;
  size: number;
  position: number;
  url: string;
}

export interface SellerSummary {
  id: string;
  name: string;
  storeName: string | null;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  isAvailable: boolean;
  soldCount: number;
  categoryId: string;
  sellerId: string;
  createdAt: string;
  updatedAt: string;
  category: Category;
  seller: SellerSummary;
  images: ProductImage[];
}

export interface CartItem {
  id: string;
  productId: string;
  quantity: number;
  subtotal: number;
  problem: string | null;
  product: Product;
}

export interface Cart {
  items: CartItem[];
  totalQuantity: number;
  total: number;
  canCheckout: boolean;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  productAvailable?: boolean;
  imageUrl?: string | null;
}

export interface StatusHistory {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  note: string | null;
  createdAt: string;
  changedBy: { id: string; name: string; role: Role } | null;
}

export interface Order {
  id: string;
  orderNumber: string;
  checkoutId: string;
  status: OrderStatus;
  total: number;
  shippingName: string;
  shippingPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostalCode: string;
  note: string | null;
  processingAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  seller: SellerSummary;
  customer: { id: string; name: string; email: string };
  items: OrderItem[];
  history?: StatusHistory[];
  allowedStatuses?: OrderStatus[];
}

export interface CheckoutResult {
  checkoutId: string;
  total: number;
  orders: Order[];
}

export interface StockMovement {
  id: string;
  change: number;
  stockAfter: number;
  reason: StockReason;
  note: string | null;
  createdAt: string;
  order: { id: string; orderNumber: string } | null;
}

export interface PeriodStats {
  revenue: number;
  orders: number;
}

export interface DashboardSummary {
  today: PeriodStats;
  last7Days: PeriodStats;
  last30Days: PeriodStats;
  ordersNeedingAction: number;
  activeProducts: number;
  lowStockProducts: number;
}

export type Granularity = 'day' | 'week' | 'month';

export interface SalesReport {
  granularity: Granularity;
  from: string;
  to: string;
  totalRevenue: number;
  totalOrders: number;
  points: { bucket: string; revenue: number; orders: number }[];
}

export interface TopProduct {
  productId: string;
  name: string;
  sku: string;
  quantity: number;
  revenue: number;
}

export interface AdminUser extends User {
  _count: { products: number; ordersPlaced: number; ordersReceived: number };
}
