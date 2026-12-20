import { IsIn } from 'class-validator';
import { ROLES, type Role } from '../../auth/auth-user';

export class UpdateRoleDto {
  @IsIn(ROLES)
  role: Role;
}
