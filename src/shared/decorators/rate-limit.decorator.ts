import { CustomDecorator, SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'rateLimit';

export type RateLimitOptions = {
    scope: string;
    limit: number;
    windowSec: number;
};

export const RateLimit = (options: RateLimitOptions): CustomDecorator<string> =>
    SetMetadata(RATE_LIMIT_KEY, options);
