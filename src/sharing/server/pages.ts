import type { AstroCookies } from 'astro';
import { signInDestination, signInUrl } from '../contracts';
import { normalizeEmail, pendingEmail, requestCode, signedInEmail, verifyCode } from './auth';
import { now } from './config';
import { InputError, privateResponse, protect, readForm, sameOrigin } from './http';
import { listShares, shareForSender } from './shares';

export interface SharingPageContext {
  request: Request;
  cookies: AstroCookies;
  url: URL;
  response: { headers: Headers; status?: number };
  clientAddress: string;
}

export function loadDocumentsPage(astro: SharingPageContext) {
  protect(astro.response.headers);
  if (astro.request.method !== 'GET' && astro.request.method !== 'HEAD') {
    return privateResponse(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const email = signedInEmail(astro.cookies);
  const rows = email ? listShares(email, astro.url.searchParams.get('before') ?? undefined) : [];
  const shares = rows.slice(0, 50);
  const next = rows.length > 50 ? shares.at(-1)?.id ?? null : null;
  const created = email ? shareForSender(email, astro.url.searchParams.get('created')) : null;
  return { email, shares, next, created, time: now() };
}

export async function handleSignInPage(
  astro: SharingPageContext,
  options: { defaultNext: string; signInBase: string },
) {
  protect(astro.response.headers);
  const next = signInDestination(astro.url.searchParams.get('next'), options.defaultNext);
  const action = signInUrl(next, options.signInBase);
  let email = '';
  let error = '';
  let currentEmail: string | null = null;
  let pending: string | null = null;

  const isPost = astro.request.method === 'POST';
  if (isPost && !sameOrigin(astro.request)) return privateResponse('Request denied.', { status: 403 });
  if (!isPost && astro.request.method !== 'GET' && astro.request.method !== 'HEAD') {
    return privateResponse('Method not allowed.', { status: 405, headers: { Allow: 'GET, HEAD, POST' } });
  }
  try {
    currentEmail = signedInEmail(astro.cookies);
    pending = astro.url.searchParams.has('email') ? null : pendingEmail(astro.cookies);
    if (isPost) {
      const data = await readForm(astro.request, 4_096, 'application/x-www-form-urlencoded');
      if (data.get('intent') === 'send') {
        const address = normalizeEmail(data.get('email'));
        email = typeof data.get('email') === 'string' ? String(data.get('email')).slice(0, 254) : '';
        if (!address) throw new InputError('Enter one valid email address.');
        const result = await requestCode(address, astro.clientAddress, astro.cookies);
        if (result === 'limited') throw new InputError('Too many code requests. Wait and try again later.', 429);
        if (result === 'unavailable') throw new InputError('Sign-in email is unavailable right now. Try again later.', 503);
        return privateResponse(null, { status: 303, headers: { Location: action } });
      }
      if (data.get('intent') === 'verify') {
        if (verifyCode(data.get('code'), astro.clientAddress, astro.cookies)) {
          return privateResponse(null, { status: 303, headers: { Location: next } });
        }
        pending = pendingEmail(astro.cookies);
        throw new InputError(pending ? 'We could not verify that code. Check your email and try again.' : 'We could not verify that code. Request a new one to continue.');
      }
      throw new InputError('Choose a sign-in action and try again.');
    }
  } catch (failure) {
    if (!(failure instanceof InputError)) console.error('Scribbleminds sign-in is unavailable.');
    error = failure instanceof InputError ? failure.message : 'Sign-in is unavailable right now. Try again later.';
    astro.response.status = failure instanceof InputError ? failure.status : 503;
  }
  return { action, next, email, error, currentEmail, pending };
}
