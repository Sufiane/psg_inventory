import { CustomDecorator, SetMetadata } from '@nestjs/common';

import type { Roles as Role } from '../types/roles.type';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: Role[]): CustomDecorator<string> =>
    SetMetadata(ROLES_KEY, roles);
