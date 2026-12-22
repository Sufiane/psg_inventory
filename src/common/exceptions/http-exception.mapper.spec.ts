import {
    BadRequestException,
    ConflictException,
    InternalServerErrorException,
    NotFoundException,
} from '@nestjs/common';

import { toHttpException } from './http-exception.mapper';
import { DomainException } from './domain.exception';
import { ErrorCode } from './error-codes.enum';

describe('toHttpException', () => {
    describe('when the error is SALE_NOT_FOUND', () => {
        it('maps to 404 — the wire contract of every sale not-found path', () => {
            const result = toHttpException(new DomainException(ErrorCode.SALE_NOT_FOUND));

            expect(result).toBeInstanceOf(NotFoundException);
            expect(result.getStatus()).toBe(404);
        });
    });

    describe('when the error is EMAIL_ALREADY_EXISTS', () => {
        it('maps to 409 — unchanged by Tasks 3 and 4', () => {
            const result = toHttpException(
                new DomainException(ErrorCode.EMAIL_ALREADY_EXISTS),
            );

            expect(result).toBeInstanceOf(ConflictException);
            expect(result.getStatus()).toBe(409);
        });
    });

    describe('when the error is SALE_LISTED_PRICE_REQUIRED', () => {
        it('maps to 400', () => {
            const result = toHttpException(
                new DomainException(ErrorCode.SALE_LISTED_PRICE_REQUIRED),
            );

            expect(result).toBeInstanceOf(BadRequestException);
            expect(result.getStatus()).toBe(400);
        });
    });

    describe('when the error is not a DomainException', () => {
        it('collapses to a 500 with the internal error code', () => {
            const result = toHttpException(new Error('boom'));

            expect(result).toBeInstanceOf(InternalServerErrorException);
            expect(result.getResponse()).toEqual(
                new InternalServerErrorException(ErrorCode.INTERNAL_ERROR).getResponse(),
            );
        });
    });
});
