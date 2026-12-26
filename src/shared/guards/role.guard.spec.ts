import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { RolesGuard } from './role.guard';
import { Roles } from '../decorators/roles.decorator';
import { Roles as Role } from '../types/roles.type';

@Roles(Role.USER)
class UserOnlyController {
    handler(): void {}
}

class UnannotatedController {
    handler(): void {}
}

function buildContext(
    target: new () => { handler(): void },
    request: { user?: { role?: Role } },
): ExecutionContext {
    return {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: () => target.prototype.handler,
        getClass: () => target,
    } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
    let guard: RolesGuard;

    beforeEach(() => {
        guard = new RolesGuard(new Reflector());
    });

    describe('when there is no user on the request', () => {
        it('denies', () => {
            expect(guard.canActivate(buildContext(UnannotatedController, {}))).toBe(
                false,
            );
        });
    });

    describe('when the user has no role', () => {
        it('denies', () => {
            expect(
                guard.canActivate(buildContext(UnannotatedController, { user: {} })),
            ).toBe(false);
        });
    });

    describe('when no roles are declared', () => {
        it('allows an admin', () => {
            expect(
                guard.canActivate(
                    buildContext(UnannotatedController, { user: { role: Role.ADMIN } }),
                ),
            ).toBe(true);
        });

        it('denies a regular user', () => {
            expect(
                guard.canActivate(
                    buildContext(UnannotatedController, { user: { role: Role.USER } }),
                ),
            ).toBe(false);
        });
    });

    describe('when roles are declared', () => {
        it('allows a listed role', () => {
            expect(
                guard.canActivate(
                    buildContext(UserOnlyController, { user: { role: Role.USER } }),
                ),
            ).toBe(true);
        });

        it('denies an unlisted role', () => {
            expect(
                guard.canActivate(
                    buildContext(UserOnlyController, { user: { role: Role.ADMIN } }),
                ),
            ).toBe(false);
        });
    });
});
