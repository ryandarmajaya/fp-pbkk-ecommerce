import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DAY_MS, startOfWibDay } from '../common/time';
import { DashboardService } from '../dashboard/dashboard.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { InventoryService } from '../products/inventory.service';
import { LOW_STOCK_THRESHOLD } from '../products/product-query';

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly dashboard: DashboardService,
    private readonly inventory: InventoryService,
    private readonly mail: MailService,
  ) {}

  // Setiap Senin pukul 08.00 WIB.
  @Cron('0 8 * * 1', { timeZone: 'Asia/Jakarta' })
  async weeklyCron() {
    const sent = await this.sendWeeklyReports();
    this.logger.log(`Laporan mingguan terkirim ke ${sent} seller`);
  }

  // Setiap hari pukul 07.00 WIB.
  @Cron('0 7 * * *', { timeZone: 'Asia/Jakarta' })
  async lowStockCron() {
    await this.inventory.checkLowStock();
  }

  // Mengirim ringkasan 7 hari terakhir ke setiap seller.
  async sendWeeklyReports(now = new Date()): Promise<number> {
    const to = startOfWibDay(now);
    const from = new Date(to.getTime() - 7 * DAY_MS);
    const sellers = await this.prisma.user.findMany({
      where: { role: 'SELLER', emailNotifications: true },
    });

    let sent = 0;
    for (const seller of sellers) {
      try {
        const [stats, cancelled, top, lowStock] = await Promise.all([
          this.dashboard.periodStats(seller.id, from, to),
          this.prisma.order.count({
            where: {
              sellerId: seller.id,
              status: 'CANCELLED',
              createdAt: { gte: from, lt: to },
            },
          }),
          this.dashboard.topProducts(seller.id, 3, from, to),
          this.prisma.product.count({
            where: {
              sellerId: seller.id,
              deletedAt: null,
              stock: { lt: LOW_STOCK_THRESHOLD },
            },
          }),
        ]);
        await this.mail.sendWeeklyReport(seller, {
          from,
          to: new Date(to.getTime() - 1),
          ...stats,
          cancelled,
          topProducts: top.map((p) => ({ name: p.name, quantity: p.quantity })),
          lowStock,
        });
        sent++;
      } catch (err) {
        this.logger.warn(`Laporan mingguan ke ${seller.email} gagal: ${err}`);
      }
    }
    return sent;
  }
}
