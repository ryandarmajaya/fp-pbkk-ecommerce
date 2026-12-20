import { SetMetadata } from '@nestjs/common';
import { Role } from '../auth-user';

export const ROLES_KEY = 'roles';

// Menandai role yang dibutuhkan, dibaca RolesGuard.
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
