import {
    ArgumentsHost,
    InternalServerErrorException,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { Mock, MockInstance } from 'vitest';

import { DomainException } from '../exceptions/domain.exception';
import { ErrorCode } from '../exceptions/error-codes.enum';
import { AllExceptionsFilter } from './all-exceptions.filter';

const REQUEST_ID = 'req-123';

function buildHost(): {
    host: ArgumentsHost;
    status: Mock;
    json: Mock;
} {
    const json: Mock = vi.fn();
    const status: Mock = vi.fn().mockReturnValue({ json });
    const request = {
        id: REQUEST_ID,
        method: 'POST',
        originalUrl: '/sales/42?token=secret',
        headers: { authorization: 'Bearer secret' },
        body: { password: 'hunter2' },
    };
    const host = {
        switchToHttp: () => ({
            getResponse: (): { status: Mock } => ({ status }),
            getRequest: (): typeof request => request,
        }),
    } as unknown as ArgumentsHost;

    return { host, status, json };
}

function firstCall(spy: MockInstance): [string, string] {
    return spy.mock.calls[0] as [string, string];
}

describe('AllExceptionsFilter', () => {
    let filter: AllExceptionsFilter;
    let errorSpy: MockInstance;

    beforeEach(() => {
        filter = new AllExceptionsFilter();
        errorSpy = vi
            .spyOn(Logger.prototype, 'error')
            .mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('when an unmapped Error is thrown', () => {
        const failure = new Error('boom');

        it('responds 500 with the internal error code', () => {
            const { host, status, json } = buildHost();

            filter.catch(failure, host);

            expect(status).toHaveBeenCalledWith(500);
            expect(json).toHaveBeenCalledWith(
                new InternalServerErrorException(ErrorCode.INTERNAL_ERROR).getResponse(),
            );
        });

        it('logs once at error level with stack, method, path and request id', () => {
            const { host } = buildHost();

            filter.catch(failure, host);

            expect(errorSpy).toHaveBeenCalledTimes(1);
            const [message, stack] = firstCall(errorSpy);

            expect(message).toContain('POST');
            expect(message).toContain('/sales/42');
            expect(message).toContain(REQUEST_ID);
            expect(message).toContain('boom');
            expect(stack).toBe(failure.stack);
        });

        it('never logs the query string, headers or body', () => {
            const { host } = buildHost();

            filter.catch(failure, host);

            const logged = JSON.stringify(errorSpy.mock.calls);

            expect(logged).not.toContain('secret');
            expect(logged).not.toContain('hunter2');
        });
    });

    describe('when a non-Error value is thrown', () => {
        it('responds 500 and logs once with the request id', () => {
            const { host, status } = buildHost();

            filter.catch('weird', host);

            expect(status).toHaveBeenCalledWith(500);
            expect(errorSpy).toHaveBeenCalledTimes(1);
            expect(firstCall(errorSpy)[0]).toContain(REQUEST_ID);
        });
    });

    describe('when a DomainException maps to a 5xx', () => {
        it('logs the original exception stack at error level', () => {
            const { host, status } = buildHost();
            const failure = new DomainException(ErrorCode.MATCH_CREATION_FAILED);

            filter.catch(failure, host);

            expect(status).toHaveBeenCalledWith(500);
            expect(errorSpy).toHaveBeenCalledTimes(1);
            expect(firstCall(errorSpy)[0]).toContain(ErrorCode.MATCH_CREATION_FAILED);
            expect(firstCall(errorSpy)[1]).toBe(failure.stack);
        });
    });

    describe('when an HttpException with a 5xx status is thrown', () => {
        it('logs at error level', () => {
            const { host, status } = buildHost();

            filter.catch(new InternalServerErrorException('kaput'), host);

            expect(status).toHaveBeenCalledWith(500);
            expect(errorSpy).toHaveBeenCalledTimes(1);
        });
    });

    describe('when a DomainException maps to a 4xx', () => {
        it('responds with the mapped status without logging at error level', () => {
            const { host, status } = buildHost();

            filter.catch(new DomainException(ErrorCode.SALE_NOT_FOUND), host);

            expect(status).toHaveBeenCalledWith(404);
            expect(errorSpy).not.toHaveBeenCalled();
        });
    });

    describe('when an HttpException with a 4xx status is thrown', () => {
        it('passes it through without logging at error level', () => {
            const { host, status } = buildHost();

            filter.catch(new NotFoundException('nope'), host);

            expect(status).toHaveBeenCalledWith(404);
            expect(errorSpy).not.toHaveBeenCalled();
        });
    });
});
