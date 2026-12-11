import { JobInputError } from './jobs.ts';

/**
 * Same-origin gate for the Office job API (Ticket 10).
 *
 * Compares the request Origin against the Host the client actually used
 * (honoring X-Forwarded-Proto behind TLS-terminating hosting like
 * Hostinger). Browsers always send Sec-Fetch-Site; a browser assertion of
 * same-origin/none passes directly. This is stricter and more predictable
 * than comparing against the server-constructed request URL, whose host can
 * differ (for example localhost vs 127.0.0.1) depending on how the adapter
 * binds. Non-browser clients must send a matching Origin header.
 */
export function requireSameOrigin(request: Request) {
  const site = request.headers.get('Sec-Fetch-Site');
  if (site === 'same-origin' || site === 'none') return;
  const origin = request.headers.get('Origin');
  const host = request.headers.get('Host');
  const forwarded = request.headers.get('X-Forwarded-Proto')?.split(',')[0]?.trim();
  const proto = forwarded || new URL(request.url).protocol.replace(':', '');
  if (!origin || !host || origin !== `${proto}://${host}`) {
    throw new JobInputError('Request denied.', 403);
  }
}
