import {
    BadGatewayException,
    BadRequestException,
    ConflictException,
    ForbiddenException,
    HttpException,
    HttpStatus,
    InternalServerErrorException,
    NotFoundException,
    UnauthorizedException,
    UnprocessableEntityException,
} from '@nestjs/common';

import { DomainException } from './domain.exception';
import { ErrorCode } from './error-codes.enum';

const map: Record<ErrorCode, () => HttpException> = {
    [ErrorCode.MATCH_NOT_FOUND]: () => new NotFoundException(ErrorCode.MATCH_NOT_FOUND),
    [ErrorCode.SALE_NOT_FOUND]: () => new NotFoundException(ErrorCode.SALE_NOT_FOUND),
    [ErrorCode.UNKNOWN_COMPETITION]: () =>
        new BadRequestException(ErrorCode.UNKNOWN_COMPETITION),
    [ErrorCode.MATCH_CREATION_FAILED]: () =>
        new InternalServerErrorException(ErrorCode.MATCH_CREATION_FAILED),
    [ErrorCode.COULD_NOT_LOAD_MATCHES]: () =>
        new InternalServerErrorException(ErrorCode.COULD_NOT_LOAD_MATCHES),
    [ErrorCode.INTERNAL_ERROR]: () =>
        new InternalServerErrorException(ErrorCode.INTERNAL_ERROR),
    [ErrorCode.EMAIL_ALREADY_EXISTS]: () =>
        new ConflictException(ErrorCode.EMAIL_ALREADY_EXISTS),
    [ErrorCode.SALE_AFTER_KICKOFF]: () =>
        new BadRequestException(ErrorCode.SALE_AFTER_KICKOFF),
    [ErrorCode.SEASON_PASS_NOT_FOUND]: () =>
        new NotFoundException(ErrorCode.SEASON_PASS_NOT_FOUND),
    [ErrorCode.SEASON_PASS_FORBIDDEN]: () =>
        new ForbiddenException(ErrorCode.SEASON_PASS_FORBIDDEN),
    [ErrorCode.SEASON_PASS_HAS_ALLOCATIONS]: () =>
        new ConflictException(ErrorCode.SEASON_PASS_HAS_ALLOCATIONS),
    [ErrorCode.SALE_INVALID_ALLOCATIONS]: () =>
        new BadRequestException(ErrorCode.SALE_INVALID_ALLOCATIONS),
    [ErrorCode.SALE_ALLOCATION_PASS_MISMATCH]: () =>
        new BadRequestException(ErrorCode.SALE_ALLOCATION_PASS_MISMATCH),
    [ErrorCode.SALE_GIFT_RECIPIENT_REQUIRED]: () =>
        new BadRequestException(ErrorCode.SALE_GIFT_RECIPIENT_REQUIRED),
    [ErrorCode.SALE_GIFT_RECIPIENT_NOT_FOUND]: () =>
        new NotFoundException(ErrorCode.SALE_GIFT_RECIPIENT_NOT_FOUND),
    [ErrorCode.SALE_INVALID_STATUS_TRANSITION]: () =>
        new BadRequestException(ErrorCode.SALE_INVALID_STATUS_TRANSITION),
    [ErrorCode.SALE_GIFT_RECIPIENT_NOT_APPLICABLE]: () =>
        new BadRequestException(ErrorCode.SALE_GIFT_RECIPIENT_NOT_APPLICABLE),
    [ErrorCode.SALE_LISTED_PRICE_REQUIRED]: () =>
        new BadRequestException(ErrorCode.SALE_LISTED_PRICE_REQUIRED),
    [ErrorCode.SALE_LISTED_PRICE_NOT_APPLICABLE]: () =>
        new BadRequestException(ErrorCode.SALE_LISTED_PRICE_NOT_APPLICABLE),
    [ErrorCode.IMPORT_CSV_INVALID]: () =>
        new BadRequestException(ErrorCode.IMPORT_CSV_INVALID),
    [ErrorCode.IMPORT_ROWS_INVALID]: () =>
        new BadRequestException(ErrorCode.IMPORT_ROWS_INVALID),
    [ErrorCode.IMPORT_PASSES_MIXED_SEASONS]: () =>
        new BadRequestException(ErrorCode.IMPORT_PASSES_MIXED_SEASONS),
    [ErrorCode.USER_NOT_FOUND]: () => new NotFoundException(ErrorCode.USER_NOT_FOUND),
    [ErrorCode.ASK_LLM_UNAVAILABLE]: () =>
        new BadGatewayException(ErrorCode.ASK_LLM_UNAVAILABLE),
    [ErrorCode.ASK_RATE_LIMITED]: () =>
        new HttpException(ErrorCode.ASK_RATE_LIMITED, HttpStatus.TOO_MANY_REQUESTS),
    [ErrorCode.ASK_UNANSWERABLE]: () =>
        new UnprocessableEntityException(ErrorCode.ASK_UNANSWERABLE),
    [ErrorCode.INVALID_REFRESH_TOKEN]: () =>
        new UnauthorizedException(ErrorCode.INVALID_REFRESH_TOKEN),
    [ErrorCode.REFRESH_TOKEN_REUSED]: () =>
        new UnauthorizedException(ErrorCode.REFRESH_TOKEN_REUSED),
    [ErrorCode.USER_NO_LONGER_EXISTS]: () =>
        new UnauthorizedException(ErrorCode.USER_NO_LONGER_EXISTS),
    [ErrorCode.REFRESH_TOKEN_NOT_OWNED]: () =>
        new ForbiddenException(ErrorCode.REFRESH_TOKEN_NOT_OWNED),
    [ErrorCode.RATE_LIMITED]: () =>
        new HttpException(ErrorCode.RATE_LIMITED, HttpStatus.TOO_MANY_REQUESTS),
};

export function toHttpException(e: unknown): HttpException {
    if (e instanceof DomainException) {
        return map[e.code]?.() ?? new InternalServerErrorException(e.code);
    }

    return new InternalServerErrorException(ErrorCode.INTERNAL_ERROR);
}
