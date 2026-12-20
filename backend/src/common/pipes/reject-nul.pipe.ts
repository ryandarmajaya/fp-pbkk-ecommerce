import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';

function hasNul(value: unknown): boolean {
  if (typeof value === 'string') return value.includes('\0');
  if (value && typeof value === 'object') {
    return Object.values(value).some(hasNul);
  }
  return false;
}

// Menolak karakter NUL, yang tidak bisa disimpan PostgreSQL.
@Injectable()
export class RejectNulPipe implements PipeTransform {
  transform(value: unknown, { type }: ArgumentMetadata) {
    if (type !== 'custom' && hasNul(value)) {
      throw new BadRequestException('Input mengandung karakter tidak valid');
    }
    return value;
  }
}
