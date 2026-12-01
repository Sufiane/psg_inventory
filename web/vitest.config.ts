import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import { kitAlias } from './vite.config.ts';

// Server-side unit tests only (+page.server.ts actions/helpers, $lib
// utilities). The sveltekit() plugin is what resolves `$lib`, `$app`,
// `$env/dynamic/*` and the `@psg/shared/*` alias the same way `vite dev` /
// `vite build` do, so route files can be imported unmodified.
export default defineConfig({
    plugins: [sveltekit({ alias: kitAlias })],
    test: {
        environment: 'node',
        include: ['src/**/*.spec.ts'],
    },
});
