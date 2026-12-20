import { Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { InventoryService } from './inventory.service';
import { ProductImagesService } from './product-images.service';
import { ProductsService } from './products.service';
import { SellerProductsController } from './seller-products.controller';

@Module({
  controllers: [CatalogController, SellerProductsController],
  providers: [ProductsService, InventoryService, ProductImagesService],
  exports: [InventoryService],
})
export class ProductsModule {}
