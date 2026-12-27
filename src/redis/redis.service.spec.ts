import { ConfigService } from '@nestjs/config';
import type { CacheKey, CacheKeyPattern } from '@psg/shared/cache';

import { RedisService } from './redis.service';

const evalMock = vi.fn();
const incrMock = vi.fn();
const expireMock = vi.fn();
const setMock = vi.fn();
const delMock = vi.fn();
const scanIteratorMock = vi.fn();

vi.mock('redis', () => ({
    createClient: vi.fn().mockImplementation(() => ({
        connect: vi.fn().mockResolvedValue(undefined),
        quit: vi.fn().mockResolvedValue(undefined),
        eval: evalMock,
        incr: incrMock,
        expire: expireMock,
        set: setMock,
        del: delMock,
        scanIterator: scanIteratorMock,
    })),
}));

const RATE_LIMIT_KEY = 'ask:user:id:u1:hour:2026083014' as CacheKey<number>;

describe('RedisService', () => {
    let service: RedisService;

    beforeEach(() => {
        vi.clearAllMocks();
        service = new RedisService(
            new ConfigService({ REDIS_URL: 'redis://localhost:6379' }),
        );
    });

    describe('incrementWithTtl', () => {
        it('increments and sets the ttl atomically via a single round trip', async () => {
            evalMock.mockResolvedValue(1);

            const count = await service.incrementWithTtl(RATE_LIMIT_KEY, 3600);

            expect(count).toBe(1);
            expect(evalMock).toHaveBeenCalledTimes(1);
            expect(incrMock).not.toHaveBeenCalled();
            expect(expireMock).not.toHaveBeenCalled();
        });

        it('scopes the script to the given key and ttl', async () => {
            evalMock.mockResolvedValue(5);

            await service.incrementWithTtl(RATE_LIMIT_KEY, 3600);

            const options = evalMock.mock.calls[0]![1] as {
                keys: string[];
                arguments: string[];
            };

            expect(options.keys).toEqual([RATE_LIMIT_KEY]);
            expect(options.arguments).toEqual(['3600']);
        });

        describe('when redis is unavailable', () => {
            beforeEach(() => {
                evalMock.mockRejectedValue(new Error('connect ECONNREFUSED'));
            });

            it('propagates the failure rather than swallowing it', async () => {
                // No per-call try/catch here by design: every other RedisService
                // caller in this app (accounting.service.ts, sales.service.ts,
                // admin.service.ts) lets a Redis failure bubble up uncaught, and
                // AllExceptionsFilter -> toHttpException already turns any
                // unmapped error into a logged, structured 500
                // (ErrorCode.INTERNAL_ERROR) rather than a raw leak. Swallowing
                // it here would be the inconsistent choice.
                await expect(
                    service.incrementWithTtl(RATE_LIMIT_KEY, 3600),
                ).rejects.toThrow('connect ECONNREFUSED');
            });
        });
    });

    describe('tryAcquireLock', () => {
        describe('when the key is free', () => {
            beforeEach(() => {
                setMock.mockResolvedValue('OK');
            });

            it('returns a token', async () => {
                const token = await service.tryAcquireLock('lock:job', 30);

                expect(typeof token).toBe('string');
            });

            it('sets the key with NX and the ttl', async () => {
                const token = await service.tryAcquireLock('lock:job', 30);

                expect(setMock).toHaveBeenCalledWith('lock:job', token, {
                    NX: true,
                    EX: 30,
                });
            });
        });

        describe('when the key is taken', () => {
            beforeEach(() => {
                setMock.mockResolvedValue(null);
            });

            it('returns null', async () => {
                await expect(service.tryAcquireLock('lock:job', 30)).resolves.toBeNull();
            });
        });
    });

    describe('releaseLock', () => {
        it('deletes only on a matching token, in one script', async () => {
            evalMock.mockResolvedValue(1);

            await service.releaseLock('lock:job', 'token-1');

            expect(evalMock).toHaveBeenCalledTimes(1);
            expect(evalMock.mock.calls[0]![1]).toEqual({
                keys: ['lock:job'],
                arguments: ['token-1'],
            });
        });

        describe('when the token matched', () => {
            it('returns true', async () => {
                evalMock.mockResolvedValue(1);

                await expect(service.releaseLock('lock:job', 'token-1')).resolves.toBe(
                    true,
                );
            });
        });

        describe('when the lock belongs to someone else', () => {
            it('returns false', async () => {
                evalMock.mockResolvedValue(0);

                await expect(service.releaseLock('lock:job', 'stale')).resolves.toBe(
                    false,
                );
            });
        });
    });

    describe('invalidatePattern', () => {
        const pattern = 'accounting:v2:user:id:u1:*' as CacheKeyPattern;

        describe('when the scan yields batches of keys', () => {
            beforeEach(() => {
                scanIteratorMock.mockReturnValue(
                    (async function* (): AsyncGenerator<string[]> {
                        yield ['k1', 'k2'];
                        yield ['k3'];
                    })(),
                );
            });

            it('deletes every key in one call', async () => {
                await service.invalidatePattern(pattern);

                expect(scanIteratorMock).toHaveBeenCalledWith({ MATCH: pattern });
                expect(delMock).toHaveBeenCalledTimes(1);
                expect(delMock).toHaveBeenCalledWith(['k1', 'k2', 'k3']);
            });
        });

        describe('when the scan yields nothing', () => {
            beforeEach(() => {
                scanIteratorMock.mockReturnValue(
                    (async function* (): AsyncGenerator<string[]> {})(),
                );
            });

            it('does not call del', async () => {
                await service.invalidatePattern(pattern);

                expect(delMock).not.toHaveBeenCalled();
            });
        });
    });

    describe('decrement', () => {
        it('decrements atomically via a single round trip', async () => {
            evalMock.mockResolvedValue(4);

            await service.decrement(RATE_LIMIT_KEY);

            expect(evalMock).toHaveBeenCalledTimes(1);
        });

        it('scopes the script to the given key', async () => {
            evalMock.mockResolvedValue(4);

            await service.decrement(RATE_LIMIT_KEY);

            const options = evalMock.mock.calls[0]![1] as { keys: string[] };

            expect(options.keys).toEqual([RATE_LIMIT_KEY]);
        });

        describe('when redis is unavailable', () => {
            beforeEach(() => {
                evalMock.mockRejectedValue(new Error('connect ECONNREFUSED'));
            });

            it('propagates the failure rather than swallowing it', async () => {
                await expect(service.decrement(RATE_LIMIT_KEY)).rejects.toThrow(
                    'connect ECONNREFUSED',
                );
            });
        });
    });
});
