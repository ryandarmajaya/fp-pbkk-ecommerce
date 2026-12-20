import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { IsCalendarDate } from '../../common/validators';
import type { OrderStatus } from '../../generated/prisma/client';
import { ORDER_STATUSES } from '../order-status';

export class OrderQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(ORDER_STATUSES)
  status?: OrderStatus;

  @IsOptional()
  @IsCalendarDate()
  from?: string;

  @IsOptional()
  @IsCalendarDate()
  to?: string;
}

export class SellerOrderQueryDto extends OrderQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}
