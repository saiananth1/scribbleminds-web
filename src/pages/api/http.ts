const privateHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

const filePolicy = "default-src 'none'; frame-ancestors 'self'; form-action 'none'; base-uri 'none'";

export function protect(headers: Headers, policy = filePolicy) {
  for (const [name, value] of Object.entries(privateHeaders)) headers.set(name, value);
  headers.set('Content-Security-Policy', policy);
}

export function privateResponse(body: BodyInit | null, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  protect(headers, filePolicy);
  return new Response(body, { ...init, headers });
}

export function json(body: object, status = 200) {
  return privateResponse(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

export class InputError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}
