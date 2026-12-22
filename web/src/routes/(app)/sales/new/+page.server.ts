import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { api } from '$lib/api';
import { failureFromApiError } from '$lib/api-error';
import { splitByKickoff } from '$lib/matches';
import { parseAllocationsFromForm } from '$lib/sale-allocations';
import { validateWholeEuro } from '$lib/whole-euro';
import type { FormattedMatch, SeasonPass } from '$lib/types';

export const load: PageServerLoad = async (event) => {
    const [allMatches, passes] = await Promise.all([
        api<FormattedMatch[]>(event, '/matches/current-season'),
        api<SeasonPass[]>(event, '/season-passes'),
    ]);
    const presetMatchId = event.url.searchParams.get('matchId');
    // The endpoint returns the whole calendar season, earliest-first, matches
    // already played included. A sale can only ever be logged against a match
    // that has not kicked off (updateSale's kickoff guard), so the picker only
    // ever offers `upcoming`.
    const { upcoming } = splitByKickoff(allMatches, new Date());

    return { matches: upcoming, presetMatchId, passes };
};

export const actions: Actions = {
    default: async (event) => {
        const form = await event.request.formData();
        const matchId = form.get('matchId');
        const listedPrice = Number(form.get('listedPrice'));
        const investRaw = form.get('invest');
        const invest =
            investRaw !== null && investRaw !== '' ? Number(investRaw) : undefined;
        const allocations = parseAllocationsFromForm(form);

        if (typeof matchId !== 'string' || matchId.length === 0) {
            return fail(400, { message: 'Match is required.' });
        }

        if (allocations.length === 0) {
            return fail(400, {
                message: 'Pick at least one pass and how many tickets it contributes.',
            });
        }

        const listedPriceError = validateWholeEuro('listedPrice', listedPrice);

        if (listedPriceError !== null) {
            return fail(400, { message: listedPriceError });
        }

        const investError =
            invest === undefined ? null : validateWholeEuro('invest', invest);

        if (investError !== null) {
            return fail(400, { message: investError });
        }

        try {
            await api<{ id: string }>(event, '/sales', {
                method: 'POST',
                json: {
                    matchId,
                    allocations,
                    listedPrice,
                    ...(invest !== undefined ? { invest } : {}),
                },
            });
        } catch (err) {
            return failureFromApiError(event, err, 'Failed to create sale.', 'sales.new');
        }

        throw redirect(303, '/sales');
    },
};
