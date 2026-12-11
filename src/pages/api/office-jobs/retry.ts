import type { APIRoute } from 'astro';
import { officePollStartMs } from '../../../tools/office/limits';
import { InputError, json, privateResponse } from '../../../sharing/server/http';
import { JobInputError, retryJob } from '../../../office/server/jobs';

export const prerender = false;

export const ALL: APIRoute = async ({ request }) => {
  try {
    if (request.method !== 'POST') {
      return privateResponse(null, { status: 405, headers: { Allow: 'POST' } });
    }
    if (request.headers.get('Origin') !== new URL(request.url).origin) {
      return json({ error: 'Request denied.' }, 403);
    }
    let id = '';
    try {
      id = String((await request.json() as { id?: unknown }).id ?? '');
    } catch {
      throw new JobInputError('Unknown conversion job.', 400);
    }
    const job = await retryJob(id);
    return json({ id: job.id, status: job.status, pollAfterMs: officePollStartMs }, 202);
  } catch (error) {
    if (error instanceof JobInputError) return json({ error: error.message }, error.status);
    if (error instanceof InputError) return json({ error: error.message }, error.status);
    console.error('Unable to retry the Office conversion job.');
    return json({ error: 'Conversion is unavailable right now. Try again later.' }, 503);
  }
};
