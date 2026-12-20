import { Controller, Get, Query } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { DAY_MS, startOfWibDay } from '../common/time';
import { DashboardService } from './dashboard.service';
import { SalesQueryDto, TopProductsQueryDto } from './dto/sales-query.dto';

@Controller('seller/dashboard')
@Auth('SELLER')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('summary')
  summary(@CurrentUser() user: AuthUser) {
    return this.dashboard.summary(user.id);
  }

  @Get('sales')
  sales(@CurrentUser() user: AuthUser, @Query() q: SalesQueryDto) {
    return this.dashboard.sales(user.id, q.granularity, q.from, q.to);
  }

  @Get('top-products')
  topProducts(@CurrentUser() user: AuthUser, @Query() q: TopProductsQueryDto) {
    const from = q.days
      ? new Date(startOfWibDay(new Date()).getTime() - (q.days - 1) * DAY_MS)
      : undefined;
    return this.dashboard.topProducts(user.id, q.limit, from);
  }

  @Get('status-breakdown')
  statusBreakdown(@CurrentUser() user: AuthUser) {
    return this.dashboard.statusBreakdown(user.id);
  }

  @Get('low-stock')
  lowStock(@CurrentUser() user: AuthUser) {
    return this.dashboard.lowStock(user.id);
  }
}
