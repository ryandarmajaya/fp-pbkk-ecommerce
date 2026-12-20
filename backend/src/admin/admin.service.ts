import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { paginate, skipTake } from '../common/paginate';
import { toPublicUser } from '../common/public-user';
import { Prisma, Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { AdminUserQueryDto } from './dto/admin-user-query.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async listUsers(q: AdminUserQueryDto) {
    const s = q.search?.trim();
    const where: Prisma.UserWhereInput = {
      role: q.role,
      ...(s
        ? {
            OR: [
              { name: { contains: s, mode: 'insensitive' } },
              { email: { contains: s, mode: 'insensitive' } },
              { storeName: { contains: s, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        include: {
          _count: {
            select: {
              products: { where: { deletedAt: null } },
              ordersPlaced: true,
              ordersReceived: true,
            },
          },
        },
        ...skipTake(q.page, q.limit),
      }),
      this.prisma.user.count({ where }),
    ]);
    return paginate(
      rows.map((u) => ({ ...toPublicUser(u), _count: u._count })),
      total,
      q.page,
      q.limit,
    );
  }

  async setRole(adminId: string, userId: string, role: Role) {
    if (adminId === userId) {
      throw new BadRequestException('Tidak bisa mengubah role sendiri');
    }
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        role,
        storeName:
          role === 'SELLER'
            ? (user.storeName ?? `Toko ${user.name}`)
            : user.storeName,
      },
    });
    return toPublicUser(updated);
  }

  async deleteUser(adminId: string, userId: string): Promise<void> {
    if (adminId === userId) {
      throw new BadRequestException('Tidak bisa menghapus akun sendiri');
    }
    await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const orders = await this.prisma.order.count({
      where: { OR: [{ customerId: userId }, { sellerId: userId }] },
    });
    if (orders > 0) {
      throw new ConflictException(
        `User punya ${orders} order dan tidak bisa dihapus`,
      );
    }
    const images = await this.prisma.productImage.findMany({
      where: { product: { sellerId: userId } },
      select: { filename: true },
    });
    await this.prisma.user.delete({ where: { id: userId } });
    await this.storage.removeMany(images.map((i) => i.filename));
  }
}
