import type { APIRoute } from 'astro';
import { shareMaxBytes } from '../../../sharing/contracts';
import { consumeRate, signedInEmail } from '../../../sharing/server/auth';
import { database, now } from '../../../sharing/server/config';
import { transaction } from '../../../sharing/server/database.mjs';
import { InputError, json, privateResponse, readForm, sameOrigin } from '../../../sharing/server/http';
import { createShare, prepareShare } from '../../../sharing/server/shares';

export const prerender = false;
let uploadsInProgress = 0;

export const ALL: APIRoute = async ({ request, cookies }) => {
  if (request.method !== 'POST') return privateResponse(null, { status: 405, headers: { Allow: 'POST' } });
  if (!sameOrigin(request)) return json({ error: 'Request denied.' }, 403);
  try {
    const email = signedInEmail(cookies);
    if (!email) return json({ error: 'Sign in to create a private link.' }, 401);
    if (uploadsInProgress >= 2) return json({ error: 'Uploads are busy. Try again in a moment.' }, 503);
    const time = now();
    const allowed = transaction(database(), () => consumeRate(`upload:account:${email}`, time, 30) && consumeRate('upload:all', time, 150));
    if (!allowed) return json({ error: 'Too many upload attempts. Try again later.' }, 429);
    uploadsInProgress += 1;
    try {
      const data = await readForm(request, shareMaxBytes + 16_384, 'multipart/form-data');
      const upload = await prepareShare(data);
      if (signedInEmail(cookies) !== email) return json({ error: 'Sign in to create a private link.' }, 401);
      return json(createShare(email, upload), 201);
    } finally {
      uploadsInProgress -= 1;
    }
  } catch (error) {
    if (error instanceof InputError) return json({ error: error.message }, error.status);
    console.error('Unable to create a Scribbleminds share.');
    return json({ error: 'Sharing is unavailable right now. Try again later.' }, 503);
  }
};
