import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from 'src/enum/role.enum';
import { ADMIN_ONLY_KEY, ROLE_KEY } from 'src/decorators/role.decorator';
import { AuthenticatedRequest } from 'src/types/authenticated-request';

/**
 * A teacher passes wherever an admin does, unless the handler is `@AdminOnly`: Paul, 29 December 2026
 * — the two accounts are the owners', „de admin more or less", and what tells them apart is who opens
 * accounts. A teacher hired later would need a narrower role than this one (E09).
 */
@Injectable()
export class RolesGuard implements CanActivate {
    constructor(private reflector: Reflector) {}

    canActivate(context: ExecutionContext): boolean {
        const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLE_KEY, [context.getHandler(), context.getClass()]);
        if (!requiredRoles) {
            return true;
        }
        const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();

        const adminOnly = this.reflector.getAllAndOverride<boolean>(ADMIN_ONLY_KEY, [context.getHandler(), context.getClass()]);
        const hasRole = requiredRoles.includes(user.role) || (user.role === Role.TEACHER && requiredRoles.includes(Role.ADMIN) && !adminOnly);

        if (!hasRole) {
            throw new ForbiddenException('Insufficient permissions');
        }

        return true;
    }
}
