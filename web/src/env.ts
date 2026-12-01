import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
    BACKEND_URL: {
        schema: (value: string | undefined): string | undefined => value,
    },
});
