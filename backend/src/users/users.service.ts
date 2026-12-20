import { BadRequestException, Injectable } from '@nestjs/common';
import { PublicUser, toPublicUser } from '../common/public-user';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../auth/auth-user';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async updateMe(user: AuthUser, dto: UpdateProfileDto): Promise<PublicUser> {
    if (dto.storeName !== undefined && user.role !== 'SELLER') {
      throw new BadRequestException('Hanya seller yang punya nama toko');
    }
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: dto,
    });
    return toPublicUser(updated);
  }
}
