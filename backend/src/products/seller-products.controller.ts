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
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { AuthUser } from '../auth/auth-user';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { ReorderImageDto } from './dto/reorder-image.dto';
import { SellerProductQueryDto } from './dto/seller-product-query.dto';
import { SetAvailabilityDto } from './dto/set-availability.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { InventoryService } from './inventory.service';
import { ProductImagesService } from './product-images.service';
import { ProductsService } from './products.service';
import { imageUploadOptions, MAX_IMAGES } from './upload.options';

// Produk dari sisi seller.
@Controller('seller/products')
@Auth('SELLER')
export class SellerProductsController {
  constructor(
    private readonly products: ProductsService,
    private readonly inventory: InventoryService,
    private readonly images: ProductImagesService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() q: SellerProductQueryDto) {
    return this.products.sellerList(user.id, q);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProductDto) {
    return this.products.create(user.id, dto);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.products.sellerDetail(user.id, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.products.update(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.products.remove(user.id, id);
  }

  @Patch(':id/stock')
  adjustStock(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdjustStockDto,
  ) {
    return this.inventory.adjustStock(user.id, id, dto);
  }

  @Patch(':id/availability')
  setAvailability(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetAvailabilityDto,
  ) {
    return this.inventory.setAvailability(user.id, id, dto.isAvailable);
  }

  @Get(':id/stock-movements')
  movements(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: PaginationQueryDto,
  ) {
    return this.inventory.movements(user.id, id, q);
  }

  @Post(':id/images')
  @UseInterceptors(FilesInterceptor('images', MAX_IMAGES, imageUploadOptions()))
  uploadImages(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.images.upload(user.id, id, files);
  }

  @Patch(':id/images/:imageId')
  reorderImage(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @Body() dto: ReorderImageDto,
  ) {
    return this.images.reorder(user.id, id, imageId, dto.position);
  }

  @Delete(':id/images/:imageId')
  removeImage(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ) {
    return this.images.remove(user.id, id, imageId);
  }
}
