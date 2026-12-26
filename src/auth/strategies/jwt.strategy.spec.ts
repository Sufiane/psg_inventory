import { ConfigService } from '@nestjs/config';
import { mock, MockProxy } from 'vitest-mock-extended';
import type { UserId } from '@psg/shared/ids';

import { JwtStrategy } from './jwt.strategy';
import { IUsersDbService, UserRecord } from '../../db/users/users.db.interface';

const USER_ID = 'user-1' as UserId;

describe('JwtStrategy', () => {
    let usersDb: MockProxy<IUsersDbService>;
    let strategy: JwtStrategy;

    beforeEach(() => {
        usersDb = mock<IUsersDbService>();

        const configService = {
            get: () => 'test-secret',
        } as unknown as ConfigService<{ JWT_SECRET: string }, true>;

        strategy = new JwtStrategy(usersDb, configService);
    });

    describe('validate', () => {
        describe('when the subject exists', () => {
            beforeEach(() => {
                usersDb.findById.mockResolvedValue({
                    id: USER_ID,
                    email: 'fan@psg.fr',
                    firstName: 'Kylian',
                    password: 'hashed',
                    updatedAt: new Date(),
                } as unknown as UserRecord);
            });

            it('looks the user up by id', async () => {
                await strategy.validate({ sub: USER_ID });

                expect(usersDb.findById).toHaveBeenCalledWith(USER_ID);
            });

            it('returns the user without password or updatedAt', async () => {
                const result = await strategy.validate({ sub: USER_ID });

                expect(result).toEqual({
                    id: USER_ID,
                    email: 'fan@psg.fr',
                    firstName: 'Kylian',
                });
            });
        });

        describe('when the subject does not exist', () => {
            it('returns undefined', async () => {
                usersDb.findById.mockResolvedValue(null);

                expect(await strategy.validate({ sub: USER_ID })).toBeUndefined();
            });
        });
    });
});
