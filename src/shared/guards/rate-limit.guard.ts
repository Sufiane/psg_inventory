import { CanActivate, ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { DomainException } from '../../common/exceptions/domain.exception';
import { ErrorCode } from '../../common/exceptions/error-codes.enum';
import CACHE_KEYS from '../../redis/CACHE_KEYS';
import { RedisService } from '../../redis/redis.service';
import { RATE_LIMIT_KEY, RateLimitOptions } from '../decorators/rate-limit.decorator';

@Injectable()
export class RateLimitGuard implements CanActivate {
    private readonly logger = new Logger(RateLimitGuard.name);

    constructor(
        private readonly reflector: Reflector,
        private readonly redisService: RedisService,
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(
            RATE_LIMIT_KEY,
            [context.getHandler(), context.getClass()],
        );

        if (!options) {
            return true;
        }

        const request = context.switchToHttp().getRequest<Request>();
        const clientId = request.ip ?? 'unknown';
        const count = await this.redisService.incrementWithTtl(
            CACHE_KEYS.rateLimit(options.scope, clientId),
            options.windowSec,
        );

        if (count > options.limit) {
            this.logger.warn(
                `rate limit exceeded scope=${options.scope} client=${clientId} count=${count} limit=${options.limit}`,
            );

            throw new DomainException(ErrorCode.RATE_LIMITED);
        }

        return true;
    }
}
