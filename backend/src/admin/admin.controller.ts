import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { ReportsService } from '../jobs/reports.service';
import { InventoryService } from '../products/inventory.service';
import { AdminService } from './admin.service';
import { AdminUserQueryDto } from './dto/admin-user-query.dto';
import { UpdateRoleDto } from './dto/update-role.dto';

@Controller('admin')
@Auth('ADMIN')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly reports: ReportsService,
    private readonly inventory: InventoryService,
  ) {}

  @Get('users')
  listUsers(@Query() q: AdminUserQueryDto) {
    return this.admin.listUsers(q);
  }

  @Patch('users/:id/role')
  setRole(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.admin.setRole(me.id, id, dto.role);
  }

  @Delete('users/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deleteUser(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.admin.deleteUser(me.id, id);
  }

  // Menjalankan job terjadwal sekarang.
  @Post('jobs/weekly-report')
  @HttpCode(HttpStatus.OK)
  async weeklyReport() {
    return { sellers: await this.reports.sendWeeklyReports() };
  }

  @Post('jobs/low-stock')
  @HttpCode(HttpStatus.OK)
  async lowStock() {
    return { products: await this.inventory.checkLowStock() };
  }
}
