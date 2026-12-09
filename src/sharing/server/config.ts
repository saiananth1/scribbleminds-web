import { readFileSync, appendFileSync } from 'node:fs';
import { openDatabase } from './database.mjs';

export function sharingOrigin() {
  const value = process.env.SHARING_ORIGIN;
  if (!value) return null;
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (value !== url.origin || (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))) {
    throw new Error('SHARING_ORIGIN must be a canonical HTTPS origin or a local HTTP origin.');
  }
  return url;
}

function testPath(key: 'SHARING_TEST_CLOCK' | 'SHARING_TEST_OUTBOX') {
  if (process.env.NODE_ENV !== 'test') return undefined;
  const origin = sharingOrigin();
  if (origin?.protocol === 'http:') return process.env[key];
}

export function now() {
  const clock = testPath('SHARING_TEST_CLOCK');
  if (!clock) return Date.now();
  const time = Date.parse(readFileSync(clock, 'utf8'));
  if (!Number.isFinite(time)) throw new Error('Invalid test clock.');
  return time;
}

export async function deliverCode(email: string, code: string) {
  const outbox = testPath('SHARING_TEST_OUTBOX');
  if (outbox) {
    appendFileSync(outbox, `${JSON.stringify({ email, code })}\n`, { mode: 0o600 });
    return;
  }
  const { SHARING_RESEND_API_KEY: key, SHARING_EMAIL_FROM: from } = process.env;
  if (!key || !from) throw new Error('Sharing email transport is missing its API key or sender.');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(8_000),
    redirect: 'error',
    body: JSON.stringify({
      from, to: [email], subject: 'Your Scribbleminds sign-in code',
      text: `Your Scribbleminds sign-in code is ${code}. It expires in 10 minutes. Enter it in the browser where you requested it.`,
    }),
  });
  await response.body?.cancel();
  if (!response.ok) throw new Error(`Sharing email delivery failed (${response.status}).`);
}

let db: ReturnType<typeof openDatabase> | undefined;
export function database() {
  return db ??= openDatabase(process.env.SHARING_DATA_DIR);
}

export function sharingSecret() {
  const value = process.env.SHARING_SECRET;
  if (!value || !/^[A-Za-z0-9_-]{43}$/.test(value)) throw new Error('SHARING_SECRET must be 32 random bytes encoded as base64url.');
  return Buffer.from(value, 'base64url');
}
