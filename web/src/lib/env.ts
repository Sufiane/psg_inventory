import type { RequestEvent } from '@sveltejs/kit';
import { BACKEND_URL } from '$app/env/private';

export function backendUrl(event: RequestEvent): string {
    const fromPlatform = event.platform?.env?.BACKEND_URL;
    const fromProcess = BACKEND_URL;
    const url = fromPlatform ?? fromProcess;

    if (!url) {
        throw new Error('BACKEND_URL is not set');
    }

    return url.replace(/\/+$/, '');
}
