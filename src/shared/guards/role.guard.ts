import { CanActivate, ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { ROLES_KEY } from '../decorators/roles.decorator';
import { Roles } from '../types/roles.type';

@Injectable()
export class RolesGuard implements CanActivate {
    private readonly logger = new Logger(RolesGuard.name);

    constructor(private readonly reflector: Reflector) {}

    canActivate(context: ExecutionContext): boolean {
        const request = context.switchToHttp().getRequest<{ user?: { role?: Roles } }>();
        const role = request.user?.role;

        if (role == null) {
            this.logger.warn('role check denied: no authenticated user on request');

            return false;
        }

        const required = this.reflector.getAllAndOverride<Roles[] | undefined>(
            ROLES_KEY,
            [context.getHandler(), context.getClass()],
        ) ?? [Roles.ADMIN];

        return required.includes(role);
    }
}
