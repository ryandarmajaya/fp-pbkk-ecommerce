import { Injectable, Logger } from '@nestjs/common';
import { createTransport, Transporter } from 'nodemailer';
import { env } from '../config/env';
import { rupiah } from '../common/money';

export interface Recipient {
  email: string;
  name: string;
}

export interface MailOrderItem {
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface MailOrder {
  id: string;
  orderNumber: string;
  total: number;
  storeName?: string | null;
  customerName?: string;
  shippingAddress?: string;
  shippingCity?: string;
  cancelReason?: string | null;
  items: MailOrderItem[];
}

export interface MailLowStockProduct {
  name: string;
  sku: string;
  stock: number;
}

export interface WeeklyReport {
  from: Date;
  to: Date;
  revenue: number;
  orders: number;
  cancelled: number;
  topProducts: { name: string; quantity: number }[];
  lowStock: number;
}

// Mengamankan input user sebelum masuk HTML.
export const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );

export const formatDate = (d: Date) =>
  d.toLocaleDateString('id-ID', {
    dateStyle: 'medium',
    timeZone: 'Asia/Jakarta',
  });

const STATUS_TEXT: Record<string, string> = {
  PROCESSING: 'sedang diproses',
  SHIPPED: 'sudah dikirim',
  DELIVERED: 'sudah diterima',
  CANCELLED: 'dibatalkan',
};

const itemsTable = (items: MailOrderItem[]) =>
  `<table cellpadding="4" style="border-collapse:collapse">
    ${items
      .map(
        (i) =>
          `<tr><td>${esc(i.productName)}</td><td>${i.quantity} × ${rupiah(i.unitPrice)}</td><td align="right">${rupiah(i.subtotal)}</td></tr>`,
      )
      .join('')}
  </table>`;

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;

  constructor() {
    this.transporter = createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: false,
    });
  }

  async send(to: string, subject: string, html: string): Promise<void> {
    await this.transporter.sendMail({ from: env.mailFrom, to, subject, html });
    this.logger.log(`Email "${subject}" -> ${to}`);
  }

  sendWelcome(user: Recipient & { role: string }) {
    const next =
      user.role === 'SELLER'
        ? `Tambahkan produk pertamamu di <a href="${env.frontendUrl}/seller/products">panel seller</a>.`
        : `Mulai belanja di <a href="${env.frontendUrl}/">katalog</a>.`;
    return this.send(
      user.email,
      'Selamat datang di Tokoloka',
      `<p>Halo ${esc(user.name)},</p><p>Akunmu sudah aktif. ${next}</p>`,
    );
  }

  // Satu email untuk satu checkout.
  sendOrderConfirmation(customer: Recipient, orders: MailOrder[]) {
    const total = orders.reduce((sum, o) => sum + o.total, 0);
    const blocks = orders
      .map(
        (o) =>
          `<h3>${esc(o.orderNumber)} · ${esc(o.storeName ?? '')}</h3>${itemsTable(o.items)}<p>Subtotal: <b>${rupiah(o.total)}</b></p>`,
      )
      .join('');
    return this.send(
      customer.email,
      `Konfirmasi pesanan: ${orders.map((o) => o.orderNumber).join(', ')}`,
      `<p>Halo ${esc(customer.name)}, terima kasih! Pesananmu sudah kami terima dan menunggu diproses penjual.</p>
       ${blocks}
       <p>Total pembayaran: <b>${rupiah(total)}</b></p>
       <p><a href="${env.frontendUrl}/orders">Lihat pesanan saya</a></p>`,
    );
  }

  sendNewOrder(seller: Recipient, order: MailOrder) {
    return this.send(
      seller.email,
      `Pesanan baru ${order.orderNumber}`,
      `<p>Halo ${esc(seller.name)}, ada pesanan baru dari <b>${esc(order.customerName ?? '')}</b>
       untuk dikirim ke ${esc(order.shippingAddress ?? '')}, ${esc(order.shippingCity ?? '')}.</p>
       ${itemsTable(order.items)}
       <p>Total: <b>${rupiah(order.total)}</b></p>
       <p><a href="${env.frontendUrl}/seller/orders/${order.id}">Proses pesanan</a></p>`,
    );
  }

  sendOrderStatus(customer: Recipient, order: MailOrder, status: string) {
    const text = STATUS_TEXT[status] ?? status.toLowerCase();
    const reason =
      status === 'CANCELLED' && order.cancelReason
        ? `<p>Alasan: ${esc(order.cancelReason)}</p>`
        : '';
    return this.send(
      customer.email,
      `Pesanan ${order.orderNumber} ${text}`,
      `<p>Halo ${esc(customer.name)},</p>
       <p>Pesanan <b>${esc(order.orderNumber)}</b> dari ${esc(order.storeName ?? 'penjual')} ${text}.</p>
       ${reason}
       <p><a href="${env.frontendUrl}/orders/${order.id}">Lihat detail pesanan</a></p>`,
    );
  }

  sendLowStock(seller: Recipient, products: MailLowStockProduct[]) {
    const rows = products
      .map(
        (p) =>
          `<li><b>${esc(p.name)}</b> (${esc(p.sku)}): sisa <b>${p.stock}</b></li>`,
      )
      .join('');
    return this.send(
      seller.email,
      `Stok menipis: ${products.length} produk`,
      `<p>Halo ${esc(seller.name)}, stok produk berikut di bawah 10 unit:</p><ul>${rows}</ul>
       <p><a href="${env.frontendUrl}/seller/products?lowStock=true">Perbarui stok</a></p>`,
    );
  }

  sendWeeklyReport(seller: Recipient, report: WeeklyReport) {
    const top = report.topProducts.length
      ? `<ol>${report.topProducts.map((p) => `<li>${esc(p.name)}: ${p.quantity} terjual</li>`).join('')}</ol>`
      : '<p>Belum ada produk terjual.</p>';
    return this.send(
      seller.email,
      `Ringkasan penjualan mingguan: ${rupiah(report.revenue)}`,
      `<p>Halo ${esc(seller.name)}, ringkasan ${formatDate(report.from)} – ${formatDate(report.to)}:</p>
       <ul>
         <li>Pendapatan: <b>${rupiah(report.revenue)}</b></li>
         <li>Pesanan: <b>${report.orders}</b> (dibatalkan: ${report.cancelled})</li>
         <li>Produk stok menipis: <b>${report.lowStock}</b></li>
       </ul>
       <p>Produk terlaris:</p>${top}
       <p><a href="${env.frontendUrl}/seller">Buka dashboard</a></p>`,
    );
  }
}
