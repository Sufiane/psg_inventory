import { error, isHttpError, isRedirect } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorText, failureFromApiError } from './api-error';

const warn = vi.hoisted(() => vi.fn());
const logError = vi.hoisted(() => vi.fn());

vi.mock('./logger', () => ({
    Logger: class {
        warn = warn;
        error = logError;
    },
}));

function captureHttpError(status: number, message: string): unknown {
    try {
        error(status as 400, message);
    } catch (thrown) {
        return thrown;
    }

    throw new Error('error() did not throw');
}

function fakeEvent(pathname: string, search = ''): RequestEvent {
    return { url: { pathname, search } } as unknown as RequestEvent;
}

describe('errorText', () => {
    describe('when given an HttpError', () => {
        it('is recognised although it is not an Error instance', () => {
            const thrown = captureHttpError(400, 'sale_not_found');

            expect(thrown instanceof Error).toBe(false);
            expect(isHttpError(thrown)).toBe(true);
        });
    });

    describe('when given an HttpError with a known code', () => {
        it('returns the mapped copy', () => {
            const thrown = captureHttpError(400, 'sale_allocation_pass_mismatch');

            expect(errorText(thrown, 'Update failed.')).toContain('different season');
        });
    });

    describe('when given an HttpError with an unknown code', () => {
        it('returns the fallback, not the raw code', () => {
            const thrown = captureHttpError(400, 'some_new_code');

            expect(errorText(thrown, 'Update failed.')).toBe('Update failed.');
        });
    });

    describe('when given a 5xx HttpError', () => {
        it('returns the generic server error copy', () => {
            const thrown = captureHttpError(500, 'Request failed (500)');

            expect(errorText(thrown, 'Update failed.')).toBe(
                'Server error, please try again.',
            );
        });

        it('ignores a known code in the body', () => {
            const thrown = captureHttpError(503, 'sale_not_found');

            expect(errorText(thrown, 'Update failed.')).toBe(
                'Server error, please try again.',
            );
        });
    });

    describe('when given a season pass code', () => {
        it('returns the allocations copy', () => {
            const thrown = captureHttpError(409, 'season_pass_has_allocations');

            expect(errorText(thrown, 'x')).toContain('allocated');
        });
    });

    describe('when given a plain Error', () => {
        it('returns the fallback', () => {
            expect(errorText(new Error('fetch failed'), 'Update failed.')).toBe(
                'Update failed.',
            );
        });
    });

    describe('when given a non-error value', () => {
        it('returns the fallback', () => {
            expect(errorText('boom', 'Update failed.')).toBe('Update failed.');
            expect(errorText(undefined, 'Update failed.')).toBe('Update failed.');
        });
    });
});

describe('failureFromApiError', () => {
    beforeEach(() => {
        warn.mockClear();
        logError.mockClear();
    });

    describe('when the API answered 401', () => {
        it('redirects to login with the current path', () => {
            const thrown = captureHttpError(401, 'Unauthorized');
            let caught: unknown;

            try {
                failureFromApiError(
                    fakeEvent('/sales', '?year=2026'),
                    thrown,
                    'x',
                    'sales.update',
                );
            } catch (redirected) {
                caught = redirected;
            }

            expect(isRedirect(caught)).toBe(true);
            expect(caught).toMatchObject({
                status: 303,
                location: '/login?next=%2Fsales%3Fyear%3D2026',
            });
        });
    });

    describe('when the API answered a known 400 code', () => {
        it('returns a 400 failure with the mapped copy and logs the status', () => {
            const thrown = captureHttpError(400, 'sale_after_kickoff');

            const result = failureFromApiError(
                fakeEvent('/sales'),
                thrown,
                'Update failed.',
                'sales.update',
            );

            expect(result.status).toBe(400);
            expect(result.data.message).toContain('already kicked off');
            expect(warn).toHaveBeenCalledWith(
                'api_action_failed',
                expect.objectContaining({
                    action: 'sales.update',
                    status: 400,
                    apiMessage: 'sale_after_kickoff',
                }),
            );
        });
    });

    describe('when the API answered 500', () => {
        it('returns a 400 failure with the server error copy and logs status 500', () => {
            const thrown = captureHttpError(500, 'Request failed (500)');

            const result = failureFromApiError(
                fakeEvent('/sales'),
                thrown,
                'Update failed.',
                'sales.update',
            );

            expect(result.data.message).toBe('Server error, please try again.');
            expect(logError).toHaveBeenCalledWith(
                'api_action_failed',
                expect.objectContaining({ status: 500 }),
            );
            expect(warn).not.toHaveBeenCalled();
        });
    });

    describe('when the failure is not an HttpError', () => {
        it('returns the fallback and logs name and message only', () => {
            const result = failureFromApiError(
                fakeEvent('/sales'),
                new TypeError('fetch failed'),
                'Update failed.',
                'sales.update',
            );

            expect(result.data.message).toBe('Update failed.');
            expect(logError).toHaveBeenCalledWith('api_action_failed', {
                action: 'sales.update',
                errorName: 'TypeError',
                errorMessage: 'fetch failed',
            });
        });
    });

    describe('when the API message is very long', () => {
        it('truncates the logged message', () => {
            failureFromApiError(
                fakeEvent('/sales'),
                captureHttpError(400, 'x'.repeat(500)),
                'Update failed.',
                'sales.update',
            );

            const meta = warn.mock.calls[0][1] as { apiMessage: string };

            expect(meta.apiMessage).toHaveLength(200);
        });
    });
});
