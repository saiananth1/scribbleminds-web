import type { APIRoute } from 'astro';
import { documentsDestination } from '../../../sharing/contracts';
import { signedInEmail } from '../../../sharing/server/auth';
import { InputError, privateResponse, readForm, sameOrigin } from '../../../sharing/server/http';
import { revokeShare } from '../../../sharing/server/shares';

export const prerender = false;
export const ALL: APIRoute = async ({ request, cookies }) => {
  if (request.method !== 'POST') return privateResponse(null, { status: 405, headers: { Allow: 'POST' } });
  if (!sameOrigin(request)) return privateResponse('Request denied.', { status: 403 });
  const email = signedInEmail(cookies);
  if (!email) return privateResponse('Sign in to manage your shared files.', { status: 401 });
  try {
    const data = await readForm(request, 4_096, 'application/x-www-form-urlencoded');
    const id = data.get('id');
    if (typeof id !== 'string' || signedInEmail(cookies) !== email || !revokeShare(email, id)) {
      return privateResponse('Link unavailable.', { status: 404 });
    }
    return privateResponse(null, { status: 303, headers: { Location: documentsDestination(data.get('next')) } });
  } catch (error) {
    if (error instanceof InputError) return privateResponse(error.message, { status: error.status });
    console.error('Unable to revoke a Scribbleminds share.');
    return privateResponse('Sharing is unavailable right now. Try again later.', { status: 503 });
  }
};
