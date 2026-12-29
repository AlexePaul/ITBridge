import { SetMetadata } from '@nestjs/common';
import { Role } from 'src/enum/role.enum';

export const ROLE_KEY = 'role';
export const Roles = (...roles: Role[]) => SetMetadata(ROLE_KEY, roles);

export const ADMIN_ONLY_KEY = 'adminOnly';
/** Beside `@Roles(Role.ADMIN)`: an admin and nobody else, a teacher included. See `RolesGuard`. */
export const AdminOnly = () => SetMetadata(ADMIN_ONLY_KEY, true);
