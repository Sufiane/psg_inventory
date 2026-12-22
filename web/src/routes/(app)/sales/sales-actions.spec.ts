import { error, isRedirect } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => vi.fn());

vi.mock('$lib/api', () => ({ api }));
vi.mock('$lib/logger', () => ({
    Logger: class {
        warn = vi.fn();
        error = vi.fn();
    },
}));

import { actions } from './+page.server';
import type { Actions } from './$types';

type UpdateEvent = Parameters<NonNullable<Actions['update']>>[0];

function runUpdate(): Promise<unknown> {
    const form = new FormData();

    form.set('saleId', '3f1b8f6e-6a43-4c1e-9d0a-2b7c1c6a9e11');
    form.set('status', 'SOLD');

    const event = {
        request: { formData: async (): Promise<FormData> => form },
        url: new URL('http://localhost/sales?edit=abc'),
    } as unknown as UpdateEvent;

    return Promise.resolve(actions.update!(event));
}

function throwingApi(status: number, message: string): void {
    api.mockImplementation(async () => {
        error(status as 400, message);
    });
}

describe('sales update action', () => {
    beforeEach(() => {
        api.mockReset();
    });

    describe('when the API refuses with a known code', () => {
        it('returns the mapped copy instead of Update failed.', async () => {
            throwingApi(400, 'sale_allocation_pass_mismatch');

            const result = await runUpdate();

            expect(result).toMatchObject({ status: 400 });
            expect((result as { data: { message: string } }).data.message).toContain(
                'different season',
            );
        });
    });

    describe('when the API answers 500', () => {
        it('returns the server error copy', async () => {
            throwingApi(500, 'Request failed (500)');

            const result = await runUpdate();

            expect((result as { data: { message: string } }).data.message).toBe(
                'Server error, please try again.',
            );
        });
    });

    describe('when the API answers 401', () => {
        it('redirects to login with the current path', async () => {
            throwingApi(401, 'Unauthorized');

            const caught = await runUpdate().catch((thrown: unknown) => thrown);

            expect(isRedirect(caught)).toBe(true);
            expect(caught).toMatchObject({
                status: 303,
                location: '/login?next=%2Fsales%3Fedit%3Dabc',
            });
        });
    });
});
