import type { APIRoute } from 'astro';
import { documentsDestination } from '../../../sharing/contracts';
import { signOut } from '../../../sharing/server/auth';
import { privateResponse, readForm, sameOrigin } from '../../../sharing/server/http';

export const prerender = false;
export const ALL: APIRoute = async ({ request, cookies }) => {
  if (request.method !== 'POST') return privateResponse(null, { status: 405, headers: { Allow: 'POST' } });
  if (!sameOrigin(request)) return privateResponse('Request denied.', { status: 403 });
  const isForm = request.headers.get('content-type')?.includes('application/x-www-form-urlencoded');
  const data = isForm ? await readForm(request, 1_024, 'application/x-www-form-urlencoded').catch(() => null) : null;
  signOut(cookies);
  return privateResponse(null, { status: 303, headers: { Location: documentsDestination(data?.get('next') ?? null) } });
};
