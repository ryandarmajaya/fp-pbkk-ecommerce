import { Module } from '@nestjs/common';
import { DashboardModule } from '../dashboard/dashboard.module';
import { ProductsModule } from '../products/products.module';
import { ReportsService } from './reports.service';

@Module({
  imports: [DashboardModule, ProductsModule],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class JobsModule {}
