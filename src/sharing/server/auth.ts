import type { AstroCookies } from 'astro';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { database, deliverCode, now, sharingOrigin, sharingSecret } from './config';
import { transaction } from './database.mjs';

const hour = 60 * 60 * 1000;
const challengeLifetime = 10 * 60 * 1000;
const sessionLifetime = 7 * 24 * hour;
const challengesMaxAttempts = 5;
const sessionName = 'scribbleminds_session';
const challengeName = 'scribbleminds_challenge';
const opaque = /^[A-Za-z0-9_-]{43}$/;

export function normalizeEmail(value: FormDataEntryValue | null) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email)) return null;
  const [local, domain] = email.split('@');
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..') ||
    domain.split('.').some((label) => label.length > 63 || label.startsWith('-') || label.endsWith('-'))) return null;
  return email;
}

export function keyedDigest(context: string, value: string) {
  return createHmac('sha256', sharingSecret()).update(`${context}\0${value}`).digest('base64url');
}

export function equalDigest(left: string, right: string) {
  return left.length === right.length && timingSafeEqual(Buffer.from(left), Buffer.from(right));
}

function sha256(value: string) { return createHash('sha256').update(value).digest('base64url'); }

function cookieOptions(maxAge: number) {
  return { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: sharingOrigin()?.protocol === 'https:', maxAge: maxAge / 1000 };
}

function cookieName(name: string) {
  return sharingOrigin()?.protocol === 'https:' ? `__Host-${name}` : name;
}

function readCookie(cookies: AstroCookies, name: string) {
  const value = cookies.get(cookieName(name))?.value;
  return value && opaque.test(value) ? value : null;
}

export function signedInEmail(cookies: AstroCookies) {
  const token = readCookie(cookies, sessionName);
  if (!token || !sharingOrigin()) return null;
  const row = database().prepare('SELECT email FROM sessions WHERE digest = ? AND expires_at > ?').get(sha256(token), now());
  return row?.email as string | undefined ?? null;
}

export function signOut(cookies: AstroCookies) {
  const token = readCookie(cookies, sessionName);
  const challenge = readCookie(cookies, challengeName);
  if (token) database().prepare('DELETE FROM sessions WHERE digest = ?').run(sha256(token));
  if (challenge) database().prepare('DELETE FROM challenges WHERE id = ?').run(sha256(challenge));
  cookies.delete(cookieName(sessionName), cookieOptions(0));
  cookies.delete(cookieName(challengeName), cookieOptions(0));
}

/** Call inside the mutation's transaction when using multiple counters. */
export function consumeRate(key: string, time: number, max: number, period = hour) {
  const updated = database().prepare(`INSERT INTO rate_limits VALUES (?, ?, 1)
    ON CONFLICT(key) DO UPDATE SET
      expires_at = CASE WHEN expires_at <= ? THEN excluded.expires_at ELSE expires_at END,
      count = CASE WHEN expires_at <= ? THEN 1 ELSE count + 1 END
    WHERE expires_at <= ? OR count < ?`).run(keyedDigest('rate', key), time + period, time, time, time, max);
  return updated.changes === 1;
}

export async function requestCode(email: string, address: string, cookies: AstroCookies) {
  const db = database();
  const time = now();
  const token = randomBytes(32).toString('base64url');
  const id = sha256(token);
  const code = randomInt(100_000_000).toString().padStart(8, '0');
  const previous = readCookie(cookies, challengeName);
  const issued = transaction(db, () => {
    if (!consumeRate(`send:email:${email}`, time, 5) || !consumeRate(`send:ip:${address}`, time, 30) ||
        !consumeRate('send:all', time, 150)) return false;
    db.prepare('INSERT INTO challenges (id, email, digest, expires_at) VALUES (?, ?, ?, ?)')
      .run(id, email, keyedDigest('code', `${token}:${code}`), time + challengeLifetime);
    return true;
  });
  if (!issued) return 'limited';
  try {
    await deliverCode(email, code);
  } catch (error) {
    db.prepare('DELETE FROM challenges WHERE id = ?').run(id);
    console.error('Unable to deliver a Scribbleminds sign-in code.', error instanceof Error ? error.name : 'EmailError');
    return 'unavailable';
  }
  if (previous) db.prepare('DELETE FROM challenges WHERE id = ?').run(sha256(previous));
  cookies.set(cookieName(challengeName), token, cookieOptions(challengeLifetime));
  return 'sent';
}

export function pendingEmail(cookies: AstroCookies) {
  const token = readCookie(cookies, challengeName);
  if (!token || !sharingOrigin()) return null;
  const row = database().prepare('SELECT email FROM challenges WHERE id = ? AND expires_at > ? AND attempts < ?')
    .get(sha256(token), now(), challengesMaxAttempts);
  return row?.email as string | undefined ?? null;
}

export function verifyCode(code: FormDataEntryValue | null, address: string, cookies: AstroCookies) {
  const token = readCookie(cookies, challengeName);
  if (!token || typeof code !== 'string' || !/^\d{8}$/.test(code)) return false;
  const time = now();
  const db = database();
  const newSession = randomBytes(32).toString('base64url');
  const priorSession = readCookie(cookies, sessionName);
  const verified = transaction(db, () => {
    if (!consumeRate(`verify:ip:${address}`, time, 100) || !consumeRate('verify:all', time, 750)) return false;
    const id = sha256(token);
    const row = db.prepare(`UPDATE challenges SET attempts = attempts + 1
      WHERE id = ? AND expires_at > ? AND attempts < ? RETURNING email, digest`).get(id, time, challengesMaxAttempts);
    if (!row || !equalDigest(row.digest as string, keyedDigest('code', `${token}:${code}`))) return false;
    db.prepare('DELETE FROM challenges WHERE id = ?').run(id);
    if (priorSession) db.prepare('DELETE FROM sessions WHERE digest = ?').run(sha256(priorSession));
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(sha256(newSession), row.email!, time + sessionLifetime);
    return true;
  });
  if (verified) {
    cookies.set(cookieName(sessionName), newSession, cookieOptions(sessionLifetime));
    cookies.delete(cookieName(challengeName), cookieOptions(0));
  }
  return verified;
}
