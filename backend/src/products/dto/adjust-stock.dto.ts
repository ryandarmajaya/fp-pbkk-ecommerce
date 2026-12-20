import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  NotEquals,
} from 'class-validator';

// Alasan yang boleh dipilih seller.
export const MANUAL_STOCK_REASONS = ['RESTOCK', 'ADJUSTMENT'] as const;

export class AdjustStockDto {
  @IsInt()
  @NotEquals(0)
  @Min(-1_000_000)
  @Max(1_000_000)
  change: number;

  @IsIn(MANUAL_STOCK_REASONS)
  reason: (typeof MANUAL_STOCK_REASONS)[number];

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(200)
  note?: string;
}
