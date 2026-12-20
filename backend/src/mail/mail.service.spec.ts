import { createTransport } from 'nodemailer';
import { esc, MailService } from './mail.service';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

describe('MailService (unit, nodemailer tiruan)', () => {
  const sendMail = jest.fn().mockResolvedValue({});
  let mail: MailService;
  const user = { email: 'a@test.local', name: '<b>Alice</b>' };
  const order = {
    id: 'o1',
    orderNumber: 'ORD-20261218-ABC123',
    total: 150_000,
    storeName: 'Toko <Kopi>',
    customerName: 'Budi',
    shippingAddress: 'Jl. Keputih',
    shippingCity: 'Surabaya',
    items: [
      {
        productName: 'Kopi & Gula',
        quantity: 3,
        unitPrice: 50_000,
        subtotal: 150_000,
      },
    ],
  };
  const lastMail = () =>
    sendMail.mock.calls.at(-1)[0] as {
      to: string;
      subject: string;
      html: string;
    };

  beforeEach(() => {
    sendMail.mockClear();
    (createTransport as jest.Mock).mockReturnValue({ sendMail });
    mail = new MailService();
  });

  it('memakai SMTP dari env (Mailpit)', () => {
    expect(createTransport).toHaveBeenCalledWith({
      host: 'localhost',
      port: 1025,
      secure: false,
    });
  });

  it('esc meng-escape karakter HTML', () => {
    expect(esc(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });

  it('selamat datang: isi berbeda untuk seller dan customer, nama di-escape', async () => {
    await mail.sendWelcome({ ...user, role: 'CUSTOMER' });
    expect(lastMail()).toMatchObject({
      to: 'a@test.local',
      subject: 'Selamat datang di Tokoloka',
    });
    expect(lastMail().html).toContain('&lt;b&gt;Alice&lt;/b&gt;');
    expect(lastMail().html).toContain('katalog');
    await mail.sendWelcome({ ...user, role: 'SELLER' });
    expect(lastMail().html).toContain('/seller/products');
  });

  it('konfirmasi pesanan: semua order dalam satu email + total keseluruhan', async () => {
    await mail.sendOrderConfirmation(user, [
      order,
      { ...order, orderNumber: 'ORD-2', total: 50_000 },
    ]);
    const m = lastMail();
    expect(m.subject).toBe('Konfirmasi pesanan: ORD-20261218-ABC123, ORD-2');
    expect(m.html).toContain('Kopi &amp; Gula');
    expect(m.html).toContain('Toko &lt;Kopi&gt;');
    expect(m.html).toContain('Rp200.000');
  });

  it('pesanan baru untuk seller berisi alamat dan link proses', async () => {
    await mail.sendNewOrder(user, order);
    expect(lastMail().subject).toBe('Pesanan baru ORD-20261218-ABC123');
    expect(lastMail().html).toContain('Surabaya');
    expect(lastMail().html).toContain('/seller/orders/o1');
  });

  it.each([
    ['SHIPPED', 'sudah dikirim'],
    ['DELIVERED', 'sudah diterima'],
    ['CANCELLED', 'dibatalkan'],
  ])('status %s', async (status, text) => {
    await mail.sendOrderStatus(
      user,
      { ...order, cancelReason: 'Stok <rusak>' },
      status,
    );
    expect(lastMail().subject).toBe(`Pesanan ORD-20261218-ABC123 ${text}`);
    if (status === 'CANCELLED')
      expect(lastMail().html).toContain('Alasan: Stok &lt;rusak&gt;');
    else expect(lastMail().html).not.toContain('Alasan');
  });

  it('stok menipis berisi daftar produk', async () => {
    await mail.sendLowStock(user, [
      { name: 'Kopi', sku: 'FOD-AAAAAA', stock: 3 },
      { name: 'Teh', sku: 'FOD-BBBBBB', stock: 0 },
    ]);
    expect(lastMail().subject).toBe('Stok menipis: 2 produk');
    expect(lastMail().html).toContain('FOD-BBBBBB');
  });

  it('laporan mingguan, dengan dan tanpa produk terjual', async () => {
    const report = {
      from: new Date('2026-12-07T00:00:00+07:00'),
      to: new Date('2026-12-13T23:59:59+07:00'),
      revenue: 1_250_000,
      orders: 7,
      cancelled: 1,
      topProducts: [{ name: 'Kopi', quantity: 12 }],
      lowStock: 2,
    };
    await mail.sendWeeklyReport(user, report);
    expect(lastMail().subject).toBe(
      'Ringkasan penjualan mingguan: Rp1.250.000',
    );
    expect(lastMail().html).toContain('Kopi: 12 terjual');
    await mail.sendWeeklyReport(user, { ...report, topProducts: [] });
    expect(lastMail().html).toContain('Belum ada produk terjual');
  });

  it('error SMTP diteruskan ke pemanggil', async () => {
    sendMail.mockRejectedValueOnce(new Error('SMTP mati'));
    await expect(mail.send('x@test.local', 's', 'h')).rejects.toThrow(
      'SMTP mati',
    );
  });
});
