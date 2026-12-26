import { Logger } from '@nestjs/common';
import { DeepMockProxy, mockDeep } from 'vitest-mock-extended';

import { ISalesDbService } from '../../db/sales/sales.db.interface';
import { RedisService } from '../../redis/redis.service';
import {
    CANCEL_SALES_LOCK_KEY,
    CANCEL_SALES_LOCK_TTL_SECONDS,
    CancelSalesService,
} from './cancel-sales.service';

describe('CancelSalesService', () => {
    let service: CancelSalesService;
    let salesDb: DeepMockProxy<ISalesDbService>;
    let redis: DeepMockProxy<RedisService>;

    beforeEach(() => {
        salesDb = mockDeep<ISalesDbService>();
        redis = mockDeep<RedisService>();
        service = new CancelSalesService(salesDb, redis);
        vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
        vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    });

    describe('when the lock is acquired', () => {
        beforeEach(() => {
            redis.tryAcquireLock.mockResolvedValue('token-1');
            redis.releaseLock.mockResolvedValue(true);
        });

        it('requests the lock with its key and ttl', async () => {
            await service.cancelSales();

            expect(redis.tryAcquireLock).toHaveBeenCalledWith(
                CANCEL_SALES_LOCK_KEY,
                CANCEL_SALES_LOCK_TTL_SECONDS,
            );
        });

        it('cancels the sales', async () => {
            await service.cancelSales();

            expect(salesDb.cancelMany).toHaveBeenCalledTimes(1);
        });

        it('releases the lock with its token', async () => {
            await service.cancelSales();

            expect(redis.releaseLock).toHaveBeenCalledWith(
                CANCEL_SALES_LOCK_KEY,
                'token-1',
            );
        });

        describe('when cancelling fails', () => {
            beforeEach(() => {
                salesDb.cancelMany.mockRejectedValue(new Error('db_down'));
            });

            it('rethrows the failure', async () => {
                await expect(service.cancelSales()).rejects.toThrow('db_down');
            });

            it('still releases the lock', async () => {
                await service.cancelSales().catch(() => undefined);

                expect(redis.releaseLock).toHaveBeenCalledWith(
                    CANCEL_SALES_LOCK_KEY,
                    'token-1',
                );
            });
        });

        describe('when releasing the lock fails', () => {
            beforeEach(() => {
                redis.releaseLock.mockRejectedValue(new Error('redis_down'));
            });

            it('does not fail the run', async () => {
                await expect(service.cancelSales()).resolves.toBeUndefined();
            });
        });
    });

    describe('when the lock is held elsewhere', () => {
        beforeEach(() => {
            redis.tryAcquireLock.mockResolvedValue(null);
        });

        it('skips cancelling', async () => {
            await service.cancelSales();

            expect(salesDb.cancelMany).not.toHaveBeenCalled();
        });

        it('does not release the lock', async () => {
            await service.cancelSales();

            expect(redis.releaseLock).not.toHaveBeenCalled();
        });
    });
});
