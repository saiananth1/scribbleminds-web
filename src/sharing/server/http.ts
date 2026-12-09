import { sharingOrigin } from './config';

const privateHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

const pagePolicy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'";
const filePolicy = "default-src 'none'; frame-ancestors 'self'; form-action 'none'; base-uri 'none'";

export function protect(headers: Headers, policy = pagePolicy) {
  for (const [name, value] of Object.entries(privateHeaders)) headers.set(name, value);
  headers.set('Content-Security-Policy', policy);
  if (policy === pagePolicy) headers.set('Referrer-Policy', 'strict-origin');
}

export function privateResponse(body: BodyInit | null, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  protect(headers, filePolicy);
  return new Response(body, { ...init, headers });
}

export function json(body: object, status = 200) {
  return privateResponse(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

export function sameOrigin(request: Request) {
  const origin = sharingOrigin();
  return origin !== null && request.headers.get('Origin') === origin.origin;
}

export class InputError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

/** The body cap also applies to HTTP uploads with no Content-Length header. */
export async function readForm(request: Request, limit: number, format: 'multipart/form-data' | 'application/x-www-form-urlencoded') {
  const contentType = request.headers.get('Content-Type') ?? '';
  if (contentType.split(';')[0].trim().toLowerCase() !== format || !request.body) {
    throw new InputError('The form could not be read. Reload the page and try again.');
  }
  const sizeError = new InputError('The upload is too large.', 413);
  if (Number(request.headers.get('Content-Length')) > limit) throw sizeError;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 30_000);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        throw sizeError;
      }
      chunks.push(value);
    }
    if (timedOut) throw new InputError('The upload took too long. Try again.', 408);
    return await new Response(Buffer.concat(chunks, size), { headers: { 'Content-Type': contentType } }).formData();
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError('The form could not be read. Try again.');
  } finally {
    clearTimeout(timeout);
    reader.releaseLock();
  }
}
