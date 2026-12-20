import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { MAX_PRICE } from '../../common/limits';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// SKU dibuat otomatis oleh server.
export class CreateProductDto {
  @Transform(trim)
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  name: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  description: string;

  @IsInt({ message: 'Harga harus bilangan bulat (rupiah)' })
  @Min(100)
  @Max(MAX_PRICE)
  price: number;

  @IsInt()
  @Min(0)
  @Max(1_000_000)
  stock: number;

  @IsUUID()
  categoryId: string;
}
