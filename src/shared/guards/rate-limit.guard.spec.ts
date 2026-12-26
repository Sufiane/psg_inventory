import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { mock, MockProxy } from 'vitest-mock-extended';

import { RateLimitGuard } from './rate-limit.guard';
import { DomainException } from '../../common/exceptions/domain.exception';
import { ErrorCode } from '../../common/exceptions/error-codes.enum';
import CACHE_KEYS from '../../redis/CACHE_KEYS';
import { RedisService } from '../../redis/redis.service';
import { RateLimit } from '../decorators/rate-limit.decorator';

class LimitedController {
    @RateLimit({ scope: 'test-scope', limit: 3, windowSec: 60 })
    limited(): void {}

    open(): void {}
}

function buildContext(handler: () => void): ExecutionContext {
    return {
        switchToHttp: () => ({ getRequest: () => ({ ip: '1.2.3.4' }) }),
        getHandler: () => handler,
        getClass: () => LimitedController,
    } as unknown as ExecutionContext;
}

describe('RateLimitGuard', () => {
    let redisService: MockProxy<RedisService>;
    let guard: RateLimitGuard;

    beforeEach(() => {
        redisService = mock<RedisService>();
        guard = new RateLimitGuard(new Reflector(), redisService);
    });

    describe('when the route is not rate limited', () => {
        it('allows without touching redis', async () => {
            const allowed = await guard.canActivate(
                buildContext(LimitedController.prototype.open),
            );

            expect(allowed).toBe(true);
            expect(redisService.incrementWithTtl).not.toHaveBeenCalled();
        });
    });

    describe('when the count is within the limit', () => {
        it('allows and counts per client', async () => {
            redisService.incrementWithTtl.mockResolvedValue(3);

            const allowed = await guard.canActivate(
                buildContext(LimitedController.prototype.limited),
            );

            expect(allowed).toBe(true);
            expect(redisService.incrementWithTtl).toHaveBeenCalledWith(
                CACHE_KEYS.rateLimit('test-scope', '1.2.3.4'),
                60,
            );
        });
    });

    describe('when the count exceeds the limit', () => {
        it('rejects with rate_limited', async () => {
            redisService.incrementWithTtl.mockResolvedValue(4);

            await expect(
                guard.canActivate(buildContext(LimitedController.prototype.limited)),
            ).rejects.toEqual(new DomainException(ErrorCode.RATE_LIMITED));
        });
    });
});
