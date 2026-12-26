import { UnauthorizedException } from '@nestjs/common';
import { mock, MockProxy } from 'vitest-mock-extended';
import type { UserId } from '@psg/shared/ids';
import type { Email } from '@psg/shared/strings';

import { LocalStrategy } from './local.strategy';
import { IAuthService } from '../interfaces/auth.service.interface';
import type { AuthenticatedUser } from '../../shared/types/authenticated-user.type';

const EMAIL = 'fan@psg.fr' as Email;

describe('LocalStrategy', () => {
    let authService: MockProxy<IAuthService>;
    let strategy: LocalStrategy;

    beforeEach(() => {
        authService = mock<IAuthService>();
        strategy = new LocalStrategy(authService);
    });

    describe('validate', () => {
        describe('when the credentials are valid', () => {
            it('returns the user', async () => {
                const user = {
                    id: 'user-1' as UserId,
                    email: EMAIL,
                } as AuthenticatedUser;

                authService.validateUser.mockResolvedValue(user);

                expect(await strategy.validate(EMAIL, 'pw')).toBe(user);
                expect(authService.validateUser).toHaveBeenCalledWith(EMAIL, 'pw');
            });
        });

        describe('when the credentials are invalid', () => {
            it('throws UnauthorizedException', async () => {
                authService.validateUser.mockResolvedValue(null);

                await expect(strategy.validate(EMAIL, 'bad')).rejects.toBeInstanceOf(
                    UnauthorizedException,
                );
            });
        });
    });
});
