import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateProductDto } from './create-product.dto';

// Stok diubah lewat endpoint terpisah agar tercatat.
export class UpdateProductDto extends PartialType(
  OmitType(CreateProductDto, ['stock'] as const),
  { skipNullProperties: false },
) {}
