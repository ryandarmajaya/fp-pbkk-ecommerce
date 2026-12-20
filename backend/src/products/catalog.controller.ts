import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { CatalogQueryDto } from './dto/catalog-query.dto';
import { ProductsService } from './products.service';

// Katalog publik, tanpa login.
@Controller('products')
export class CatalogController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  catalog(@Query() q: CatalogQueryDto) {
    return this.products.catalog(q);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.findPublic(id);
  }
}
