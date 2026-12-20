import { applyDecorators, UseGuards } from '@nestjs/common';
import { Role } from '../auth-user';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from './roles.decorator';

// Wajib login, dan wajib punya salah satu role kalau disebutkan.
export const Auth = (...roles: Role[]) =>
  applyDecorators(UseGuards(JwtAuthGuard, RolesGuard), Roles(...roles));
