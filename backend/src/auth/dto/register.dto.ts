import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsStrongPassword,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// ADMIN tidak bisa mendaftar sendiri.
export const REGISTER_ROLES = ['CUSTOMER', 'SELLER'] as const;

export class RegisterDto {
  @IsEmail({}, { message: 'Format email tidak valid' })
  @MaxLength(254)
  email: string;

  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Nama wajib diisi' })
  @MaxLength(100)
  name: string;

  @IsStrongPassword(
    {
      minLength: 8,
      minLowercase: 1,
      minUppercase: 1,
      minNumbers: 1,
      minSymbols: 0,
    },
    {
      message:
        'Password minimal 8 karakter dengan huruf besar, huruf kecil, dan angka',
    },
  )
  @MaxLength(72)
  password: string;

  @IsOptional()
  @IsIn(REGISTER_ROLES, { message: 'Role harus CUSTOMER atau SELLER' })
  role?: (typeof REGISTER_ROLES)[number];

  @ValidateIf((o: RegisterDto) => o.role === 'SELLER' || o.storeName != null)
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Nama toko wajib diisi untuk seller' })
  @MaxLength(100)
  storeName?: string;
}
