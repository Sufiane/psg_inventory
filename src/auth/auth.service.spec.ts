import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { mock, MockProxy } from 'vitest-mock-extended';
import type { UserId } from '@psg/shared/ids';
import type { Email, RefreshToken } from '@psg/shared/strings';

import { AuthService } from './auth.service';
import { DomainException } from '../common/exceptions/domain.exception';
import { ErrorCode } from '../common/exceptions/error-codes.enum';
import { IUsersDbService, UserRecord } from '../db/users/users.db.interface';
import CACHE_KEYS from '../redis/CACHE_KEYS';
import { RedisService } from '../redis/redis.service';

const USER_ID = 'user-1' as UserId;
const OTHER_USER_ID = 'user-2' as UserId;
const EMAIL = 'fan@psg.fr' as Email;
const FAMILY_ID = 'family-1';
const SECRET = 'secret-1';
const REFRESH_TOKEN = `${FAMILY_ID}.${SECRET}` as RefreshToken;
const REFRESH_TTL_SEC = 600;

const user = {
    id: USER_ID,
    email: EMAIL,
    role: 'ADMIN',
    password: 'hashed',
} as unknown as UserRecord;

describe('AuthService', () => {
    let usersDb: MockProxy<IUsersDbService>;
    let jwtService: MockProxy<JwtService>;
    let redisService: MockProxy<RedisService>;
    let service: AuthService;

    beforeEach(() => {
        usersDb = mock<IUsersDbService>();
        jwtService = mock<JwtService>();
        redisService = mock<RedisService>();
        jwtService.sign.mockReturnValue('signed-jwt');

        const configService = {
            get: () => String(REFRESH_TTL_SEC),
        } as unknown as ConfigService<{ REFRESH_TOKEN_EXPIRES_SEC?: string }, true>;

        service = new AuthService(usersDb, jwtService, redisService, configService);
    });

    describe('login', () => {
        describe('when the user has a role', () => {
            it('signs the access token with that role', async () => {
                await service.login(user as never);

                expect(jwtService.sign).toHaveBeenCalledWith({
                    email: EMAIL,
                    sub: USER_ID,
                    role: 'ADMIN',
                });
            });

            it('stores the refresh secret against the user', async () => {
                const pair = await service.login(user as never);
                const [familyId, secret] = pair.refreshToken.split('.');

                expect(redisService.set).toHaveBeenCalledWith(
                    CACHE_KEYS.refreshToken(familyId!, secret!),
                    USER_ID,
                    REFRESH_TTL_SEC,
                );
            });
        });
    });

    describe('refreshTokens', () => {
        describe('when the token is malformed', () => {
            it('rejects with invalid_refresh_token', async () => {
                await expect(
                    service.refreshTokens('no-dot-here' as RefreshToken),
                ).rejects.toEqual(new DomainException(ErrorCode.INVALID_REFRESH_TOKEN));
            });

            it('does not touch redis', async () => {
                await service
                    .refreshTokens('a.b.c' as RefreshToken)
                    .catch(() => undefined);

                expect(redisService.peek).not.toHaveBeenCalled();
            });
        });

        describe('when the token is valid', () => {
            beforeEach(() => {
                redisService.peek.mockResolvedValue({ value: USER_ID });
                usersDb.findById.mockResolvedValue(user);
            });

            it('consumes the presented token', async () => {
                await service.refreshTokens(REFRESH_TOKEN);

                expect(redisService.invalidate).toHaveBeenCalledWith(
                    CACHE_KEYS.refreshToken(FAMILY_ID, SECRET),
                );
            });

            it('keeps the same family on the new refresh token', async () => {
                const pair = await service.refreshTokens(REFRESH_TOKEN);

                expect(pair.refreshToken.startsWith(`${FAMILY_ID}.`)).toBe(true);
                expect(pair.refreshToken).not.toBe(REFRESH_TOKEN);
            });

            it('re-issues the access token with the stored role', async () => {
                await service.refreshTokens(REFRESH_TOKEN);

                expect(jwtService.sign).toHaveBeenCalledWith({
                    email: EMAIL,
                    sub: USER_ID,
                    role: 'ADMIN',
                });
            });
        });

        describe('when the token was already consumed', () => {
            beforeEach(() => {
                redisService.peek.mockResolvedValue(null);
            });

            it('rejects with refresh_token_reused', async () => {
                await expect(service.refreshTokens(REFRESH_TOKEN)).rejects.toEqual(
                    new DomainException(ErrorCode.REFRESH_TOKEN_REUSED),
                );
            });

            it('revokes the whole family', async () => {
                await service.refreshTokens(REFRESH_TOKEN).catch(() => undefined);

                expect(redisService.invalidatePattern).toHaveBeenCalledWith(
                    CACHE_KEYS.invalidateRefreshFamily(FAMILY_ID),
                );
            });
        });

        describe('when the user no longer exists', () => {
            beforeEach(() => {
                redisService.peek.mockResolvedValue({ value: USER_ID });
                usersDb.findById.mockResolvedValue(null);
            });

            it('rejects with user_no_longer_exists', async () => {
                await expect(service.refreshTokens(REFRESH_TOKEN)).rejects.toEqual(
                    new DomainException(ErrorCode.USER_NO_LONGER_EXISTS),
                );
            });

            it('revokes the whole family', async () => {
                await service.refreshTokens(REFRESH_TOKEN).catch(() => undefined);

                expect(redisService.invalidatePattern).toHaveBeenCalledWith(
                    CACHE_KEYS.invalidateRefreshFamily(FAMILY_ID),
                );
            });
        });
    });

    describe('logout', () => {
        describe('when the token is malformed', () => {
            it('does nothing', async () => {
                await service.logout(USER_ID, 'garbage' as RefreshToken);

                expect(redisService.peek).not.toHaveBeenCalled();
                expect(redisService.invalidatePattern).not.toHaveBeenCalled();
            });
        });

        describe('when the token is unknown', () => {
            it('does nothing', async () => {
                redisService.peek.mockResolvedValue(null);

                await service.logout(USER_ID, REFRESH_TOKEN);

                expect(redisService.invalidatePattern).not.toHaveBeenCalled();
            });
        });

        describe('when the token belongs to the caller', () => {
            it('revokes the family', async () => {
                redisService.peek.mockResolvedValue({ value: USER_ID });

                await service.logout(USER_ID, REFRESH_TOKEN);

                expect(redisService.invalidatePattern).toHaveBeenCalledWith(
                    CACHE_KEYS.invalidateRefreshFamily(FAMILY_ID),
                );
            });
        });

        describe('when the token belongs to another user', () => {
            beforeEach(() => {
                redisService.peek.mockResolvedValue({ value: OTHER_USER_ID });
            });

            it('rejects with refresh_token_not_owned', async () => {
                await expect(service.logout(USER_ID, REFRESH_TOKEN)).rejects.toEqual(
                    new DomainException(ErrorCode.REFRESH_TOKEN_NOT_OWNED),
                );
            });

            it('leaves the family intact', async () => {
                await service.logout(USER_ID, REFRESH_TOKEN).catch(() => undefined);

                expect(redisService.invalidatePattern).not.toHaveBeenCalled();
            });
        });
    });
});
