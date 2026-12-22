import { fail, isHttpError, redirect } from '@sveltejs/kit';
import type { ActionFailure, RequestEvent } from '@sveltejs/kit';
import { Logger } from './logger';

const logger = new Logger('api-error');

const SERVER_ERROR_TEXT = 'Server error, please try again.';

// Shared API error code -> user copy table; keys must match src/common/exceptions/error-codes.enum.ts.
const MAX_LOGGED_MESSAGE = 200;

const CODE_TEXT: Record<string, string> = {
    sale_after_kickoff:
        'This match has already kicked off, so the sale can no longer be marked as sold.',
    sale_invalid_status_transition: 'This sale cannot move to that status.',
    sale_gift_recipient_required: 'Pick a recipient to gift this sale to.',
    sale_gift_recipient_not_found: 'That gift recipient no longer exists.',
    sale_gift_recipient_not_applicable: 'A recipient only applies to gifted sales.',
    sale_invalid_allocations: 'The pass allocations on this sale are not valid.',
    sale_allocation_pass_mismatch:
        'A pass on this sale belongs to a different season than the match. Set its tickets to 0 or fix the pass, then save again.',
    sale_not_found: 'This sale no longer exists. Reload the page.',
    match_not_found: 'This match no longer exists.',
    sale_listed_price_required: 'A listed price is required for this status.',
    sale_listed_price_not_applicable: 'A listed price does not apply to this status.',
    season_pass_has_allocations:
        'This pass still has sales allocated to it. Remove those allocations first.',
    season_pass_not_found: 'This pass no longer exists. Reload the page.',
    season_pass_forbidden: 'You do not have access to this pass.',
};

export function errorText(err: unknown, fallback: string): string {
    if (!isHttpError(err)) {
        return fallback;
    }

    if (err.status >= 500) {
        return SERVER_ERROR_TEXT;
    }

    return CODE_TEXT[err.body.message] ?? fallback;
}

export function failureFromApiError(
    event: RequestEvent,
    err: unknown,
    fallback: string,
    action: string,
): ActionFailure<{ message: string }> {
    if (isHttpError(err, 401)) {
        const next = encodeURIComponent(event.url.pathname + event.url.search);

        throw redirect(303, `/login?next=${next}`);
    }

    if (isHttpError(err)) {
        const meta = {
            action,
            status: err.status,
            apiMessage: String(err.body.message).slice(0, MAX_LOGGED_MESSAGE),
        };

        if (err.status >= 500) {
            logger.error('api_action_failed', meta);
        } else {
            logger.warn('api_action_failed', meta);
        }
    } else {
        logger.error('api_action_failed', {
            action,
            errorName: err instanceof Error ? err.name : typeof err,
            errorMessage:
                err instanceof Error ? err.message.slice(0, MAX_LOGGED_MESSAGE) : undefined,
        });
    }

    return fail(400, { message: errorText(err, fallback) });
}
