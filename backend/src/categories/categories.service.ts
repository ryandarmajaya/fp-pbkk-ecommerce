import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { products: { where: { deletedAt: null } } } },
      },
    });
  }

  create(dto: CreateCategoryDto) {
    return this.prisma.category.create({ data: dto });
  }

  update(id: string, dto: UpdateCategoryDto) {
    return this.prisma.category.update({ where: { id }, data: dto });
  }

  async remove(id: string): Promise<void> {
    await this.prisma.category.findUniqueOrThrow({ where: { id } });
    // Kategori yang masih dipakai produk tidak bisa dihapus.
    const used = await this.prisma.product.count({ where: { categoryId: id } });
    if (used > 0) {
      throw new ConflictException(
        `Kategori masih dipakai ${used} produk, pindahkan produknya dulu`,
      );
    }
    await this.prisma.category.delete({ where: { id } });
  }
}
