import type { APIRoute } from 'astro';
import { signedInEmail } from '../../../sharing/server/auth';
import { json, privateResponse } from '../../../sharing/server/http';

export const prerender = false;
export const ALL: APIRoute = ({ request, cookies }) => {
  if (request.method !== 'GET') return privateResponse(null, { status: 405, headers: { Allow: 'GET' } });
  return json({ signedIn: Boolean(signedInEmail(cookies)) });
};
