import type { APIRoute } from 'astro';
import { signOut } from '../../../sharing/server/auth';
import { privateResponse, sameOrigin } from '../../../sharing/server/http';

export const prerender = false;
export const ALL: APIRoute = ({ request, cookies }) => {
  if (request.method !== 'POST') return privateResponse(null, { status: 405, headers: { Allow: 'POST' } });
  if (!sameOrigin(request)) return privateResponse('Request denied.', { status: 403 });
  signOut(cookies);
  return privateResponse(null, { status: 303, headers: { Location: '/shared-files/' } });
};
