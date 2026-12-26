import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ISalesDbService } from '../../db/sales/sales.db.interface';
import { RedisService } from '../../redis/redis.service';

export const CANCEL_SALES_LOCK_KEY = 'lock:cron:cancel-sales';
export const CANCEL_SALES_LOCK_TTL_SECONDS = 300;

@Injectable()
export class CancelSalesService {
    private readonly logger = new Logger(CancelSalesService.name);

    constructor(
        private readonly salesDbService: ISalesDbService,
        private readonly redisService: RedisService,
    ) {}

    @Cron('0 0 * * *')
    async cancelSales(): Promise<void> {
        const token = await this.redisService.tryAcquireLock(
            CANCEL_SALES_LOCK_KEY,
            CANCEL_SALES_LOCK_TTL_SECONDS,
        );

        if (token == null) {
            this.logger.log('cancel_sales_lock_held: skipping run');

            return;
        }

        try {
            await this.salesDbService.cancelMany();
        } finally {
            const released = await this.redisService
                .releaseLock(CANCEL_SALES_LOCK_KEY, token)
                .catch((error: unknown) => {
                    this.logger.warn(
                        `cancel_sales_lock_release_failed: ${String(error)}`,
                    );

                    return true;
                });

            if (!released) {
                this.logger.warn('cancel_sales_lock_expired_before_release');
            }
        }
    }
}
