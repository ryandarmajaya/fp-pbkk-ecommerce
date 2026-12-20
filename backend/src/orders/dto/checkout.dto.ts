import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// Barang dan harga diambil dari keranjang di server.
export class CheckoutDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  shippingName: string;

  @Matches(/^\+?[0-9]{8,15}$/, { message: 'Nomor telepon 8-15 digit' })
  shippingPhone: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  shippingAddress: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  shippingCity: string;

  @Matches(/^[0-9]{5}$/, { message: 'Kode pos 5 digit' })
  shippingPostalCode: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  note?: string;
}
